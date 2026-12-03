package test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io/fs"
	"maps"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/zummed/corbie-packs/fixture"
	"github.com/zummed/corbie/client"
	"github.com/zummed/corbie/client/cli"
	llmstandin "github.com/zummed/corbie/plugin/llm/standin"
	"github.com/zummed/corbie/run"
)

// bot is the name of the bot in every test's project.
const bot = "grouse"

// router gives the path of a service's router in a test's project.
func router(service string) string { return bot + "/" + service + "/" + bot + ".yaml" }

// telegramScript stands in for Telegram's scripts, as standIn runs it. It
// hears three messages from one person and one from a stranger, and then
// fails, which rests the listener.
const telegramScript = `
	if (input.do === "hear") {
	  if (input.cursor !== null) throw new Error("nothing more")
	  emit("message", { service: "telegram", text: "one", chat: "1", user: "1", name: "Alice", place: "dm", answers: "1:10" })
	  emit("message", { service: "telegram", text: "two", chat: "1", user: "1", name: "Alice", place: "dm", answers: "1:11" })
	  emit("message", { service: "telegram", text: "three", chat: "1", user: "1", name: "Alice", place: "dm", answers: "1:12" })
	  emit("message", { service: "telegram", text: "hello", chat: "9", user: "9", name: "Stranger", place: "dm", answers: "9:13" })
	  return { cursor: 1 }
	}
	if (input.do === "ask") return { sent: [{ chat: input.in, id: 101 }], where: "Telegram" }
	if (input.do === "post") return { sent: [input.answers || ""] }
	return {}
`

// helperStub stands in for the agent at agents/assistant: it replies with what
// it was said, a line for each message of the turn, and counts the turns of
// its conversation.
const helperStub = `
	statechart: assistant
	input: { messages: list, medium: string, format: "any?", asker: map, thread: "any?", attachments: "any?", conversation: "any?" }
	initial: e
	states:
	  e: { end: done, output: { reply: "${input.messages.map((m) => m.text).join('\\n')}", conversation: "${(input.conversation || 0) + 1}" } }
`

// exampleProject makes a project with a bot on the services given, as fixture.Init
// does, and puts testdata's files in it: the agents helper and team, the
// toolkit messages and two people's scopes. testdata/grouse, a project of its own, is left out.
func exampleProject(dir string, services []string) error {
	if err := fixture.Init(dir, bot, services); err != nil {
		return err
	}
	return filepath.WalkDir("testdata", func(name string, d fs.DirEntry, err error) error {
		if err == nil && d.IsDir() && name == "testdata/grouse" {
			return fs.SkipDir
		}
		if err != nil || d.IsDir() {
			return err
		}
		text, err := os.ReadFile(name)
		if err != nil {
			return err
		}
		to := filepath.Join(dir, strings.TrimPrefix(name, "testdata/"))
		if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
			return err
		}
		return os.WriteFile(to, text, 0o644)
	})
}

// realAgent puts testdata's helper in a project as the agent the conversation
// calls, agents/assistant, with a stand-in model at an address.
func realAgent(t *testing.T, dir, address string) {
	t.Helper()
	text, err := os.ReadFile("testdata/agents/helper.yaml")
	if err != nil {
		t.Fatal(err)
	}
	written := strings.Replace(string(text), "model: { name: test-model, service: anthropic, secret: TEST_KEY }",
		"model: { name: test-model, service: anthropic, address: "+address+", secret: TEST_KEY }", 1)
	written = strings.Replace(written, "agent: helper\n", "agent: assistant\n", 1)
	if err := os.WriteFile(filepath.Join(dir, "agents/assistant.yaml"), []byte(written), 0o644); err != nil {
		t.Fatal(err)
	}
}

