// Consulta de dados públicos gratuitos. CEP: BrasilAPI com ViaCEP de reserva, pelo navegador.
// CNPJ: pelo servidor do sistema, com BrasilAPI e CNPJ.ws de reserva (ver cnpj-servidor.ts).
// Se o serviço estiver fora ou não tiver o dado (ex.: CNPJ alfanumérico novo), devolve null e o
// usuário digita à mão.

export type Endereco = {
  cep: string
  logradouro: string
  bairro: string
  cidade: string
  uf: string
  numero?: string
  complemento?: string
}

export type DadosCnpj = Endereco & {
  razaoSocial: string
  nomeFantasia: string
  cnae: string
  email: string
  telefone: string
  dataAbertura: string | null
  situacao: string
  inscricaoEstadual: string
  socios: SocioReceita[]
  /** Extras para a consulta do Início (Módulo 44). */
  naturezaJuridica?: string
  porte?: string
  capitalSocial?: number | null
  cnaesSecundarios?: string[]
}

/** Sócio do quadro societário. Empresa sócia vem com o CNPJ; de pessoa, a Receita esconde parte do CPF. */
export type SocioReceita = {
  nome: string
  qualificacao: string
  tipo: 'pf' | 'pj'
  documento: string | null
}

async function buscarJson(url: string, ms = 8000): Promise<Record<string, unknown> | null> {
  const controle = new AbortController()
  const tempo = setTimeout(() => controle.abort(), ms)
  try {
    const r = await fetch(url, { signal: controle.signal })
    if (!r.ok) return null
    return (await r.json()) as Record<string, unknown>
  } catch {
    return null
  } finally {
    clearTimeout(tempo)
  }
}

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
export async function consultarCep(cep: string): Promise<Endereco | null> {
  const d = cep.replace(/\D/g, '')
  if (d.length !== 8) return null
  const b = await buscarJson(`https://brasilapi.com.br/api/cep/v2/${d}`)
  if (b && texto(b.city)) {
    return {
      cep: d,
      logradouro: texto(b.street),
      bairro: texto(b.neighborhood),
      cidade: texto(b.city),
      uf: texto(b.state),
    }
  }
  const v = await buscarJson(`https://viacep.com.br/ws/${d}/json/`)
  if (v && !v.erro && texto(v.localidade)) {
    return {
      cep: d,
      logradouro: texto(v.logradouro),
      bairro: texto(v.bairro),
      cidade: texto(v.localidade),
      uf: texto(v.uf),
    }
  }
  return null
}

/** CNPJ: consultado pelo servidor do sistema (/api/consulta/cnpj), que tenta mais de uma fonte. */
export async function consultarCnpj(cnpj: string): Promise<DadosCnpj | null> {
  const c = cnpj.toUpperCase().replace(/[^0-9A-Z]/g, '')
  if (c.length !== 14) return null
  try {
    const r = await fetch(`/api/consulta/cnpj/${c}`)
    if (!r.ok) return null
    return (await r.json()) as DadosCnpj
  } catch {
    return null
  }
}
