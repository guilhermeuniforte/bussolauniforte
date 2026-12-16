import Link from 'next/link'
import {
  ArrowRight,
  BarChart3,
  FileCheck2,
  HandCoins,
  Plus,
  ShieldCheck,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { contextoClientes } from '@/features/clientes/dados'
import { percentualEnviadas } from '@/features/faturamento/periodo'
import { hojeSP } from '@/features/comercial/periodo'
import { formatarMoeda } from '@/lib/formatadores'
import { cn } from '@/lib/utils'

const MESES_CURTOS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]
/** Índice (0–11) do mês seguinte à competência "aaaa-mm-dd": o mês em que as faturas vencem. */
const mesSeguinte = (competencia: string) => Number(competencia.slice(5, 7)) % 12

export type Painel = {
  dia: {
    compromissos_hoje: number
    tarefas_hoje: number
    tarefas_atrasadas: number
    oportunidades: number
  }
  clientes: { ativos: number; aniversariantes: number; sem_responsavel: number }
  vendas: { renovacoes_30d: number; paradas: number; abertas: number }
  seguros: { vigentes: number; sinistros_andamento: number; sinistros_documentacao: number }
  credito: { em_andamento: number; contratadas_mes: number; carta_mes: number }
  gestao: { comissao_mes: number; a_conferir: number; parcelas_atrasadas: number }
}

/** Faturas que vencem neste mês (competência = mês anterior), Módulo 25. */
export type PainelFaturamento = {
  competencia: string
  total: number
  enviadas: number
  sem_movimento: number
  faltam: number
}

type Linha = { rotulo: string; valor: React.ReactNode; atencao?: boolean; href?: string }
type Atalho = { rotulo: string; href: string; principal?: boolean }

function Numero({
  valor,
  rotulo,
  href,
  alerta,
}: {
  valor: number
  rotulo: string
  href: string
  alerta?: boolean
}) {
  return (
    <Link
      href={href}
      className="rounded-campo block bg-white/10 px-4 py-3 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
    >
      <span
        className={cn(
          'block text-2xl font-semibold tabular-nums',
          alerta && valor > 0 && 'text-laranja-claro',
        )}
      >
        {valor}
      </span>
      <span className="block text-sm text-white/80">{rotulo}</span>
    </Link>
  )
}

function Area({
  titulo,
  icone: Icone,
  linhas,
  atalhos,
  children,
}: {
  titulo: string
  icone: LucideIcon
  linhas: Linha[]
  atalhos: Atalho[]
  children?: React.ReactNode
}) {
  const id = `area-${titulo.toLowerCase().replace(/[^a-z]+/g, '-')}`
  return (
    <section
      aria-labelledby={id}
      className="rounded-cartao border-border bg-card flex flex-col gap-4 border p-5"
    >
      <div className="flex items-center gap-3">
        <span className="bg-muted text-estrutura flex size-9 items-center justify-center rounded-xl">
          <Icone className="size-5" aria-hidden />
        </span>
        <h2 id={id} className="text-estrutura font-semibold">
          {titulo}
        </h2>
      </div>
      <ul className="space-y-2 text-sm">
        {linhas.map((l) => (
          <li key={l.rotulo} className="flex items-baseline justify-between gap-3">
            {l.href ? (
              <Link href={l.href} className="text-foreground hover:underline">
                {l.rotulo}
              </Link>
            ) : (
              <span>{l.rotulo}</span>
            )}
            <strong
              className={cn('whitespace-nowrap tabular-nums', l.atencao && 'text-status-atencao')}
            >
              {l.valor}
            </strong>
          </li>
        ))}
      </ul>
      {children}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        {atalhos.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className={cn(
              'inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm transition-colors',
              a.principal
                ? 'bg-primary text-primary-foreground hover:opacity-90'
                : 'border-border hover:bg-muted border',
            )}
          >
            {a.principal && <Plus className="size-3.5" aria-hidden />}
            {a.rotulo}
          </Link>
        ))}
      </div>
    </section>
  )
}

