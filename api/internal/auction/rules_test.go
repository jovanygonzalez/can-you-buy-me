package auction

import (
	"math"
	"testing"
	"time"
)

func TestCentsFrom(t *testing.T) {
	valid := map[float64]Cents{4300: 430000, 0.01: 1, 19.99: 1999, 1.1: 110, 9999999999.99: maxCents}
	for in, want := range valid {
		if got, err := CentsFrom(in); err != nil || got != want {
			t.Errorf("CentsFrom(%v) = %d, %v; want %d", in, got, err, want)
		}
	}
	for _, in := range []float64{0, -1, 0.001, 10.005, 1e10, 1e300, math.NaN(), math.Inf(1), math.Inf(-1)} {
		if got, err := CentsFrom(in); err == nil {
			t.Errorf("CentsFrom(%v) = %d; want error", in, got)
		}
	}
}

func TestMinNextBid(t *testing.T) {
	st := State{BasePrice: 300000, MinRaise: 10000}
	if got := st.MinNextBid(); got != 300000 {
		t.Errorf("first bid minimum = %d; want base price", got)
	}
	st.HighestBid = 420000
	if got := st.MinNextBid(); got != 430000 {
		t.Errorf("next bid minimum = %d; want 430000", got)
	}
}

func TestClosingAfterBid(t *testing.T) {
	now := time.Date(2026, 12, 23, 21, 0, 0, 0, time.UTC)
	cases := []struct{ left, want time.Duration }{
		{time.Hour, time.Hour},
		{FinalWindow + time.Millisecond, FinalWindow + time.Millisecond},
		{FinalWindow, FinalWindow},
		{40 * time.Second, FinalWindow},
		{time.Millisecond, FinalWindow},
	}
	for _, c := range cases {
		st := State{Now: now, ClosesAt: now.Add(c.left)}
		if got := st.closingAfterBid().Sub(now); got != c.want {
			t.Errorf("bid with %v left: closes in %v; want %v", c.left, got, c.want)
		}
	}
}

func TestIsOpen(t *testing.T) {
	now := time.Now()
	cases := []struct {
		name   string
		status string
		closes time.Time
		want   bool
	}{
		{"active", statusActive, now.Add(time.Nanosecond), true},
		{"exact closing time", statusActive, now, false},
		{"never opened", statusActive, time.Time{}, false},
		{"draft", statusDraft, now.Add(time.Hour), false},
		{"closed", statusClosed, now.Add(time.Hour), false},
	}
	for _, c := range cases {
		if got := (State{Status: c.status, ClosesAt: c.closes, Now: now}).IsOpen(); got != c.want {
			t.Errorf("%s: IsOpen = %v; want %v", c.name, got, c.want)
		}
	}
}
