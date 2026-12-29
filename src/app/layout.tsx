import type { Metadata, Viewport } from 'next'
import { SCRIPT_TEMA } from '@/features/tema/tema'
import { RegistrarServiceWorker } from '@/features/pwa/registrar-sw'
import './globals.css'

// Todas as telas são montadas pelo servidor a cada acesso (Módulo 49, D189: sem cacheComponents
// na Cloudflare). Nada é pré-montado no build, que não tem as variáveis secretas.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { default: 'Bússola', template: '%s · Bússola' },
  description: 'Gestão da corretora: clientes, apólices, renovações e comissões.',
  applicationName: 'Bússola',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'Bússola', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#26265B' },
    { media: '(prefers-color-scheme: dark)', color: '#14143A' },
  ],
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/* Aplica o tema escolhido antes da primeira pintura (sem "piscar"). */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="min-h-dvh antialiased">
        {children}
        <RegistrarServiceWorker />
      </body>
    </html>
  )
}
