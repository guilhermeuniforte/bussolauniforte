import 'server-only'
import type { criarClienteServidor } from '@/lib/supabase/cliente-servidor'

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>

const CAMPOS_TAREFA =
  '*, responsavel:perfis!tarefas_responsavel_id_fkey(id, nome), autor:perfis!tarefas_criado_por_fkey(id, nome), clientes(id, nome), compromissos(id, titulo), tarefa_participantes(usuario_id)'

export async function listarTarefas(
  supabase: Cliente,
  f: {
    id?: string
    responsavel?: string | null
    criadoPor?: string | null
    cliente?: string | null
    compromisso?: string | null
    concluidasDesde?: string | null
    prazoDe?: string
    prazoAte?: string
  },
) {
  let q = supabase.from('tarefas').select(CAMPOS_TAREFA).limit(1000)
  // Responsável ou uma das outras pessoas da tarefa (Módulo 29B).
  if (f.responsavel) {
    const { data: comigo } = await supabase
      .from('tarefa_participantes')
      .select('tarefa_id')
      .eq('usuario_id', f.responsavel)
      .limit(1000)
    const ids = (comigo ?? []).map((x) => x.tarefa_id)
    q = ids.length
      ? q.or(`responsavel_id.eq.${f.responsavel},id.in.(${ids.join(',')})`)
      : q.eq('responsavel_id', f.responsavel)
  }
  if (f.id) q = q.eq('id', f.id)
  if (f.criadoPor) q = q.eq('criado_por', f.criadoPor)
  if (f.cliente) q = q.eq('cliente_id', f.cliente)
  if (f.compromisso) q = q.eq('compromisso_id', f.compromisso)
  if (f.prazoDe) q = q.gte('prazo', f.prazoDe)
  if (f.prazoAte) q = q.lte('prazo', f.prazoAte)
  // Concluídas/canceladas só as recentes (as abertas sempre).
  if (f.concluidasDesde !== undefined)
    q = f.concluidasDesde
      ? q.or(
          `status.in.(aberta,em_andamento),concluida_em.gte.${f.concluidasDesde},atualizado_em.gte.${f.concluidasDesde}`,
        )
      : q.in('status', ['aberta', 'em_andamento'])
  const { data } = await q.order('prazo', { ascending: true, nullsFirst: false })
  return data ?? []
}

export async function compromissosDoPeriodo(supabase: Cliente, inicio: string, fim: string) {
  const [{ data }, ocupado] = await Promise.all([
    supabase
      .from('compromissos')
      .select(
        '*, dono:perfis!compromissos_dono_id_fkey(id, nome), clientes(id, nome), compromisso_participantes(usuario_id)',
      )
      .lt('inicio', fim)
      .gt('fim', inicio)
      .order('inicio')
      .limit(1000),
    supabase.rpc('agenda_ocupado', { p_inicio: inicio, p_fim: fim }),
  ])
  return { compromissos: data ?? [], ocupado: ocupado.data ?? [] }
}

export async function carregarCompromisso(supabase: Cliente, id: string) {
  const { data } = await supabase
    .from('compromissos')
    .select(
      '*, dono:perfis!compromissos_dono_id_fkey(id, nome), clientes(id, nome), oportunidades(id, titulo), compromisso_participantes(usuario_id, perfis(id, nome))',
    )
    .eq('id', id)
    .maybeSingle()
  return data
}
