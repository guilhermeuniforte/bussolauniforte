// E-mails automáticos (Módulo 27): textos e HTML na identidade do sistema. Funções puras, para testar.
// HTML simples, com tabelas e estilos na linha (é o que os programas de e-mail entendem).

export const EMAIL_CENTRAL = 'bussoladeseguros@gmail.com'
// Endereço do sistema na Cloudflare (Módulo 49, D189). Fora da produção, os links apontam para a
// homologação.
const URL_APP =
  process.env.NEXT_PUBLIC_AMBIENTE === 'homologacao'
    ? 'https://bussola-homolog.guilhermeuniforte.workers.dev'
    : 'https://bussola-prod.guilhermeuniforte.workers.dev'

const COR = {
  marinho: '#26265b',
  laranja: '#fe5c01',
  tinta: '#1d1d3f',
  cinza: '#6e6e8a',
  gelo: '#f7f7f9',
  borda: '#e4e4ee',
}

export type Mensagem = { assunto: string; html: string; texto: string }

/** Destinatários finais: na produção, os pedidos (sem repetir); fora dela, só a central. */
export function destinatariosReais(para: string[], producao: boolean): string[] {
  if (!producao) return [EMAIL_CENTRAL]
  return [...new Set(para.map((e) => e.trim().toLowerCase()).filter((e) => e.includes('@')))]
}

/** Escapa texto para HTML. */
export function esc(t: string | null | undefined): string {
  return (t ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const fmtData = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

/** Hora de São Paulo (HH:MM) de um instante. */
export function horaSP(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso))
}

/** Data de São Paulo (dd/mm/aaaa) de um instante. */
export function dataSP(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso))
}

function moldura(titulo: string, conteudo: string, rodape = '') {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;padding:0;background:${COR.gelo};font-family:Poppins,Segoe UI,Arial,sans-serif;color:${COR.tinta}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COR.gelo};padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid ${COR.borda}">
<tr><td style="background:${COR.marinho};padding:20px 24px;color:#ffffff">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:12px"><img src="${URL_APP}/marca/bussola-icone.png" width="36" height="36" alt="" style="display:block;border-radius:8px"></td>
<td><div style="font-size:12px;opacity:.8;letter-spacing:.04em">BÚSSOLA · UNIFORTE SEGUROS</div><div style="font-size:18px;font-weight:600">${esc(titulo)}</div></td>
</tr></table></td></tr>
<tr><td style="padding:24px">${conteudo}</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid ${COR.borda};font-size:12px;color:${COR.cinza}">
${rodape ? `${rodape}<br>` : ''}E-mail automático da Bússola. <a href="${URL_APP}" style="color:${COR.marinho}">Abrir o sistema</a></td></tr>
</table></td></tr></table></body></html>`
}

const h2 = (t: string, n?: number) =>
  `<h2 style="margin:20px 0 8px;font-size:15px;color:${COR.marinho}">${esc(t)}${n === undefined ? '' : ` <span style="color:${COR.cinza};font-weight:400">(${n})</span>`}</h2>`

const vazio = (t: string) =>
  `<p style="margin:0 0 8px;color:${COR.cinza};font-size:14px">${esc(t)}</p>`

function lista(itens: { principal: string; detalhe?: string; link?: string }[]) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${COR.borda};border-radius:12px;border-collapse:separate">${itens
    .map(
      (i, n) =>
        `<tr><td style="padding:10px 14px;${n ? `border-top:1px solid ${COR.borda};` : ''}font-size:14px">${
          i.link
            ? `<a href="${URL_APP}${i.link}" style="color:${COR.tinta};font-weight:600;text-decoration:none">${esc(i.principal)}</a>`
            : `<strong>${esc(i.principal)}</strong>`
        }${i.detalhe ? `<div style="color:${COR.cinza};font-size:13px">${esc(i.detalhe)}</div>` : ''}</td></tr>`,
    )
    .join('')}</table>`
}

const textoLista = (itens: { principal: string; detalhe?: string }[]) =>
  itens.map((i) => `- ${i.principal}${i.detalhe ? ` (${i.detalhe})` : ''}`).join('\n')

// ------------------------------------------------------------------ Lembrete da agenda

export type CompromissoEmail = {
  id: string
  titulo: string
  inicio: string
  fim: string
  dia_inteiro: boolean
  privado: boolean
  local: string | null
  link: string | null
  descricao: string | null
  cliente: string | null
  dono: string
  participantes: string[]
}

function quandoCompromisso(c: CompromissoEmail) {
  return c.dia_inteiro
    ? `${dataSP(c.inicio)} (dia inteiro)`
    : `${dataSP(c.inicio)}, ${horaSP(c.inicio)} às ${horaSP(c.fim)}`
}

