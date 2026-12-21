import styles from '@/styles/Home.module.css'
import Link from 'next/link'

const BrietFooter = () =>
  <footer className={styles.footer}>
    <Link href="/">Phoenix Library Service</Link>
    ¶
    <Link href="/about">About</Link>
    ¶
    <Link href="mailto:help@phoenixbooks.org">Contact</Link>
  </footer>

BrietFooter.displayName = 'BrietFooter'

export default BrietFooter
