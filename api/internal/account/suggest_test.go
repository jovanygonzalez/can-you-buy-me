package account

import (
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"
)

var plainWord = regexp.MustCompile(`^[a-z]+$`)

func TestSuggestionWords(t *testing.T) {
	words := slices.Concat(masculineNouns, feminineNouns)
	nouns := len(words)
	if unique := len(slices.Compact(slices.Sorted(slices.Values(words)))); unique != nouns {
		t.Errorf("%d nouns, %d unique", nouns, unique)
	}
	for _, a := range adjectives {
		words = append(words, a.masculine, a.feminine)
	}
	for _, w := range words {
		if !plainWord.MatchString(w) {
			t.Errorf("%q must be lowercase ASCII letters", w)
		}
	}
}

// parse comprueba que las partes salgan de las listas y concuerden en género.
func parse(t *testing.T, alias string) []string {
	t.Helper()
	if cleaned, err := CleanAlias(alias); err != nil || cleaned != alias {
		t.Errorf("%q is not a valid alias: %v", alias, err)
	}
	parts := strings.Split(alias, "_")
	feminine := slices.Contains(feminineNouns, parts[0])
	if !feminine && !slices.Contains(masculineNouns, parts[0]) {
		t.Errorf("%q: unknown noun", alias)
	}
	for _, part := range parts[1:] {
		if n, err := strconv.Atoi(part); err == nil {
			if n < 1 || n > maxSuggestionNumber {
				t.Errorf("%q: number out of range", alias)
			}
		} else if !slices.ContainsFunc(adjectives, func(a adjective) bool { return a.agreeing(feminine) == part }) {
			t.Errorf("%q: adjective does not agree", alias)
		}
	}
	return parts
}

func TestSuggestions(t *testing.T) {
	for name, tc := range map[string]struct {
		got   []string
		parts int
	}{
		"short": {Suggestions(500), 2},
		"spare": {SpareSuggestions(500), 3},
	} {
		if unique := len(slices.Compact(slices.Sorted(slices.Values(tc.got)))); unique != 500 {
			t.Errorf("%s: %d unique of 500", name, unique)
		}
		for _, alias := range tc.got {
			if got := len(parse(t, alias)); got != tc.parts {
				t.Errorf("%s: %q has %d parts", name, alias, got)
			}
		}
	}
}
