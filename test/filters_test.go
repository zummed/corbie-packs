package test

// The pack's filters for a message that does not name the bot: one matches words,
// and one asks a small model. Each gives { reply: { answer } }.

import (
	"fmt"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	llmstandin "github.com/zummed/corbie/plugin/llm/standin"
)

// An agent that includes the model filter asks its model, shown the thread and
// the message and what the bot is for, and gives its answer as reply.
func TestModelFilterAsksAModel(t *testing.T) {
	w := newWorld(t)
	w.secret("TEST_KEY", "sk-test")
	dir := filepath.Join(t.TempDir(), "project")
	if err := exampleProject(dir, nil); err != nil {
		t.Fatal(err)
	}
	model := &llmstandin.Server{Answer: func(llmstandin.Call) llmstandin.Reply { return llmstandin.Reply{Text: `{"answer": true}`} }}
	web := httptest.NewServer(model)
	t.Cleanup(web.Close)
	write(t, dir, map[string]string{"filters/interested.yaml": `
		agent: interested
		include: .packs/bot/filters/model.yaml
		model: { name: test-model, service: anthropic, address: ` + web.URL + `, secret: TEST_KEY }
		system:
		  - { include: .packs/bot/filters/model.yaml#system }
		  - The bot answers questions about the build.
	`})
	w.sync(dir)
	id := w.start("filters/interested.yaml", map[string]any{"text": "please look", "name": "alice", "thread": "you: earlier words"})
	w.until("the answer", func() bool { return w.show(id).HasEnded() })
	if run := w.show(id); run.Status != "done" || fmt.Sprint(run.Output.(map[string]any)["reply"]) != "map[answer:true]" {
		t.Fatalf("the filter ended %s with %v: %s", run.Status, run.Output, run.Error)
	}
	shown := fmt.Sprint(model.Calls[0].Messages)
	for _, want := range []string{"you: earlier words", "from alice", "please look"} {
		if !strings.Contains(shown, want) {
			t.Errorf("%q is not in %s", want, shown)
		}
	}
	if system := model.Calls[0].System; !strings.Contains(system, "meant for the") || !strings.Contains(system, "about the build") {
		t.Errorf("the system text is %q", system)
	}
}
