package test

import (
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/zummed/corbie-packs/fixture"
	"github.com/zummed/corbie/client"
)

// examples gives the files a page shows: each block indented four spaces that
// starts with a line "# <path>", as the path and the file's text. The label
// is the whole first line, after "# ". A path is a machine, a script, a text
// an agent includes, or a table a machine reads.
type example struct{ label, path, text string }

var starts = regexp.MustCompile(`^    # ([\w./-]+\.(?:yaml|js|md))(.*)$`)

func examples(t *testing.T, page string) []example {
	t.Helper()
	text, err := os.ReadFile(filepath.Join("../bot/pages", page+".txt"))
	if err != nil {
		t.Fatal(err)
	}
	var out []example
	var at *example
	for _, line := range strings.Split(string(text), "\n") {
		if m := starts.FindStringSubmatch(line); m != nil {
			out = append(out, example{label: m[1] + m[2], path: m[1]})
			at = &out[len(out)-1]
			continue
		}
		if at == nil {
			continue
		}
		if line != "" && !strings.HasPrefix(line, "    ") {
			at = nil
			continue
		}
		at.text += strings.TrimPrefix(line, "    ") + "\n"
	}
	for i := range out {
		out[i].text = strings.TrimRight(out[i].text, "\n") + "\n"
	}
	return out
}

// Every file the pages show, written into a project with a bot on every
// service, reads as Corbie reads a project: each *.yaml is a machine with no
// problem, but people/scopes.yaml, which names no type. A file labelled
// with the path of a starting file is that file, without its comments.
func TestEveryExampleFileReads(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "project")
	if err := fixture.Init(dir, bot, fixture.Services()); err != nil {
		t.Fatal(err)
	}
	starting := fixture.Starting(bot)
	var shown []string
	for _, page := range []string{"bot-project", "bot-design"} {
		for _, ex := range examples(t, page) {
			if _, ok := starting[ex.path]; ok && ex.label == ex.path {
				kept, err := os.ReadFile(filepath.Join(dir, ex.path))
				if err != nil {
					t.Fatal(err)
				}
				var lines []string
				for _, line := range strings.Split(string(kept), "\n") {
					if !strings.HasPrefix(line, "#") {
						lines = append(lines, line)
					}
				}
				if want := strings.TrimRight(strings.Join(lines, "\n"), "\n") + "\n"; ex.text != want {
					t.Errorf("%s shows %s as\n%s\nand the file is\n%s", page, ex.path, ex.text, want)
				}
			}
			if slices.Contains(shown, ex.path) {
				t.Errorf("the pages show %s twice, and only the last is read", ex.path)
			}
			shown = append(shown, ex.path)
			full := filepath.Join(dir, ex.path)
			if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(full, []byte(ex.text), 0o644); err != nil {
				t.Fatal(err)
			}
		}
	}
	if len(shown) < 10 {
		t.Fatalf("the pages show only %v", shown)
	}
	tree, err := client.ReadTree(dir, "")
	if err != nil {
		t.Fatal(err)
	}
	machines := map[string]bool{}
	for _, m := range tree.Machines {
		machines[m.Path] = true
		if m.Problem != nil {
			t.Errorf("%s: %v", m.Path, m.Problem)
		}
	}
	for _, path := range shown {
		table := path == "people/scopes.yaml"
		if machine := strings.HasSuffix(path, ".yaml") && !table; machines[path] != machine {
			t.Errorf("the pages show %s, which Corbie reads as a machine: %v", path, machines[path])
		}
		if table && !slices.Contains(tree.NoType, path) {
			t.Errorf("the pages show %s, which names a type", path)
		}
	}
}

