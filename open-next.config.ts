import { defineCloudflareConfig } from '@opennextjs/cloudflare'

/**
 * Hospedagem na Cloudflare Workers (Módulo 49, D189) pelo adaptador OpenNext.
 * Sem cache incremental: a Bússola não usa "use cache" e as telas com carregamento parcial
 * (cacheComponents) precisam ser montadas pelo servidor a cada acesso. Com a casca guardada em
 * cache, o OpenNext entregava só o esqueleto, sem os dados.
 */
export default defineCloudflareConfig({})
