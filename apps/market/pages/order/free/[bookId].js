import sanity, { purchasableFilter } from '@repo/sanity-client'

import Head from '@components/head.jsx'
import Footer from '@components/footer'
import Link from 'next/link'

import styles from '@styles/Home.module.css'

const singleBookQuery = `
  *[_type == "book" && _id == $id && price_usd == 0 && ${purchasableFilter}] {
    _id,
    isPunctumBook,
    "hasFile": defined(file.asset->url),
  }[0]
`

const OrderPage = ({ book }) => {
  return (
    <div className={styles.container}>
      <Head>
        <title>{`Phoenix Bookmarket: Order Placed`}</title>
      </Head>

      <main className={styles.main}>
        <h1 className={styles.title}>
          <Link href="/"><span className="logo">BRIET</span></Link> Order Complete
        </h1>

        {book.hasFile ? (
          <a className={styles.downloadbutton} href={`/api/download/free/${book._id}`}>
            Download your book
          </a>
        ) : (
          <p className={styles.description}>
            This download is currently unavailable. Please contact <a href="mailto:help@briet.app">help@briet.app</a>.
          </p>
        )}

        {book.isPunctumBook
        ? <p>This is a <Link href="https://punctumbooks.com">punctum</Link> ebook. All punctum books are free, and BRIET aims to make them even more accessible to public libaries. Still: please consider <Link href="https://punctumbooks.com/support/">donating to punctum</Link>.</p>
        : <p>Note that this book is free, but is still subject to the terms of <a href="https://controlleddigitallending.org">Controlled Digital Lending</a> when acquired via BRIET.</p>
        }

        <p className={styles.ordernote}>If you have any questions or need to make changes, email <a href="mailto:help@briet.app">help@briet.app</a>.</p>
      </main>

      <Footer/>
    </div>
  )
}

export const getServerSideProps = async ({ params }) => {
  const book = await sanity.fetch(singleBookQuery, { id: params.bookId })

  if (!book) {
    return {
      notFound: true,
    }
  }

  return {
    props: {
      book
    }
  }
}

export default OrderPage
