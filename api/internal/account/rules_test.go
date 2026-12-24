package account

import (
	"errors"
	"strings"
	"testing"

	"github.com/can-you-buy-me/internal/apperr"
)

func TestCleanAlias(t *testing.T) {
	for _, tc := range []struct {
		in, want string
		err      error
	}{
		{"jade_verde", "jade_verde", nil},
		{"  Ñandú", "", ErrInvalidAlias}, // la ú no está permitida
		{" Ñandu_7 ", "Ñandu_7", nil},
		{"", "", nil},
		{"ab", "", ErrInvalidAlias},
		{strings.Repeat("ñ", 20), strings.Repeat("ñ", 20), nil},
		{strings.Repeat("a", 21), "", ErrInvalidAlias},
		{"dos palabras", "", ErrInvalidAlias},
		{"Admin", "", ErrAliasTaken},
		{"Postor_482", "", ErrAliasTaken},
		{"postor482", "", ErrAliasTaken},
		{"postor_feliz", "postor_feliz", nil},
	} {
		got, err := CleanAlias(tc.in)
		if got != tc.want || !errors.Is(err, tc.err) {
			t.Errorf("%q: got %q, %v; want %q, %v", tc.in, got, err, tc.want, tc.err)
		}
	}
}

func validAddress(country string) Address {
	a := Address{
		Country: country, Recipient: " Ana Pérez ", Phone: "+52 (55) 1234-5678",
		Street: "Calle Durango 100", Neighborhood: "Roma Norte", PostalCode: "06700",
		City: "Cuauhtémoc", State: "CDMX",
	}
	if country == "BR" {
		a.Phone, a.PostalCode = "+55 11 91234-5678", "01310-100"
	}
	return a
}

func TestCleanAddress(t *testing.T) {
	mx, err := CleanAddress(validAddress("MX"))
	if err != nil || mx.Recipient != "Ana Pérez" || mx.Phone != "5512345678" {
		t.Errorf("MX: %+v, %v", mx, err)
	}
	br, err := CleanAddress(validAddress("BR"))
	if err != nil || br.Phone != "11912345678" || br.PostalCode != "01310100" {
		t.Errorf("BR: %+v, %v", br, err)
	}

	// En Brasil 55 también es una lada local: no hay que quitarla.
	local := validAddress("BR")
	local.Phone = "55 99123-4567"
	if got, err := CleanAddress(local); err != nil || got.Phone != "55991234567" {
		t.Errorf("BR area code 55: %+v, %v", got, err)
	}
}

func TestCleanAddressRejects(t *testing.T) {
	for field, change := range map[string]func(*Address){
		"country_code": func(a *Address) { a.Country = "US" },
		"recipient":    func(a *Address) { a.Recipient = "  " },
		"phone":        func(a *Address) { a.Phone = "12345" },
		"street":       func(a *Address) { a.Street = strings.Repeat("a", 256) },
		"neighborhood": func(a *Address) { a.Neighborhood = "" },
		"postal_code":  func(a *Address) { a.PostalCode = "01310-100" },
		"city":         func(a *Address) { a.City = "Pue\x00bla" },
		"state":        func(a *Address) { a.State = "" },
		"references":   func(a *Address) { a.References = strings.Repeat("a", 501) },
	} {
		a := validAddress("MX")
		change(&a)
		_, err := CleanAddress(a)
		var invalid *apperr.Error
		if !errors.As(err, &invalid) || len(invalid.Fields) != 1 || invalid.Fields[0].Field != "address."+field {
			t.Errorf("%s: got %v", field, err)
		}
	}

	// Sin nada escrito señala todos los obligatorios.
	_, err := CleanAddress(Address{Country: "MX"})
	var invalid *apperr.Error
	if !errors.As(err, &invalid) || len(invalid.Fields) != 7 {
		t.Errorf("empty address: %v", err)
	}
}
