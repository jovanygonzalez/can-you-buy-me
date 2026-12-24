// Package auction es el motor de pujas. Postgres es la única autoridad: el
// precio, el líder y la hora de cierre cambian juntos en una transacción.
package auction

import (
	"math"
	"time"

	"github.com/can-you-buy-me/internal/apperr"
)

const (
	// FinalWindow es el tiempo que debe pasar sin pujas para que haya ganador.
	// Una puja dentro de esta ventana regresa el reloj a este valor.
	FinalWindow = 2 * time.Minute

	statusDraft  = "draft"
	statusActive = "active"
	statusClosed = "closed"

	// maxCents es lo que cabe en DECIMAL(12, 2).
	maxCents = 999_999_999_999
)

// Statuses son los estados que puede tener una subasta.
var Statuses = []string{statusDraft, statusActive, statusClosed}

// ErrInvalidAmount indica un monto que no es dinero válido.
var ErrInvalidAmount = apperr.InvalidField("bid_amount", apperr.Invalid, "amount must be positive and have at most two decimals")

// Cents es dinero en centavos enteros, para comparar sin errores de redondeo.
type Cents int64

// CentsFrom convierte el double del contrato; rechaza más de dos decimales.
func CentsFrom(amount float64) (Cents, error) {
	scaled := amount * 100
	rounded := math.Round(scaled)
	// Escrito en positivo para que NaN también se rechace.
	if !(rounded >= 1 && rounded <= maxCents && math.Abs(scaled-rounded) < 0.001) {
		return 0, ErrInvalidAmount
	}
	return Cents(rounded), nil
}

// Float regresa el monto en la unidad del contrato (pesos, reales).
func (c Cents) Float() float64 { return float64(c) / 100 }

// State es el estado visible de una subasta en un instante.
type State struct {
	AuctionID          int32
	Status             string
	CountryCode        string
	Currency           string
	BasePrice          Cents
	HighestBid         Cents  // 0 = sin pujas
	HighestBidder      int32  // 0 = sin pujas
	HighestBidderAlias string // vacío = puja con su número
	MinRaise           Cents
	ClosesAt           time.Time // cero = no se ha abierto
	Version            int64
	Now                time.Time // hora de Postgres al leer el estado
}

// MinNextBid es lo mínimo que acepta la siguiente puja.
func (s State) MinNextBid() Cents {
	if s.HighestBid == 0 {
		return s.BasePrice
	}
	return s.HighestBid + s.MinRaise
}

// IsOpen dice si acepta pujas. En el instante exacto del cierre ya no.
func (s State) IsOpen() bool {
	return s.Status == statusActive && s.Now.Before(s.ClosesAt)
}

// isRetryOf reconoce el reintento de una puja que ya se aceptó, por ejemplo si
// el teléfono perdió la conexión antes de recibir la respuesta.
func (s State) isRetryOf(userID int32, amount Cents) bool {
	return s.HighestBid == amount && s.HighestBidder == userID
}

// closingAfterBid es la hora de cierre después de aceptar una puja en s.Now.
func (s State) closingAfterBid() time.Time {
	if s.ClosesAt.Sub(s.Now) <= FinalWindow {
		return s.Now.Add(FinalWindow)
	}
	return s.ClosesAt
}
