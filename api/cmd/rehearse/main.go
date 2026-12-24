// Command rehearse sirve para ensayar una subasta con tu propia cuenta: la
// reabre y pone un rival que te supera unas veces y luego se retira, para que
// pierdas, recuperes la delantera y ganes.
//
// Borra la compra anterior de esa subasta, pero ningún usuario ni puja. Solo
// funciona con una base local. Ver api/docs/SETUP.md.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"os"
	"os/signal"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/joho/godotenv"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/metadata"

	"github.com/can-you-buy-me/internal/database"
	"github.com/can-you-buy-me/internal/security"
	pb "github.com/can-you-buy-me/pkg/gen/auction/v1"
)

var (
	auctionID = flag.Int("auction", 7, "subasta que se reabre")
	rivalID   = flag.Int("rival", 52, "usuario que hace de rival")
	rounds    = flag.Int("rounds", 2, "veces que el rival te supera antes de retirarse")
	delay     = flag.Duration("delay", 6*time.Second, "cuánto tarda el rival en responder")
	open      = flag.Duration("open", 3*time.Minute, "tiempo que queda abierta; cada puja del final lo regresa a 2 minutos")
)

func main() {
	log.SetFlags(log.Ltime)
	flag.Parse()
	_ = godotenv.Load()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	if err := run(ctx); err != nil && !errors.Is(ctx.Err(), context.Canceled) {
		log.Fatal(err)
	}
}

func run(ctx context.Context) error {
	host := env("DB_HOST", "localhost")
	if os.Getenv("ENVIRONMENT") == "production" || !slices.Contains([]string{"localhost", "127.0.0.1", "::1"}, host) {
		return errors.New("rehearse only works with a local database, outside production")
	}
	if *open < time.Second || *rounds < 0 {
		return errors.New("-open must be at least 1s and -rounds cannot be negative")
	}
	db, err := database.New()
	if err != nil {
		return err
	}
	defer db.Close()

	conn, err := grpc.NewClient("localhost:"+env("GRPC_PORT", "50051"), grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		return err
	}
	defer conn.Close()
	client := pb.NewAuctionServiceClient(conn)
	get := func() (*pb.Auction, error) {
		ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
		defer cancel()
		return client.GetAuction(ctx, &pb.GetAuctionRequest{AuctionId: int32(*auctionID)})
	}

	// El servidor debe estar encendido y usar esta misma base, antes de tocarla.
	served, err := get()
	if err != nil {
		return fmt.Errorf("read auction %d from the server (is it running?): %w", *auctionID, err)
	}
	var version int64
	if err := db.QueryRow(ctx, `SELECT version FROM auctions WHERE id = $1`, *auctionID).Scan(&version); err != nil {
		return fmt.Errorf("auction %d: %w", *auctionID, err)
	}
	if served.Version != version && served.Status != "active" {
		return errors.New("the server uses another database")
	}

	var email string
	if err := db.QueryRow(ctx, `SELECT email FROM users WHERE id = $1`, *rivalID).Scan(&email); err != nil {
		return fmt.Errorf("rival %d: %w", *rivalID, err)
	}
	jwt, err := security.NewJWTManager()
	if err != nil {
		return err
	}
	token, err := jwt.GenerateToken(int32(*rivalID), email)
	if err != nil {
		return err
	}
	rival := metadata.AppendToOutgoingContext(ctx, "authorization", "Bearer "+token)

	if err := reopen(ctx, db); err != nil {
		return fmt.Errorf("reopen: %w", err)
	}
	log.Printf("Subasta %d abierta %v. Recarga la página y puja; el rival es el postor %d", *auctionID, *open, *rivalID)

	left := *rounds
	for {
		a, err := get()
		if err != nil {
			return err
		}
		if a.Status == "closed" {
			return report(ctx, db, a)
		}
		if left > 0 && a.HighestBidderId != 0 && a.HighestBidderId != int32(*rivalID) {
			log.Printf("El postor %d va ganando con %.2f; el rival responde en %v", a.HighestBidderId, a.CurrentHighestBid, *delay)
			if !sleep(ctx, *delay) {
				return ctx.Err()
			}
			// Con el precio de ahora: pudiste pujar otra vez mientras tanto.
			if a, err = get(); err != nil {
				return err
			}
			res, err := client.PlaceBid(rival, &pb.PlaceBidRequest{AuctionId: a.Id, BidAmount: a.CurrentHighestBid + a.MinRaise})
			if err != nil {
				return fmt.Errorf("rival bid: %w", err)
			}
			if res.Success {
				left--
				log.Printf("El rival pujó %.2f. Le quedan %d", res.CurrentHighestBid, left)
				if left == 0 {
					log.Print("El rival se retira: tu próxima puja gana si nadie más responde en 2 minutos")
				}
			}
			continue
		}
		if !sleep(ctx, 500*time.Millisecond) {
			return ctx.Err()
		}
	}
}

// reopen deja la subasta como si no hubiera cerrado, con las pujas que ya tenía.
func reopen(ctx context.Context, db *database.DB) error {
	return pgx.BeginFunc(ctx, db.Pool, func(tx pgx.Tx) error {
		// Primero la subasta, igual que el motor, para no cruzarse con un cierre.
		if _, err := tx.Exec(ctx, `
			UPDATE auctions
			SET status = 'active', started_at = COALESCE(started_at, now()), ended_at = NULL,
				closes_at = clock_timestamp() + $2::bigint * interval '1 millisecond',
				winner_id = NULL, final_price = NULL, version = version + 1, updated_at = now()
			WHERE id = $1`, *auctionID, open.Milliseconds()); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `DELETE FROM purchases WHERE auction_id = $1`, *auctionID); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `INSERT INTO audit_log (event_type, auction_id) VALUES ('auction_reopened_for_rehearsal', $1)`, *auctionID)
		return err
	})
}

func report(ctx context.Context, db *database.DB, a *pb.Auction) error {
	if a.WinnerId == 0 {
		log.Print("Cerró sin pujas")
		return nil
	}
	log.Printf("Cerró. Ganó el postor %d con %.2f %s", a.WinnerId, a.CurrentHighestBid, a.Currency)
	var payment string
	err := db.QueryRow(ctx, `SELECT payment_status FROM purchases WHERE auction_id = $1 AND user_id = $2`, a.Id, a.WinnerId).Scan(&payment)
	if errors.Is(err, pgx.ErrNoRows) {
		return errors.New("no purchase was created: restart the server, it runs an older version")
	}
	if err != nil {
		return err
	}
	log.Printf("Compra creada, pago: %s. Está en /account/compras", payment)
	return nil
}

// sleep espera d, o devuelve false si se interrumpe.
func sleep(ctx context.Context, d time.Duration) bool {
	select {
	case <-ctx.Done():
		return false
	case <-time.After(d):
		return true
	}
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
