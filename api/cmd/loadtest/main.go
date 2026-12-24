// Command loadtest mide el motor de pujas como lo usaría un navegador: gRPC-Web
// para pujar y NATS por WebSocket para mirar. Crea sus propias subastas y
// usuarios, y al final revisa en la base que todo cuadre.
//
// El servidor debe usar la misma base (DB_NAME=auction_test) y el mismo
// JWT_SECRET. Ver api/docs/SETUP.md.
package main

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
	"github.com/nats-io/nats.go"
	"google.golang.org/protobuf/proto"

	"github.com/can-you-buy-me/internal/messaging"
	"github.com/can-you-buy-me/internal/security"
	pb "github.com/can-you-buy-me/pkg/gen/auction/v1"
)

const (
	bidders   = 500
	basePrice = 1000
	minRaise  = 100
	// Lejos de los ids de piezas reales, que se escriben a mano.
	firstAuctionID = 900000
	// Se mide 1 de cada tantas versiones para no llenar la memoria.
	sampleEvery = 5
)

var (
	scenario = flag.String("scenario", "burst", "burst: todos el mismo monto a la vez; steady: ritmo constante; open: todos abren la página a la vez")
	auctions = flag.Int("auctions", 1, "subastas simultáneas")
	bids     = flag.Int("bids", 1000, "burst: pujas simultáneas por subasta")
	opens    = flag.Int("opens", 2000, "open: personas que piden el historial a la vez")
	history  = flag.Int("history", 500, "open: pujas que ya tiene la subasta")
	rate     = flag.Int("rate", 200, "steady: intentos por segundo por subasta")
	duration = flag.Duration("duration", 60*time.Second, "steady: duración")
	viewers  = flag.Int("viewers", 0, "espectadores por WebSocket, repartidos entre las subastas")
	api      = flag.String("api", "http://127.0.0.1:8070", "servidor gRPC-Web")
	ws       = flag.String("ws", "ws://127.0.0.1:8443", "NATS por WebSocket")
	dbURL    = flag.String("db", "postgres://root:root@localhost:5435/auction_test?sslmode=disable", "base de datos (debe terminar en _test)")
	remote   = flag.Bool("allow-remote", false, "permite apuntar fuera de localhost; solo contra un ambiente propio de pruebas")
)

