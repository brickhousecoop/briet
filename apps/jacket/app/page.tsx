import Image from 'next/image'
import { BsRssFill } from 'react-icons/bs'
import styles from './page.module.css'

const services = [
  {
    name: 'Phoenix Archive Foundry',
    href: 'https://ebookmaker.phoenixbooks.org',
    audience: 'By invitation only',
    description: 'A free service for creating EPUBs straight from your Ghost or WordPress CMS.',
  },
  {
    name: 'Tagger',
    href: 'https://tagger.briet.app',
    audience: 'By invitation only',
    description: 'Authors and publishers upload and tag their e-books with library-friendly metadata.',
  },
  {
    name: 'OPDS feed',
    href: 'https://server.briet.app',
    icon: <BsRssFill aria-hidden="true" />,
    audience: 'For machines only',
    description: 'Run a catalog? Ingest our open feed of books, powered by BookServer.',
  },
  {
    name: 'Bookmarket',
    href: 'https://market.phoenixbooks.org',
    audience: 'Open to all librarians',
    description: 'Librarians browse for e-books and easily add them to their catalog.',
  },
  {
    name: 'Lenny',
    href: 'https://lenny.phoenixbooks.org',
    audience: 'For all patrons',
    description: 'A built-in Thorium reader for your patrons to access their borrowed books.',
  },
]

export default function Home() {
  return (
    <main className={styles.main}>
      <header className={styles.description}>
        <p>Ebooks, for libraries, <strong>for keeps</strong>.</p>
        <a href="https://flaminghydra.com">From <strong>Flaming Hydra</strong></a>
      </header>

      <div className={styles.center}>
        <Image src="/phoenix-pixels.png" alt="" width={960} height={955} preload />
        <div>
          <h1>Phoenix Library Service</h1>
          <p>
            Phoenix<sup>1</sup> is an end-to-end suite of tools for publishing, distribution,
            sales, storage, and controlled lending of fully ownable e-books for libraries.
          </p>
          <p><sup>1</sup> formerly BRIET</p>
        </div>
      </div>

      <div className={styles.grid}>
        {services.map(({ name, href, icon, audience, description }) => (
          <a key={href} href={href} className={styles.card}>
            <h2>{icon} {name} <span aria-hidden="true">→</span></h2>
            <p className={styles.tag}>{audience}</p>
            <p>{description}</p>
          </a>
        ))}
      </div>

      <footer>
        <h2>Contact</h2>
        <p>
          <a href="mailto:help@phoenixbooks.org">help@phoenixbooks.org</a>
          {' ❦ '}
          <a href="https://thebrick.house/briet/">more info</a>
        </p>
      </footer>
    </main>
  )
}
