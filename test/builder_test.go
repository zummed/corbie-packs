package test

import (
	"context"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/zummed/corbie/client"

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

// builderWorld is a project that holds the pack builder, and a tree /house
// the same client submitted from a directory, which it gives.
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
	dir := filepath.Join(t.TempDir(), "project")
	if err := fixture.Add(dir, fixture.Builder); err != nil {
		t.Fatal(err)
	}
	w.sync(dir)
	return w, house
}

// version gives the version of the tree /house.
func (w *world) version() string {
	w.t.Helper()
	tree, err := w.Export(context.Background(), "/house", 0, interval)
	if err != nil {
		w.t.Fatal(err)
	}
	return tree.Version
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
	if listed.Status != "done" || version != w.version() || !slices.Equal(paths, []string{"hall.js", "hall.yaml", "logo.bin", "notes.md"}) {
		t.Fatalf("the list ended %s with %v: %s", listed.Status, listed.Output, listed.Error)
	}
	read := w.ended("builder/read.yaml", map[string]any{"at": "/house", "path": "hall.yaml"})
	if got, _ := read.Output.(map[string]any); read.Status != "done" || !strings.HasPrefix(got["text"].(string), "# The hall's light.\nflow: hall\n") || got["version"] != version {
		t.Fatalf("the read ended %s with %v: %s", read.Status, read.Output, read.Error)
	}
	if run := w.ended("builder/read.yaml", map[string]any{"at": "/house", "path": "absent.yaml"}); run.Status != "failed" || !strings.Contains(run.Error, "the tree /house holds no file absent.yaml") {
		t.Errorf("the read of a file the tree lacks ended %s: %s", run.Status, run.Error)
	}

	changed := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": version,
		"write":  map[string]any{"hall.js": `return "the hall is lit"`, "stairs.yaml": "flow: stairs\nstages:\n  say: { job: { script: ./hall.js } }\n"},
		"remove": []any{"notes.md"}})
	got, _ := changed.Output.(map[string]any)
	if changed.Status != "done" || got["submitted"] != true || len(got["problems"].([]any)) != 0 {
		t.Fatalf("the change ended %s with %v: %s", changed.Status, changed.Output, changed.Error)
	}
	// The tree is recorded when the run ends, and the run gives its version.
	if now := w.version(); now == version || got["version"] != now {
		t.Fatalf("the tree is at %s after the change, which gave %v", now, got["version"])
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
	tree, err := w.Export(context.Background(), "/house", 0, interval)
	if err != nil || len(tree.Files) != 4 || tree.Files["notes.md"] != nil || string(tree.Files["logo.bin"]) != "\xff\xfe\x00" ||
		!strings.HasPrefix(string(tree.Files["hall.yaml"]), "# The hall's light.\n") {
		t.Fatalf("the tree now holds %v: %v", slices.Sorted(mapKeys(tree.Files)), err)
	}

	// A change made from the version before is refused, and so is one that
	// removes a file the tree does not hold.
	if run := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": version, "write": map[string]any{"hall.js": "return 1"}}); run.Status != "failed" || !strings.Contains(run.Error, "read the files again") {
		t.Errorf("a change from the version before ended %s: %s", run.Status, run.Error)
	}
	if run := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": tree.Version, "remove": []any{"notes.md"}}); run.Status != "failed" || !strings.Contains(run.Error, "notes.md") {
		t.Errorf("a change that removes an absent file ended %s: %s", run.Status, run.Error)
	}
	// A tree with a file that is no machine is not submitted: the change
	// gives what is wrong, and the tree is as it was.
	broken := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": tree.Version, "write": map[string]any{"hall.yaml": "flow: hall\nstages: 3\n", "hall.js": "return 2"}})
	if got, _ := broken.Output.(map[string]any); broken.Status != "done" || got["submitted"] != false || len(got["problems"].([]any)) != 1 || got["problems"].([]any)[0].(map[string]any)["path"] != "hall.yaml" || got["version"] != tree.Version {
		t.Fatalf("a change to no machine ended %s with %v: %s", broken.Status, broken.Output, broken.Error)
	}
	quiet()
	id, _ := w.Start(context.Background(), client.Start{At: "/house/hall"})
	if run, err := w.Wait(context.Background(), id, interval); err != nil || run.Output != "the hall is lit" || w.version() != tree.Version {
		t.Errorf("after a change to no machine the hall ended %+v: %v", run, err)
	}
}

