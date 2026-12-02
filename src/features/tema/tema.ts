// Tema da interface. A escolha fica no perfil (vale em todos os aparelhos) e num cookie,
// lido por um script antes da primeira pintura da tela para não "piscar" o tema errado.

export const TEMAS = ['claro', 'escuro', 'automatico'] as const
export type Tema = (typeof TEMAS)[number]

export const COOKIE_TEMA = 'bussola-tema'

export function ehTema(valor: unknown): valor is Tema {
  return typeof valor === 'string' && (TEMAS as readonly string[]).includes(valor)
}

export const ROTULO_TEMA: Record<Tema, string> = {
  claro: 'Claro',
  escuro: 'Escuro',
  automatico: 'Automático',
}

/** Script inline do <head>: aplica a classe .dark antes de pintar a página. */
export const SCRIPT_TEMA = `(function(){try{var m=document.cookie.match(/(?:^|; )${COOKIE_TEMA}=([^;]+)/);var t=m?decodeURIComponent(m[1]):'automatico';var d=t==='escuro'||(t!=='claro'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var e=document.documentElement;e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light'}catch(_){}})()`

/** Aplica o tema na página atual (usado no navegador). */
export function aplicarTema(tema: Tema) {
  const escuro =
    tema === 'escuro' ||
    (tema === 'automatico' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const raiz = document.documentElement
  raiz.classList.toggle('dark', escuro)
  raiz.style.colorScheme = escuro ? 'dark' : 'light'
}

/** Grava o cookie do tema por 1 ano (usado no navegador). */
export function gravarCookieTema(tema: Tema) {
  document.cookie = `${COOKIE_TEMA}=${tema}; path=/; max-age=31536000; samesite=lax`
}
