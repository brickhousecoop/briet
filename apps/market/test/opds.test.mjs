import { test, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { startFakeSanity } from './helpers/fakeSanity.mjs'

const fake = await startFakeSanity()
after(() => fake.close())

const { GET } = await import('../app/opds/route.ts')
const { catalogResponse, publicationResponse } = await import('../lib/opds.ts')
const { createSanityClient } = await import('@repo/sanity-client')

const SITE = 'https://market.briet.app'
const BUY = 'http://opds-spec.org/acquisition/buy'
const OPEN_ACCESS = 'http://opds-spec.org/acquisition/open-access'

const ref = (id) => ({ _type: 'reference', _ref: id })
const file = (id) => ({ _type: 'file', asset: ref(id) })
const assets = [
  { _id: 'file-epub', _type: 'sanity.fileAsset', url: 'https://cdn.sanity.io/files/p/d/secret.epub', extension: 'epub' },
  { _id: 'file-pdf', _type: 'sanity.fileAsset', url: 'https://cdn.sanity.io/files/p/d/secret.pdf', extension: 'pdf' },
  { _id: 'file-mobi', _type: 'sanity.fileAsset', url: 'https://cdn.sanity.io/files/p/d/secret.mobi', extension: 'mobi' },
  { _id: 'image-1', _type: 'sanity.imageAsset', url: 'https://cdn.sanity.io/images/p/d/cover-600x800.png' },
  { _id: 'author-1', _type: 'author', name: 'Ada Writer' },
  { _id: 'author-blank', _type: 'author', name: '' },
  { _id: 'pub-1', _type: 'publisher', name: 'Test Press' },
]
const paid = {
  _id: 'paid-1',
  _type: 'book',
  _updatedAt: '2026-01-02T03:04:05Z',
  title: 'Paid Book',
  description: 'About lighthouses',
  price_usd: 12.5,
  releaseDate: '2020-05-06T00:00:00.000Z',
  isbn: 9780306406157,
  identifier_ol: 'OL123M',
  authors: [ref('author-1')],
  publisher: ref('pub-1'),
  cover: { _type: 'image', asset: ref('image-1') },
  file: file('file-epub'),
}
const free = { _id: 'free-1', _type: 'book', title: 'Free Book', price_usd: 0, file: file('file-pdf') }
const book = (id, fields) => ({ ...paid, _id: id, ...fields })

const catalog = (search = '', client = fake.client()) => catalogResponse(`${SITE}/opds${search}`, client)
const publication = (id, client = fake.client()) => publicationResponse(id, client)
const json = async (response) => (await response).json()
const rel = (doc, name) => doc.links.find((l) => l.rel === name)
const ids = (feed) => (feed.publications ?? []).map((p) => rel(p, 'self').href.split('/').pop())

const siteUrl = process.env.SITE_URL
const consoleError = console.error
beforeEach(() => {
  fake.reset()
  fake.seed([...assets, structuredClone(paid), structuredClone(free)])
})
afterEach(() => {
  process.env.SITE_URL = siteUrl
  delete process.env.OPDS_SITE_URL
  console.error = consoleError
})

// --- what a publication says ---

test('a paid book carries full metadata and a priced buy link', async () => {
  const response = await publication('paid-1')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'application/opds-publication+json')
  assert.deepEqual(await response.json(), {
    metadata: {
      '@type': 'http://schema.org/EBook',
      title: 'Paid Book',
      identifier: 'https://openlibrary.org/books/OL123M',
      altIdentifier: ['urn:isbn:9780306406157'],
      author: [{ name: 'Ada Writer' }],
      publisher: 'Test Press',
      description: 'About lighthouses',
      published: '2020-05-06T00:00:00.000Z',
      modified: '2026-01-02T03:04:05.000Z',
    },
    links: [
      { rel: 'self', href: `${SITE}/opds/publications/paid-1`, type: 'application/opds-publication+json' },
      {
        rel: BUY,
        href: `${SITE}/buy/paid-1`,
        type: 'text/html',
        properties: {
          price: { currency: 'USD', value: 12.5 },
          indirectAcquisition: [{ type: 'application/epub+zip' }],
        },
      },
    ],
    images: [{ href: 'https://cdn.sanity.io/images/p/d/cover-600x800.png?w=600&fit=max&fm=jpg', type: 'image/jpeg' }],
  })
})

