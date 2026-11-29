package test

import (
	"context"
	"path/filepath"
	"strings"
	"testing"

	"github.com/zummed/corbie-packs/fixture"
	"github.com/zummed/corbie/client"
)

// Each test file of test/checks passes, run at the top of a project that
// holds every pack, as corbie test runs it there.
func TestChecks(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "project")
	if err := fixture.Init(dir, bot, fixture.Services()); err != nil {
		t.Fatal(err)
	}
	files, err := filepath.Glob("checks/*")
	if err != nil {
		t.Fatal(err)
	}
	for _, file := range files {
		writeRaw(t, dir, filepath.Base(file), readFile(t, ".", file))
	}
	tests, err := filepath.Glob(filepath.Join(dir, "*.test.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	if len(tests) == 0 {
		t.Fatal("there are no test files")
	}
	for _, file := range tests {
		t.Run(strings.TrimSuffix(filepath.Base(file), ".test.yaml"), func(t *testing.T) {
			f, err := client.ReadTests(file)
			if err != nil {
				t.Fatal(err)
			}
			for _, c := range f.Cases {
				r := f.Run(context.Background(), c, func(role string, err error) { t.Log(role, err) })
				if r.Outcome != client.CaseOK {
					t.Errorf("%s: %s", c.Name, strings.Join(r.Why, "\n"))
				}
			}
		})
	}
}
