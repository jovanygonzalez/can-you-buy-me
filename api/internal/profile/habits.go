// Package profile decide qué se puede afirmar de cómo puja una persona.
package profile

import "math"

// Con menos datos que estos, un hábito sería casualidad.
const (
	minWins    = 3
	minBids    = 10
	minReplies = 5

	// maxQuickReply es lo más que tarda, en segundos, quien contesta rápido.
	maxQuickReply = 60
)

// Stats cuenta cómo pujó alguien en las subastas que ya cerraron.
type Stats struct {
	Bids, MinimumBids  int32
	Wins, LateWins     int32
	Replies            int32
	MedianReplySeconds float64
}

// Ratio es "Count de Total".
type Ratio struct{ Count, Total int32 }

// Habits son las pistas para competir contra alguien; nil = no se puede afirmar.
type Habits struct {
	LateWins          *Ratio
	MinimumRaises     *Ratio
	QuickReplySeconds *int32
}

// HabitsFrom deja solo los hábitos con datos suficientes y que se cumplen.
func HabitsFrom(s Stats) Habits {
	h := Habits{
		LateWins:      usual(s.LateWins, s.Wins, minWins),
		MinimumRaises: usual(s.MinimumBids, s.Bids, minBids),
	}
	if s.Replies >= minReplies && s.MedianReplySeconds <= maxQuickReply {
		// Nadie contesta en 0 segundos.
		seconds := max(1, int32(math.Round(s.MedianReplySeconds)))
		h.QuickReplySeconds = &seconds
	}
	return h
}

// usual exige que pase al menos dos de cada tres veces.
func usual(count, total, minTotal int32) *Ratio {
	if total < minTotal || count*3 < total*2 {
		return nil
	}
	return &Ratio{Count: count, Total: total}
}
