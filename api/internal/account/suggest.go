package account

import (
	"math/rand/v2"
	"strconv"
	"strings"
)

// Palabras para sugerir alias (México). Minúsculas, sin acentos ni ñ, para que
// se escriban igual en cualquier teclado. Al agregar una, cuidar que no tenga
// doble sentido junto a las demás.
var (
	masculineNouns = strings.Fields(`
		jade ambar cuarzo cobre onix granate topacio opalo coral barro
		colibri jaguar quetzal tucan ajolote venado lobo puma ocelote buho
		halcon zorro armadillo tlacuache mapache cenzontle delfin manati
		nopal agave maguey cacao girasol copal cedro ahuehuete
		cenote volcan rio bosque cometa lucero eclipse trueno relampago viento`)
	feminineNouns = strings.Fields(`
		obsidiana turquesa plata perla amatista esmeralda piedra arcilla
		iguana tortuga mariposa libelula ballena garza guacamaya lechuza
		ardilla nutria mantarraya luciernaga
		ceiba jacaranda bugambilia dalia vainilla orquidea palma
		luna estrella aurora lluvia nube marea selva sierra cascada laguna
		brisa niebla montana duna`)
)

// adjective lleva sus dos formas para concordar con el sustantivo.
type adjective struct{ masculine, feminine string }

func (a adjective) agreeing(feminine bool) string {
	if feminine {
		return a.feminine
	}
	return a.masculine
}

var adjectives = []adjective{
	{"verde", "verde"}, {"azul", "azul"}, {"turquesa", "turquesa"},
	{"carmesi", "carmesi"}, {"escarlata", "escarlata"}, {"violeta", "violeta"},
	{"dorado", "dorada"}, {"plateado", "plateada"}, {"rojo", "roja"},
	{"morado", "morada"}, {"blanco", "blanca"}, {"rosado", "rosada"},
	{"cobrizo", "cobriza"}, {"claro", "clara"}, {"sereno", "serena"},
	{"solar", "solar"}, {"lunar", "lunar"}, {"boreal", "boreal"},
	{"austral", "austral"}, {"celeste", "celeste"}, {"nocturno", "nocturna"},
	{"andante", "andante"}, {"errante", "errante"}, {"viajero", "viajera"},
	{"antiguo", "antigua"}, {"secreto", "secreta"}, {"sagrado", "sagrada"},
	{"salvaje", "salvaje"}, {"libre", "libre"}, {"valiente", "valiente"},
	{"audaz", "audaz"}, {"veloz", "veloz"}, {"sabio", "sabia"},
	{"alegre", "alegre"}, {"tranquilo", "tranquila"}, {"brillante", "brillante"},
	{"silvestre", "silvestre"}, {"marino", "marina"}, {"radiante", "radiante"},
	{"florido", "florida"},
}

// maxSuggestionNumber mantiene cortos los números: "obsidiana_7".
const maxSuggestionNumber = 99

// Suggestions devuelve n alias distintos al azar, alternando "jade_verde" y
// "obsidiana_7". No sabe cuáles están ocupados.
func Suggestions(n int) []string {
	return collect(n, func(i int) string {
		noun, feminine := randomNoun()
		if i%2 == 0 {
			return noun + "_" + randomAdjective(feminine)
		}
		return noun + "_" + randomNumber()
	})
}

// SpareSuggestions junta las tres partes ("jade_sereno_12"). Son muchas más
// combinaciones, para cuando las cortas ya están ocupadas.
func SpareSuggestions(n int) []string {
	return collect(n, func(int) string {
		noun, feminine := randomNoun()
		return noun + "_" + randomAdjective(feminine) + "_" + randomNumber()
	})
}

// collect descarta lo repetido y lo que CleanAlias no aceptaría (muy largo o
// reservado).
func collect(n int, next func(i int) string) []string {
	seen := make(map[string]bool, n)
	out := make([]string, 0, n)
	for len(out) < n {
		alias := next(len(out))
		if _, err := CleanAlias(alias); err != nil || seen[alias] {
			continue
		}
		seen[alias] = true
		out = append(out, alias)
	}
	return out
}

func randomNoun() (noun string, feminine bool) {
	i := rand.IntN(len(masculineNouns) + len(feminineNouns))
	if i < len(masculineNouns) {
		return masculineNouns[i], false
	}
	return feminineNouns[i-len(masculineNouns)], true
}

func randomAdjective(feminine bool) string {
	return adjectives[rand.IntN(len(adjectives))].agreeing(feminine)
}

func randomNumber() string {
	return strconv.Itoa(1 + rand.IntN(maxSuggestionNumber))
}
