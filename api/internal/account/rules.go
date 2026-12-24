// Package account contiene las reglas del alias y de la dirección de entrega.
// Son las mismas que valida el formulario de /account.
package account

import (
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

var (
	ErrInvalidAlias  = errors.New("alias must be 3 to 20 letters, digits or underscores")
	ErrReservedAlias = errors.New("alias is reserved")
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
		return "", ErrReservedAlias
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

// CleanAddress devuelve la dirección como se guarda, o un error que nombra el
// campo inválido.
func CleanAddress(a Address) (Address, error) {
	rules, ok := countries[a.Country]
	if !ok {
		return Address{}, errors.New("country_code must be MX or BR")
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
		if *field.value == "" && !field.optional {
			return Address{}, fmt.Errorf("%s is required", field.name)
		}
		if utf8.RuneCountInString(*field.value) > field.max {
			return Address{}, fmt.Errorf("%s must be at most %d characters", field.name, field.max)
		}
		if strings.ContainsFunc(*field.value, unicode.IsControl) {
			return Address{}, fmt.Errorf("%s has invalid characters", field.name)
		}
	}

	phone := rules.phone.FindStringSubmatch(separators.Replace(a.Phone))
	if phone == nil {
		return Address{}, errors.New("phone is not valid for the country")
	}
	a.Phone = phone[1]

	a.PostalCode = separators.Replace(a.PostalCode)
	if !rules.postalCode.MatchString(a.PostalCode) {
		return Address{}, errors.New("postal_code is not valid for the country")
	}
	return a, nil
}
