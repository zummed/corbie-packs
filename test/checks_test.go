package test

import (
	"context"
	"io/fs"
	"path/filepath"
	"strings"
	"testing"
	"unicode/utf8"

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

// A line of a pack's JavaScript or YAML is at most 100 characters.
func TestLinesAreShort(t *testing.T) {
	err := filepath.WalkDir(fixture.Root(), func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() && strings.HasPrefix(d.Name(), ".") {
			return filepath.SkipDir
		}
		if ext := filepath.Ext(path); d.IsDir() || ext != ".js" && ext != ".yaml" {
			return nil
		}
		for i, line := range strings.Split(readFile(t, "", path), "\n") {
			if n := utf8.RuneCountInString(line); n > 100 {
				t.Errorf("%s:%d is %d characters", path, i+1, n)
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
