import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Building2, Cake, ChevronLeft, ChevronRight, MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista, EstadoVazio } from '@/components/padroes/estados'
import {
  lerAba,
  lerMes,
  linkWhatsApp,
  navegarMes,
  periodoAniversarios,
  rotuloAnos,
  rotuloDia,
  tituloMes,
  type AbaAniversario,
} from '@/features/clientes/aniversarios'
import { contextoClientes } from '@/features/clientes/dados'

export const metadata: Metadata = { title: 'Aniversariantes' }

type Params = Promise<Record<string, string | string[] | undefined>>
const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)
const hojeSP = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

const ABAS: { aba: AbaAniversario; rotulo: string }[] = [
  { aba: 'hoje', rotulo: 'Hoje' },
  { aba: 'semana', rotulo: 'Próximos 7 dias' },
  { aba: 'mes', rotulo: 'Mês' },
]

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const hoje = hojeSP()
  const aba = lerAba(texto(p.aba))
  const mes = lerMes(texto(p.mes), hoje)
  const { inicio, fim } = periodoAniversarios(aba, hoje, mes)
  const { supabase } = await contextoClientes()
  const { data } = await supabase.rpc('aniversariantes', { p_inicio: inicio, p_fim: fim })
  const linhas = data ?? []
  const porDia = new Map<string, typeof linhas>()
  for (const l of linhas) porDia.set(l.dia, [...(porDia.get(l.dia) ?? []), l])
  const pf = linhas.filter((l) => l.tipo !== 'pj').length

  return (
    <div className="space-y-5">
      <nav aria-label="Período" className="flex flex-wrap items-center gap-2">
        {ABAS.map((a) => (
          <Button key={a.aba} asChild size="sm" variant={a.aba === aba ? 'default' : 'contorno'}>
            <Link
              href={`/clientes/aniversariantes?aba=${a.aba}${a.aba === 'mes' ? `&mes=${mes}` : ''}`}
              aria-current={a.aba === aba ? 'page' : undefined}
            >
              {a.rotulo}
            </Link>
          </Button>
        ))}
        {aba === 'mes' && (
          <div className="ml-auto flex items-center gap-1">
            <Button asChild size="sm" variant="fantasma" aria-label="Mês anterior">
              <Link href={`/clientes/aniversariantes?aba=mes&mes=${navegarMes(mes, -1)}`}>
                <ChevronLeft aria-hidden />
              </Link>
            </Button>
            <span className="min-w-40 text-center text-sm font-medium first-letter:uppercase">
              {tituloMes(mes)}
            </span>
            <Button asChild size="sm" variant="fantasma" aria-label="Próximo mês">
              <Link href={`/clientes/aniversariantes?aba=mes&mes=${navegarMes(mes, 1)}`}>
                <ChevronRight aria-hidden />
              </Link>
            </Button>
          </div>
        )}
      </nav>

      <p className="text-muted-foreground text-sm">
        {linhas.length === 0
          ? 'Nenhum aniversário no período.'
          : `${linhas.length} aniversário(s): ${pf} de pessoas e ${linhas.length - pf} de fundação de empresas.`}
      </p>

      {linhas.length === 0 ? (
        <EstadoVazio
          icone={Cake}
          titulo="Ninguém faz aniversário neste período"
          descricao="Datas de nascimento (pessoas) e de fundação (empresas) vêm do cadastro do cliente."
        />
      ) : (
        <div className="space-y-6">
          {[...porDia.entries()].map(([dia, itens]) => (
            <section key={dia} aria-labelledby={`dia-${dia}`} className="space-y-2">
              <h2
                id={`dia-${dia}`}
                className="text-estrutura text-sm font-semibold first-letter:uppercase"
              >
                {dia === hoje ? `Hoje — ${rotuloDia(dia)}` : rotuloDia(dia)}
              </h2>
              <ul className="divide-y rounded-xl border">
                {itens.map((c) => {
                  const zap = linkWhatsApp(
                    c.telefone,
                    c.tipo === 'pj'
                      ? `Olá! Parabéns pelo aniversário de fundação da ${c.nome_fantasia || c.nome}!`
                      : `Olá! Feliz aniversário!`,
                  )
                  return (
                    <li key={c.id} className="flex flex-wrap items-center gap-3 p-3">
                      {c.tipo === 'pj' ? (
                        <Building2 aria-hidden className="text-muted-foreground size-5" />
                      ) : (
                        <Cake aria-hidden className="text-muted-foreground size-5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <Link href={`/clientes/${c.id}`} className="font-medium hover:underline">
                          {c.nome_fantasia || c.nome}
                        </Link>
                        <p className="text-muted-foreground text-sm">
                          {rotuloAnos(c.tipo, c.anos)}
                          {c.corretores ? ` · ${c.corretores}` : ''}
                          {c.telefone ? ` · ${c.telefone}` : ''}
                        </p>
                      </div>
                      {zap && (
                        <Button asChild size="sm" variant="contorno">
                          <a href={zap} target="_blank" rel="noopener noreferrer">
                            <MessageCircle aria-hidden /> WhatsApp
                          </a>
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

export default function PaginaAniversariantes({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Aniversariantes"
        descricao="Aniversários de clientes (nascimento) e de fundação das empresas."
        voltarPara="/clientes"
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