test('a free book has an open-access link, no buy link, and no blank fields', async () => {
  assert.deepEqual(await json(publication('free-1')), {
    metadata: { '@type': 'http://schema.org/EBook', title: 'Free Book', identifier: `${SITE}/buy/free-1` },
    links: [
      { rel: 'self', href: `${SITE}/opds/publications/free-1`, type: 'application/opds-publication+json' },
      { rel: OPEN_ACCESS, href: `${SITE}/api/download/free/free-1`, type: 'application/pdf' },
    ],
  })
})

test('an unknown file format is generic when free and unstated when paid', async () => {
  fake.seed([book('free-mobi', { price_usd: 0, file: file('file-mobi') }), book('paid-mobi', { file: file('file-mobi') })])
  assert.equal(rel(await json(publication('free-mobi')), OPEN_ACCESS).type, 'application/octet-stream')
  assert.deepEqual(rel(await json(publication('paid-mobi')), BUY).properties, { price: { currency: 'USD', value: 12.5 } })
})

test('dangling references and blank values are omitted without failing the feed', async () => {
  fake.seed([book('broken', {
    description: '',
    releaseDate: 'not a date',
    authors: [ref('gone'), ref('author-blank'), ref('author-1')],
    publisher: ref('gone'),
    cover: { _type: 'image', asset: ref('gone') },
  })])
  const { metadata, images } = await json(publication('broken'))
  assert.deepEqual(metadata.author, [{ name: 'Ada Writer' }])
  for (const key of ['description', 'published', 'publisher']) assert.ok(!(key in metadata), key)
  assert.equal(images, undefined)
  assert.equal((await catalog()).status, 200)
})

test('malformed identifiers are dropped rather than published', async () => {
  const cases = [
    [{ identifier_ol: 'OL123W' }, 'urn:isbn:9780306406157'],
    [{ identifier_ol: 'OL1M/../../evil' }, 'urn:isbn:9780306406157'],
    [{ identifier_ol: null, isbn: 306406152 }, `${SITE}/buy/case`],
    [{ identifier_ol: null, isbn: null }, `${SITE}/buy/case`],
  ]
  for (const [fields, expected] of cases) {
    fake.seed([book('case', fields)])
    const { metadata } = await json(publication('case'))
    assert.equal(metadata.identifier, expected)
    assert.ok(!('altIdentifier' in metadata))
  }
})

// --- what is listed ---

test('books that cannot be bought or downloaded are not listed or fetchable', async () => {
  const hidden = [
    book('no-price', { price_usd: null }),
    book('negative', { price_usd: -5 }),
    book('below-min', { price_usd: 0.49 }),
    book('string-price', { price_usd: '12' }),
    book('no-title', { title: null }),
    book('empty-title', { title: '' }),
    book('free-no-file', { price_usd: 0, file: null }),
    book('free-dangling-file', { price_usd: 0, file: file('gone') }),
  ]
  fake.seed([...hidden, book('at-min', { price_usd: 0.5 })])
  const feed = await json(catalog())
  assert.deepEqual(ids(feed).sort(), ['at-min', 'free-1', 'paid-1'])
  assert.equal(feed.metadata.numberOfItems, 3)
  for (const { _id } of hidden) assert.equal((await publication(_id)).status, 404, _id)
})

test('only book documents are reachable by id', async () => {
  fake.seed([{ _id: 'redeem-cs_1', _type: 'redeemCode', code: 'SECRET', title: 'x', price_usd: 5 }])
  for (const id of ['redeem-cs_1', 'author-1', 'missing', '']) {
    const response = await publication(id)
    assert.equal(response.status, 404, id)
    assert.deepEqual(await response.json(), { error: 'not_found' })
  }
})

test('the default client reads published documents only, never drafts', () => {
  assert.equal(createSanityClient().config().perspective, 'published')
})

// --- paging ---

