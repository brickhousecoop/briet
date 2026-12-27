import { createSanityClient, purchasableFilter } from '@repo/sanity-client'
import { searchBooks } from '@repo/sanity-client/searchBooks'

// OPDS 2.0 catalog feed: https://specs.opds.io/opds-2.0

type Client = ReturnType<typeof createSanityClient>

type OpdsBook = {
  _id: string
  title: string
  description: string | null
  authors: Array<{ name: string } | null> | null
  publisher: { name: string } | null
  price_usd: number
  _updatedAt: string
  releaseDate: string | null
  isbn: number | null
  identifier_ol: string | null
  coverUrl: string | null
  extension: string | null
}

// By default a stalled connection to Sanity is held for 5 minutes, then retried.
const sanity = createSanityClient({ timeout: 10_000, maxRetries: 1 })

const PAGE_SIZE = 50
const MAX_QUERY_LENGTH = 200

const FEED_TYPE = 'application/opds+json'
const PUBLICATION_TYPE = 'application/opds-publication+json'
// Full URIs, not the OPDS 2.0 short names: deployed clients match on these, and
// the official JSON schema rejects the short form of open-access ("download").
const BUY = 'http://opds-spec.org/acquisition/buy'
const OPEN_ACCESS = 'http://opds-spec.org/acquisition/open-access'

const FILE_TYPES: Record<string, string> = {
  epub: 'application/epub+zip',
  pdf: 'application/pdf',
}

// purchasableFilter matches every book when its flag is off, so the feed also
// requires what its links depend on: a title and price checkout will accept, or
// a file to download for free.
const listedFilter = `${purchasableFilter} && defined(title) && title != "" && (price_usd >= 0.5 || (price_usd == 0 && defined(file.asset->url)))`

// Never select file.asset->url here. Sanity serves it to anyone, so one paid
// book's URL in a public feed gives the book away.
const opdsProjection = `{
    _id,
    _updatedAt,
    title,
    description,
    authors[]->{ name },
    publisher->{ name },
    price_usd,
    releaseDate,
    isbn,
    identifier_ol,
    "coverUrl": cover.asset->url,
    "extension": file.asset->extension,
  }`

const isoDate = (value: string | null) => {
  const date = new Date(value ?? NaN)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function toPublication(book: OpdsBook, market: string, root: string) {
  const id = encodeURIComponent(book._id)
  const authors = (book.authors ?? []).flatMap(author => author?.name || [])
  const fileType = book.extension ? FILE_TYPES[book.extension] : undefined

  // Malformed identifiers are dropped: a library matching on a wrong one would
  // attach the purchase to a different book. isbn is a number field, so an
  // ISBN-10 may have lost its leading zero and only ISBN-13 is trustworthy.
  const olid = /^OL\d+M$/.test(book.identifier_ol ?? '') && `https://openlibrary.org/books/${book.identifier_ol}`
  const isbn = /^97[89]\d{10}$/.test(String(book.isbn)) && `urn:isbn:${book.isbn}`

  // JSON.stringify drops the undefined entries; OPDS disallows blank values.
  return {
    metadata: {
      '@type': 'http://schema.org/EBook',
      title: book.title,
      identifier: olid || isbn || `${market}/buy/${id}`,
      altIdentifier: olid && isbn ? [isbn] : undefined,
      author: authors.length > 0 ? authors.map(name => ({ name })) : undefined,
      publisher: book.publisher?.name || undefined,
      description: book.description || undefined,
      published: isoDate(book.releaseDate),
      modified: isoDate(book._updatedAt),
    },
    links: [
      { rel: 'self', href: `${root}/publications/${id}`, type: PUBLICATION_TYPE },
      book.price_usd === 0
        ? {
            rel: OPEN_ACCESS,
            href: `${market}/api/download/free/${id}`,
            type: fileType ?? 'application/octet-stream',
          }
        : {
            rel: BUY,
            href: `${market}/buy/${id}`,
            type: 'text/html',
            properties: {
              price: { currency: 'USD', value: book.price_usd },
              indirectAcquisition: fileType ? [{ type: fileType }] : undefined,
            },
          },
    ],
    images: book.coverUrl
      ? [{ href: `${book.coverUrl}?w=600&fit=max&fm=jpg`, type: 'image/jpeg' }]
      : undefined,
  }
}

function respond(body: object, { status = 200, type = 'application/json' } = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': type,
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
      // Errors stay out of the CDN so a brief outage is not served for minutes.
      'Cache-Control': status === 200 ? 'public, s-maxage=300, stale-while-revalidate=300' : 'no-store',
    },
  })
}

