package auction

import (
	"context"
	"sync"
	"sync/atomic"
)

// gate forma en fila las pujas de una subasta. Así cada subasta ocupa como
// máximo una conexión a Postgres: una pieza muy peleada no agota el pool ni
// frena a los demás países.
type gate struct {
	turn chan struct{}
	// seen es el último estado conocido. SOLO sirve para rechazar montos ya
	// superados sin tocar la base; aceptar siempre lo decide Postgres.
	seen atomic.Pointer[State]
}

func (g *gate) enter(ctx context.Context) error {
	select {
	case g.turn <- struct{}{}:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (g *gate) leave() { <-g.turn }

// tooLow devuelve el estado conocido si basta para rechazar la puja.
func (g *gate) tooLow(userID int32, amount Cents) (State, bool) {
	seen := g.seen.Load()
	if seen == nil || amount >= seen.MinNextBid() || seen.isRetryOf(userID, amount) {
		return State{}, false
	}
	return *seen, true
}

type gates struct {
	mu sync.Mutex
	m  map[int32]*gate
}

func (gs *gates) get(auctionID int32) *gate {
	gs.mu.Lock()
	defer gs.mu.Unlock()
	g, ok := gs.m[auctionID]
	if !ok {
		g = &gate{turn: make(chan struct{}, 1)}
		gs.m[auctionID] = g
	}
	return g
}

// drop olvida una subasta que ya no recibe pujas.
func (gs *gates) drop(auctionID int32) {
	gs.mu.Lock()
	defer gs.mu.Unlock()
	delete(gs.m, auctionID)
}