test('pages cover every book once, in title order, with correct links', async () => {
  fake.reset()
  fake.seed([...assets, ...Array.from({ length: 101 }, (_, i) =>
    // Titles repeat so paging depends on the _id tie-break.
    book(`b${String(i).padStart(3, '0')}`, { title: i % 2 ? 'alpha' : 'Beta' }))])

  const [one, two, three] = await Promise.all(['', '?page=2', '?page=3'].map((q) => json(catalog(q))))
  assert.deepEqual([one, two, three].map((f) => f.publications.length), [50, 50, 1])
  assert.equal(new Set([one, two, three].flatMap(ids)).size, 101)
  const titles = [one, two, three].flatMap((f) => f.publications.map((p) => p.metadata.title))
  assert.deepEqual(titles, [...Array(50).fill('alpha'), ...Array(51).fill('Beta')])

  assert.deepEqual(two.metadata, { title: 'Phoenix Marketplace', numberOfItems: 101, itemsPerPage: 50, currentPage: 2 })
  const href = (feed, name) => rel(feed, name)?.href
  assert.deepEqual(['self', 'first', 'previous', 'next', 'last'].map((r) => href(two, r)),
    [`${SITE}/opds?page=2`, `${SITE}/opds`, `${SITE}/opds`, `${SITE}/opds?page=3`, `${SITE}/opds?page=3`])
  assert.equal(href(one, 'self'), `${SITE}/opds`)
  assert.equal(href(one, 'previous'), undefined)
  assert.equal(href(three, 'next'), undefined)
  assert.equal((await catalog('?page=4')).status, 404)
})

test('an exactly full last page has no next link', async () => {
  fake.reset()
  fake.seed([...assets, ...Array.from({ length: 50 }, (_, i) => book(`b${i}`))])
  const feed = await json(catalog())
  assert.equal(feed.publications.length, 50)
  assert.equal(rel(feed, 'next'), undefined)
  assert.equal(rel(feed, 'last').href, `${SITE}/opds`)
})

test('malformed page numbers are refused before reaching Sanity', async () => {
  const unreachable = { fetch: () => assert.fail('queried Sanity') }
  const bad = ['0', '-1', '1.5', '1e3', 'abc', '', ' ', '01', '0x10', '9999999', '1]{_id}', '1\n', '١']
  for (const page of bad) {
    const response = await catalog(`?page=${encodeURIComponent(page)}`, unreachable)
    assert.equal(response.status, 400, JSON.stringify(page))
    assert.equal(response.headers.get('cache-control'), 'no-store')
  }
})

// --- search ---

test('search finds books by title prefix, author and description', async () => {
  for (const q of ['pai', 'PAID', 'ada', 'lighthouses']) {
    assert.deepEqual(ids(await json(catalog(`?query=${q}`))), ['paid-1'], q)
  }
})

test('search ranks title matches first and applies the listing rules', async () => {
  fake.seed([
    book('in-title', { title: 'Lighthouses' }),
    book('hidden', { title: 'Lighthouses hidden', price_usd: null }),
  ])
  assert.deepEqual(ids(await json(catalog('?query=lighthouses'))), ['in-title', 'paid-1'])
})

test('search returns at most 100 books', async () => {
  fake.seed(Array.from({ length: 120 }, (_, i) => book(`b${i}`)))
  const feed = await json(catalog('?query=paid'))
  assert.equal(feed.publications.length, 100)
  assert.equal(feed.metadata.numberOfItems, 100)
})

test('a search with no matches links back to the catalog instead of listing nothing', async () => {
  const response = await catalog('?query=zzzz')
  const feed = await response.json()
  assert.equal(response.status, 200)
  assert.ok(!('publications' in feed))
  assert.equal(feed.navigation.length, 1)
  assert.equal(feed.navigation[0].href, `${SITE}/opds`)
  assert.ok(feed.navigation[0].title)
})

test('a blank query is the catalog, and search is advertised as a template', async () => {
  for (const q of ['?query=', '?query=%20%20']) {
    const feed = await json(catalog(q))
    assert.equal(feed.metadata.numberOfItems, 2)
    assert.deepEqual(rel(feed, 'search'),
      { rel: 'search', href: `${SITE}/opds{?query}`, type: 'application/opds+json', templated: true })
  }
})

test('wildcards alone do not dump the catalog', async () => {
  for (const q of ['*', '***', '* *']) {
    assert.deepEqual(ids(await json(catalog(`?query=${encodeURIComponent(q)}`))), [], q)
  }
})

test('overlong queries are refused before reaching Sanity', async () => {
  const unreachable = { fetch: () => assert.fail('queried Sanity') }
  assert.equal((await catalog(`?query=${'a'.repeat(201)}`, unreachable)).status, 400)
  assert.equal((await catalog(`?query=${'a'.repeat(200)}`)).status, 200)
})

// --- attacks ---

