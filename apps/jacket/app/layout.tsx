import { Analytics as VercelAnalytics } from '@vercel/analytics/react'
import Fathom from '@/components/fathom'

import './globals.css'

export const metadata = {
  title: 'Phoenix Library Service',
  metadataBase: new URL('https://phoenixbooks.org'),
  icons: { icon: '/phoenix-pixels.png' },
  openGraph: { images: [{ url: '/phoenix-pixels.png', alt: 'Phoenix Library Service' }] },
  description: 'Ebooks, for libraries, for keeps.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        <Fathom />
        {children}
        <VercelAnalytics />
      </body>
    </html>
  )
}
