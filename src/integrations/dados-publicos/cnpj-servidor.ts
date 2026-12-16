import 'server-only'
import type { DadosCnpj, SocioReceita } from './brasilapi'

// Consulta de CNPJ feita no servidor: BrasilAPI e, se ela recusar (limite de uso, fora do ar),
// a CNPJ.ws pública. As duas são gratuitas e sem chave. O CNPJ alfanumérico ainda não é
// atendido por elas: devolve null e o usuário preenche à mão.

async function buscarJson(url: string, ms = 8000): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(ms),
      headers: { accept: 'application/json', 'user-agent': 'Bussola-Uniforte/1.0' },
      cache: 'no-store',
    })
    if (!r.ok) return null
    return (await r.json()) as Record<string, unknown>
  } catch {
    return null
  }
}

const texto = (v: unknown) =>
  typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : ''
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
export const titulo = (v: string) =>
  v
    .toLowerCase()
    .replace(/(^|\s)\S/g, (l) => l.toUpperCase())
    .replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (p) => p.toLowerCase())

function socio(
  nome: string,
  qualificacao: string,
  empresa: boolean,
  documento: string,
): SocioReceita {
  const doc = documento.toUpperCase().replace(/[^0-9A-Z]/g, '')
  return {
    // Empresa mantém a razão social como está; pessoa vai para "Nome Sobrenome".
    nome: empresa ? nome : titulo(nome),
    qualificacao,
    tipo: empresa ? 'pj' : 'pf',
    documento: empresa && doc.length === 14 ? doc : null,
  }
}

export function deBrasilApi(b: Record<string, unknown>): DadosCnpj | null {
  if (!texto(b.razao_social)) return null
  const ddd = texto(b.ddd_telefone_1).replace(/\D/g, '')
  return {
    razaoSocial: texto(b.razao_social),
    nomeFantasia: texto(b.nome_fantasia),
    cnae: [texto(b.cnae_fiscal), texto(b.cnae_fiscal_descricao)].filter(Boolean).join(' – '),
    email: texto(b.email).toLowerCase(),
    telefone: ddd.length >= 10 ? ddd : '',
    dataAbertura: texto(b.data_inicio_atividade) || null,
    situacao: texto(b.descricao_situacao_cadastral),
    cep: texto(b.cep).replace(/\D/g, ''),
    logradouro: titulo(
      [texto(b.descricao_tipo_de_logradouro), texto(b.logradouro)].filter(Boolean).join(' '),
    ),
    numero: texto(b.numero),
    complemento: titulo(texto(b.complemento)),
    bairro: titulo(texto(b.bairro)),
    cidade: titulo(texto(b.municipio)),
    uf: texto(b.uf).toUpperCase(),
    inscricaoEstadual: '',
    naturezaJuridica: texto(b.natureza_juridica),
    porte: texto(b.porte) || texto(b.descricao_porte),
    capitalSocial: typeof b.capital_social === 'number' ? b.capital_social : null,
    cnaesSecundarios: Array.isArray(b.cnaes_secundarios)
      ? (b.cnaes_secundarios as Record<string, unknown>[])
          .filter((c) => Number(c.codigo) > 0)
          .map((c) => [texto(c.codigo), texto(c.descricao)].filter(Boolean).join(' – '))
      : [],
    socios: Array.isArray(b.qsa)
      ? (b.qsa as Record<string, unknown>[]).map((s) =>
          socio(
            texto(s.nome_socio),
            texto(s.qualificacao_socio),
            Number(s.identificador_de_socio) === 1,
            texto(s.cnpj_cpf_do_socio),
          ),
        )
      : [],
  }
}

