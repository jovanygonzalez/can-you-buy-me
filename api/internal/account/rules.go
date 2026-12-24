// Package account contiene las reglas del alias y de la dirección de entrega.
// Son las mismas que valida el formulario de /account.
package account

import (
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/can-you-buy-me/internal/apperr"
	pb "github.com/can-you-buy-me/pkg/gen/errors/v1"
)

var (
	ErrInvalidAlias = apperr.InvalidField("alias", apperr.Invalid, "alias must be 3 to 20 letters, digits or underscores")
	// ErrAliasTaken también cubre los reservados: no se dice cuáles son.
	ErrAliasTaken = apperr.New(apperr.AliasTaken, "alias is not available").WithField("alias", apperr.Invalid)
)

var (
	aliasFormat = regexp.MustCompile(`^[A-Za-z0-9_ñÑ]{3,20}$`)
	// Nadie debe parecer del equipo ni otro postor sin alias ("Postor 482").
	reservedAlias = regexp.MustCompile(`^(admin|administrador|soporte|canyoubuyme|can_you_buy_me|(postor|licitante)_*[0-9]*)$`)
)

// CleanAlias quita espacios y valida. "" es válido: puja con su número.
func CleanAlias(alias string) (string, error) {
	alias = strings.TrimSpace(alias)
	if alias == "" {
		return "", nil
	}
	if !aliasFormat.MatchString(alias) {
		return "", ErrInvalidAlias
	}
	if reservedAlias.MatchString(strings.ToLower(alias)) {
		return "", ErrAliasTaken
	}
	return alias, nil
}

// Address es una dirección de entrega. El JSON es la copia que guarda cada
// compra (purchases.address); sus nombres también están en CreatePurchase.
type Address struct {
	Country      string `json:"-"`
	Recipient    string `json:"recipient"`
	Phone        string `json:"phone"`
	Street       string `json:"street"`
	Neighborhood string `json:"neighborhood"`
	PostalCode   string `json:"postal_code"`
	City         string `json:"city"`
	State        string `json:"state"`
	References   string `json:"references"`
}

type countryRules struct {
	// phone captura el número sin la lada del país, que suele agregar el
	// autocompletado.
	phone      *regexp.Regexp
	postalCode *regexp.Regexp
}

var countries = map[string]countryRules{
	"MX": {
		phone:      regexp.MustCompile(`^(?:52)?([0-9]{10})$`),
		postalCode: regexp.MustCompile(`^[0-9]{5}$`),
	},
	"BR": {
		phone:      regexp.MustCompile(`^(?:55)?([0-9]{10,11})$`),
		postalCode: regexp.MustCompile(`^[0-9]{8}$`),
	},
}

var separators = strings.NewReplacer(" ", "", "(", "", ")", "", "+", "", ".", "", "-", "")

// CleanAddress devuelve la dirección como se guarda, o un error que nombra
// todos los campos inválidos.
func CleanAddress(a Address) (Address, error) {
	rules, ok := countries[a.Country]
	if !ok {
		return Address{}, apperr.InvalidField("address.country_code", apperr.Invalid, "country_code must be MX or BR")
	}

	invalid := apperr.New(apperr.InvalidFields, "address has invalid fields")
	reject := func(field string, problem pb.FieldProblem) {
		invalid = invalid.WithField("address."+field, problem)
	}

	// Los límites son los de la tabla addresses.
	for _, field := range []struct {
		name     string
		value    *string
		max      int
		optional bool
	}{
		{"recipient", &a.Recipient, 120, false},
		{"street", &a.Street, 255, false},
		{"neighborhood", &a.Neighborhood, 120, false},
		{"city", &a.City, 120, false},
		{"state", &a.State, 120, false},
		{"references", &a.References, 500, true},
	} {
		*field.value = strings.TrimSpace(*field.value)
		switch {
		case *field.value == "" && !field.optional:
			reject(field.name, apperr.Required)
		case utf8.RuneCountInString(*field.value) > field.max:
			reject(field.name, apperr.TooLong)
		case strings.ContainsFunc(*field.value, unicode.IsControl):
			reject(field.name, apperr.Invalid)
		}
	}

	if phone := rules.phone.FindStringSubmatch(separators.Replace(a.Phone)); phone != nil {
		a.Phone = phone[1]
	} else {
		reject("phone", apperr.Invalid)
	}

	a.PostalCode = separators.Replace(a.PostalCode)
	if !rules.postalCode.MatchString(a.PostalCode) {
		reject("postal_code", apperr.Invalid)
	}
	if len(invalid.Fields) > 0 {
		return Address{}, invalid
	}
	return a, nil
}
