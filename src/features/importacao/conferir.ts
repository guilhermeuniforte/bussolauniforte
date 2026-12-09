// Conferência da planilha: liga nomes da planilha aos cadastros (de-para), aponta pendências e avisos
// e monta os itens prontos para public.importar_itens. Função pura, roda no navegador.

import type { LinhaPlanilha } from './planilha'
import { normalizarNome, ramoAverbavel } from './planilha'

export type TipoDePara = 'seguradora' | 'ramo' | 'corretor' | 'instituicao'
export type Resolucao = { acao: 'mapear'; destino_id: string } | { acao: 'parceiro' }
/** Chave `${tipo}:${origem}`. */
export type Resolucoes = Record<string, Resolucao | undefined>

export type ContextoImportacao = {
  seguradoras: { id: string; nome: string }[]
  ramos: { id: string; nome: string }[]
  corretores: { id: string; nome: string }[]
  instituicoes: { id: string; nome: string }[]
  produtos: { id: string; instituicao_id: string; nome: string }[]
  parceiroId: string | null
  dePara: {
    tipo: TipoDePara
    origem: string
    acao: 'mapear' | 'parceiro'
    destino_id: string | null
  }[]
  /** `${seguradora_id}|${NUMERO}` das apólices já cadastradas. */
  apolices: string[]
  /** Números de contrato (maiúsculos) dos consórcios já cadastrados. */
  contratos: string[]
  /** Clientes já cadastrados com o documento da planilha. */
  clientes: { documento: string; email: string | null }[]
  /** E-mails já usados por clientes cadastrados (com o documento de quem usa). */
  emails: { email: string; documento: string | null }[]
}

/** Ajustes feitos na tela, por linha. */
export type AjusteLinha = {
  semEmail?: boolean
  cep?: string
  valorCarta?: number
  mesesComissao?: number
}

export type Pendencia = {
  tipo: TipoDePara
  origem: string
  linhas: number[]
  /** Sugestão automática (nome igual ou parecido). */
  sugestao: string | null
  /** Já resolvida (de-para salvo, sugestão ou escolha na tela). */
  resolvida: boolean
  /** Instituição sem escolha vira cadastro novo: não trava a importação. */
  bloqueia: boolean
}

export type SituacaoItem = 'nova' | 'existe' | 'pendente' | 'fora'

export type ItemImportacao = {
  linha: number
  tipo: 'apolice' | 'consorcio'
  cliente: LinhaPlanilha['cliente']
  apolice?: {
    seguradora_id: string
    ramo_id: string
    parceiro_id: string | null
    numero_apolice: string
    tipo: 'individual' | 'aberta_averbavel'
    inicio_vigencia: string
    fim_vigencia: string
    premio_liquido: number
    percentual_iof: number
    iof: number
    forma_pagamento: string
    qtd_parcelas: number
    percentual_comissao: number
    percentual_parceiro: number
    observacoes: string
  }
  consorcio?: {
    numero_contrato: string
    instituicao_id: string | null
    instituicao_nome: string
    produto_id: string | null
    produto_nome: string
    valor_carta: number
    prazo_meses: number | null
    data_contratacao: string
    percentual_comissao: number
    meses_comissao: number
    percentual_parceiro: number
    observacoes: string
  }
  corretores: { corretor_id: string; percentual: number }[]
  veiculo: { descricao: string; placa: string | null } | null
}

export type LinhaConferida = {
  linha: number
  cliente: string
  documento: string | null
  numero: string
  seguradora: string
  ramo: string
  premioTotal: number
  consorcio: boolean
  situacao: SituacaoItem
  /** Por que está pendente ou fora. */
  motivos: string[]
  /** Não travam, mas merecem um olhar. */
  avisos: string[]
  clienteNovo: boolean
  emailDuplicado: boolean
  /** O usuário pediu para importar este cliente sem e-mail. */
  semEmail: boolean
  cepSuspeito: boolean
  semCarta: boolean
  item: ItemImportacao | null
}

export type Conferencia = {
  linhas: LinhaConferida[]
  pendencias: Pendencia[]
  totais: Record<SituacaoItem, number> & { clientesNovos: number; avisos: number }
}

/** 100% em n partes iguais com duas casas; a última fica com o arredondamento. */
export function dividirIgual(n: number): number[] {
  if (n <= 0) return []
  const parte = Math.floor((100 / n) * 100) / 100
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? r2(100 - parte * (n - 1)) : parte))
}

