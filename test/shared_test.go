package test

import "testing"

// The shared libraries rich.js, thread.js and types.js give what
// test/checks/shared.js expects, each run alone in a project.
func TestSharedChecks(t *testing.T) {
	w := newWorld(t)
	dir := copyStarter(t)
	removeListener(t, dir)
	write(t, dir, map[string]string{
		"checks/shared.yaml": readFile(t, ".", "checks/shared.yaml"),
		"checks/shared.js":   readFile(t, ".", "checks/shared.js"),
	})
	w.sync(dir)
	id := w.start("checks/shared.yaml", nil)
	w.until("the checks ended", func() bool { return w.show(id).HasEnded() })
	if run := w.show(id); run.Status != "done" {
		t.Fatalf("the checks failed: %s", run.Error)
	}
}
