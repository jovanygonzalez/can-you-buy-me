/** Minúsculas y sin acentos. */
function simplify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

const isNumber = (word: string) => /^\d+$/.test(word);

/**
 * Cada palabra buscada debe ser el inicio de alguna palabra del texto. Los
 * números van completos, así "6" y "06" encuentran el lote 06 pero no el 60.
 */
export function matchesSearch(text: string, query: string): boolean {
  const words = simplify(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const terms = simplify(query)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    // "mascaras" también encuentra "máscara".
    .map((term) => (term.length > 3 ? term.replace(/s$/, "") : term));

  return terms.every((term) =>
    words.some((word) =>
      isNumber(term)
        ? isNumber(word) && Number(word) === Number(term)
        : word.startsWith(term),
    ),
  );
}