// write writes files into a project, each dedented.
func write(t *testing.T, dir string, files map[string]string) {
	t.Helper()
	for name, text := range files {
		full := filepath.Join(dir, name)
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(full, []byte(dedent(text)), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

// copyStarter makes a project with a bot on Telegram, with Telegram's scripts
// and the agent at agents/assistant standing in for what needs a network or a
// model.
func copyStarter(t *testing.T) string {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "project")
	if err := exampleProject(dir, []string{"telegram"}); err != nil {
		t.Fatal(err)
	}
	write(t, dir, map[string]string{
		"agents/assistant.yaml": helperStub,
	})
	write(t, dir, standIn(telegramScript))
	// The stand-in script uses no secret, and the test's controller holds none.
	cut(t, filepath.Join(dir, ".packs/telegram"), `"secret:TELEGRAM_TOKEN@net:api.telegram.org"`, `net:api.telegram.org`)
	return dir
}

// cut puts one text in place of another in every machine in a directory
// and below it.
func cut(t *testing.T, dir, text, with string) {
	t.Helper()
	err := filepath.WalkDir(dir, func(name string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(name, ".yaml") {
			return err
		}
		src, err := os.ReadFile(name)
		if err != nil {
			return err
		}
		return os.WriteFile(name, []byte(strings.ReplaceAll(string(src), text, with)), 0o644)
	})
	if err != nil {
		t.Fatal(err)
	}
}

// heard stands in for Telegram's scripts, as standIn runs it: its listener
// hears these once, then rests. One with a question is a tap, and any other a message. A question gives the
// message it posted, so a close has something to close.
func heard(events ...map[string]any) string {
	var emits []string
	for _, e := range events {
		data, _ := json.Marshal(e)
		name := "message"
		if _, ok := e["question"]; ok {
			name = "answer"
		}
		emits = append(emits, "emit(\""+name+"\", "+string(data)+")")
	}
	return `
		if (input.do === "hear") {
		  if (input.cursor !== null) throw new Error("nothing more")
		  ` + strings.Join(emits, "\n\t\t  ") + `
		  return { cursor: 1 }
		}
		if (input.do === "ask") return { sent: [{ chat: input.in, id: 101 }], where: "Telegram" }
		if (input.do === "send") return { sent: input.in + ":1" }
		if (input.do === "post") return { sent: [input.answers || ""] }
		return {}
	`
}

// from is a message from a person in their own chat with the bot, the n-th
// of that chat.
func from(id, text string, n int) map[string]any {
	return map[string]any{"service": "telegram", "text": text, "chat": id, "user": id, "name": names[atoi(id)], "place": "dm", "answers": fmt.Sprintf("%s:%d", id, n)}
}

// heardIn is a message from a person in a chat, which is the place given.
func heardIn(chat, user, place, text string) map[string]any {
	return map[string]any{"service": "telegram", "text": text, "chat": chat, "user": user, "name": names[atoi(user)], "place": place, "answers": chat + ":10"}
}

func atoi(s string) int { n, _ := strconv.Atoi(s); return n }

// removeListener takes the listener out of the Telegram router, the one
// machine the project keeps running: the router runs and hears nothing.
func removeListener(t *testing.T, dir string) {
	t.Helper()
	removeListenerOf(t, dir, "telegram")
}

// removeListenerOf takes the listener out of a service's router.
func removeListenerOf(t *testing.T, dir, service string) {
	t.Helper()
	setSite(t, dir, router(service), "    job: { machine: .packs/"+service+"/listen.yaml, restart: { after: always } }\n", "")
}

// answer sends an answer to the question with a run's ID to the router of a
// service, as its listener does, and the router sends it to the question.
func (w *world) answer(service, question string, data map[string]any) {
	w.t.Helper()
	data["question"] = w.key(question)
	w.send(w.kept(router(service)), "answer", data)
}

// asking gives the run ID of the question whose buttons hold a key: the run
// whose send started the run of answers at that key, or nothing before then.
func (w *world) asking(key string) string {
	w.t.Helper()
	runs := keyed(w, "answers.yaml")[key]
	if len(runs) == 0 {
		return ""
	}
	return w.show(runs[0].ID).Cause.Run
}

// key gives the key the question with a run's ID posted in its buttons.
func (w *world) key(question string) string {
	w.t.Helper()
	asked := w.did(question, "ask")
	if len(asked) == 0 {
		w.t.Fatalf("the question %s has posted nothing", question)
	}
	return asked[0]["question"].(string)
}

// keyed gives the runs of a keyed location of the project by their key.
func keyed(w *world, path string) map[string][]*client.Run {
	out := map[string][]*client.Run{}
	for _, r := range w.at(path) {
		if r.Parent == "" {
			out[r.Key] = append(out[r.Key], r)
		}
	}
	return out
}

// questions gives the questions waiting on people: the runs of the bot's
// Telegram question that wait for a tap.
func questions(w *world) []*client.Run {
	var out []*client.Run
	for _, r := range w.at(bot + "/telegram/chat/ask.yaml") {
		if r.Status == "running" && r.Timers == 1 {
			out = append(out, r)
		}
	}
	return out
}

// question waits for a question that is not among those seen, and gives it.
func (w *world) question(seen map[string]bool) *client.Run {
	w.t.Helper()
	var found *client.Run
	w.until("a question", func() bool {
		for _, r := range questions(w) {
			if !seen[r.ID] {
				found = r
			}
		}
		return found != nil
	})
	seen[found.ID] = true
	return found
}

// tap answers a question as a tap on Telegram by the person with an ID,
// which the router sends to the question.
func (w *world) tap(question, user, choice string) {
	w.t.Helper()
	w.answer("telegram", question, map[string]any{"service": "telegram", "user": user, "name": names[atoi(user)], "choice": choice})
}

// telegramAsker is a machine that asks a question on Telegram, in chat 2, of
// people whose scopes hold house:approve, and gives the choice. It is under
// agents/, whose machines the placed question takes calls from.
const telegramAsker = `
	flow: asker
	allow: [send:grouse/telegram/chat/ask]
	stages:
	  asking: { job: { call: grouse/telegram/chat/ask, input: { in: "2", text: "Well?", choices: ["yes", "no"], approvers: "house:approve" } } }
	output: ${stages.asking.output.choice}
`

// A question is a run of a bot's chat/ask that a machine calls, and a tap by a
// person whose scopes, by the lookup, hold its approvers answers it. A tap by
// anyone else changes nothing.
func TestAskPersonIsAnsweredByATap(t *testing.T) {
	w := newWorld(t)
	dir := copyStarter(t)
	write(t, dir, map[string]string{
		"agents/asker.yaml":  telegramAsker,
		"people/find.yaml":   telegramFind,
		"people/scopes.yaml": "alice@example.com: { name: alice, scopes: [house] }\nbob@example.com: { name: bob, scopes: [house:approve] }\n",
	})
	removeListener(t, dir)
	w.sync(dir)
	id := w.start("agents/asker.yaml", nil)
	question := w.question(map[string]bool{})
	for _, from := range []string{"3", "1"} {
		w.tap(question.ID, from, "yes")
		time.Sleep(10 * interval)
		if r := w.show(id); r.Status != "running" {
			t.Fatalf("a tap by %s ended the asker: %+v", from, r)
		}
	}
	w.tap(question.ID, "2", "no")
	w.until("the asker done", func() bool { return w.show(id).Status == "done" })
	if got := w.show(id).Output; got != "no" {
		t.Fatalf("the choice was %v", got)
	}
	if r := w.show(question.ID); r.Cause.Run == "" || !reflect.DeepEqual(r.Output, map[string]any{"choice": "no", "by": "bob"}) {
		t.Errorf("the question does not name the run that called it, or gave %v: %+v", r.Output, r)
	}
	w.titled(map[string][]string{"chat-ask": {"Well?"}})
}

// A project with a bot on every service reads: the routers are singletons
// that receive from no location, the conversation is keyed, nothing under
// .packs has a location, and .packs/bot/, people/scopes.yaml and the file of
// testdata's toolkit messages are listed. Every machine a pack
// ships reads when it is placed, and its two included files read in an agent.
func TestProjectReads(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "project")
	if err := exampleProject(dir, fixture.Services()); err != nil {
		t.Fatal(err)
	}
	placed := map[string]string{
		"agents/assistant.yaml": "agent: assistant\ninclude: .packs/bot/agent.yaml\nmodel: { name: test-model, service: anthropic, secret: TEST_KEY }\nsystem: You help.\n",
		"agents/interested.yaml": "agent: interested\ninclude: .packs/bot/filters/model.yaml\nmodel: { name: test-model, service: anthropic, secret: TEST_KEY }\n" +
			"system:\n  - { include: .packs/bot/filters/model.yaml#system }\n  - The bot answers questions about the build.\n",
	}
	// Files an agent includes, and the data a script loads, name no type.
	unplaced := []string{
		"bot/agent.yaml", "bot/filters/model.yaml", "shared/format.yaml", "shared/types.yaml",
	}
	err := filepath.WalkDir(filepath.Join(dir, fixture.Shipped), func(name string, d fs.DirEntry, err error) error {
		rel, _ := filepath.Rel(filepath.Join(dir, fixture.Shipped), name)
		if err != nil || d.IsDir() || !strings.HasSuffix(name, ".yaml") || slices.Contains(unplaced, rel) {
			return err
		}
		placed["placed/"+rel] = "include: .packs/" + rel + "\n"
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(placed) < 25 {
		t.Fatalf("the packs ship only %d machines", len(placed))
	}
	write(t, dir, placed)
	tree, err := client.ReadTree(dir, project)
	if err != nil {
		t.Fatal(err)
	}
	lifetimes := map[string][]string{}
	for _, m := range tree.Machines {
		if m.Problem != nil {
			t.Errorf("%s: %v", m.Path, m.Problem)
			continue
		}
		if strings.HasPrefix(m.Path, ".packs/") {
			t.Errorf("%s has a location", m.Path)
		}
		life := m.Draft.Definition.Lifetime
		lifetimes[life] = append(lifetimes[life], m.Location)
	}
	want := map[string][]string{
		"singleton": {"/project/grouse/gitlab/grouse", "/project/grouse/jira/grouse", "/project/grouse/slack/grouse", "/project/grouse/telegram/grouse"},
		"keyed":     {"/project/answers", "/project/ballot", "/project/conversation", "/project/placed/bot/answers", "/project/placed/bot/ballot"},
	}
	for life, locations := range want {
		slices.Sort(lifetimes[life])
		if !reflect.DeepEqual(lifetimes[life], locations) {
			t.Errorf("%s: %v", life, lifetimes[life])
		}
	}
	if !reflect.DeepEqual(tree.NoType, []string{"people/scopes.yaml"}) {
		t.Errorf("the files that name no type are %q", tree.NoType)
	}
	for _, m := range tree.Machines {
		if m.Path == "agents/assistant.yaml" && m.Problem == nil && !reflect.DeepEqual(m.Draft.Definition.Receive, map[string][]string{"": {"conversation"}}) {
			t.Errorf("an agent that includes .packs/bot/agent.yaml receives from %v", m.Draft.Definition.Receive)
		}
		if m.Draft != nil && slices.Contains(want["singleton"], m.Location) && !reflect.DeepEqual(m.Draft.Definition.Receive, map[string][]string{"": {}}) {
			t.Errorf("the router %s receives from %v", m.Path, m.Draft.Definition.Receive)
		}
	}
}

// init writes the starting files, the conversation for its bot, and a router
// and placed calls for each service named, and none for another; .packs holds
// every service's machines.
func TestInitWritesTheTree(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "project")
	if err := fixture.Init(dir, "grouse", []string{"slack", "gitlab"}); err != nil {
		t.Fatal(err)
	}
	var got []string
	err := filepath.WalkDir(dir, func(name string, d fs.DirEntry, err error) error {
		rel, _ := filepath.Rel(dir, name)
		switch {
		case err != nil:
			return err
		case rel == fixture.Shipped:
			return filepath.SkipDir
		case !d.IsDir():
			got = append(got, rel)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{
		"AGENTS.md", "answers.yaml", "ballot.yaml", "conversation.yaml",
		"grouse/gitlab/chat/ask.yaml", "grouse/gitlab/chat/post.yaml",
		"grouse/gitlab/chat/show/ask.yaml", "grouse/gitlab/chat/show/close.yaml", "grouse/gitlab/chat/show/tell.yaml",
		"grouse/gitlab/files/get.yaml", "grouse/gitlab/grouse.yaml",
		"grouse/slack/assistant/status.yaml", "grouse/slack/chat/ask.yaml", "grouse/slack/chat/post.yaml",
		"grouse/slack/chat/show/ask.yaml", "grouse/slack/chat/show/close.yaml", "grouse/slack/chat/show/tell.yaml",
		"grouse/slack/files/get.yaml", "grouse/slack/grouse.yaml",
		"later.yaml", "people/find.yaml", "people/scopes.yaml",
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("init wrote %q", got)
	}
	for _, name := range []string{"conversation.yaml", "grouse/slack/grouse.yaml", "grouse/slack/chat/ask.yaml"} {
		if text, _ := os.ReadFile(filepath.Join(dir, name)); strings.Contains(string(text), "BOT") || !strings.Contains(string(text), "grouse") {
			t.Errorf("%s does not name the bot:\n%s", name, text)
		}
	}
	for _, service := range []string{"slack", "gitlab"} {
		if _, err := os.Stat(filepath.Join(dir, fixture.Shipped, service, "listen.yaml")); err != nil {
			t.Errorf(".packs lacks %s's listener: %v", service, err)
		}
	}
	for _, service := range []string{"jira", "telegram"} {
		if _, err := os.Stat(filepath.Join(dir, fixture.Shipped, service)); err == nil {
			t.Errorf(".packs holds %s, which was not added", service)
		}
	}
}

// No file a pack writes into a project names a model, or a model's key: a
// project with no model works, and one with a model names it.
func TestNoModelInWhatAPackWrites(t *testing.T) {
	for _, top := range append([]string{fixture.Bot, fixture.Shared}, fixture.Services()...) {
		top = filepath.Join(fixture.Root(), top)
		filepath.WalkDir(top, func(name string, d fs.DirEntry, err error) error {
			// The pages show a project's agent, which names its model.
			if err == nil && d.IsDir() && d.Name() == "pages" {
				return fs.SkipDir
			}
			if err != nil || d.IsDir() {
				return err
			}
			text, err := os.ReadFile(name)
			if err != nil {
				t.Fatal(err)
			}
			for n, line := range strings.Split(string(text), "\n") {
				code := !strings.HasPrefix(strings.TrimSpace(line), "#") && !strings.HasPrefix(strings.TrimSpace(line), "//")
				for _, word := range []string{"claude-code", "CLAUDE_TOKEN", "ANTHROPIC", "anthropic", "sonnet", "haiku", "opus"} {
					if strings.Contains(line, word) {
						t.Errorf("%s:%d names %s", name, n+1, word)
					}
				}
				if code && strings.Contains(line, "model:") {
					t.Errorf("%s:%d writes model:", name, n+1)
				}
			}
			return nil
		})
	}
}

// Adding the packs again rewrites .packs and changes no file of the person's:
// a starting file they changed stays changed, and one they removed stays removed.
func TestAddAgainKeepsThePersonsFiles(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "project")
	if err := fixture.Init(dir, "grouse", []string{"slack"}); err != nil {
		t.Fatal(err)
	}
	mine := "bo@example.com: { name: Bo, scopes: [ops] }\n"
	stale := filepath.Join(dir, ".packs/bot/stale.yaml")
	for name, text := range map[string]string{"people/scopes.yaml": mine, "grouse/slack/grouse.yaml": "# mine\n", ".packs/slack/listen.yaml": "changed", ".packs/bot/stale.yaml": "old"} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	removed := []string{"AGENTS.md", "later.yaml", "grouse/slack/chat/post.yaml", "conversation.yaml"}
	for _, name := range removed {
		if err := os.Remove(filepath.Join(dir, name)); err != nil {
			t.Fatal(err)
		}
	}
	for range 2 {
		if err := fixture.Init(dir, "grouse", []string{"slack"}); err != nil {
			t.Fatal(err)
		}
	}
	for name, want := range map[string]string{"people/scopes.yaml": mine, "grouse/slack/grouse.yaml": "# mine\n"} {
		if got, _ := os.ReadFile(filepath.Join(dir, name)); string(got) != want {
			t.Errorf("%s is now %q", name, got)
		}
	}
	for _, name := range removed {
		if _, err := os.Stat(filepath.Join(dir, name)); err == nil {
			t.Errorf("%s, a starting file the person removed, came back", name)
		}
	}
	if got, _ := os.ReadFile(filepath.Join(dir, ".packs/bot/pages/bot-project.txt")); !strings.HasPrefix(string(got), "Bot project: ") {
		t.Errorf(".packs/bot/pages/bot-project.txt is %q, and not the page bot-project", got)
	}
	if differ, err := fixture.Differ(dir, bot); err != nil || !reflect.DeepEqual(differ, []string{"grouse/slack/grouse.yaml", "people/scopes.yaml"}) {
		t.Errorf("the files not as the packs start them are %v, %v", differ, err)
	}
	if got, _ := os.ReadFile(filepath.Join(dir, ".packs/slack/listen.yaml")); string(got) == "changed" {
		t.Error(".packs was not rewritten")
	}
	if _, err := os.Stat(stale); err == nil {
		t.Error("a file the pack no longer holds stayed in .packs")
	}
}

// corbie add in a project that holds its own AGENTS.md leaves that file as it
// is, and names it as not as the pack starts it.
func TestAddKeepsTheProjectsOwnAgentsFile(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "project")
	mine := "# My notes\n"
	write(t, dir, map[string]string{"AGENTS.md": mine})
	var out, said bytes.Buffer
	args := []string{"add", filepath.Join(fixture.Root(), fixture.Bot), "--set", "BOT=" + bot, "--in", dir}
	if status := cli.Run(context.Background(), cli.Commands, args, strings.NewReader(""), false, &out, &said); status != 0 {
		t.Fatalf("corbie add ended %d:\n%s%s", status, out.String(), said.String())
	}
	if got, _ := os.ReadFile(filepath.Join(dir, "AGENTS.md")); string(got) != mine {
		t.Errorf("AGENTS.md is now %q", got)
	}
	wrote, differ, _ := strings.Cut(out.String(), "These of your files are not as the pack starts them")
	if strings.Contains(wrote, "  AGENTS.md\n") || !strings.Contains(differ, "\n  AGENTS.md\n") {
		t.Errorf("corbie add printed:\n%s", out.String())
	}
}

// A project made by init, with Telegram's script standing in, runs: the router
// runs the listener as its child, and sends each message to the conversation
// keyed by the service, the chat, the person and the agent; the reply is
// posted in the chat it came from.
func TestRouterSendsEachPersonToTheirConversation(t *testing.T) {
	w := newWorld(t)
	dir := copyStarter(t)
	w.sync(dir)
	w.kept(router("telegram"))
	w.until("two conversations", func() bool {
		all := keyed(w, "conversation.yaml")
		return len(all["telegram:1:1:assistant"]) == 1 && len(all["telegram:9:9:assistant"]) == 1 && len(all) == 2
	})
	posted := map[string]bool{}
	w.until("four replies posted", func() bool {
		for _, r := range w.at(bot + "/telegram/chat/post.yaml") {
			if r.Status == "done" {
				input := w.show(r.ID).Input.(map[string]any)
				for _, line := range strings.Split(fmt.Sprint(input["text"]), "\n") {
					posted[fmt.Sprint(input["in"], " ", line)] = true
				}
			}
		}
		return len(posted) == 4
	})
	for _, want := range []string{"1 one", "1 two", "1 three", "9 hello"} {
		if !posted[want] {
			t.Errorf("%q was not posted: %v", want, posted)
		}
	}
}

// sayings gives everything a project's services were told to post, by its
// text, with the `in` each post was given.
func sayings(t *testing.T, w *world) map[string]map[string]any {
	t.Helper()
	runs, err := w.List(context.Background(), client.Filter{Finished: true})
	if err != nil {
		t.Fatal(err)
	}
	said := map[string]map[string]any{}
	for _, r := range runs {
		if !strings.HasSuffix(r.Machine, "-chat-post") {
			continue
		}
		input := w.show(r.ID).Input.(map[string]any)
		text := input["text"].(string)
		if said[text] == nil {
			said[text] = map[string]any{}
		}
		if address, ok := input["address"].(map[string]any); ok {
			maps.Copy(said[text], address)
		}
		if in, ok := input["in"]; ok {
			said[text]["in"] = in
		}
	}
	return said
}

// posts counts the finished posts of a project's services with this text.
func posts(t *testing.T, w *world, text string) int {
	t.Helper()
	runs, err := w.List(context.Background(), client.Filter{Finished: true})
	if err != nil {
		t.Fatal(err)
	}
	n := 0
	for _, r := range runs {
		if strings.HasSuffix(r.Machine, "-chat-post") && w.show(r.ID).Input.(map[string]any)["text"] == text {
			n++
		}
	}
	return n
}

// approving makes a project whose listener hears what the script says, and
// whose agent at agents/assistant asks a stand-in model, which opens the
// toolkit messages, tells bob hello, and then says told. The lookup knows
// the people by their Telegram IDs: alice may ask, and carol may approve.
func approving(t *testing.T, w *world, script string) (string, *llmstandin.Server) {
	t.Helper()
	w.secret("TEST_KEY", "sk-test")
	dir := copyStarter(t)
	replies := []llmstandin.Reply{
		{Calls: []llmstandin.ToolCall{{ID: "c1", Name: "open", Args: `{"list": "toolkits", "name": "messages"}`}}},
		{Calls: []llmstandin.ToolCall{{ID: "c2", Name: "messages_tell", Args: `{"chat": "2", "text": "hello"}`}}},
		{Text: "told"},
	}
	turn := 0
	model := &llmstandin.Server{Answer: func(llmstandin.Call) llmstandin.Reply {
		turn++
		return replies[min(turn, len(replies))-1]
	}}
	web := httptest.NewServer(model)
	t.Cleanup(web.Close)
	realAgent(t, dir, web.URL)
	write(t, dir, map[string]string{
		"people/find.yaml":   telegramFind,
		"people/scopes.yaml": "alice@example.com: { name: alice, scopes: [messages] }\ncarol@example.com: { name: carol, scopes: [messages:approve] }\n",
	})
	write(t, dir, standIn(script))
	return dir, model
}

// oneMessage stands in for Telegram's scripts, and hears one message.
const oneMessage = `
	if (input.do === "hear") {
	  if (input.cursor !== null) throw new Error("nothing more")
	  emit("message", { service: "telegram", text: "one", chat: "1", user: "1", name: "Alice", place: "dm", answers: "1:10" })
	  return { cursor: 1 }
	}
	if (input.do === "ask") return { sent: [{ chat: input.in, id: 101 }], where: "Telegram" }
	if (input.do === "post") return { sent: [input.answers || ""] }
	return {}
`

// stageErrors waits for a flow to end done, and gives the errors in its
// output, a mapping of each stage's name to that stage's error.
func stageErrors(t *testing.T, w *world, id string) map[string]string {
	t.Helper()
	run, err := w.Wait(context.Background(), id, interval)
	if err != nil {
		t.Fatal(err)
	}
	out, _ := w.show(id).Output.(map[string]any)
	if run.Status != "done" || out == nil {
		t.Fatalf("%s ended %s: %s", run.Machine, run.Status, run.Error)
	}
	errs := map[string]string{}
	for stage, e := range out {
		if e != nil {
			errs[stage] = fmt.Sprint(e)
		}
	}
	return errs
}

// undelivered gives what a run's record notes of the events it sent that were
// not delivered.
func undelivered(w *world, id string) []string {
	var out []string
	for _, ask := range w.asked(id, run.AskNote) {
		if strings.Contains(ask.Text, "was not delivered") {
			out = append(out, ask.Text)
		}
	}
	return out
}

// packOnly adds a service's pack to a project without the router and the
// calls it starts with, as a project that places only some of its calls.
func packOnly(t *testing.T, dir, service string) {
	t.Helper()
	if err := fixture.Init(dir, bot, []string{service}); err != nil {
		t.Fatal(err)
	}
	if err := os.RemoveAll(filepath.Join(dir, bot, service)); err != nil {
		t.Fatal(err)
	}
}
