import { purchasableFilter, type createSanityClient } from '@repo/sanity-client'
import type { Book } from '../components/CatalogListing'
import { bookCardProjection } from './bookCardProjection'

const MAX_RESULTS = 100

// Search via GROQ but score and resort here. Mostly for clarity. Probably move
//  to GROQ for production
function scoreBook(book: Book, tokens: string[]): number {
  const title = (book.title ?? '').toLowerCase()
  const authors = (book.authors ?? []).map(a => a?.name ?? '').join(' ').toLowerCase()
  const description = (book.description ?? '').toLowerCase()
  // Score matches like: title matches > author matches > description matches
  return tokens.reduce((s, t) => s
    + (title.includes(t) ? 3 : 0)
    + (authors.includes(t) ? 2 : 0)
    + (description.includes(t) ? 1 : 0)
  , 0)
}

// `filter` and `projection` are spliced into the query: pass constants only,
// never anything from a request. `q` travels as a GROQ parameter.
export async function searchBooks<T extends Book = Book>(
  client: ReturnType<typeof createSanityClient>,
  q: string,
  filter: string = purchasableFilter,
  projection: string = bookCardProjection
): Promise<T[]> {
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return []

  const matched: T[] = await client.fetch(`
    *[_type == "book" && ${filter} && (
      title match $qPrefix ||
      array::join(authors[]->name, " ") match $q ||
      description match $q
    )] ${projection}
  `, {
    q: tokens.join(' '),                         // only match whole words for authors and description
    qPrefix: tokens.map(t => `${t}*`).join(' '), // wildcard prefix match for title
  })

  return matched
    .map(book => ({ book, score: scoreBook(book, tokens) }))
    .sort((a, b) => b.score - a.score || (a.book.title ?? '').localeCompare(b.book.title ?? ''))
    .slice(0, MAX_RESULTS)
    .map(({ book }) => book)
}