/** Lembrete completo, para o dono e os participantes. */
export function lembreteCompleto(c: CompromissoEmail): Mensagem {
  const quando = quandoCompromisso(c)
  const linhas: [string, string | null][] = [
    ['Quando', quando],
    ['Local', c.local],
    ['Link', c.link],
    ['Cliente', c.cliente],
    ['Organizador', c.dono],
    ['Participantes', c.participantes.length ? c.participantes.join(', ') : null],
  ]
  const tabela = linhas
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 12px 6px 0;color:${COR.cinza};font-size:13px;vertical-align:top;white-space:nowrap">${k}</td><td style="padding:6px 0;font-size:14px">${
          k === 'Link' ? `<a href="${esc(v)}" style="color:${COR.marinho}">${esc(v)}</a>` : esc(v)
        }</td></tr>`,
    )
    .join('')
  const html = moldura(
    'Lembrete de compromisso',
    `<p style="margin:0 0 4px;font-size:13px;color:${COR.laranja};font-weight:600">${c.dia_inteiro ? 'HOJE' : `ÀS ${horaSP(c.inicio)}`}</p>
<p style="margin:0 0 16px;font-size:20px;font-weight:600">${esc(c.titulo)}</p>
<table role="presentation" cellpadding="0" cellspacing="0">${tabela}</table>
${c.descricao ? `<p style="margin:16px 0 0;font-size:14px;white-space:pre-line">${esc(c.descricao.slice(0, 1500))}</p>` : ''}
<p style="margin:20px 0 0"><a href="${URL_APP}/agenda/${c.id}" style="display:inline-block;background:${COR.laranja};color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:999px;font-size:14px;font-weight:600">Abrir na agenda</a></p>`,
  )
  const texto = [
    `Lembrete: ${c.titulo}`,
    ...linhas.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
    c.descricao ? `\n${c.descricao.slice(0, 1500)}` : '',
    `\n${URL_APP}/agenda/${c.id}`,
  ].join('\n')
  return {
    assunto: `Lembrete: ${c.titulo} — ${c.dia_inteiro ? dataSP(c.inicio) : horaSP(c.inicio)}`,
    html,
    texto,
  }
}

/** Cópia para a caixa central, com o nome do dono; particular vai completo, com a etiqueta (D172). */
export function lembreteCentral(c: CompromissoEmail): Mensagem {
  const m = lembreteCompleto(c)
  return {
    ...m,
    assunto: `[${c.dono.split(' ')[0]}] ${c.privado ? '(Particular) ' : ''}${m.assunto}`,
  }
}

// ------------------------------------------------------------------ Resumo diário

export type ApoliceVencendo = {
  id: string
  cliente: string
  ramo: string
  seguradora: string
  numero: string | null
  corretores: string | null
}
export type CompromissoDia = {
  id: string
  titulo: string
  inicio: string
  dia_inteiro: boolean
  privado: boolean
  dono: string
}
export type TarefaDia = { id: string; titulo: string; hora: string | null; cliente: string | null }
export type Aniversario = {
  id: string
  nome: string
  tipo: string
  anos: number
  telefone: string | null
  /** Contato ou pessoa incluída: cargo/relação e empresa. */
  vinculo?: string | null
  /** Link no sistema (null = sem link; ausente = ficha do cliente). */
  link?: string | null
}

export type DadosResumo = {
  data: string // aaaa-mm-dd
  vencemHoje: ApoliceVencendo[]
  vencemAmanha: ApoliceVencendo[]
  aniversarios: Aniversario[]
}

const itemApolice = (a: ApoliceVencendo) => ({
  principal: a.cliente,
  detalhe: [a.ramo, a.numero, a.seguradora, a.corretores].filter(Boolean).join(' · '),
  link: `/apolices/${a.id}`,
})
const itemAniversario = (a: Aniversario) => ({
  principal: a.nome,
  detalhe: `${a.tipo === 'pj' ? `${a.anos} anos de fundação` : `${a.anos} anos`}${a.vinculo ? ` · ${a.vinculo}` : ''}${a.telefone ? ` · ${a.telefone}` : ''}`,
  link: a.link === undefined ? `/clientes/${a.id}` : (a.link ?? undefined),
})
const horaCompromisso = (c: CompromissoDia) => (c.dia_inteiro ? 'Dia inteiro' : horaSP(c.inicio))

function blocosComuns(d: DadosResumo) {
  const html = [
    h2('Apólices que vencem hoje', d.vencemHoje.length),
    d.vencemHoje.length ? lista(d.vencemHoje.map(itemApolice)) : vazio('Nenhuma.'),
    h2('Apólices que vencem amanhã', d.vencemAmanha.length),
    d.vencemAmanha.length ? lista(d.vencemAmanha.map(itemApolice)) : vazio('Nenhuma.'),
    h2('Aniversariantes do dia', d.aniversarios.length),
    d.aniversarios.length ? lista(d.aniversarios.map(itemAniversario)) : vazio('Ninguém hoje.'),
  ]
  const texto = [
    `APÓLICES QUE VENCEM HOJE (${d.vencemHoje.length})`,
    textoLista(d.vencemHoje.map(itemApolice)) || 'Nenhuma.',
    `\nAPÓLICES QUE VENCEM AMANHÃ (${d.vencemAmanha.length})`,
    textoLista(d.vencemAmanha.map(itemApolice)) || 'Nenhuma.',
    `\nANIVERSARIANTES DO DIA (${d.aniversarios.length})`,
    textoLista(d.aniversarios.map(itemAniversario)) || 'Ninguém hoje.',
  ]
  return { html, texto }
}

/** Resumo diário de um corretor: agenda e tarefas dele + apólices e aniversários. */
export function resumoDiario(
  nome: string,
  d: DadosResumo,
  compromissos: CompromissoDia[],
  tarefas: TarefaDia[],
  atrasadas: number,
): Mensagem {
  const primeiro = nome.split(' ')[0]
  const itensComp = compromissos.map((c) => ({
    principal: `${horaCompromisso(c)} — ${c.titulo}`,
    detalhe: c.privado ? 'Particular' : undefined,
    link: `/agenda/${c.id}`,
  }))
  const itensTar = tarefas.map((t) => ({
    principal: `${t.hora ? `${t.hora.slice(0, 5)} — ` : ''}${t.titulo}`,
    detalhe: t.cliente ?? undefined,
    link: '/agenda',
  }))
  const comuns = blocosComuns(d)
  const html = moldura(
    `Seu dia — ${fmtData(d.data)}`,
    [
      `<p style="margin:0 0 4px;font-size:16px">Bom dia, ${esc(primeiro)}! Este é o resumo de hoje.</p>`,
      h2('Seus compromissos', compromissos.length),
      itensComp.length ? lista(itensComp) : vazio('Nenhum compromisso hoje.'),
      h2('Suas tarefas para hoje', tarefas.length),
      itensTar.length ? lista(itensTar) : vazio('Nenhuma tarefa para hoje.'),
      atrasadas > 0
        ? `<p style="margin:8px 0 0;font-size:13px;color:${COR.laranja}">Você tem ${atrasadas} tarefa(s) atrasada(s).</p>`
        : '',
      ...comuns.html,
    ].join('\n'),
  )
  const texto = [
    `Bom dia, ${primeiro}! Resumo de ${fmtData(d.data)}.`,
    `\nSEUS COMPROMISSOS (${compromissos.length})`,
    textoLista(itensComp) || 'Nenhum compromisso hoje.',
    `\nSUAS TAREFAS PARA HOJE (${tarefas.length})`,
    textoLista(itensTar) || 'Nenhuma tarefa para hoje.',
    atrasadas > 0 ? `Tarefas atrasadas: ${atrasadas}` : '',
    '',
    ...comuns.texto,
  ].join('\n')
  return { assunto: `Resumo do dia ${fmtData(d.data)} — Bússola`, html, texto }
}

/** Resumo da equipe para a caixa central (particular com a etiqueta, D172). */
export function resumoEquipe(
  d: DadosResumo,
  pessoas: { nome: string; compromissos: CompromissoDia[]; tarefas: number }[],
): Mensagem {
  const blocosPessoas = pessoas.map((p) => {
    const itens = p.compromissos.map((c) => ({
      principal: `${horaCompromisso(c)} — ${c.titulo}${c.privado ? ' (particular)' : ''}`,
      link: `/agenda/${c.id}`,
    }))
    return {
      html: [
        h2(p.nome, p.compromissos.length),
        itens.length ? lista(itens) : vazio('Nenhum compromisso hoje.'),
        `<p style="margin:6px 0 0;font-size:13px;color:${COR.cinza}">${p.tarefas} tarefa(s) para hoje.</p>`,
      ].join('\n'),
      texto: `\n${p.nome.toUpperCase()} — ${p.tarefas} tarefa(s)\n${textoLista(itens) || 'Nenhum compromisso hoje.'}`,
    }
  })
  const comuns = blocosComuns(d)
  return {
    assunto: `Resumo da equipe ${fmtData(d.data)} — Bússola`,
    html: moldura(
      `Resumo da equipe — ${fmtData(d.data)}`,
      [
        ...comuns.html,
        `<h2 style="margin:28px 0 0;font-size:16px;color:${COR.marinho}">Agenda da equipe</h2>`,
        ...blocosPessoas.map((b) => b.html),
      ].join('\n'),
    ),
    texto: [...comuns.texto, '\nAGENDA DA EQUIPE', ...blocosPessoas.map((b) => b.texto)].join('\n'),
  }
}

// ------------------------------------------------------------------ Renovações do mês

/** E-mail que leva a planilha das renovações dos próximos 3 meses. */
export function renovacoesMensal(inicio: string, fim: string, total: number): Mensagem {
  const periodo = `${fmtData(inicio)} a ${fmtData(fim)}`
  return {
    assunto: `Renovações de ${periodo} — Bússola`,
    html: moldura(
      'Renovações dos próximos 3 meses',
      `<p style="margin:0 0 12px;font-size:15px">Segue a planilha com as <strong>${total}</strong> apólices que vencem de <strong>${periodo}</strong>.</p>
