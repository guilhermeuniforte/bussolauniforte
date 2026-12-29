import { defineCloudflareConfig } from '@opennextjs/cloudflare'
import staticAssetsIncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache'

/**
 * Hospedagem na Cloudflare Workers (Módulo 49, D189) pelo adaptador OpenNext.
 * A Bússola não usa "use cache": as páginas pré-montadas no build ficam nos arquivos estáticos
 * (somente leitura) e o resto é montado a cada acesso, como na Vercel.
 */
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
  enableCacheInterception: false,
})
