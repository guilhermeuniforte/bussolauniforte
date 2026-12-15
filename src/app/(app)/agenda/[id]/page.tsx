import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { Lock, Pencil } from 'lucide-react'
import { z } from 'zod'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { AcoesCompromisso, PautaAta } from '@/features/agenda/componentes/ficha-compromisso'
import { ListaTarefas } from '@/features/agenda/componentes/tarefas'
import { carregarCompromisso, listarTarefas } from '@/features/agenda/dados'
import {
  LEMBRETES,
  TIPOS_COMPROMISSO,
  TOM_COMPROMISSO,
  hojeIso,
  partesSP,
  type TipoCompromisso,
} from '@/features/agenda/esquemas'
import { formatarData } from '@/lib/formatadores'

export const metadata: Metadata = { title: 'Compromisso' }

type Props = {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  )
}

function quando(c: { inicio: string; fim: string; dia_inteiro: boolean }) {
  const a = partesSP(c.inicio)
  const b = partesSP(c.fim)
  if (c.dia_inteiro)
    return a.dia === b.dia
      ? `${formatarData(a.dia)}, dia inteiro`
      : `${formatarData(a.dia)} a ${formatarData(b.dia)}`
  return a.dia === b.dia
    ? `${formatarData(a.dia)}, ${a.hora} às ${b.hora}`
    : `${formatarData(a.dia)} ${a.hora} a ${formatarData(b.dia)} ${b.hora}`
}

async function Conteudo({ params, searchParams }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const sp = await searchParams
  const { supabase, perfil, ehAdmin } = await contextoClientes()
  const c = await carregarCompromisso(supabase, id)
  if (!c) notFound()
  const [tarefas, corretores] = c.privado
    ? [[], []]
    : await Promise.all([listarTarefas(supabase, { compromisso: id }), listarCorretores(supabase)])
  const tipo = c.tipo as TipoCompromisso
  const podeExcluir = c.dono_id === perfil.id || (!c.privado && ehAdmin)
  // Particular: todos veem, só o dono altera (D172).
  const podeEditar = !c.privado || c.dono_id === perfil.id
  const lembrete =
    LEMBRETES[String(c.lembrete_minutos ?? '') as keyof typeof LEMBRETES] ??
    `${c.lembrete_minutos} min antes`

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo={c.titulo}
        descricao={quando(c)}
        voltarPara="/agenda"
        acoes={
          podeEditar ? (
            <Button asChild variant="contorno">
              <Link href={`/agenda/${id}/editar`}>
                <Pencil aria-hidden /> Editar
              </Link>
            </Button>
          ) : undefined
        }
      />
      {sp.salvo === 'novo' && <Alert tom="sucesso">Compromisso criado.</Alert>}
      {c.cancelado && <Alert tom="atencao">Este compromisso foi cancelado.</Alert>}
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          {c.privado ? (
            <Card className="text-muted-foreground flex items-start gap-2 p-5 text-sm">
              <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
              {c.dono_id === perfil.id
                ? 'Compromisso particular. Todos veem na agenda, com esta observação; só você pode alterar ou excluir.'
                : `Compromisso particular de ${c.dono?.nome ?? 'um colega'}. Só ${c.dono?.nome?.split(' ')[0] ?? 'o dono'} pode alterar ou excluir.`}
            </Card>
          ) : (
            <>
              <PautaAta id={id} pauta={c.pauta} ata={c.ata} />
              <section aria-labelledby="titulo-encaminhamentos" className="space-y-3">
                <h2 id="titulo-encaminhamentos" className="font-semibold">
                  Encaminhamentos (tarefas)
                </h2>
                <ListaTarefas
                  tarefas={tarefas}
                  corretores={corretores}
                  usuarioId={perfil.id}
                  hoje={hojeIso()}
                  vinculo={{
                    compromisso_id: id,
                    cliente_id: c.cliente_id ?? undefined,
                    cliente_nome: c.clientes?.nome ?? undefined,
                  }}
                  compacta
                  ehAdmin={ehAdmin}
                />
              </section>
            </>
          )}
          {c.descricao && <p className="text-sm whitespace-pre-line">{c.descricao}</p>}
        </div>
        <aside className="space-y-4">
          <Card className="p-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">Dados</h2>
              <Badge tom={TOM_COMPROMISSO[tipo]}>{TIPOS_COMPROMISSO[tipo]}</Badge>
            </div>
            <dl className="divide-border divide-y">
              <Linha rotulo="Agenda de">{c.dono?.nome}</Linha>
              {c.compromisso_participantes.length > 0 && (
                <Linha rotulo="Participantes">
                  {c.compromisso_participantes.map((p) => p.perfis?.nome.split(' ')[0]).join(', ')}
                </Linha>
              )}
              {c.local && <Linha rotulo="Local">{c.local}</Linha>}
              {c.link && (
                <Linha rotulo="Online">
                  <a
                    href={c.link}
                    target="_blank"
                    rel="noreferrer"
                    className="text-azul-violeta hover:underline"
                  >
                    Entrar na reunião
                  </a>
                </Linha>
              )}
              {c.clientes && (
                <Linha rotulo="Cliente">
                  <Link href={`/clientes/${c.clientes.id}`} className="hover:underline">
                    {c.clientes.nome}
                  </Link>
                </Linha>
              )}
              {c.oportunidades && (
                <Linha rotulo="Oportunidade">
                  <Link href={`/comercial/${c.oportunidades.id}`} className="hover:underline">
                    {c.oportunidades.titulo ?? 'Ver oportunidade'}
                  </Link>
                </Linha>
              )}
              <Linha rotulo="Lembrete">{lembrete}</Linha>
            </dl>
          </Card>
          <AcoesCompromisso id={id} cancelado={c.cancelado} podeExcluir={podeExcluir} />
        </aside>
      </div>
    </div>
  )
}

export default function PaginaCompromisso(props: Props) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo {...props} />
    </Suspense>
  )
}