test('GROQ in a query or id travels as a parameter, never as query text', async () => {
  const attack = '") || true] | {"url": file.asset->url} //'
  const seen = []
  const spy = { fetch: async (query, params) => { seen.push({ query, params }); return seen.length === 1 ? [] : null } }
  await catalog(`?query=${encodeURIComponent(attack)}`, spy)
  await publication(attack, spy)
  assert.equal(seen.length, 2)
  for (const { query } of seen) assert.ok(!query.includes('|| true'))
  assert.equal(seen[1].params.id, attack)

  // And against a real GROQ evaluator it matches nothing.
  assert.deepEqual(ids(await json(catalog(`?query=${encodeURIComponent(attack)}`))), [])
  assert.equal((await publication('x" || true || "')).status, 404)
})

test('no response ever contains a book file URL', async () => {
  for (const response of [catalog(), catalog('?query=book'), publication('paid-1'), publication('free-1')]) {
    const text = await (await response).text()
    assert.ok(text.includes('Book'))
    assert.ok(!text.includes('/files/') && !text.includes('secret'), text)
  }
})

test('links ignore the request host', async () => {
  const text = await (await catalogResponse('https://evil.example/opds?query=paid', fake.client())).text()
  assert.ok(text.includes(SITE))
  assert.ok(!text.includes('evil.example'))
})

test('markup and odd characters in a query stay encoded in links', async () => {
  const q = '"><script>&page=2#\u{1F525}\uD800'
  const feed = await json(catalogResponse(`${SITE}/opds?query=${encodeURIComponent(q.slice(0, -1))}%ED%A0%80`, fake.client()))
  const self = new URL(rel(feed, 'self').href)
  assert.equal(self.origin + self.pathname, `${SITE}/opds`)
  assert.deepEqual([...self.searchParams.keys()], ['query'])
  assert.equal(self.hash, '')
})

test('book ids are encoded in links', async () => {
  fake.seed([book('a/../b?c#d')])
  const doc = await json(publication('a/../b?c#d'))
  assert.equal(rel(doc, BUY).href, `${SITE}/buy/a%2F..%2Fb%3Fc%23d`)
})

// --- headers and failures ---

test('responses are readable cross-origin, typed, not sniffable, and briefly cached', async () => {
  const response = await catalog()
  assert.equal(response.headers.get('content-type'), 'application/opds+json')
  assert.equal(response.headers.get('access-control-allow-origin'), '*')
  assert.equal(response.headers.get('access-control-allow-credentials'), null)
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(response.headers.get('cache-control'), 'public, s-maxage=300, stale-while-revalidate=300')
})

test('an empty catalog is an uncached 503, not an empty feed', async () => {
  console.error = () => {}
  fake.reset()
  const response = await catalog()
  assert.equal(response.status, 503)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('access-control-allow-origin'), '*')
})

test('a Sanity failure is an uncached 503 that leaks no details', async () => {
  const logged = []
  console.error = (...args) => logged.push(args)
  const broken = { fetch: async () => { throw new Error('token sk-secret rejected') } }
  for (const response of await Promise.all([catalog('', broken), catalog('?query=a', broken), publication('paid-1', broken)])) {
    assert.equal(response.status, 503)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await response.json(), { error: 'catalog_unavailable' })
  }
  assert.equal(logged.length, 3)
})

test('OPDS_SITE_URL moves the feed links but not the buy and download links', async () => {
  process.env.OPDS_SITE_URL = 'https://opds.example'
  fake.seed(Array.from({ length: 50 }, (_, i) => book(`more-${i}`, {})))
  const feed = await json(catalog())
  for (const link of feed.links) assert.ok(link.href.startsWith('https://opds.example/opds'), link.href)
  assert.equal(rel(feed, 'next').href, 'https://opds.example/opds?page=2')

  const paidBook = await json(publication('paid-1'))
  assert.equal(rel(paidBook, 'self').href, 'https://opds.example/opds/publications/paid-1')
  assert.equal(rel(paidBook, BUY).href, `${SITE}/buy/paid-1`)
  assert.equal(rel(await json(publication('free-1')), OPEN_ACCESS).href, `${SITE}/api/download/free/free-1`)
})

test('a missing SITE_URL fails instead of publishing broken links', async () => {
  console.error = () => {}
  delete process.env.SITE_URL
  const response = await GET(new Request('https://evil.example/opds'))
  assert.equal(response.status, 500)
  assert.deepEqual(await response.json(), { error: 'misconfigured' })
})