export function deCnpjWs(w: Record<string, unknown>): DadosCnpj | null {
  if (!texto(w.razao_social)) return null
  const e = obj(w.estabelecimento)
  const atividade = obj(e.atividade_principal)
  const ddd = texto(e.ddd1).replace(/\D/g, '')
  const tel = texto(e.telefone1).replace(/\D/g, '')
  const ies = Array.isArray(e.inscricoes_estaduais)
    ? (e.inscricoes_estaduais as Record<string, unknown>[])
    : []
  const uf = texto(obj(e.estado).sigla).toUpperCase()
  const ie =
    ies.find((i) => i.ativo && texto(obj(i.estado).sigla).toUpperCase() === uf) ??
    ies.find((i) => i.ativo)
  return {
    razaoSocial: texto(w.razao_social),
    nomeFantasia: texto(e.nome_fantasia),
    cnae: [texto(atividade.subclasse), texto(atividade.descricao)].filter(Boolean).join(' – '),
    email: texto(e.email).toLowerCase(),
    telefone: ddd && tel ? `${ddd}${tel}` : '',
    dataAbertura: texto(e.data_inicio_atividade) || null,
    situacao: texto(e.situacao_cadastral),
    cep: texto(e.cep).replace(/\D/g, ''),
    logradouro: titulo([texto(e.tipo_logradouro), texto(e.logradouro)].filter(Boolean).join(' ')),
    numero: texto(e.numero),
    complemento: titulo(texto(e.complemento)),
    bairro: titulo(texto(e.bairro)),
    cidade: titulo(texto(obj(e.cidade).nome)),
    uf,
    inscricaoEstadual: ie ? texto(ie.inscricao_estadual) : '',
    naturezaJuridica: texto(obj(w.natureza_juridica).descricao),
    porte: texto(obj(w.porte).descricao),
    capitalSocial: Number(texto(w.capital_social)) || null,
    cnaesSecundarios: Array.isArray(e.atividades_secundarias)
      ? (e.atividades_secundarias as Record<string, unknown>[]).map((a) =>
          [texto(a.subclasse), texto(a.descricao)].filter(Boolean).join(' – '),
        )
      : [],
    socios: Array.isArray(w.socios)
      ? (w.socios as Record<string, unknown>[]).map((s) =>
          socio(
            texto(s.nome),
            texto(obj(s.qualificacao_socio).descricao),
            /jur[ií]dica/i.test(texto(s.tipo)),
            texto(s.cpf_cnpj_socio),
          ),
        )
      : [],
  }
}

export async function consultarCnpjServidor(cnpj: string): Promise<DadosCnpj | null> {
  const c = cnpj.toUpperCase().replace(/[^0-9A-Z]/g, '')
  if (c.length !== 14 || !/^\d+$/.test(c)) return null
  const b = await buscarJson(`https://brasilapi.com.br/api/cnpj/v1/${c}`)
  const deB = b ? deBrasilApi(b) : null
  if (deB) return deB
  const w = await buscarJson(`https://publica.cnpj.ws/cnpj/${c}`)
  return w ? deCnpjWs(w) : null
}

/**
 * Consulta completa para o cadastro automático (16/12/2026): BrasilAPI e, para a inscrição
 * estadual (que a BrasilAPI não traz), a CNPJ.ws. Campos vazios de uma são completados pela outra.
 */
export async function consultarCnpjCompleto(cnpj: string): Promise<DadosCnpj | null> {
  const c = cnpj.toUpperCase().replace(/[^0-9A-Z]/g, '')
  if (c.length !== 14 || !/^\d+$/.test(c)) return null
  const b = await buscarJson(`https://brasilapi.com.br/api/cnpj/v1/${c}`)
  const deB = b ? deBrasilApi(b) : null
  const w = await buscarJson(`https://publica.cnpj.ws/cnpj/${c}`)
  const deW = w ? deCnpjWs(w) : null
  if (!deB) return deW
  if (!deW) return deB
  const juntos = { ...deB }
  for (const k of Object.keys(deW) as (keyof DadosCnpj)[]) {
    const atual = juntos[k]
    if ((atual === '' || atual === null || (Array.isArray(atual) && !atual.length)) && deW[k])
      (juntos as Record<string, unknown>)[k] = deW[k]
  }
  return juntos
}
