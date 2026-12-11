import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Building2, Cake, ChevronLeft, ChevronRight, MessageCircle, UserRound } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista, EstadoVazio } from '@/components/padroes/estados'
import {
  lerAba,
  lerMes,
  linkAniversario,
  linkWhatsApp,
  navegarMes,
  periodoAniversarios,
  rotuloAnos,
  tipoComemoracao,
  rotuloDia,
  rotuloOrigem,
  tituloMes,
  type AbaAniversario,
} from '@/features/clientes/aniversarios'
import {
  ExcluirPessoaAniversario,
  FormularioPessoaAniversario,
} from '@/features/clientes/componentes/pessoas-aniversario'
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
  { aba: 'pessoas', rotulo: 'Pessoas incluídas' },
]

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const hoje = hojeSP()
  const aba = lerAba(texto(p.aba))
  const mes = lerMes(texto(p.mes), hoje)
  const { supabase } = await contextoClientes()
  const { data: pessoas } = await supabase
    .from('pessoas_aniversario')
    .select('id, nome, data_nascimento, telefone, email, relacao, observacoes')
    .order('nome')
  const pessoaPorId = new Map((pessoas ?? []).map((p) => [p.id, p]))
  if (aba === 'pessoas') return <ListaPessoas pessoas={pessoas ?? []} />
  const { inicio, fim } = periodoAniversarios(aba, hoje, mes)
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
                  const link = linkAniversario(c)
                  const origem = rotuloOrigem(c.origem)
                  const pessoa = c.origem === 'pessoa' ? pessoaPorId.get(c.id) : undefined
                  return (
                    <li
                      key={`${c.origem}-${c.id}`}
                      className="flex flex-wrap items-center gap-3 p-3"
                    >
                      <span
                        className={
                          c.tipo === 'pj'
                            ? 'bg-laranja/12 text-laranja flex size-10 shrink-0 items-center justify-center rounded-full'
                            : 'bg-status-ok/12 text-status-ok flex size-10 shrink-0 items-center justify-center rounded-full'
                        }
                      >
                        {c.tipo === 'pj' ? (
                          <Building2 aria-hidden className="size-5" />
                        ) : c.origem === 'cliente' ? (
                          <Cake aria-hidden className="size-5" />
                        ) : (
                          <UserRound aria-hidden className="size-5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {link ? (
                            <Link href={link} className="font-medium hover:underline">
                              {c.nome_fantasia || c.nome}
                            </Link>
                          ) : (
                            <span className="font-medium">{c.nome}</span>
                          )}
                          <Badge tom={tipoComemoracao(c.tipo).tom}>
                            {tipoComemoracao(c.tipo).rotulo}
                          </Badge>
                          {origem && <Badge tom="neutro">{origem}</Badge>}
                        </div>
                        <p className="text-muted-foreground text-sm">
                          <span className="text-foreground font-medium">
                            {rotuloAnos(c.tipo, c.anos)}
                          </span>
                          {c.vinculo ? ` · ${c.vinculo}` : ''}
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
                      {pessoa && (
                        <div className="flex">
                          <FormularioPessoaAniversario pessoa={pessoa} />
                          <ExcluirPessoaAniversario id={pessoa.id} nome={pessoa.nome} />
                        </div>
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

function ListaPessoas({
  pessoas,
}: {
  pessoas: {
    id: string
    nome: string
    data_nascimento: string
    telefone: string | null
    email: string | null
    relacao: string | null
    observacoes: string | null
  }[]
}) {
  const ordenadas = [...pessoas].sort((a, b) =>
    a.data_nascimento.slice(5).localeCompare(b.data_nascimento.slice(5)),
  )
  return (
    <div className="space-y-5">
      <nav aria-label="Período" className="flex flex-wrap items-center gap-2">
        {ABAS.map((a) => (
          <Button
            key={a.aba}
            asChild
            size="sm"
            variant={a.aba === 'pessoas' ? 'default' : 'contorno'}
          >
            <Link
              href={`/clientes/aniversariantes?aba=${a.aba}`}
              aria-current={a.aba === 'pessoas' ? 'page' : undefined}
            >
              {a.rotulo}
            </Link>
          </Button>
        ))}
      </nav>
      {ordenadas.length === 0 ? (
        <EstadoVazio
          icone={UserRound}
          titulo="Nenhuma pessoa incluída"
          descricao="Use o botão Incluir pessoa para quem não é cliente. Contatos de clientes ganham a data de nascimento no próprio cadastro do contato."
        />
      ) : (
        <ul className="divide-y rounded-xl border">
          {ordenadas.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 p-3">
              <UserRound aria-hidden className="text-muted-foreground size-5" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{p.nome}</p>
                <p className="text-muted-foreground text-sm">
                  {p.data_nascimento.slice(8, 10)}/{p.data_nascimento.slice(5, 7)}
                  {p.relacao ? ` · ${p.relacao}` : ''}
                  {p.telefone ? ` · ${p.telefone}` : ''}
                </p>
              </div>
              <FormularioPessoaAniversario pessoa={p} />
              <ExcluirPessoaAniversario id={p.id} nome={p.nome} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function PaginaAniversariantes({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Aniversariantes"
        descricao="Aniversários de clientes (nascimento e fundação), dos contatos dos clientes e das pessoas incluídas."
        voltarPara="/clientes"
        acoes={<FormularioPessoaAniversario />}
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
