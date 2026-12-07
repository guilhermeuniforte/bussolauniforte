import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { contextoClientes, listarCorretores } from '@/features/clientes/dados'
import { FormularioCompromisso } from '@/features/agenda/componentes/formulario-compromisso'
import { carregarCompromisso } from '@/features/agenda/dados'
import { partesSP } from '@/features/agenda/esquemas'

export const metadata: Metadata = { title: 'Editar compromisso' }

type Props = { params: Promise<{ id: string }> }

async function Conteudo({ params }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase, perfil } = await contextoClientes()
  const [c, pessoas] = await Promise.all([
    carregarCompromisso(supabase, id),
    listarCorretores(supabase),
  ])
  if (!c) notFound()
  const ini = partesSP(c.inicio)
  const fim = partesSP(c.fim)
  return (
    <>
      <CabecalhoPagina titulo="Editar compromisso" voltarPara={`/agenda/${id}`} />
      <FormularioCompromisso
        id={id}
        usuarioId={perfil.id}
        pessoas={pessoas}
        inicial={{
          titulo: c.titulo,
          tipo: c.tipo,
          dono_id: c.dono_id,
          data: ini.dia,
          data_fim: fim.dia !== ini.dia ? fim.dia : null,
          hora_inicio: c.dia_inteiro ? null : ini.hora,
          hora_fim: c.dia_inteiro ? null : fim.hora,
          dia_inteiro: c.dia_inteiro,
          local: c.local,
          link: c.link,
          descricao: c.descricao,
          cliente_id: c.cliente_id,
          cliente_nome: c.clientes?.nome ?? null,
          oportunidade_id: c.oportunidade_id,
          lembrete_minutos: c.lembrete_minutos,
          participantes: c.compromisso_participantes.map((p) => p.usuario_id),
        }}
      />
    </>
  )
}

export default function PaginaEditarCompromisso({ params }: Props) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  )
}
