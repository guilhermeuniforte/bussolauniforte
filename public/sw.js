/*
 * Service worker da Bússola.
 * - Abre rápido: guarda só arquivos estáticos (JS/CSS do build, ícones, fontes).
 * - Sem internet: mostra a página /offline.
 * - NUNCA guarda páginas com dados nem respostas de API/Supabase (LGPD: nada de cliente no aparelho).
 * - Já recebe notificações push (usadas a partir do Módulo 7).
 */
const VERSAO = 'bussola-v1'
const ESTATICO = `${VERSAO}-estatico`
const PRE_CACHE = [
  '/offline',
  '/icons/icone-192.png',
  '/icons/icone-512.png',
  '/marca/bussola-icone.png',
]

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(ESTATICO).then((cache) => cache.addAll(PRE_CACHE)))
  self.skipWaiting()
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(nomes.filter((n) => !n.startsWith(VERSAO)).map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  )
})

function ehEstatico(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/marca/') ||
    /\.(?:woff2?|ttf)$/.test(url.pathname)
  )
}

self.addEventListener('fetch', (evento) => {
  const { request } = evento
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Navegação: sempre da rede; sem internet, a página offline.
  if (request.mode === 'navigate') {
    evento.respondWith(fetch(request).catch(() => caches.match('/offline')))
    return
  }

  // Arquivos estáticos com nome versionado: do cache, buscando na rede só na primeira vez.
  if (ehEstatico(url)) {
    evento.respondWith(
      caches.match(request).then(
        (guardado) =>
          guardado ||
          fetch(request).then((resposta) => {
            if (resposta.ok) {
              const copia = resposta.clone()
              caches.open(ESTATICO).then((cache) => cache.put(request, copia))
            }
            return resposta
          }),
      ),
    )
  }
  // Todo o resto (dados, API, Supabase): direto da rede, sem guardar.
})

// --- Notificações push (Módulo 7) -------------------------------------------------
self.addEventListener('push', (evento) => {
  let dados = {}
  try {
    dados = evento.data ? evento.data.json() : {}
  } catch {
    dados = { titulo: 'Bússola', mensagem: evento.data ? evento.data.text() : '' }
  }
  evento.waitUntil(
    self.registration.showNotification(dados.titulo || 'Bússola', {
      body: dados.mensagem || '',
      icon: '/icons/icone-192.png',
      badge: '/icons/icone-192.png',
      data: { link: dados.link || '/' },
      tag: dados.tag,
    }),
  )
})

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  const destino = new URL(evento.notification.data?.link || '/', self.location.origin).href
  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
      const aberta = janelas.find((j) => j.url.startsWith(self.location.origin))
      if (aberta) {
        aberta.navigate(destino)
        return aberta.focus()
      }
      return self.clients.openWindow(destino)
    }),
  )
})