func main() {
	flag.Parse()
	log.SetFlags(log.Ltime)
	_ = godotenv.Load()
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

type target struct {
	id int32
	// next es el siguiente mínimo conocido, en unidades enteras.
	next atomic.Int64
}

type sample struct {
	auction int32
	version int64
	at      time.Time
}

type outcome struct {
	auction int32
	start   time.Time
	latency time.Duration
	resp    *pb.PlaceBidResponse
	err     error
}

func run() error {
	if !*remote {
		for _, raw := range []string{*api, *ws, *dbURL} {
			u, err := url.Parse(raw)
			if err != nil {
				return err
			}
			if ip := net.ParseIP(u.Hostname()); u.Hostname() != "localhost" && (ip == nil || !ip.IsLoopback()) {
				return fmt.Errorf("%s is not local; use -allow-remote only against your own test environment", u.Host)
			}
		}
	}

	ctx := context.Background()
	cfg, err := pgxpool.ParseConfig(*dbURL)
	if err != nil {
		return err
	}
	if !strings.HasSuffix(cfg.ConnConfig.Database, "_test") {
		return fmt.Errorf("refusing to write test data to database %q", cfg.ConnConfig.Database)
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return err
	}
	defer pool.Close()

	tokens, err := createBidders(ctx, pool)
	if err != nil {
		return err
	}
	targets := make([]*target, *auctions)
	for i := range targets {
		targets[i] = &target{}
		targets[i].next.Store(basePrice)
		if err := pool.QueryRow(ctx, `
			INSERT INTO auctions (id, internal_name, base_price, min_raise, scheduled_at, status, closes_at)
			SELECT GREATEST(COALESCE(MAX(id), 0) + 1, $3::int), 'loadtest', $1::int, $2::int, now(), 'active', now() + interval '1 hour'
			FROM auctions RETURNING id`,
			basePrice, minRaise, firstAuctionID).Scan(&targets[i].id); err != nil {
			return err
		}
	}
	// Al terminar, que no queden subastas activas de prueba.
	defer func() {
		for _, t := range targets {
			_, _ = pool.Exec(ctx, `UPDATE auctions SET status = 'cancelled' WHERE id = $1`, t.id)
		}
	}()

	audience, err := watch(targets)
	if err != nil {
		return err
	}
	defer audience.close()

	client := &http.Client{Timeout: 30 * time.Second, Transport: &http.Transport{
		MaxIdleConns: 4000, MaxIdleConnsPerHost: 4000,
	}}
	// Comprueba que el servidor usa la misma base antes de generar carga.
	if r := placeBid(client, tokens[0], targets[0].id, 1); r.err != nil {
		return fmt.Errorf("server check (same database and JWT_SECRET?): %w", r.err)
	}

	var results []outcome
	switch *scenario {
	case "open":
		return open(ctx, pool, targets[0].id)
	case "burst":
		results = burst(tokens, targets)
	case "steady":
		results = steady(client, tokens, targets)
	default:
		return fmt.Errorf("unknown scenario %q", *scenario)
	}
	report(results)
	if *viewers > 0 {
		time.Sleep(time.Second) // últimos avisos en camino
		audience.report(results)
	}
	return verify(ctx, pool, targets, results)
}

func createBidders(ctx context.Context, pool *pgxpool.Pool) ([]string, error) {
	rows, err := pool.Query(ctx, `
		INSERT INTO users (email, name) SELECT 'load' || n || '@example.com', 'load' || n FROM generate_series(1, $1::int) n
		ON CONFLICT (email) DO UPDATE SET updated_at = now() RETURNING id, email`, bidders)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	jwt, err := security.NewJWTManager()
	if err != nil {
		return nil, err
	}
	var tokens []string
	for rows.Next() {
		var id int32
		var email string
		if err := rows.Scan(&id, &email); err != nil {
			return nil, err
		}
		token, err := jwt.GenerateToken(id, email)
		if err != nil {
			return nil, err
		}
		tokens = append(tokens, token)
	}
	return tokens, rows.Err()
}

// burst simula a mucha gente que ya tiene la página abierta y puja en el mismo
// instante. Cada quien usa su propia conexión, abierta de antemano: abrir miles
// a la vez mediría la cola TCP del sistema operativo, no el motor.
func burst(tokens []string, targets []*target) []outcome {
	results := make([]outcome, *bids*len(targets))
	start := make(chan struct{})
	slots := make(chan struct{}, 50)
	var ready, done sync.WaitGroup
	for i := range results {
		ready.Add(1)
		done.Add(1)
		go func() {
			defer done.Done()
			client := &http.Client{Timeout: 30 * time.Second, Transport: &http.Transport{}}
			defer client.CloseIdleConnections()
			token, auctionID := tokens[i%len(tokens)], targets[i%len(targets)].id
			slots <- struct{}{}
			placeBid(client, token, auctionID, 1) // se rechaza; solo abre la conexión
			<-slots
			ready.Done()
			<-start
			results[i] = placeBid(client, token, auctionID, basePrice)
		}()
	}
	ready.Wait()
	log.Printf("burst: %d identical bids on each of %d auction(s)", *bids, len(targets))
	close(start)
	done.Wait()
	return results
}

// steady lanza pujas a ritmo fijo aunque el servidor se atrase, como lo haría la
// gente. Cada una ofrece el mínimo conocido: casi todas llegan a Postgres.
func steady(client *http.Client, tokens []string, targets []*target) []outcome {
	total := int(duration.Seconds() * float64(*rate) * float64(len(targets)))
	results := make([]outcome, total)
	log.Printf("steady: %d bids/s on each of %d auction(s) for %v", *rate, len(targets), *duration)
	begin := time.Now()
	gap := time.Duration(float64(time.Second) / float64(*rate*len(targets)))
	var wg sync.WaitGroup
	for i := range results {
		due := begin.Add(time.Duration(i) * gap)
		time.Sleep(time.Until(due))
		wg.Add(1)
		go func() {
			defer wg.Done()
			t := targets[i%len(targets)]
			r := placeBid(client, tokens[i%len(tokens)], t.id, float64(t.next.Load()))
			r.latency += r.start.Sub(due) // incluye el atraso del propio generador
			if r.err == nil {
				for next := int64(r.resp.MinNextBid); ; {
					known := t.next.Load()
					if next <= known || t.next.CompareAndSwap(known, next) {
						break
					}
				}
			}
			results[i] = r
		}()
	}
	wg.Wait()
	log.Printf("sent %d bids in %v", total, time.Since(begin).Round(time.Millisecond))
	return results
}

// open mide cuánto tarda el historial cuando mucha gente abre la página en el
// mismo instante.
func open(ctx context.Context, pool *pgxpool.Pool, auctionID int32) error {
	if _, err := pool.Exec(ctx, `
		INSERT INTO bids (auction_id, user_id, bid_amount, created_at)
		SELECT $1::int, (SELECT id FROM users WHERE email = 'load' || (n % $3::int + 1) || '@example.com'), $4::int + n * $5::int, now()
		FROM generate_series(1, $2::int) n`, auctionID, *history, bidders, basePrice, minRaise); err != nil {
		return err
	}
	want := min(*history, 500)
	times := make([]time.Duration, *opens)
	errs := make([]error, *opens)
	start := make(chan struct{})
	slots := make(chan struct{}, 50)
	var ready, done sync.WaitGroup
	for i := range times {
		ready.Add(1)
		done.Add(1)
		go func() {
			defer done.Done()
			client := &http.Client{Timeout: 30 * time.Second, Transport: &http.Transport{}}
			defer client.CloseIdleConnections()
			slots <- struct{}{}
			// Solo abre la conexión.
			_ = call(client, "", pb.AuctionService_GetAuction_FullMethodName, &pb.GetAuctionRequest{AuctionId: auctionID}, &pb.Auction{})
			<-slots
			ready.Done()
			<-start
			begin := time.Now()
			resp := &pb.ListBidsResponse{}
			errs[i] = call(client, "", pb.AuctionService_ListBids_FullMethodName, &pb.ListBidsRequest{AuctionId: auctionID}, resp)
			times[i] = time.Since(begin)
			if errs[i] == nil && len(resp.Bids) != want {
				errs[i] = fmt.Errorf("got %d bids, want %d", len(resp.Bids), want)
			}
		}()
	}
	ready.Wait()
	log.Printf("open: %d people load %d bids at once", *opens, want)
	close(start)
	done.Wait()
	percentiles("history response", times)
	return errors.Join(errs...)
}

func placeBid(client *http.Client, token string, auctionID int32, amount float64) outcome {
	out := outcome{auction: auctionID, start: time.Now()}
	resp := &pb.PlaceBidResponse{}
	if out.err = call(client, token, pb.AuctionService_PlaceBid_FullMethodName, &pb.PlaceBidRequest{AuctionId: auctionID, BidAmount: amount}, resp); out.err == nil {
		out.resp = resp
	}
	out.latency = time.Since(out.start)
	return out
}

// call habla gRPC-Web igual que el navegador: cada mensaje lleva 1 byte de tipo
// y 4 de largo; el estado final viene en un bloque de tipo 0x80.
func call(client *http.Client, token, method string, in, out proto.Message) error {
	msg, err := proto.Marshal(in)
	if err != nil {
		return err
	}
	body := binary.BigEndian.AppendUint32([]byte{0}, uint32(len(msg)))
	req, err := http.NewRequest(http.MethodPost, *api+method, bytes.NewReader(append(body, msg...)))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/grpc-web+proto")
	req.Header.Set("X-Grpc-Web", "1")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	data, err := io.ReadAll(res.Body)
	if err != nil {
		return err
	}
	if code := res.Header.Get("Grpc-Status"); code != "" && code != "0" {
		return fmt.Errorf("grpc status %s: %s", code, res.Header.Get("Grpc-Message"))
	}
	if len(data) < 5 || data[0] != 0 {
		return fmt.Errorf("http %d: %q", res.StatusCode, data)
	}
	size := int(binary.BigEndian.Uint32(data[1:5]))
	if len(data) < 5+size {
		return errors.New("truncated response")
	}
	return proto.Unmarshal(data[5:5+size], out)
}

func report(results []outcome) {
	var all []time.Duration
	accepted, rejected, failed := 0, 0, 0
	for _, r := range results {
		switch {
		case r.err != nil:
			if failed == 0 {
				log.Printf("first error: %v", r.err)
			}
			failed++
			continue
		case r.resp.Success:
			accepted++
		default:
			rejected++
		}
		all = append(all, r.latency)
	}
	log.Printf("accepted %d, rejected %d, errors %d", accepted, rejected, failed)
	percentiles("bid response", all)
}

func percentiles(name string, d []time.Duration) {
	if len(d) == 0 {
		return
	}
	slices.Sort(d)
	at := func(p float64) time.Duration { return d[int(p*float64(len(d)-1))].Round(100 * time.Microsecond) }
	log.Printf("%s: p50 %v, p95 %v, p99 %v, max %v", name, at(0.5), at(0.95), at(0.99), at(1))
}

// verify compara lo que respondió el servidor con lo que quedó guardado.
func verify(ctx context.Context, pool *pgxpool.Pool, targets []*target, results []outcome) error {
	created := map[int32]int{}
	failed := 0
	for _, r := range results {
		if r.err != nil {
			failed++
		} else if r.resp.BidId != 0 {
			created[r.auction]++
		}
	}
	for _, t := range targets {
		var stored, wrong int
		var leaderOK bool
		if err := pool.QueryRow(ctx, `
			SELECT count(*), count(*) FILTER (WHERE raise < $2::int),
				(SELECT version = (SELECT count(*) FROM bids WHERE auction_id = $1) AND current_highest_bid IS NOT DISTINCT FROM
					(SELECT max(bid_amount) FROM bids WHERE auction_id = $1) FROM auctions WHERE id = $1)
			FROM (SELECT bid_amount - lag(bid_amount) OVER (ORDER BY id) AS raise FROM bids WHERE auction_id = $1) b`,
			t.id, minRaise).Scan(&stored, &wrong, &leaderOK); err != nil {
			return err
		}
		if wrong > 0 || !leaderOK || stored < created[t.id] || (failed == 0 && stored != created[t.id]) {
			return fmt.Errorf("INCONSISTENT auction %d: stored %d, answered %d, wrong order %d, leader ok %v", t.id, stored, created[t.id], wrong, leaderOK)
		}
		if *scenario == "burst" && stored != 1 {
			return fmt.Errorf("INCONSISTENT auction %d: %d winners for one price", t.id, stored)
		}
	}
	if failed > 0 {
		return fmt.Errorf("%d requests failed", failed)
	}
	log.Print("database consistent")
	return nil
}

type audience struct {
	conns    []*nats.Conn
	received atomic.Int64
	seen     [][]sample // uno por espectador; solo escribe su propia suscripción
}

func watch(targets []*target) (*audience, error) {
	a := &audience{conns: make([]*nats.Conn, *viewers), seen: make([][]sample, *viewers)}
	if *viewers == 0 {
		return a, nil
	}
	slots := make(chan struct{}, 50)
	var wg sync.WaitGroup
	var firstErr atomic.Pointer[error]
	for i := range *viewers {
		wg.Add(1)
		slots <- struct{}{}
		go func() {
			defer func() { <-slots; wg.Done() }()
			nc, err := nats.Connect(*ws, nats.Timeout(10*time.Second))
			if err == nil {
				a.conns[i] = nc
				_, err = nc.Subscribe(messaging.StateSubject(targets[i%len(targets)].id), func(m *nats.Msg) {
					now := time.Now()
					a.received.Add(1)
					var ev messaging.StateEvent
					if json.Unmarshal(m.Data, &ev) == nil && ev.Version%sampleEvery == 0 {
						a.seen[i] = append(a.seen[i], sample{ev.AuctionID, ev.Version, now})
					}
				})
			}
			if err == nil {
				err = nc.Flush()
			}
			if err != nil {
				firstErr.CompareAndSwap(nil, &err)
			}
		}()
	}
	wg.Wait()
	if err := firstErr.Load(); err != nil {
		a.close()
		return nil, fmt.Errorf("connect viewers: %w", *err)
	}
	log.Printf("%d viewers connected", *viewers)
	return a, nil
}

func (a *audience) close() {
	for _, nc := range a.conns {
		if nc != nil {
			nc.Close()
		}
	}
}

// report mide desde que alguien toca "pujar" hasta que cada espectador lo ve.
func (a *audience) report(results []outcome) {
	a.close()
	type key struct {
		auction int32
		version int64
	}
	sent := map[key]time.Time{}
	for _, r := range results {
		if r.err == nil && r.resp.BidId != 0 {
			sent[key{r.auction, r.resp.Version}] = r.start
		}
	}
	var delays []time.Duration
	for _, samples := range a.seen {
		last := int64(-1)
		for _, s := range samples {
			// La repetición periódica trae versiones ya vistas.
			if start, ok := sent[key{s.auction, s.version}]; ok && s.version > last {
				delays = append(delays, s.at.Sub(start))
				last = s.version
			}
		}
	}
	log.Printf("viewers received %d updates", a.received.Load())
	percentiles("tap to viewer", delays)
	if len(delays) == 0 {
		fmt.Fprintln(os.Stderr, "warning: no updates reached the viewers")
	}
}
