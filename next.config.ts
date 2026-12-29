import type { NextConfig } from 'next'

/**
 * Cabeçalhos de segurança em todas as respostas (Módulo 17).
 * - Ninguém coloca a Bússola dentro de outro site (clickjacking).
 * - O navegador não "adivinha" o tipo de arquivo e não envia o endereço completo para outros sites.
 * - Câmera e localização desligadas; microfone só no próprio site (voz do Jarvis).
 */
const cabecalhosSeguranca = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)',
  },
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Na Cloudflare não há otimizador de imagens da Vercel; as imagens (logos) já vêm no tamanho certo.
  images: { unoptimized: true },
  async headers() {
    return [{ source: '/:path*', headers: cabecalhosSeguranca }]
  },
  // Desligados na Cloudflare (Módulo 49, D189): o adaptador OpenNext ainda não completa as telas
  // pré-montadas do cacheComponents (entregava só o esqueleto). Sem ele, cada tela é montada pelo
  // servidor a cada acesso; os <Suspense> continuam carregando em partes.
  cacheComponents: false,
  // Importação de extratos de comissão (até 5.000 linhas) passa por Server Action.
  experimental: {
    serverActions: { bodySizeLimit: '3mb' },
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig
