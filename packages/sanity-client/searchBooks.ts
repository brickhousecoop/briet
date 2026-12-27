import type { createSanityClient } from './main.ts'

const MAX_RESULTS = 100
const authorNames = 'array::join(authors[]->name, " ")'

// `filter` and `projection` are spliced into the query: pass constants only,
// never anything from a request. `q` travels as a GROQ parameter.
export async function searchBooks<T>(
  client: ReturnType<typeof createSanityClient>,
  q: string,
  filter: string,
  projection: string
): Promise<T[]> {
  // Sanity ignores punctuation, so a word made only of it would match every book.
  const words = q.toLowerCase().split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word))
  if (words.length === 0) return []

  // Title matches rank above author matches, and those above description matches.
  // Sanity ranks and cuts the list, so a broad search never downloads the catalog.
  return client.fetch(`
    *[_type == "book" && ${filter} && (
      title match $qPrefix ||
      ${authorNames} match $q ||
      description match $q
    )] | order((
      select(title match $qPrefix => 3, 0) +
      select(${authorNames} match $q => 2, 0) +
      select(description match $q => 1, 0)
    ) desc, lower(title) asc, _id asc) [0...${MAX_RESULTS}] ${projection}
  `, {
    q: words.join(' '),                         // only match whole words for authors and description
    qPrefix: words.map(w => `${w}*`).join(' '), // wildcard prefix match for title
  })
}