const fail = (status: number, error: string) => respond({ error }, { status })

// Links come from configuration, never the Host header: a forged host would be
// cached by the CDN and send other libraries' buyers to an attacker's site.
async function withSite(handler: (market: string, root: string) => Promise<Response>) {
  const market = process.env.MARKET_URL
  const feed = process.env.OPDS_SITE_URL
  if (!market || !feed) {
    console.error('opds: MARKET_URL and OPDS_SITE_URL must both be set')
    return fail(500, 'misconfigured')
  }
  try {
    return await handler(market, feed)
  } catch (err) {
    console.error('opds: request failed', err)
    return fail(503, 'catalog_unavailable')
  }
}

export function catalogResponse(requestUrl: string, client: Client = sanity) {
  return withSite(async (market, root) => {
    const params = new URL(requestUrl).searchParams
    const link = (rel: string, href: string) => ({ rel, href, type: FEED_TYPE })
    const navLinks = [
      link('start', `${root}/`),
      { ...link('search', `${root}/{?query}`), templated: true },
    ]

    const query = params.get('query')?.trim()
    if (query) {
      if (query.length > MAX_QUERY_LENGTH) return fail(400, 'query_too_long')
      // `*` is a wildcard in GROQ match; on its own it would match every book.
      const books = await searchBooks<OpdsBook>(client, query.replaceAll('*', ' '), listedFilter, opdsProjection)
      return respond({
        metadata: { title: `Phoenix Marketplace: search results for "${query}"`, numberOfItems: books.length },
        links: [link('self', `${root}/?query=${encodeURIComponent(query)}`), ...navLinks],
        // The schema forbids an empty publications list, and a feed needs one collection.
        ...(books.length > 0
          ? { publications: books.map(book => toPublication(book, market, root)) }
          : { navigation: [{ ...link('start', `${root}/`), title: 'No matches. Browse the full catalog' }] }),
      }, { type: FEED_TYPE })
    }

    const pageParam = params.get('page') ?? '1'
    if (!/^[1-9]\d{0,5}$/.test(pageParam)) return fail(400, 'invalid_page')
    const page = Number(pageParam)
    const from = (page - 1) * PAGE_SIZE

    // The slice bounds are integers computed above, so splicing them in is safe.
    const { total, books }: { total: number; books: OpdsBook[] } = await client.fetch(`{
      "total": count(*[_type == "book" && ${listedFilter}]),
      "books": *[_type == "book" && ${listedFilter}] | order(lower(title) asc, _id asc) [${from}...${from + PAGE_SIZE}] ${opdsProjection}
    }`)

    // Sanity answers a bad token or dataset with zero documents, not an error.
    if (total === 0) {
      console.error('opds: catalog is empty; check SANITY_VIEWER_TOKEN and the dataset')
      return fail(503, 'catalog_unavailable')
    }
    if (books.length === 0) return fail(404, 'not_found')

    const lastPage = Math.ceil(total / PAGE_SIZE)
    const pageLink = (rel: string, n: number) => link(rel, n === 1 ? `${root}/` : `${root}/?page=${n}`)
    return respond({
      metadata: { title: 'Phoenix Marketplace', numberOfItems: total, itemsPerPage: PAGE_SIZE, currentPage: page },
      links: [
        pageLink('self', page),
        ...navLinks,
        pageLink('first', 1),
        ...(page > 1 ? [pageLink('previous', page - 1)] : []),
        ...(page < lastPage ? [pageLink('next', page + 1)] : []),
        pageLink('last', lastPage),
      ],
      publications: books.map(book => toPublication(book, market, root)),
    }, { type: FEED_TYPE })
  })
}

export function publicationResponse(id: string, client: Client = sanity) {
  return withSite(async (market, root) => {
    const book: OpdsBook | null = await client.fetch(
      `*[_type == "book" && _id == $id && ${listedFilter}] ${opdsProjection}[0]`,
      { id }
    )
    return book ? respond(toPublication(book, market, root), { type: PUBLICATION_TYPE }) : fail(404, 'not_found')
  })
}
