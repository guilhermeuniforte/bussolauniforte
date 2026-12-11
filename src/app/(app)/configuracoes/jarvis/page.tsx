import { Suspense } from 'react'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { CarregandoLista } from '@/components/padroes/estados'
import { Alert } from '@/components/ui/alert'
import { obterUsuarioAtual } from '@/features/auth/sessao'
import { ConfigIA } from '@/features/jarvis/componentes/config-ia'
import { situacaoIA } from '@/features/jarvis/ia'
import { formatarMoeda } from '@/lib/formatadores'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

export const metadata: Metadata = { title: 'Jarvis: IA' }

async function Conteudo() {
  const perfil = await obterUsuarioAtual()
  if (perfil.papel !== 'admin') redirect('/configuracoes')
  const supabase = await criarClienteServidor()
  const [s, { data: resumo }] = await Promise.all([
    situacaoIA(supabase),
    supabase.rpc('ia_resumo_mes'),
  ])
  const pct = s.tetoBrl > 0 ? Math.min(100, Math.round((s.gastoBrl / s.tetoBrl) * 100)) : 0
  return (
    <div className="space-y-6">
      {!s.chaveCadastrada && (
        <Alert tom="atencao">
          <p>
            A IA ainda não está pronta. Confira na Vercel (Production) e faça o Redeploy depois de
            mudar:
          </p>
          <ul className="mt-2 list-disc pl-5">
            <li>
              IA_FORNECEDOR = anthropic: {s.diagnostico.fornecedor ? 'ok' : 'falta ou valor errado'}
            </li>
            <li>IA_API_KEY: {s.diagnostico.chave ? 'ok' : 'não encontrada'}</li>
            <li>
              IA_TETO_MENSAL_BRL (ex.: 300): {s.diagnostico.teto ? 'ok' : 'falta ou valor zero'}
            </li>
          </ul>
        </Alert>
      )}
      {s.chaveCadastrada && s.gastoBrl >= s.tetoBrl && (
        <Alert tom="atencao">
          O teto do mês foi atingido: o Jarvis voltou a usar só os comandos até o mês que vem. Para
          aumentar, mude IA_TETO_MENSAL_BRL na Vercel.
        </Alert>
      )}
      <section className="grid gap-4 sm:grid-cols-3" aria-label="Uso da IA no mês">
        <CartaoIndicador
          destaque
          rotulo="Gasto da equipe no mês"
          valor={<ValorReais valor={s.gastoBrl} />}
          detalhe={`${pct}% do teto`}
        />
        <CartaoIndicador
          rotulo="Teto mensal"
          valor={s.tetoBrl > 0 ? formatarMoeda(s.tetoBrl) : '—'}
          detalhe="Variável IA_TETO_MENSAL_BRL (Vercel)"
        />
        <CartaoIndicador
          rotulo="Situação"
          valor={s.pode ? 'Ligada' : 'Só comandos'}
          detalhe={s.modelo === 'claude-haiku-5-5' ? 'Claude Haiku 5.5' : 'Claude Sonnet 5.5'}
        />
      </section>
      <section className="rounded-cartao border-border space-y-4 border p-5">
        <h2 className="font-semibold">Configuração</h2>
        <ConfigIA ligada={s.ligada} modelo={s.modelo} cotacao={s.cotacao} />
        <p className="text-muted-foreground text-xs">
          O custo é calculado em dólar pelos tokens de cada conversa e convertido pela cotação
          acima. O sistema guarda só quem usou, quando e quanto custou; perguntas e respostas não
          ficam gravadas.
        </p>
      </section>
      <section className="rounded-cartao border-border space-y-3 border p-5">
        <h2 className="font-semibold">Uso no mês por pessoa</h2>
        {resumo?.length ? (
          <ul className="divide-border divide-y text-sm">
            {resumo.map((r) => (
              <li key={r.usuario} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="font-medium">{r.usuario}</span>
                <span className="text-muted-foreground">
                  {r.conversas} resposta(s) · {formatarMoeda(Number(r.custo_brl))}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">Ninguém usou a IA neste mês ainda.</p>
        )}
      </section>
    </div>
  )
}

export default function PaginaConfigJarvis() {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Jarvis: inteligência artificial"
        descricao="Liga a IA do Jarvis, escolhe o modelo e acompanha o gasto do mês."
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo />
      </Suspense>
    </div>
  )
}
