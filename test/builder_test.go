package test

import (
	"context"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/zummed/corbie/client"
	"github.com/zummed/corbie/client/gateway"

	"github.com/zummed/corbie-packs/fixture"
)

// put writes the files of a directory as they are, each by its path from it.
func put(t *testing.T, dir string, files map[string]string) {
	t.Helper()
	for name, text := range files {
		at := filepath.Join(dir, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(at), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

// ended starts a run of a machine of the project, and gives it once it has
// ended.
func (w *world) ended(path string, input any) *client.Run {
	w.t.Helper()
	run, err := w.Wait(context.Background(), w.start(path, input), interval)
	if err != nil {
		w.t.Fatal(err)
	}
	return run
}

// builderWorld is a project that holds the pack builder, a gateway that
// acts as the project's client, and a tree /house submitted from a
// directory, which it gives.
func builderWorld(t *testing.T) (*world, string) {
	t.Helper()
	w := newWorld(t)
	house := filepath.Join(t.TempDir(), "house")
	put(t, house, map[string]string{
		"hall.yaml": "# The hall's light.\nflow: hall\nstages:\n  say: { job: { script: ./hall.js } }\noutput: ${stages.say.output}\n",
		"hall.js":   `return "the hall is dark"`,
		"notes.md":  "The hall has one light.\n",
		"logo.bin":  "\xff\xfe\x00",
	})
	if r := w.syncAt(w.Client, house, "/house"); !r.Taken {
		t.Fatalf("the house was refused: %s", r.Refused)
	}
	server := httptest.NewServer(&gateway.Gateway{Callers: map[string]*client.Client{"the token": w.Client}, Interval: interval})
	t.Cleanup(server.Close)
	dir := filepath.Join(t.TempDir(), "project")
	if err := fixture.Add(dir, fixture.Builder); err != nil {
		t.Fatal(err)
	}
	w.value("GATEWAY", strings.TrimPrefix(server.URL, "http://"))
	w.secret("GATEWAY_TOKEN", "the token")
	w.sync(dir)
	return w, house
}

// The builder's machines list a tree's files, read one, and change the tree:
// a file written, a file added and a file removed, with the tree's other
// files as they were. The changed machine then runs.
func TestBuilderReadsAndChangesATree(t *testing.T) {
	w, _ := builderWorld(t)
	listed := w.ended("builder/list.yaml", map[string]any{"at": "/house"})
	out, _ := listed.Output.(map[string]any)
	version, _ := out["version"].(string)
	var paths []string
	for _, p := range out["paths"].([]any) {
		paths = append(paths, p.(string))
	}
	if listed.Status != "done" || len(version) != 64 || !slices.Equal(paths, []string{"hall.js", "hall.yaml", "logo.bin", "notes.md"}) {
		t.Fatalf("the list ended %s with %v: %s", listed.Status, listed.Output, listed.Error)
	}
	read := w.ended("builder/read.yaml", map[string]any{"at": "/house", "path": "hall.yaml"})
	if got, _ := read.Output.(map[string]any); read.Status != "done" || !strings.HasPrefix(got["text"].(string), "# The hall's light.\nflow: hall\n") || got["version"] != version {
		t.Fatalf("the read ended %s with %v: %s", read.Status, read.Output, read.Error)
	}
	for path, want := range map[string]string{"absent.yaml": "holds no file absent.yaml", "logo.bin": "is not text"} {
		if run := w.ended("builder/read.yaml", map[string]any{"at": "/house", "path": path}); run.Status != "failed" || !strings.Contains(run.Error, want) {
			t.Errorf("the read of %s ended %s: %s", path, run.Status, run.Error)
		}
	}

	changed := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": version,
		"write":  map[string]any{"hall.js": `return "the hall is lit"`, "stairs.yaml": "flow: stairs\nstages:\n  say: { job: { script: ./hall.js } }\n"},
		"remove": []any{"notes.md"}})
	got, _ := changed.Output.(map[string]any)
	if changed.Status != "done" || got["version"] == version || len(got["problems"].(map[string]any)) != 0 {
		t.Fatalf("the change ended %s with %v: %s", changed.Status, changed.Output, changed.Error)
	}
	done := map[string]any{}
	for _, row := range got["done"].([]any) {
		done[row.(map[string]any)["location"].(string)] = row.(map[string]any)["what"]
	}
	if len(done) != 1 || done["/house/hall"] != "changed" {
		// A new file is recorded, and only what changed is given.
		t.Errorf("the change did %v", done)
	}
	for _, at := range []string{"/house/hall", "/house/stairs"} {
		id, err := w.Start(context.Background(), client.Start{At: at})
		if err != nil {
			t.Fatal(err)
		}
		if run, err := w.Wait(context.Background(), id, interval); err != nil || run.Output != "the hall is lit" && at == "/house/hall" || run.Status != "done" {
			t.Errorf("after the change %s ended %+v: %v", at, run, err)
		}
	}
	tree, err := w.Export(context.Background(), "/house", "", 0, interval)
	if err != nil || len(tree.Files) != 4 || tree.Files["notes.md"] != nil || string(tree.Files["logo.bin"]) != "\xff\xfe\x00" ||
		!strings.HasPrefix(string(tree.Files["hall.yaml"]), "# The hall's light.\n") || tree.Version != got["version"] {
		t.Fatalf("the tree now holds %v at %s: %v", slices.Sorted(mapKeys(tree.Files)), tree.Version, err)
	}

	// A change made from the version before is refused, and so is one that
	// removes a file the tree does not hold.
	if run := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": version, "write": map[string]any{"hall.js": "return 1"}}); run.Status != "failed" || !strings.Contains(run.Error, "read the files again") {
		t.Errorf("a change from the version before ended %s: %s", run.Status, run.Error)
	}
	if run := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": tree.Version, "remove": []any{"notes.md"}}); run.Status != "failed" || !strings.Contains(run.Error, "holds no file notes.md to remove") {
		t.Errorf("a change that removes an absent file ended %s: %s", run.Status, run.Error)
	}
	// A file that is no machine is a problem, and its location keeps the
	// machine recorded there.
	broken := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": tree.Version, "write": map[string]any{"hall.yaml": "flow: hall\nstages: 3\n"}})
	if got, _ := broken.Output.(map[string]any); broken.Status != "done" || len(got["problems"].(map[string]any)) != 1 || got["problems"].(map[string]any)["/house/hall"] == nil {
		t.Fatalf("a change to no machine ended %s with %v: %s", broken.Status, broken.Output, broken.Error)
	}
	id, _ := w.Start(context.Background(), client.Start{At: "/house/hall"})
	if run, err := w.Wait(context.Background(), id, interval); err != nil || run.Output != "the hall is lit" {
		t.Errorf("after a change to no machine the hall ended %+v: %v", run, err)
	}
}

