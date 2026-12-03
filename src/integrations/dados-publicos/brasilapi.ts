// Consulta de dados públicos gratuitos (BrasilAPI, com ViaCEP de reserva), feita pelo navegador.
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
  socios: { nome: string; qualificacao: string }[]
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
const titulo = (v: string) =>
  v
    .toLowerCase()
    .replace(/(^|\s)\S/g, (l) => l.toUpperCase())
    .replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (p) => p.toLowerCase())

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

export async function consultarCnpj(cnpj: string): Promise<DadosCnpj | null> {
  const c = cnpj.toUpperCase().replace(/[^0-9A-Z]/g, '')
  if (c.length !== 14 || !/^\d+$/.test(c)) return null // a BrasilAPI ainda não consulta o CNPJ alfanumérico
  const b = await buscarJson(`https://brasilapi.com.br/api/cnpj/v1/${c}`)
  if (!b || !texto(b.razao_social)) return null
  const tipoLogradouro = texto(b.descricao_tipo_de_logradouro)
  const logradouro = texto(b.logradouro)
  const ddd = texto(b.ddd_telefone_1).replace(/\D/g, '')
  const socios = Array.isArray(b.qsa)
    ? (b.qsa as Record<string, unknown>[]).map((s) => ({
        nome: titulo(texto(s.nome_socio)),
        qualificacao: texto(s.qualificacao_socio),
      }))
    : []
  return {
    razaoSocial: texto(b.razao_social),
    nomeFantasia: texto(b.nome_fantasia),
    cnae: [texto(String(b.cnae_fiscal ?? '')), texto(b.cnae_fiscal_descricao)]
      .filter(Boolean)
      .join(' – '),
    email: texto(b.email).toLowerCase(),
    telefone: ddd.length >= 10 ? ddd : '',
    dataAbertura: texto(b.data_inicio_atividade) || null,
    situacao: texto(b.descricao_situacao_cadastral),
    cep: texto(String(b.cep ?? '')).replace(/\D/g, ''),
    logradouro: titulo([tipoLogradouro, logradouro].filter(Boolean).join(' ')),
    numero: texto(b.numero),
    complemento: titulo(texto(b.complemento)),
    bairro: titulo(texto(b.bairro)),
    cidade: titulo(texto(b.municipio)),
    uf: texto(b.uf).toUpperCase(),
    socios,
  }
}
