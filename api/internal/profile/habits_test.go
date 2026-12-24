package profile

import "testing"

func TestRatios(t *testing.T) {
	for _, c := range []struct {
		name  string
		stats Stats
		late  bool
		raise bool
	}{
		{"nothing", Stats{}, false, false},
		{"too few wins", Stats{Wins: 2, LateWins: 2}, false, false},
		{"exactly two thirds of wins", Stats{Wins: 3, LateWins: 2}, true, false},
		{"under two thirds of wins", Stats{Wins: 5, LateWins: 3}, false, false},
		{"too few bids", Stats{Bids: 9, MinimumBids: 9}, false, false},
		{"enough bids", Stats{Bids: 10, MinimumBids: 7}, false, true},
		{"under two thirds of bids", Stats{Bids: 10, MinimumBids: 6}, false, false},
	} {
		h := HabitsFrom(c.stats)
		if (h.LateWins != nil) != c.late || (h.MinimumRaises != nil) != c.raise {
			t.Errorf("%s: %+v", c.name, h)
		}
	}
	if h := HabitsFrom(Stats{Wins: 4, LateWins: 3}); *h.LateWins != (Ratio{3, 4}) {
		t.Errorf("got %+v", h.LateWins)
	}
}

func TestQuickReplies(t *testing.T) {
	for _, c := range []struct {
		replies int32
		median  float64
		want    int32 // 0 = no se muestra
	}{
		{4, 10, 0},
		{5, 39.6, 40},
		{5, 60, 60},
		{5, 60.1, 0},
		{5, 0.2, 1},
	} {
		got := HabitsFrom(Stats{Replies: c.replies, MedianReplySeconds: c.median}).QuickReplySeconds
		if (got == nil) != (c.want == 0) || (got != nil && *got != c.want) {
			t.Errorf("%+v: got %v", c, got)
		}
	}
}
