import Link from 'next/link'
import Footer from '@components/footer'
import CatalogListing from '@components/CatalogListing'
import type { Book } from '@components/CatalogListing'
import styles from '@styles/Home.module.css'
import { searchBooks } from '@lib/searchBooks'
import { createSanityClient } from '@repo/sanity-client'
import type { GetServerSideProps } from 'next'

const sanity = createSanityClient({ useCdn: false })

interface SearchProps {
  q: string
  books: Book[]
}

const Search = ({ q, books }: SearchProps) => (
  <div className={styles.container}>
    <main className={styles.main}>
      <h1 className={styles.title}>
        <Link href="/"><span className="logo">BRIET</span></Link> Bookmarket
      </h1>

      <form action="/search" method="get" className={styles.searchForm}>
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Title, author, keyword…"
          aria-label="Search the BRIET catalog"
        />
        <button type="submit">Search</button>
      </form>

      {q && (
        <p style={{ textAlign: 'center' }}>
          {books.length} {books.length === 1 ? 'result' : 'results'} for <strong>&quot;{q}&quot;</strong>
        </p>
      )}

      {books.map(book => <CatalogListing book={book} key={book._id} />)}

      <h2><Link href="/">← Back to Featured Collections</Link></h2>
    </main>
    <Footer />
  </div>
)

Search.displayName = 'Search'

export default Search

export const getServerSideProps: GetServerSideProps<SearchProps> = async ({ query }) => {
  const q = (Array.isArray(query.q) ? query.q[0] : query.q ?? '').trim()
  const books = await searchBooks(sanity, q)

  return { props: { q, books } }
}
