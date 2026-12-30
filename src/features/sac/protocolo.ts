// Módulo 51 — dados do SacWeb (D191). A aba do SacWeb emite cada relatório, lê o Excel e manda as
// linhas (cabeçalho + dados) para a página /configuracoes/sac. Aqui ficam as regras puras: quem é quem,
// conversão de datas e números do Excel e o formato de cada tabela sac_*. Testadas em protocolo.test.ts.
import { z } from 'zod'

export const ORIGEM_SAC = 'https://datasetparceiros.com.br'

/** Relatórios usados (código no "Meus Relatórios" do SAC). */
export const RELATORIOS = {
  cotacoes: { codigo: 382, rotulo: 'Cotações', porPeriodo: true },
  propostas: { codigo: 343, rotulo: 'Propostas', porPeriodo: true },
  apolices: { codigo: 124, rotulo: 'Apólices ativas', porPeriodo: false },
  documentos: { codigo: 429, rotulo: 'Apólices, endossos e faturas', porPeriodo: true },
  cancelamentos: { codigo: 320, rotulo: 'Endossos e cancelamentos', porPeriodo: true },
  comissoes: { codigo: 96, rotulo: 'Comissões de corretor', porPeriodo: true },
  comissoes_gestor: { codigo: 111, rotulo: 'Comissões de gestor', porPeriodo: true },
} as const
export type TipoSac = keyof typeof RELATORIOS

export type Produtor = {
  codigo: string
  papel: 'corretor' | 'gestor'
  usuario_id: string
  nomes: string[]
}

export const semAcento = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()

/** "MARCO TULIO FERREIRA # P8" → { nome: "MARCO TULIO FERREIRA", codigo: "P8" } */
export function separarCodigo(texto: string | null | undefined) {
  const t = semAcento(texto ?? '')
  const m = /^(.*?)\s*#\s*([A-Z]\d{1,5})$/.exec(t)
  return m ? { nome: m[1].trim(), codigo: m[2] } : { nome: t, codigo: null }
}

/**
 * Usuário da Bússola para um nome do SAC. Pelo código (# P40) quando vem; senão pelo nome, exato ou
 * seguido de complemento ("GUILHERME GOMES - TECNICO"). Só o papel pedido (corretor ou gestor).
 */
export function acharUsuario(
  texto: string | null | undefined,
  produtores: Produtor[],
  papel: Produtor['papel'] = 'corretor',
) {
  const { nome, codigo } = separarCodigo(texto)
  if (!nome && !codigo) return null
  const doPapel = produtores.filter((p) => p.papel === papel)
  if (codigo) return doPapel.find((p) => p.codigo === codigo)?.usuario_id ?? null
  for (const p of doPapel)
    for (const n of p.nomes) {
      const alvo = semAcento(n)
      if (nome === alvo || nome.startsWith(alvo + ' -') || nome.startsWith(alvo + ' ('))
        return p.usuario_id
    }
  return null
}

/** Data do Excel (número de série ou dd/mm/aaaa) → aaaa-mm-dd. */
export function dataSac(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const t = String(v).trim()
  if (!t) return null
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t)
  if (br) return `${br[3]}-${br[2]}-${br[1]}`
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const n = Number(t)
  if (!Number.isFinite(n) || n < 20000 || n > 80000) return null
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000)
  return d.toISOString().slice(0, 10)
}

/** Número do Excel ("1234.5" ou "1.234,50") → number; vazio → null. */
export function numeroSac(v: unknown): number | null {
  if (v === null || v === undefined) return null
  let t = String(v).trim()
  if (!t) return null
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}

