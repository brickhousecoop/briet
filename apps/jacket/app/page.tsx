import Image from 'next/image'
import { Inter } from 'next/font/google'
import { BsRssFill } from 'react-icons/bs'
import styles from './page.module.css'

const inter = Inter({ subsets: ['latin'] })

export default function Home() {
  return (
    <main className={styles.main}>
      <div className={styles.description}>
        <p>
          Ebooks, for libraries, <strong>for keeps</strong>.
        </p>
        <div>
          <a
            href="https://thebrick.house"
            target="_blank"
          >
            From{' '}
            <Image
              src="/brickhouse_logo.svg"
              alt="Brich House Logo"
              className={styles.vercelLogo}
              width={150}
              height={24}
              priority
            />
          </a>
        </div>
      </div>

      <div className={styles.center}>
        <Image
          className={styles.logo}
          src="/briet_logo.svg"
          alt="BRIET Logo"
          width={300}
          height={100}
          priority
        />
      </div>

      <h2 className={inter.className}>BRIET is four interwoven applications:</h2>

      <div className={styles.grid}>
        <a
          href="https://tagger.briet.app"
          className={styles.card}
        >
          <h2 className={inter.className}>
            Tagger <span>-&gt;</span>
          </h2>
          <p className={styles.tag}>BY INVITATION ONLY</p>
          <p className={inter.className}>
            Authors and publishers upload and tag their e-books with library-friendly metadata
          </p>
        </a>

        <a
          href="https://server.briet.app"
          className={styles.card}
        >
          <h2 className={inter.className}>
            <BsRssFill /> Server <span>-&gt;</span>
          </h2>
          <p className={styles.tag}>FOR MACHINES ONLY</p>
          <p className={inter.className}>
            Run a catalog? Ingest our open feed of books, powered by BookServer
          </p>
        </a>

        <a
          href="https://market.phoenixbooks.org"
          className={styles.card}
        >
          <h2 className={inter.className}>
            Market <span>-&gt;</span>
          </h2>
          <p className={styles.tag}>OPEN TO ALL LIBRARIANS</p>
          <p className={inter.className}>
            Librarians browse for e-books and easily add them to their catalog
          </p>
        </a>

        <a
          href="https://reader.briet.app"
          className={styles.card}
        >
          <h2 className={inter.className}>
            Reader <span>-&gt;</span>
          </h2>
          <p className={styles.tag}>FOR ALL PATRONS</p>
          <p className={inter.className}>
            Whitelabel hosted reader software for patrons to access their borrowed ebooks
          </p>
        </a>
      </div>
      <footer>
        <h2 className={inter.className}>
          Contact
        </h2>
        <p className={inter.className}><a href="mailto:help@briet.app">help@briet.app</a> ❦ <a href="https://thebrick.house/briet/">more info</a></p>
      </footer>
    </main>
  )
}
