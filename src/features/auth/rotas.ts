// Regras de rota usadas pelo proxy e pelas telas de login. Sem dependências do Next,
// para poder testar com Vitest.

/** Páginas abertas sem sessão. */
const ROTAS_PUBLICAS = ['/entrar', '/esqueci-senha', '/auth/confirmar', '/offline', '/instalar']

/** Páginas que exigem sessão, mas que o usuário acessa logo depois do link de convite. */
const ROTAS_DE_SENHA = ['/definir-senha']

function casa(caminho: string, rotas: string[]) {
  return rotas.some((r) => caminho === r || caminho.startsWith(`${r}/`))
}

export function ehRotaPublica(caminho: string) {
  return casa(caminho, ROTAS_PUBLICAS)
}

export function ehRotaDeSenha(caminho: string) {
  return casa(caminho, ROTAS_DE_SENHA)
}

/**
 * Destino depois do login. Só aceita caminhos internos (começando com uma única "/"),
 * para o link não poder mandar o usuário para outro site.
 */
export function destinoSeguro(destino: string | null | undefined, padrao = '/') {
  if (!destino || !destino.startsWith('/') || destino.startsWith('//') || destino.includes('\\')) {
    return padrao
  }
  if (ehRotaPublica(destino)) return padrao
  return destino
}

export type TipoLink = 'invite' | 'recovery'

/** Link que o admin envia: abre /auth/confirmar; o botão de lá valida o token e leva a "definir senha". */
export function montarLinkConfirmacao(origem: string, tokenHash: string, tipo: TipoLink) {
  const url = new URL('/auth/confirmar', origem)
  url.searchParams.set('token_hash', tokenHash)
  url.searchParams.set('type', tipo)
  return url.toString()
}