/** Tela inicial por áreas (D138): Meu dia em destaque e um cartão por área. */
export async function AreasInicio() {
  const { supabase, perfil } = await contextoClientes()
  const hoje = hojeSP()
  const [{ data }, metas, fat, andamentos] = await Promise.all([
    supabase.rpc('painel_areas'),
    supabase.rpc('metas_com_progresso', { p_situacao: 'atuais', p_usuario: perfil.id }),
    supabase.rpc('painel_faturamento'),
    supabase.rpc('contar_andamentos'),
  ])
  if (!data) return null
  const meta = (metas.data ?? []).find((m) => m.ativa && m.inicio <= hoje && m.fim >= hoje)
  const pctMeta = meta ? Math.min(100, Math.max(0, Math.round(Number(meta.percentual)))) : null
  return (
    <AreasInicioVista
      p={data as unknown as Painel}
      pctMeta={pctMeta}
      faturamento={(fat.data as unknown as PainelFaturamento | null) ?? null}
      emAndamento={(['endosso', 'renovacao', 'cotacao'] as const).reduce(
        // Sinistros têm aba própria: fora do total de Em andamento.
        (soma, t) => soma + Number((andamentos.data as Record<string, number> | null)?.[t] ?? 0),
        0,
      )}
    />
  )
}

