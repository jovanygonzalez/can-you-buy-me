package auction

import (
	"context"
	"testing"
	"time"
)

// win hace que user gane una subasta nueva de $3,000 y la cierra.
func (f *fixture) win(user int32) int32 {
	f.Helper()
	id := f.live(time.Minute)
	f.bid(id, user, testBase)
	f.close(id)
	return id
}

func (f *fixture) close(id int32) {
	f.Helper()
	if _, err := f.service.Close(context.Background(), id); err != nil {
		f.Fatal(err)
	}
}

func (f *fixture) events(id int32) string {
	f.Helper()
	return scan[string](f, `SELECT COALESCE(string_agg(event_type, ',' ORDER BY id), '') FROM audit_log WHERE auction_id = $1`, id)
}

func TestWinningCreatesPurchase(t *testing.T) {
	f := setup(t)
	ctx := context.Background()
	closer := NewCloser(f.service)
	if err := closer.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	sold, unsold := f.live(time.Hour), f.live(-time.Second)
	f.bid(sold, 8, testBase)
	f.bid(sold, 7, testBase+testRaise) // el 8 fue superado
	f.exec(`UPDATE auctions SET closes_at = clock_timestamp() WHERE id = $1`, sold)
	for range 2 { // repetir no crea otra
		if err := closer.Tick(ctx); err != nil {
			t.Fatal(err)
		}
	}

	if n := scan[int](f, `SELECT count(*) FROM purchases`); n != 1 {
		t.Fatalf("%d purchases; want 1 (none for unsold %d)", n, unsold)
	}
	if !scan[bool](f, `
		SELECT p.user_id = 7 AND p.amount = 3100 AND p.currency = a.currency AND p.won_at = a.closes_at
			AND p.payment_status = 'pending' AND p.paid_at IS NULL AND p.address IS NULL
		FROM purchases p JOIN auctions a ON a.id = p.auction_id WHERE a.id = $1`, sold) {
		t.Error("purchase does not match the auction, or was paid without simulating")
	}
	if got := f.events(sold); got != "auction_closed,purchase_created" {
		t.Errorf("audit log: %s", got)
	}
}

func TestSimulatedPayment(t *testing.T) {
	f := setup(t)
	f.service.SimulatePayments = true
	id := f.win(7)
	if !scan[bool](f, `SELECT payment_status = 'paid' AND paid_at IS NOT NULL FROM purchases WHERE auction_id = $1`, id) {
		t.Error("purchase should be paid")
	}
	if got := f.events(id); got != "auction_closed_by_admin,purchase_created,payment_simulated" {
		t.Errorf("audit log: %s", got)
	}
	if n := scan[int](f, `SELECT count(*) FROM payments`); n != 0 {
		t.Errorf("%d real charges recorded", n)
	}
}

func TestPurchaseCopiesAddressOfItsCountry(t *testing.T) {
	f := setup(t)
	f.exec(`INSERT INTO addresses (user_id, country_code, recipient, phone, street, neighborhood, postal_code, city, state)
		VALUES (7, 'MX', 'Ana', '5512345678', 'Durango 100', 'Roma', '06700', 'CDMX', 'CDMX'),
		       (8, 'BR', 'Bia', '11912345678', 'Rua A 1', 'Centro', '01001000', 'São Paulo', 'SP')`)
	copied, other := f.win(7), f.win(8)
	f.exec(`UPDATE addresses SET street = 'Otra 200' WHERE user_id = 7`)

	if s := scan[string](f, `SELECT address->>'street' FROM purchases WHERE auction_id = $1`, copied); s != "Durango 100" {
		t.Errorf("street = %q; the purchase must keep its own copy", s)
	}
	if !scan[bool](f, `SELECT address IS NULL FROM purchases WHERE auction_id = $1`, other) {
		t.Error("an address in Brazil does not serve an auction in Mexico")
	}
}

// Alguien reabrió con SQL sin borrar la compra: debe cerrar igual y avisar.
func TestExistingPurchaseDoesNotBlockClosing(t *testing.T) {
	f := setup(t)
	id := f.win(7)
	f.exec(`UPDATE auctions SET status = 'active', closes_at = now() + interval '1 hour', winner_id = NULL WHERE id = $1`, id)
	f.bid(id, 8, testBase+testRaise)
	f.close(id)
	if !scan[bool](f, `SELECT a.status = 'closed' AND a.winner_id = 8 AND p.user_id = 7 FROM auctions a JOIN purchases p ON p.auction_id = a.id WHERE a.id = $1`, id) {
		t.Error("should close with the new winner and keep the old purchase")
	}
	if n := scan[int](f, `SELECT count(*) FROM audit_log WHERE event_type = 'purchase_conflict'`); n != 1 {
		t.Errorf("%d conflicts audited; want 1", n)
	}
}