export const chaveResolucao = (tipo: TipoDePara, origem: string) => `${tipo}:${origem}`

// Faixas de CEP por UF (primeiros 5 dígitos), para achar CEP trocado.
const FAIXAS_CEP: Record<string, [number, number][]> = {
  SP: [[1000, 19999]],
  RJ: [[20000, 28999]],
  ES: [[29000, 29999]],
  MG: [[30000, 39999]],
  BA: [[40000, 48999]],
  SE: [[49000, 49999]],
  PE: [[50000, 56999]],
  AL: [[57000, 57999]],
  PB: [[58000, 58999]],
  RN: [[59000, 59999]],
  CE: [[60000, 63999]],
  PI: [[64000, 64999]],
  MA: [[65000, 65999]],
  PA: [[66000, 68899]],
  AP: [[68900, 68999]],
  AM: [
    [69000, 69299],
    [69400, 69899],
  ],
  RR: [[69300, 69399]],
  AC: [[69900, 69999]],
  DF: [
    [70000, 72799],
    [73000, 73699],
  ],
  GO: [
    [72800, 72999],
    [73700, 76799],
  ],
  RO: [[76800, 76999]],
  TO: [[77000, 77999]],
  MT: [[78000, 78899]],
  MS: [[79000, 79999]],
  PR: [[80000, 87999]],
  SC: [[88000, 89999]],
  RS: [[90000, 99999]],
}

/** true quando o CEP não pertence à UF informada. */
export function cepForaDaUf(cep: string | null, uf: string | null): boolean {
  if (!cep || !uf || !FAIXAS_CEP[uf]) return false
  const prefixo = Number(cep.replace(/\D/g, '').slice(0, 5))
  return !FAIXAS_CEP[uf].some(([a, b]) => prefixo >= a && prefixo <= b)
}

/** Sugestão por nome: igual, ou a primeira palavra bate com um único cadastro. */
export function sugerirPorNome(
  origem: string,
  opcoes: { id: string; nome: string }[],
): string | null {
  const alvo = normalizarNome(origem)
  const igual = opcoes.find((o) => normalizarNome(o.nome) === alvo)
  if (igual) return igual.id
  const primeira = alvo.split(' ')[0]
  if (primeira.length < 3) return null
  const parecidas = opcoes.filter((o) => normalizarNome(o.nome).split(' ')[0] === primeira)
  return parecidas.length === 1 ? parecidas[0].id : null
}

/** Corretor: todas as palavras do nome da planilha aparecem no nome do usuário. */
export function sugerirCorretor(
  origem: string,
  corretores: { id: string; nome: string }[],
): string | null {
  const palavras = normalizarNome(origem)
    .split(' ')
    .filter((p) => p.length > 2)
  if (!palavras.length) return null
  const achados = corretores.filter((c) => {
    const nome = normalizarNome(c.nome)
      .split(' ')
      .filter((p) => p.length > 2)
    // "GUILHERME GOMES" × "Guilherme Gomes Ferreira" ou × "Guilherme" (nome curto no cadastro).
    return (
      nome.length > 0 &&
      (palavras.every((p) => nome.includes(p)) || nome.every((p) => palavras.includes(p)))
    )
  })
  return achados.length === 1 ? achados[0].id : null
}

const capitalizar = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()

function mesesEntre(inicio: string | null, fim: string | null): number | null {
  if (!inicio || !fim) return null
  const [a1, m1] = inicio.split('-').map(Number)
  const [a2, m2] = fim.split('-').map(Number)
  const meses = (a2 - a1) * 12 + (m2 - m1)
  return meses >= 1 && meses <= 600 ? meses : null
}

const r2 = (n: number) => Math.round(n * 100) / 100