<p style="margin:0;font-size:14px;color:${COR.cinza}">Ela traz cliente, ramo, seguradora, número, fim da vigência, prêmio, corretores e a etapa da renovação.</p>
<p style="margin:20px 0 0"><a href="${URL_APP}/renovacoes" style="display:inline-block;background:${COR.laranja};color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:999px;font-size:14px;font-weight:600">Abrir renovações</a></p>`,
    ),
    texto: `Segue a planilha com as ${total} apólices que vencem de ${periodo}.\n${URL_APP}/renovacoes`,
  }
}

// ------------------------------------------------------------------ Apólices pelo e-mail (Módulo 40)

export type ApoliceCadastradaEmail = {
  id: string
  cliente: string
  ramo: string
  seguradora: string
  numero: string | null
  inicio: string
  fim: string
  percentualComissao: number | null
  percentualParceiro: number | null
  parceiro: string | null
  corretores: string | null
  premioLiquido: number | null
  /** De onde veio a comissão: informada (PDF ou e-mail anterior) ou padrão da seguradora/ramo. */
  origemComissao?: 'informada' | 'padrão'
}

const pct = (v: number | null) =>
  v === null ? 'sem %' : `${String(v).replace('.', ',').replace(/,00$/, '')}%`

/** Relatório para o administrador conferir a comissão das apólices cadastradas pelo e-mail. */
export function apolicesCadastradasEmail(itens: ApoliceCadastradaEmail[]): Mensagem {
  const linhas = itens.map((a) => ({
    principal: `${a.cliente} — ${a.ramo} ${a.numero ?? ''}`.trim(),
    detalhe: [
      a.seguradora,
      `vigência ${fmtData(a.inicio)} a ${fmtData(a.fim)}`,
      `comissão ${pct(a.percentualComissao)}${a.origemComissao ? ` (${a.origemComissao})` : ''}`,
      a.parceiro ? `${a.parceiro} ${pct(a.percentualParceiro)}` : null,
      a.corretores ? `corretores: ${a.corretores}` : null,
      a.premioLiquido
        ? `prêmio líquido R$ ${a.premioLiquido.toFixed(2).replace('.', ',')}`
        : 'sem prêmio',
    ]
      .filter(Boolean)
      .join(' · '),
    link: `/apolices/${a.id}`,
  }))
  return {
    assunto: `Conferir comissão: ${itens.length} apólice(s) cadastrada(s) pelo e-mail — Bússola`,
    html: moldura(
      'Apólices cadastradas pelo e-mail',
      `<p style="margin:0 0 12px;font-size:15px">O Bússola cadastrou estas apólices a partir dos e-mails enviados aos segurados. O relatório completo, na identidade da Uniforte, vai em PDF anexo. Confira a comissão e ajuste o que estiver diferente.</p>${h2('Apólices', itens.length)}${lista(linhas)}`,
    ),
    texto: `Apólices cadastradas pelo e-mail (confira a comissão):\n${textoLista(linhas)}\n${URL_APP}/apolices`,
  }
}

// ------------------------------------------------------------------ Datas

/** "aaaa-mm-dd" de hoje em São Paulo. */
export function hojeSP(agora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora)
}

export function somarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

export function ultimoDiaDoMes(iso: string): boolean {
  return somarDias(iso, 1).slice(8, 10) === '01'
}

/** Próximos 3 meses a partir do dia seguinte: do 1º ao último dia dos 3 meses seguintes. */
export function periodoRenovacoes(hoje: string): { inicio: string; fim: string } {
  const [a, m] = hoje.split('-').map(Number)
  const inicio = new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10)
  const fim = new Date(Date.UTC(a, m + 3, 0)).toISOString().slice(0, 10)
  return { inicio, fim }
}