/** Só o desenho (sem buscar dados), para reaproveitar e conferir. */
export function AreasInicioVista({
  p,
  pctMeta,
  faturamento,
  emAndamento,
}: {
  p: Painel
  pctMeta: number | null
  faturamento?: PainelFaturamento | null
  emAndamento?: number
}) {
  const pctFat = faturamento ? percentualEnviadas(faturamento) : null
  return (
    <div className="space-y-6">
      <section
        aria-labelledby="area-meu-dia"
        className="rounded-cartao bg-marinho space-y-4 p-6 text-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="area-meu-dia" className="text-lg font-semibold">
            Meu dia
          </h2>
          <Link
            href="/agenda"
            className="text-laranja-claro inline-flex items-center gap-1 text-sm font-medium hover:underline"
          >
            Abrir agenda <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Numero valor={p.dia.compromissos_hoje} rotulo="compromissos hoje" href="/agenda" />
          <Numero valor={p.dia.tarefas_hoje} rotulo="tarefas para hoje" href="/agenda" />
          <Numero
            valor={p.dia.tarefas_atrasadas}
            rotulo="tarefas atrasadas"
            href="/agenda"
            alerta
          />
          <Numero
            valor={p.dia.oportunidades}
            rotulo="suas oportunidades abertas"
            href="/comercial"
          />
        </div>
      </section>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Area
          titulo="Clientes"
          icone={Users}
          linhas={[
            { rotulo: 'Clientes ativos', valor: p.clientes.ativos, href: '/clientes' },
            {
              rotulo: 'Aniversariantes da semana',
              valor: p.clientes.aniversariantes,
              href: '/clientes/aniversariantes?aba=semana',
            },
            {
              rotulo: 'Sem corretor responsável',
              valor: p.clientes.sem_responsavel,
              atencao: p.clientes.sem_responsavel > 0,
            },
          ]}
          atalhos={[
            { rotulo: 'Ver clientes', href: '/clientes' },
            { rotulo: 'Novo cliente', href: '/clientes/novo', principal: true },
          ]}
        />

        <Area
          titulo="Vendas"
          icone={TrendingUp}
          linhas={[
            {
              rotulo: 'Renovações em 30 dias',
              valor: p.vendas.renovacoes_30d,
              href: '/renovacoes',
            },
            {
              rotulo: 'Oportunidades paradas há 7+ dias',
              valor: p.vendas.paradas,
              atencao: p.vendas.paradas > 0,
              href: '/comercial',
            },
            {
              rotulo: 'Sua meta atual',
              valor: pctMeta === null ? 'sem meta' : `${pctMeta}%`,
              href: '/metas',
            },
          ]}
          atalhos={[
            { rotulo: 'Prospecções', href: '/comercial' },
            { rotulo: 'Renovações', href: '/renovacoes' },
            { rotulo: 'Metas', href: '/metas' },
          ]}
        >
          {pctMeta !== null && (
            <div
              className="bg-muted h-2 overflow-hidden rounded-full"
              role="progressbar"
              aria-valuenow={pctMeta}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Andamento da meta"
            >
              <div className="bg-estrutura h-full" style={{ width: `${pctMeta}%` }} />
            </div>
          )}
        </Area>

        <Area
          titulo="Seguros"
          icone={ShieldCheck}
          linhas={[
            { rotulo: 'Apólices vigentes', valor: p.seguros.vigentes, href: '/apolices' },
            {
              rotulo: 'Sinistros em andamento',
              valor: p.seguros.sinistros_andamento,
              href: '/sinistros',
            },
            {
              rotulo: 'Em andamento',
              valor: emAndamento ?? 0,
              href: '/andamentos',
            },
          ]}
          atalhos={[
            { rotulo: 'Em andamento', href: '/andamentos' },
            { rotulo: 'Apólices', href: '/apolices' },
            { rotulo: 'Sinistros', href: '/sinistros' },
          ]}
        />

        {faturamento && (
          <Area
            titulo="Faturamento"
            icone={FileCheck2}
            linhas={[
              {
                rotulo: `Faturas de ${MESES_CURTOS[mesSeguinte(faturamento.competencia)]} enviadas`,
                valor: `${pctFat}%`,
                href: '/faturamento',
              },
              {
                rotulo: 'Já enviadas',
                valor: `${faturamento.enviadas} de ${faturamento.total - faturamento.sem_movimento}`,
                href: '/faturamento?situacao=enviada',
              },
              {
                rotulo: 'Falta enviar',
                valor: faturamento.faltam,
                atencao: faturamento.faltam > 0,
                href: '/faturamento?situacao=pendente',
              },
            ]}
            atalhos={[{ rotulo: 'Abrir faturamento', href: '/faturamento' }]}
          >
            <div
              className="bg-muted h-2 overflow-hidden rounded-full"
              role="progressbar"
              aria-valuenow={pctFat ?? 0}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Faturas enviadas no mês"
            >
              <div className="bg-status-ok h-full" style={{ width: `${pctFat}%` }} />
            </div>
          </Area>
        )}

        <Area
          titulo="Produtos Financeiros"
          icone={HandCoins}
          linhas={[
            {
              rotulo: 'Consórcios em negociação',
              valor: p.credito.em_andamento,
              href: '/credito/consorcios/cotas?situacao=abertas',
            },
            { rotulo: 'Cotas do mês', valor: p.credito.contratadas_mes },
            {
              rotulo: 'Valor contratado no mês',
              valor: formatarMoeda(Number(p.credito.carta_mes)),
            },
          ]}
          atalhos={[
            { rotulo: 'Consórcios', href: '/credito/consorcios' },
            { rotulo: 'Novo consórcio', href: '/credito/nova', principal: true },
          ]}
        />

        <Area
          titulo="Gestão"
          icone={BarChart3}
          linhas={[
            {
              rotulo: 'Comissão no mês',
              valor: formatarMoeda(Number(p.gestao.comissao_mes)),
              href: '/financeiro',
            },
            {
              rotulo: 'Comissões a conferir',
              valor: p.gestao.a_conferir,
              atencao: p.gestao.a_conferir > 0,
              href: '/financeiro/comissoes',
            },
            {
              rotulo: 'Parcelas atrasadas',
              valor: p.gestao.parcelas_atrasadas,
              atencao: p.gestao.parcelas_atrasadas > 0,
              href: '/financeiro/parcelas',
            },
          ]}
          atalhos={[
            { rotulo: 'Financeiro', href: '/financeiro' },
            { rotulo: 'Relatórios', href: '/relatorios' },
          ]}
        />

        <section
          aria-labelledby="area-acoes"
          className="rounded-cartao border-border bg-muted/50 flex flex-col gap-3 border border-dashed p-5"
        >
          <h2 id="area-acoes" className="text-estrutura font-semibold">
            Ações rápidas
          </h2>
          {[
            { rotulo: 'Nova cotação', href: '/comercial/nova' },
            { rotulo: 'Nova apólice', href: '/apolices/nova' },
            { rotulo: 'Novo compromisso', href: '/agenda/novo' },
            { rotulo: 'Abrir sinistro', href: '/sinistros/novo' },
          ].map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="rounded-campo border-border bg-card hover:bg-muted flex min-h-11 items-center gap-2 border px-4 text-sm transition-colors"
            >
              <Plus className="size-4" aria-hidden /> {a.rotulo}
            </Link>
          ))}
        </section>
      </div>
    </div>
  )
}