// The builder gives the list of the manual's pages, and one page by its name.
func TestBuilderGivesAPageOfTheManual(t *testing.T) {
	w, _ := builderWorld(t)
	listed := w.ended("builder/manual.yaml", map[string]any{})
	if text, _ := listed.Output.(string); listed.Status != "done" || !strings.Contains(text, "\nflow   Flow: a flow runs each stage once") || !strings.Contains(text, "\nhttp   http: this plugin sends HTTP requests.") {
		t.Fatalf("the list ended %s with %v: %s", listed.Status, listed.Output, listed.Error)
	}
	page := w.ended("builder/manual.yaml", map[string]any{"page": "statechart"})
	if text, _ := page.Output.(string); page.Status != "done" || !strings.HasPrefix(text, "Statechart: a statechart is in one state at a time") {
		t.Fatalf("the page ended %s with %v: %s", page.Status, page.Output, page.Error)
	}
	if run := w.ended("builder/manual.yaml", map[string]any{"page": "nothing"}); run.Status != "failed" || !strings.Contains(run.Error, `the manual has no page "nothing"`) {
		t.Errorf("a page that is none ended %s: %s", run.Status, run.Error)
	}
}

// mapKeys gives the keys of a tree's files.
func mapKeys(files map[string][]byte) func(func(string) bool) {
	return func(yield func(string) bool) {
		for name := range files {
			if !yield(name) {
				return
			}
		}
	}
}

// After the builder has changed a tree, a submit from the directory it came
// from is refused until an export has written the tree's files there.
func TestDirectorySubmitsAfterTheBuilderOnceExported(t *testing.T) {
	w, house := builderWorld(t)
	listed := w.ended("builder/list.yaml", map[string]any{"at": "/house"})
	version := listed.Output.(map[string]any)["version"]
	changed := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": version, "write": map[string]any{"hall.js": `return "the hall is lit"`}})
	if changed.Status != "done" {
		t.Fatalf("the change ended %s: %s", changed.Status, changed.Error)
	}
	if r := w.syncAt(w.Client, house, "/house"); r.Taken || !strings.Contains(r.Refused, "corbie run export /house "+house) {
		t.Fatalf("the directory's submit gave %+v", r)
	}
	tree, err := w.Export(context.Background(), "/house", house, 0, interval)
	if err != nil {
		t.Fatal(err)
	}
	put(t, house, map[string]string{"hall.js": string(tree.Files["hall.js"])})
	if r := w.syncAt(w.Client, house, "/house"); !r.Taken {
		t.Fatalf("after the export the directory's submit was refused: %s", r.Refused)
	}
}