/** CPF/CNPJ só com dígitos e letras (CNPJ alfanumérico); fora do tamanho → null. */
export function documentoSac(v: unknown): string | null {
  const t = String(v ?? '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
  return t.length === 11 || t.length === 14 ? t : null
}

/** Texto limpo e limitado. */
export function textoSac(v: unknown, max = 300): string | null {
  const t = String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  return t ? t.slice(0, max) : null
}

/** "A0000001035431667288" → "1035431667288" (igual a seguranca.numero_sac no banco). */
export function normalizarNumero(v: unknown) {
  return String(v ?? '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/^A(?=\d)/, '')
    .replace(/^0+/, '')
}

/** Chave estável de uma linha: o conteúdo dela + a ordem entre linhas idênticas. */
export function chaveLinha(tipo: string, partes: unknown[], ocorrencia = 0) {
  const base = `${tipo}|${partes.map((p) => String(p ?? '').trim()).join('|')}`
  let h1 = 0x811c9dc5
  let h2 = 0x12345678
  for (let i = 0; i < base.length; i++) {
    const c = base.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0
  }
  return `${tipo}:${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}:${ocorrencia}`
}

type Linha = Record<string, unknown>
const valor = (cab: string[], lin: unknown[], nome: string) => {
  const i = cab.indexOf(nome)
  return i >= 0 ? lin[i] : undefined
}

/**
 * Converte as linhas de um relatório (cabeçalho na primeira) nos registros da tabela sac_* certa,
 * só com o que é dos nossos corretores (ou do gestor, no relatório 111). Linhas de total saem.
 */
export function converter(tipo: TipoSac, linhas: unknown[][], produtores: Produtor[]): Linha[] {
  const cab = (linhas[0] ?? []).map((c) => String(c ?? '').trim())
  const v = (lin: unknown[], nome: string) => valor(cab, lin, nome)
  const saida: Linha[] = []
  const vistos = new Map<string, number>()
  const chave = (partes: unknown[]) => {
    const base = chaveLinha(tipo, partes)
    const n = vistos.get(base) ?? 0
    vistos.set(base, n + 1)
    return chaveLinha(tipo, partes, n)
  }
  const usuariosDe = (nomes: unknown[]) => [
    ...new Set(
      nomes.map((n) => acharUsuario(String(n ?? ''), produtores)).filter(Boolean) as string[],
    ),
  ]
  const nomesDe = (nomes: unknown[]) =>
    nomes.map((n) => textoSac(n, 120)).filter(Boolean) as string[]

  for (const lin of linhas.slice(1)) {
    if (!lin || !lin.length) continue
    if (tipo === 'cotacoes') {
      const corr = [v(lin, 'Corretor'), v(lin, 'Corretor2')]
      const usuarios = usuariosDe(corr)
      if (!usuarios.length || !textoSac(v(lin, 'Nome'))) continue
      saida.push({
        chave: chave(
          [
            'Corretor',
            'CpfCnpj',
            'Cadastro',
            'Produto',
            'Número',
            'Seguradora',
            'ItemSegurado',
          ].map((c) => v(lin, c)),
        ),
        documento: documentoSac(v(lin, 'CpfCnpj')),
        nome: textoSac(v(lin, 'Nome'), 200),
        cadastro: dataSac(v(lin, 'Cadastro')),
        inicio: dataSac(v(lin, 'DatadeInício')),
        item_segurado: textoSac(v(lin, 'ItemSegurado')),
        produto: textoSac(v(lin, 'Produto'), 200),
        seguradora: textoSac(v(lin, 'Seguradora'), 120),
        situacao: textoSac(v(lin, 'Situação'), 60),
        motivo_nao_fecha: textoSac(v(lin, 'MotivoNãoFecha')),
        numero: textoSac(v(lin, 'Número'), 60),
        premio_bruto: numeroSac(v(lin, 'PrBruto')),
        premio_liquido: numeroSac(v(lin, 'PrLíquido')),
        corretores: nomesDe(corr),
        usuarios,
      })
    } else if (tipo === 'propostas') {
      const corr = [v(lin, 'Corretor'), v(lin, 'Corretor2')]
      const usuarios = usuariosDe(corr)
      if (!usuarios.length || !textoSac(v(lin, 'Nome'))) continue
      saida.push({
        chave: chave(
          ['Cadastro', 'CpfCnpj', 'NºdaProposta', 'NúmeroNaCia', 'Produto'].map((c) => v(lin, c)),
        ),
        documento: documentoSac(v(lin, 'CpfCnpj')),
        nome: textoSac(v(lin, 'Nome'), 200),
        cadastro: dataSac(v(lin, 'Cadastro')),
        numero_proposta: textoSac(v(lin, 'NºdaProposta'), 60),
        numero_cia: textoSac(v(lin, 'NúmeroNaCia'), 60),
        produto: textoSac(v(lin, 'Produto'), 200),
        premio_liquido: numeroSac(v(lin, 'PrLíquido')),
        corretores: nomesDe(corr),
        usuarios,
      })
    } else if (tipo === 'apolices') {
      const pares: [unknown, unknown][] = [
        [v(lin, 'Corretor'), v(lin, 'Corretor1')],
        [v(lin, 'Corretor2'), v(lin, 'Corretor2_1')],
        [v(lin, 'Corretor3'), v(lin, 'Corretor3_1')],
      ]
      const corretores = pares
        .filter(([n]) => textoSac(n))
        .map(([n, p]) => ({
          nome: textoSac(n, 120),
          percentual: numeroSac(p) ?? 0,
          usuario_id: acharUsuario(String(n), produtores),
        }))
      const usuarios = [...new Set(corretores.map((c) => c.usuario_id).filter(Boolean))] as string[]
      const numero = textoSac(v(lin, 'NºApólice'), 60)
      if (!usuarios.length || !numero) continue
      const seguradora = textoSac(v(lin, 'Seguradora'), 120)
      const cep = String(v(lin, 'Cep') ?? '').replace(/\D/g, '')
      saida.push({
        chave: `apolices:${normalizarNumero(seguradora)}:${normalizarNumero(numero)}`,
        documento: documentoSac(v(lin, 'CpfCnpj')),
        nome: textoSac(v(lin, 'Cliente'), 200),
        seguradora,
        numero_apolice: numero,
        inicio: dataSac(v(lin, 'Início')),
        fim: dataSac(v(lin, 'Término')),
        percentual_comissao: numeroSac(v(lin, 'ComApo')),
        produto: textoSac(v(lin, 'Produto'), 200),
        placa: textoSac(v(lin, 'Placa'), 20),
        premio_liquido: numeroSac(v(lin, 'PrLíquido')),
        premio_bruto: numeroSac(v(lin, 'PrBruto')),
        corretores,
        usuarios,
        contato: {
          email: textoSac(v(lin, 'Email'), 200)?.toLowerCase() ?? null,
          telefone: textoSac(v(lin, 'Fone1'), 30),
          logradouro: textoSac(v(lin, 'Rua'), 200),
          numero: textoSac(v(lin, 'Número'), 20),
          complemento: textoSac(v(lin, 'Complemento'), 100),
          bairro: textoSac(v(lin, 'Bairro'), 100),
          cep: cep.length === 8 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : null,
          cidade: textoSac(v(lin, 'Cidade'), 100),
          uf: textoSac(v(lin, 'Uf'), 2)?.toUpperCase() ?? null,
        },
      })
    } else if (tipo === 'documentos') {
      const trios: [unknown, unknown, unknown][] = [
        [v(lin, 'Corretor1'), v(lin, 'C1'), v(lin, 'Corretor1_1')],
        [v(lin, 'Corretor2'), v(lin, 'C2'), v(lin, 'Corretora2')],
        [v(lin, 'Corretora3'), v(lin, 'C3'), v(lin, 'Corretora3_1')],
      ]
      const corretores = trios
        .filter(([n]) => textoSac(n))
        .map(([n, p, val]) => ({
          nome: textoSac(n, 120),
          percentual: numeroSac(p) ?? 0,
          valor: numeroSac(val) ?? 0,
          usuario_id: acharUsuario(String(n), produtores),
        }))
      const usuarios = [...new Set(corretores.map((c) => c.usuario_id).filter(Boolean))] as string[]
      const numero = textoSac(v(lin, 'NºApNaCia'), 60)
      if (!usuarios.length || !numero) continue
      saida.push({
        chave: chave(
          [
            'NºApNaCia',
            'NºEndosso',
            'Fatura',
            'TipodoSeguro',
            'Seguradora',
            'InicioVigencia',
            'Produto',
          ].map((c) => v(lin, c)),
        ),
        documento: documentoSac(v(lin, 'CpfCnpj')),
        nome: textoSac(v(lin, 'Cliente'), 200),
        seguradora: textoSac(v(lin, 'Seguradora'), 120),
        produto: textoSac(v(lin, 'Produto'), 200),
        tipo: textoSac(v(lin, 'TipodoSeguro'), 30)?.toUpperCase() ?? null,
        numero_apolice: numero,
        numero_endosso: textoSac(v(lin, 'NºEndosso'), 60),
        fatura: textoSac(v(lin, 'Fatura'), 20),
        vigencia_apolice: dataSac(v(lin, 'VigenciaAp')),
        inicio: dataSac(v(lin, 'InicioVigencia')),
        fim: dataSac(v(lin, 'TérminoVigencia')),
        premio_liquido: numeroSac(v(lin, 'PrLíquido')),
        premio_total: numeroSac(v(lin, 'PrTotal')),
        percentual_comissao: numeroSac(v(lin, 'Apolice')),
        valor_comissao: numeroSac(v(lin, 'VlrComissão')),
        comissao_recebida: numeroSac(v(lin, 'ComRecebida')),
        corretores,
        usuarios,
        gestor: textoSac(v(lin, 'Gestor'), 120),
        comissao_gestor: numeroSac(v(lin, 'ComGestor')),
      })
    } else if (tipo === 'cancelamentos') {
      const corr = [v(lin, 'Corretor1'), v(lin, 'Corretor2')]
      const usuarios = usuariosDe(corr)
      const numero = textoSac(v(lin, 'NºApNaCia'), 60)
      if (!usuarios.length || !numero) continue
      saida.push({
        chave: chave(
          ['NºApNaCia', 'Seguradora', 'DescEndosso', 'IniciodeVigencia', 'DataCancelamento'].map(
            (c) => v(lin, c),
          ),
        ),
        nome: textoSac(v(lin, 'Cliente'), 200),
        seguradora: textoSac(v(lin, 'Seguradora'), 120),
        numero_apolice: numero,
        produto: textoSac(v(lin, 'Produto'), 200),
        ramo: textoSac(v(lin, 'Ramo'), 100),
        descricao: textoSac(v(lin, 'DescEndosso'), 300),
        inicio: dataSac(v(lin, 'IniciodeVigencia')),
        data_cancelamento: dataSac(v(lin, 'DataCancelamento')),
        motivo: textoSac(v(lin, 'MotivoCancelamento'), 200),
        corretores: nomesDe(corr),
        usuarios,
        premio_quitado: numeroSac(v(lin, 'PrQuitado')),
        premio_restituido: numeroSac(v(lin, 'PrRestituido')),
      })
    } else if (tipo === 'comissoes' || tipo === 'comissoes_gestor') {
      const gestor = tipo === 'comissoes_gestor'
      const quem = String(v(lin, gestor ? 'Gestor' : 'Corretor') ?? '')
      const usuario = acharUsuario(quem, produtores, gestor ? 'gestor' : 'corretor')
      const numero = textoSac(v(lin, 'Apolice'), 60)
      if (!usuario || !numero || !textoSac(v(lin, 'Segurado'))) continue
      const base = {
        chave: chave(
          (gestor
            ? [
                'Apolice',
                'EndFat',
                'Seguradora',
                'Depósito',
                'Np',
                'Gestor',
                'ComRecebida',
                'Corretor1',
              ]
            : [
                'Apolice',
                'EndFat',
                'Seguradora',
                'Depósito',
                'Np',
                'Corretor',
                'Incidência',
                'ComRecebida',
              ]
          ).map((c) => v(lin, c)),
        ),
        usuario_id: usuario,
        codigo_sac: separarCodigo(quem).codigo,
        segurado: textoSac(v(lin, 'Segurado'), 200),
        numero_apolice: numero,
        endosso_fatura: textoSac(v(lin, 'EndFat'), 40),
        seguradora: textoSac(v(lin, 'Seguradora'), 120),
        produto: textoSac(v(lin, 'Produto'), 200),
        deposito: dataSac(v(lin, 'Depósito')),
        parcela: Math.trunc(numeroSac(v(lin, 'Np')) ?? 0) || null,
        comissao_recebida: numeroSac(v(lin, 'ComRecebida')),
        percentual_repasse: numeroSac(v(lin, 'ComRep')),
        repasse_devido: numeroSac(v(lin, 'RepasseDevido')),
        percentual_admin: numeroSac(v(lin, 'Admin')),
        valor_admin: numeroSac(v(lin, 'VlAdmin')),
        valor_liquido: numeroSac(v(lin, 'VlLíquido')),
        premio_liquido: numeroSac(v(lin, 'PrLíquido')),
      }
      saida.push(
        gestor
          ? {
              ...base,
              corretores: nomesDe([v(lin, 'Corretor1'), v(lin, 'Corretor2'), v(lin, 'Corretor3')]),
            }
          : {
              ...base,
              percentual_corretor: numeroSac(v(lin, 'ComCorretor')),
              incidencia: textoSac(v(lin, 'Incidência'), 80),
            },
      )
    }
  }
  // Uma linha por chave (o relatório de apólices ativas repete a apólice para cada item/placa).
  const unicas = new Map<string, Linha>()
  for (const l of saida) {
    const ja = unicas.get(String(l.chave))
    if (
      ja &&
      tipo === 'apolices' &&
      l.placa &&
      ja.placa &&
      !String(ja.placa).includes(String(l.placa))
    )
      ja.placa = `${ja.placa}, ${l.placa}`.slice(0, 200)
    else if (!ja) unicas.set(String(l.chave), l)
  }
  return [...unicas.values()]
}

/** Mensagem de um relatório vinda da aba do SacWeb. */
export const mensagemRelatorioSchema = z.object({
  tipo: z.literal('relatorio'),
  id: z.string().min(1).max(100),
  relatorio: z.enum(Object.keys(RELATORIOS) as [TipoSac, ...TipoSac[]]),
  periodo: z.string().max(200),
  linhas: z.array(z.array(z.unknown()).max(80)).max(200000),
})
export type MensagemRelatorio = z.infer<typeof mensagemRelatorioSchema>

/** Meses entre duas datas (aaaa-mm-dd), em janelas [início, fim] do mês, limitadas ao período. */
export function janelasMensais(inicio: string, fim: string) {
  const out: { inicio: string; fim: string }[] = []
  let [a, m] = inicio.split('-').map(Number) as [number, number]
  for (let i = 0; i < 120; i++) {
    const ini = `${a}-${String(m).padStart(2, '0')}-01`
    const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate()
    const fimMes = `${a}-${String(m).padStart(2, '0')}-${String(ultimo).padStart(2, '0')}`
    const j = { inicio: ini < inicio ? inicio : ini, fim: fimMes > fim ? fim : fimMes }
    if (j.inicio > fim) break
    out.push(j)
    m += 1
    if (m > 12) {
      m = 1
      a += 1
    }
  }
  return out
}
