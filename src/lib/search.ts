/**
 * Accent- and case-insensitive matching for the client search.
 *
 * MongoDB's `contains … insensitive` only folds case, so "Vania Pena" missed
 * "Vania Peña" and "Sofia" missed "Sofía" — the owner concluded the client did
 * not exist and tried to register her again. The client list is small (tens,
 * not thousands), so matching happens in memory over a lean projection instead
 * of maintaining a second, normalized copy of every name.
 */

/** "  Vania  PEÑA " → "vania pena". */
export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True when every word of the term appears in the name (in any order), or when
 * the term carries 3+ digits found in the phone. "pena vania", "van pe" and
 * "5550176" all find "Vania Peña · 6145550176".
 */
export function matchesClient(client: { name: string; phone: string }, term: string): boolean {
  const digits = term.replace(/\D/g, "");
  if (digits.length >= 3 && client.phone.includes(digits)) return true;

  const words = foldText(term).split(" ").filter(Boolean);
  if (words.length === 0) return false;
  const name = foldText(client.name);
  return words.every((word) => name.includes(word));
}