// An edit puts text in the place of text a file holds exactly once: the
// rest of the file stays, and edits are made in order, on a new file too.
// One whose text is not in the file, is there twice, or names no file is a
// problem, and nothing is submitted.
func TestBuilderEditsAFile(t *testing.T) {
	w, _ := builderWorld(t)
	version := w.version()
	edit := func(path, find, replace string) map[string]any {
		return map[string]any{"file": path, "find": find, "replace": replace}
	}
	before, _ := w.Export(context.Background(), "/house", 0, interval)
	changed := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": version,
		"write": map[string]any{"stairs.js": `return "the stairs are dark"`},
		"edit":  []any{edit("hall.yaml", "# The hall's light.", "# The light of the hall."), edit("hall.yaml", "light of", "lamp of"), edit("stairs.js", "dark", "lit")}})
	if got, _ := changed.Output.(map[string]any); changed.Status != "done" || got["submitted"] != true {
		t.Fatalf("the edits ended %s with %v: %s", changed.Status, changed.Output, changed.Error)
	}
	after, _ := w.Export(context.Background(), "/house", 0, interval)
	if was, now := string(before.Files["hall.yaml"]), string(after.Files["hall.yaml"]); now != strings.Replace(was, "# The hall's light.", "# The lamp of the hall.", 1) || now == was {
		t.Errorf("the edited hall.yaml is %q", now)
	}
	if string(after.Files["stairs.js"]) != `return "the stairs are lit"` || string(after.Files["hall.js"]) != string(before.Files["hall.js"]) {
		t.Errorf("the tree holds stairs.js as %q", after.Files["stairs.js"])
	}
	for what, c := range map[string]struct {
		edit map[string]any
		want string
	}{
		"text that is not there": {edit("hall.yaml", "no such text", "x"), "is not in the file"},
		"empty text":             {edit("hall.yaml", "", "x"), "is not in the file"},
		"text that is twice":     {edit("hall.yaml", "hall", "x"), "more than once"},
		"a file that is absent":  {edit("attic.yaml", "a", "b"), "holds no file at this path"},
	} {
		run := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": after.Version, "edit": []any{c.edit}, "remove": []any{"hall.js"}})
		got, _ := run.Output.(map[string]any)
		problems, _ := got["problems"].([]any)
		if run.Status != "done" || got["submitted"] != false || len(problems) != 1 || !strings.Contains(problems[0].(map[string]any)["text"].(string), c.want) || problems[0].(map[string]any)["path"] != c.edit["file"] {
			t.Errorf("an edit of %s ended %s with %v: %s", what, run.Status, run.Output, run.Error)
		}
	}
	if now := w.version(); now != after.Version {
		t.Errorf("the refused edits left the tree at %s", now)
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
// from is refused while the directory differs from the tree in a file the
// tree holds. With the tree's files written there, it is taken.
func TestDirectorySubmitsAfterTheBuilderOnceExported(t *testing.T) {
	w, house := builderWorld(t)
	listed := w.ended("builder/list.yaml", map[string]any{"at": "/house"})
	version := listed.Output.(map[string]any)["version"]
	changed := w.ended("builder/change.yaml", map[string]any{"at": "/house", "from": version, "write": map[string]any{"hall.js": `return "the hall is lit"`}})
	if changed.Status != "done" {
		t.Fatalf("the change ended %s: %s", changed.Status, changed.Error)
	}
	if r := w.syncAt(w.Client, house, "/house"); r.Taken || !strings.Contains(r.Refused, "differs in 1") || !strings.Contains(r.Refused, "corbie run diff /house "+house) {
		t.Fatalf("the directory's submit gave %+v", r)
	}
	tree, err := w.Export(context.Background(), "/house", 0, interval)
	if err != nil {
		t.Fatal(err)
	}
	put(t, house, map[string]string{"hall.js": string(tree.Files["hall.js"])})
	if r := w.syncAt(w.Client, house, "/house"); !r.Taken {
		t.Fatalf("after the export the directory's submit was refused: %s", r.Refused)
	}
}

// The builder lists the runs at a prefix, and gives one of them with its
// record.
func TestBuilderReadsRuns(t *testing.T) {
	w, _ := builderWorld(t)
	id, err := w.Start(context.Background(), client.Start{At: "/house/hall"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := w.Wait(context.Background(), id, interval); err != nil {
		t.Fatal(err)
	}
	listed := w.ended("builder/runs.yaml", map[string]any{"at": "/house"})
	out, _ := listed.Output.(map[string]any)
	runs, _ := out["runs"].([]any)
	if listed.Status != "done" || len(runs) != 1 || runs[0].(map[string]any)["id"] != id {
		t.Fatalf("the list of runs ended %s with %v: %s", listed.Status, listed.Output, listed.Error)
	}
	shown := w.ended("builder/run.yaml", map[string]any{"at": "/house", "run": id, "record": true})
	run, _ := shown.Output.(map[string]any)
	record, _ := run["record"].([]any)
	if shown.Status != "done" || run["status"] != "done" || run["output"] != "the hall is dark" || len(record) == 0 {
		t.Fatalf("the run was shown as %v, ended %s: %s", shown.Output, shown.Status, shown.Error)
	}
	plain := w.ended("builder/run.yaml", map[string]any{"at": "/house", "run": id})
	if run, _ := plain.Output.(map[string]any); plain.Status != "done" || run["record"] != nil || run["id"] != id {
		t.Fatalf("the run with no record was shown as %v, ended %s: %s", plain.Output, plain.Status, plain.Error)
	}
	// A run outside the prefix the job is allowed is refused.
	other := w.ended("builder/runs.yaml", map[string]any{"at": "/project"})
	if run := w.ended("builder/run.yaml", map[string]any{"at": "/house", "run": other.ID}); run.Status != "failed" {
		t.Errorf("a run outside the prefix was shown: %v", run.Output)
	}
}