export function conferir(
  linhas: LinhaPlanilha[],
  ctx: ContextoImportacao,
  resolucoes: Resolucoes,
  ajustes: Record<number, AjusteLinha | undefined>,
  dataHoje: string,
): Conferencia {
  // 1) Pendências: cada nome distinto da planilha, com o destino escolhido/sugerido.
  const pendencias = new Map<string, Pendencia>()
  const destino = new Map<string, Resolucao | null>()
  const salvo = new Map(ctx.dePara.map((d) => [chaveResolucao(d.tipo, d.origem), d]))
  const existe = (tipo: TipoDePara, id: string) =>
    (tipo === 'seguradora'
      ? ctx.seguradoras
      : tipo === 'ramo'
        ? ctx.ramos
        : tipo === 'corretor'
          ? ctx.corretores
          : ctx.instituicoes
    ).some((o) => o.id === id)

  const registrar = (tipo: TipoDePara, origem: string, linha: number) => {
    const chave = chaveResolucao(tipo, origem)
    const atual = pendencias.get(chave)
    if (atual) {
      atual.linhas.push(linha)
      return
    }
    let res: Resolucao | null = resolucoes[chave] ?? null
    const doSalvo = salvo.get(chave)
    if (!res && doSalvo) {
      if (doSalvo.acao === 'parceiro') res = { acao: 'parceiro' }
      else if (doSalvo.destino_id && existe(tipo, doSalvo.destino_id))
        res = { acao: 'mapear', destino_id: doSalvo.destino_id }
    }
    const sugestao =
      tipo === 'seguradora'
        ? sugerirPorNome(origem, ctx.seguradoras)
        : tipo === 'ramo'
          ? sugerirPorNome(origem, ctx.ramos)
          : tipo === 'corretor'
            ? sugerirCorretor(origem, ctx.corretores)
            : sugerirPorNome(origem, ctx.instituicoes)
    if (!res && sugestao) res = { acao: 'mapear', destino_id: sugestao }
    destino.set(chave, res)
    pendencias.set(chave, {
      tipo,
      origem,
      linhas: [linha],
      sugestao,
      resolvida: !!res,
      bloqueia: tipo !== 'instituicao',
    })
  }

  for (const l of linhas) {
    if (l.status !== 'EMITIDA') continue
    if (l.consorcio) registrar('instituicao', l.seguradora, l.linha)
    else {
      registrar('seguradora', l.seguradora, l.linha)
      registrar('ramo', l.classe, l.linha)
    }
    for (const c of l.corretores) registrar('corretor', normalizarNome(c.nome), l.linha)
  }

  const id = (tipo: TipoDePara, origem: string) => {
    const r = destino.get(chaveResolucao(tipo, origem))
    return r && r.acao === 'mapear' ? r.destino_id : null
  }

  // 2) E-mails repetidos: na própria planilha (documentos diferentes) ou já usados por outro cliente.
  const donosEmail = new Map<string, Set<string>>()
  for (const l of linhas) {
    if (!l.cliente.email) continue
    const s = donosEmail.get(l.cliente.email) ?? new Set<string>()
    s.add(l.cliente.documento ?? l.cliente.nome)
    donosEmail.set(l.cliente.email, s)
  }
  for (const e of ctx.emails) {
    const s = donosEmail.get(e.email.toLowerCase())
    if (s) s.add(e.documento ?? `cadastro:${e.email}`)
  }
  const clientesExistentes = new Map(ctx.clientes.map((c) => [c.documento, c]))
  const apolices = new Set(ctx.apolices)
  const contratos = new Set(ctx.contratos)
  const nomeSeg = new Map(ctx.seguradoras.map((s) => [s.id, s.nome]))
  const nomeRamo = new Map(ctx.ramos.map((r) => [r.id, r.nome]))
  const vistos = new Set<string>() // apólices repetidas dentro da própria planilha
  const novosNaPlanilha = new Set<string>()
  const dataBr = dataHoje.split('-').reverse().join('/')
  // CEP corrigido e "sem e-mail" valem para o cliente (todas as linhas dele), não só para a linha.
  const chaveDoCliente = (l: LinhaPlanilha) =>
    l.cliente.documento ?? `nome:${normalizarNome(l.cliente.nome)}`
  const ajusteCliente = new Map<string, Pick<AjusteLinha, 'cep' | 'semEmail'>>()
  for (const l of linhas) {
    const aj = ajustes[l.linha]
    if (!aj || (aj.cep === undefined && aj.semEmail === undefined)) continue
    const atual = ajusteCliente.get(chaveDoCliente(l)) ?? {}
    ajusteCliente.set(chaveDoCliente(l), {
      cep: aj.cep ?? atual.cep,
      semEmail: aj.semEmail ?? atual.semEmail,
    })
  }

  const resultado: LinhaConferida[] = linhas.map((l) => {
    const motivos: string[] = []
    const avisos: string[] = []
    const ajuste = ajustes[l.linha] ?? {}
    const doCliente = ajusteCliente.get(chaveDoCliente(l)) ?? {}
    const chaveCliente = l.cliente.documento ?? `nome:${normalizarNome(l.cliente.nome)}`
    const clienteNovo =
      !(l.cliente.documento && clientesExistentes.has(l.cliente.documento)) &&
      !novosNaPlanilha.has(chaveCliente)

    const base: Omit<LinhaConferida, 'situacao' | 'item'> = {
      linha: l.linha,
      cliente: l.cliente.nome,
      documento: l.cliente.documento,
      numero: l.numero,
      seguradora: l.seguradora,
      ramo: l.consorcio ? 'Consórcio' : l.classe,
      premioTotal: r2(l.premioLiquido + l.iof),
      consorcio: l.consorcio,
      motivos,
      avisos,
      clienteNovo,
      emailDuplicado: false,
      semEmail: !!doCliente.semEmail,
      cepSuspeito: false,
      semCarta: false,
    }

    if (l.status !== 'EMITIDA') {
      motivos.push(`Status "${l.status || 'vazio'}" na planilha: só entram as emitidas.`)
      return { ...base, situacao: 'fora', item: null }
    }
    if (!l.inicio || !l.fim) motivos.push('Planilha sem início ou fim de vigência.')

    // Corretores: os da Bússola entram; "parceiro" soma na parte da Uniforte.
    const corretores: ItemImportacao['corretores'] = []
    const semUsuario: string[] = []
    let pendenteCorretor = false
    // Planilha sem a divisão: parte igual para cada corretor da linha.
    const partes = dividirIgual(l.corretores.length)
    if (l.corretores.some((c) => c.percentual === null)) {
      avisos.push(
        'Planilha sem a divisão da comissão: dividida em partes iguais entre os corretores.',
      )
    }
    l.corretores.forEach((c, i) => {
      const percentual = c.percentual ?? partes[i]
      const r = destino.get(chaveResolucao('corretor', normalizarNome(c.nome)))
      if (!r) pendenteCorretor = true
      else if (r.acao === 'parceiro') semUsuario.push(`${c.nome} ${percentual}%`)
      else {
        const igual = corretores.find((x) => x.corretor_id === r.destino_id)
        if (igual) igual.percentual = r2(igual.percentual + percentual)
        else corretores.push({ corretor_id: r.destino_id, percentual })
      }
    })
    if (pendenteCorretor) motivos.push('Corretor da planilha sem correspondente na Bússola.')
    const somaCorretores = r2(corretores.reduce((s, c) => s + c.percentual, 0))
    if (!pendenteCorretor && !corretores.length) {
      motivos.push('Nenhum corretor desta linha tem usuário na Bússola.')
    }
    if (somaCorretores > 100) motivos.push('A divisão dos corretores passa de 100%.')
    const percentualParceiro = r2(100 - somaCorretores)

    // Cliente: e-mail repetido e CEP que não bate com a UF.
    const cliente = { ...l.cliente }
    if (cliente.email && (donosEmail.get(cliente.email)?.size ?? 0) > 1) {
      base.emailDuplicado = true
      if (doCliente.semEmail) cliente.email = null
      else avisos.push(`E-mail ${cliente.email} aparece em outro cliente.`)
    }
    if (doCliente.cep !== undefined) {
      const d = doCliente.cep.replace(/\D/g, '')
      cliente.cep = d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : null
    }
    if (cepForaDaUf(cliente.cep, cliente.uf)) {
      base.cepSuspeito = true
      avisos.push(`CEP ${cliente.cep} não é de ${cliente.uf}.`)
    }
    if (!cliente.documento) avisos.push('Cliente sem CPF/CNPJ na planilha.')

    const obsSemUsuario = semUsuario.length
      ? ` Corretores sem usuário na Bússola (parte somada à Uniforte): ${semUsuario.join(', ')}.`
      : ''

    let item: ItemImportacao | null = null
    let situacao: SituacaoItem

    if (l.consorcio) {
      const instId = id('instituicao', l.seguradora)
      const carta = ajuste.valorCarta ?? 0
      base.semCarta = !(carta > 0)
      if (base.semCarta) motivos.push('Informe o valor da carta (a planilha não traz).')
      const percentual =
        carta > 0 ? Math.round((l.comissaoPlanilha / carta) * 100 * 1000) / 1000 : 0
      const mesesSugeridos =
        l.percentualComissao > 0 && percentual > 0
          ? Math.round(percentual / l.percentualComissao)
          : 1
      const meses = Math.min(60, Math.max(1, ajuste.mesesComissao ?? mesesSugeridos))
      const produtoNome = capitalizar(l.produto ?? 'Consórcio')
      const produto = instId
        ? ctx.produtos.find(
            (p) =>
              p.instituicao_id === instId && normalizarNome(p.nome) === normalizarNome(produtoNome),
          )
        : undefined
      const repetido =
        contratos.has(l.numero.toUpperCase()) || vistos.has(`c|${l.numero.toUpperCase()}`)
      vistos.add(`c|${l.numero.toUpperCase()}`)
      if (repetido) {
        situacao = 'existe'
        motivos.length = 0
        motivos.push('Consórcio já cadastrado.')
      } else situacao = motivos.length ? 'pendente' : 'nova'
      if (situacao === 'nova') {
        item = {
          linha: l.linha,
          tipo: 'consorcio',
          cliente,
          consorcio: {
            numero_contrato: l.numero,
            instituicao_id: instId,
            instituicao_nome: capitalizar(l.seguradora),
            produto_id: produto?.id ?? null,
            produto_nome: produtoNome,
            valor_carta: carta,
            prazo_meses: mesesEntre(l.inicio, l.fim),
            data_contratacao: l.inicio!,
            percentual_comissao: percentual,
            meses_comissao: meses,
            percentual_parceiro: percentualParceiro,
            observacoes:
              `Importado da planilha do sistema Uniforte em ${dataBr}.${obsSemUsuario}`.slice(
                0,
                3000,
              ),
          },
          corretores,
          veiculo: null,
        }
      }
    } else {
      const segId = id('seguradora', l.seguradora)
      const ramoId = id('ramo', l.classe)
      if (!segId) motivos.push(`Seguradora "${l.seguradora}" sem correspondente.`)
      if (!ramoId) motivos.push(`Classe "${l.classe}" sem ramo correspondente.`)
      if (segId) base.seguradora = nomeSeg.get(segId) ?? l.seguradora
      if (ramoId) base.ramo = nomeRamo.get(ramoId) ?? l.classe
      const chave = segId ? `${segId}|${l.numero.toUpperCase()}` : null
      if (chave && (apolices.has(chave) || vistos.has(chave))) {
        situacao = 'existe'
        motivos.length = 0
        motivos.push('Apólice já cadastrada.')
      } else situacao = motivos.length ? 'pendente' : 'nova'
      if (chave) vistos.add(chave)

      const esperada = r2((l.premioLiquido * l.percentualComissao) / 100)
      if (l.comissaoPlanilha > 0 && Math.abs(esperada - l.comissaoPlanilha) > 1) {
        avisos.push(
          `Comissão da planilha (${l.comissaoPlanilha.toFixed(2)}) difere de ${l.percentualComissao}% do prêmio (${esperada.toFixed(2)}).`,
        )
      }
      if (situacao === 'nova') {
        item = {
          linha: l.linha,
          tipo: 'apolice',
          cliente,
          apolice: {
            seguradora_id: segId!,
            ramo_id: ramoId!,
            parceiro_id: ctx.parceiroId,
            numero_apolice: l.numero,
            tipo: ramoAverbavel(l.classe) ? 'aberta_averbavel' : 'individual',
            inicio_vigencia: l.inicio!,
            fim_vigencia: l.fim!,
            premio_liquido: r2(l.premioLiquido),
            percentual_iof: l.percentualIof,
            iof: r2(l.iof),
            forma_pagamento: l.formaPagamento,
            qtd_parcelas: l.parcelas,
            percentual_comissao: l.percentualComissao,
            percentual_parceiro: percentualParceiro,
            observacoes:
              `Importada da planilha do sistema Uniforte em ${dataBr}. Produto: ${l.produto ?? '-'}.${obsSemUsuario}`.slice(
                0,
                3000,
              ),
          },
          corretores,
          // Detalhe vira bem só em ramos de veículo (em outros ramos é descrição do risco).
          veiculo:
            l.veiculo && (l.veiculo.placa || /AUTO|MOTO|CAMINH|FRANQUIA/.test(l.classe))
              ? l.veiculo
              : null,
        }
      }
    }
    if (item && clienteNovo) novosNaPlanilha.add(chaveCliente)
    return { ...base, situacao, item }
  })

  const totais = { nova: 0, existe: 0, pendente: 0, fora: 0, clientesNovos: 0, avisos: 0 }
  for (const l of resultado) {
    totais[l.situacao]++
    if (l.situacao === 'nova' && l.clienteNovo) totais.clientesNovos++
    if (l.avisos.length) totais.avisos++
  }
  return { linhas: resultado, pendencias: [...pendencias.values()], totais }
}