// Each page's first line is its title and the sentence that is its summary, and
// it ends with what to read next.
func TestEveryPageIsWrittenAsCorbiesAre(t *testing.T) {
	for _, page := range fixture.Pages() {
		first, _, _ := strings.Cut(page.Text, "\n")
		if title, sentence, ok := strings.Cut(first, ": "); !ok || title == "" || !strings.HasSuffix(sentence, ".") || page.Summary != first {
			t.Errorf("%s begins %q", page.Name, first)
		}
		if !strings.Contains(page.Text, "\nReference\n---------\n") {
			t.Errorf("%s has no Reference", page.Name)
		}
		if strings.Contains(page.Text, "\n## ") || strings.Contains(page.Text, "|---") || strings.Contains(page.Text, "\n```yaml") {
			t.Errorf("%s holds Markdown", page.Name)
		}
		if v := regexp.MustCompile(`\bv\d+\.\d+\.\d+\b`).FindString(page.Text); v != "" {
			t.Errorf("%s names the release %s: write <tag>", page.Name, v)
		}
	}
}

// block gives the block bot-project shows indented six spaces that starts with
// the line first, up to the next empty line, without those six spaces.
func block(t *testing.T, first string) string {
	t.Helper()
	text, err := os.ReadFile("../bot/pages/bot-project.txt")
	if err != nil {
		t.Fatal(err)
	}
	_, after, ok := strings.Cut(string(text), "\n      "+first+"\n")
	if !ok {
		t.Fatalf("bot-project shows no block that starts %s", first)
	}
	block, _, _ := strings.Cut(first+"\n"+after, "\n\n")
	return strings.ReplaceAll(block, "\n      ", "\n") + "\n"
}

// indented gives a text with each line indented by n spaces.
func indented(text string, n int) string {
	pad := strings.Repeat(" ", n)
	return pad + strings.ReplaceAll(strings.TrimRight(text, "\n"), "\n", "\n"+pad) + "\n"
}

// redactor is a project's own redactor: it takes the word secret out of a text.
const redactor = `
	flow: redact
	input: { text: string }
	receive: [conversation]
	stages:
	  clean: { job: { script: ./redact.js, input: { text: "${input.text}" } } }
	output: "${stages.clean.output}"
`

// The filter and the redactor bot-project shows under Common changes, added to
// the starting conversation as the page says: a message that does not name
// the bot is answered only when it holds the filter's word, and a reply is
// cleaned outside a direct message and not in one.
func TestConversationTakesTheStagesThePageShows(t *testing.T) {
	w := newWorld(t)
	dir := copyStarter(t)
	removeListener(t, dir)
	write(t, dir, map[string]string{
		"filters/words.yaml": "include: .packs/bot/filters/words.yaml\n",
		"redact.yaml":        redactor,
		"redact.js":          "return input.text.replaceAll('secret', '…')\n",
	})
	file := "conversation.yaml"
	setSite(t, dir, file, "          - send:people/find\n", "          - send:people/find\n          - send:filters/words\n          - send:redact\n")
	setSite(t, dir, file, "          asker:\n", indented(block(t, "filter:"), 10)+"          asker:\n"+indented(block(t, `when: "${stages.filter.skipped || stages.filter.output.reply.answer}"`), 12))
	setSite(t, dir, file, "        output:\n          reply: \"${(stages.answer.output || {}).reply}\"\n", indented(block(t, "redact:"), 10)+"        output:\n"+indented(block(t, `reply: "${stages.redact.skipped ? (stages.answer.output || {}).reply : stages.redact.output}"`), 10))
	w.sync(dir)
	channel := func(chat, text string, unaddressed bool) {
		m := heardIn(chat, "1", "#general", text)
		if unaddressed {
			m["unaddressed"] = true
		}
		w.sendTo(file, key(chat, "1"), "message", m)
	}
	channel("5", "nice weather", true)
	channel("6", "the build holds a secret", true)
	channel("7", "a secret, named", false)
	w.sendTo(file, key("1", "1"), "message", said("1", "1", "my secret"))
	w.until("three replies", func() bool { return len(sayings(t, w)) >= 3 })
	quiet()
	said := sayings(t, w)
	if len(said) != 3 || said["the build holds a …"] == nil || said["a …, named"] == nil || said["my secret"] == nil {
		t.Errorf("the bot said %v", said)
	}
	if got := failures(w); len(got) != 0 {
		t.Errorf("runs failed: %v", got)
	}
}
