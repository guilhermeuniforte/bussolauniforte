import {
  apolicesCadastradasEmail,
  EMAIL_CENTRAL,
  hojeSP,
  resumoDiario,
  resumoEquipe,
  somarDias,
  type Aniversario,
  type ApoliceCadastradaEmail,
  type ApoliceVencendo,
  type CompromissoDia,
  type DadosResumo,
  type TarefaDia,
} from '@/features/emails/modelos'
import { linkAniversario } from '@/features/clientes/aniversarios'
import { relatorioApolicesEmailPdf } from '@/features/relatorios/apolices-email-pdf'
import { enviarEmail } from '@/integrations/email/gmail'
import { autorizarRotina, enviarUmaVez, naoAutorizado } from '@/lib/rotinas'

export const maxDuration = 60

/**
 * POST /api/rotinas/resumo-diario — 07:00 (pg_cron). Para cada corretor ativo: apólices que vencem
 * hoje e amanhã, os compromissos e tarefas dele no dia e os aniversariantes do dia. A caixa central
 * recebe o resumo da equipe (compromisso particular só com a hora). Cada envio entra uma vez por dia.
 */
export async function POST(request: Request) {
  const db = await autorizarRotina(request)
  if (!db) return naoAutorizado()

  const hoje = hojeSP()
  const amanha = somarDias(hoje, 1)
  const [{ data: apolices }, { data: aniversarios }, { data: perfis }] = await Promise.all([
    db.rpc('emails_apolices_vencendo', { p_inicio: hoje, p_fim: amanha }),
    db.rpc('aniversariantes', { p_inicio: hoje, p_fim: hoje }),
    db.from('perfis').select('id, nome, email, papel').eq('ativo', true).order('nome'),
  ])
  const paraApolice = (a: NonNullable<typeof apolices>[number]): ApoliceVencendo => ({
    id: a.id,
    cliente: a.cliente,
    ramo: a.ramo,
    seguradora: a.seguradora,
    numero: a.numero,
    corretores: a.corretores,
  })
  const dados: DadosResumo = {
    data: hoje,
    vencemHoje: (apolices ?? []).filter((a) => a.fim_vigencia === hoje).map(paraApolice),
    vencemAmanha: (apolices ?? []).filter((a) => a.fim_vigencia === amanha).map(paraApolice),
    aniversarios: (aniversarios ?? []).map((a): Aniversario => ({
      id: a.id,
      nome: a.nome_fantasia || a.nome,
      tipo: a.tipo,
      anos: a.anos,
      telefone: a.telefone,
      vinculo: a.vinculo,
      link: linkAniversario(a),
    })),
  }

  const equipe: { nome: string; compromissos: CompromissoDia[]; tarefas: number }[] = []
  const resultado: Record<string, string> = {}
  for (const p of perfis ?? []) {
    const [{ data: agenda }, { data: tarefas }, { count: atrasadas }] = await Promise.all([
      db.rpc('emails_agenda_dia', { p_usuario: p.id, p_dia: hoje }),
      db
        .from('tarefas')
        .select('id, titulo, hora, clientes(nome)')
        .eq('responsavel_id', p.id)
        .in('status', ['aberta', 'em_andamento'])
        .eq('prazo', hoje)
        .order('hora', { nullsFirst: true }),
      db
        .from('tarefas')
        .select('id', { count: 'exact', head: true })
        .eq('responsavel_id', p.id)
        .in('status', ['aberta', 'em_andamento'])
        .lt('prazo', hoje),
    ])
    const compromissos: CompromissoDia[] = (agenda ?? []).map((c) => ({
      id: c.id,
      titulo: c.titulo,
      inicio: c.inicio,
      dia_inteiro: c.dia_inteiro,
      privado: c.privado,
      dono: c.dono,
    }))
    const listaTarefas: TarefaDia[] = (tarefas ?? []).map((t) => ({
      id: t.id,
      titulo: t.titulo,
      hora: t.hora,
      cliente: (t.clientes as unknown as { nome: string } | null)?.nome ?? null,
    }))
    equipe.push({
      nome: p.nome,
      // Na agenda da equipe, cada compromisso aparece uma vez: na do dono.
      compromissos: compromissos.filter((c) => c.dono === p.nome),
      tarefas: listaTarefas.length,
    })
    resultado[p.nome] = await enviarUmaVez(db, `resumo:${hoje}:${p.id}`, () =>
      enviarEmail(
        [p.email],
        resumoDiario(p.nome, dados, compromissos, listaTarefas, atrasadas ?? 0),
      ),
    )
  }
  // Apólices cadastradas pelo e-mail nas últimas 24 h: relatório para o administrador conferir
  // a comissão (Módulo 40).
  const { data: novas } = await db
    .from('apolices')
    .select(
      'id, observacoes, numero_apolice, numero_proposta, inicio_vigencia, fim_vigencia, percentual_comissao, percentual_parceiro, premio_liquido, clientes(nome), ramos(nome), seguradoras(nome), parceiros(nome), apolice_corretores(perfis(nome))',
    )
    .like('observacoes', 'Cadastrada pelo Bússola a partir do e-mail%')
    .gte('criado_em', new Date(Date.now() - 24 * 3600_000).toISOString())
    .order('criado_em')
  if (novas?.length) {
    const itens: ApoliceCadastradaEmail[] = novas.map((a) => ({
      id: a.id,
      cliente: a.clientes?.nome ?? '—',
      ramo: a.ramos?.nome ?? '—',
      seguradora: a.seguradoras?.nome ?? '—',
      numero: a.numero_apolice ?? a.numero_proposta,
      inicio: a.inicio_vigencia,
      fim: a.fim_vigencia,
      percentualComissao: a.percentual_comissao,
      percentualParceiro: a.percentual_parceiro,
      parceiro: a.parceiros?.nome ?? null,
      corretores:
        (a.apolice_corretores ?? [])
          .map((c) => (c.perfis as unknown as { nome: string } | null)?.nome?.split(' ')[0])
          .filter(Boolean)
          .join(', ') || null,
      premioLiquido: a.premio_liquido ? Number(a.premio_liquido) : null,
      origemComissao: /Comissão informada/i.test(a.observacoes ?? '') ? 'informada' : 'padrão',
    }))
    const admins = (perfis ?? []).filter((p) => p.papel === 'admin').map((p) => p.email)
    if (admins.length)
      resultado.apolices_email = await enviarUmaVez(db, `apolices-email:${hoje}`, () =>
        relatorioApolicesEmailPdf(itens, hoje).then((pdf) =>
          enviarEmail(admins, apolicesCadastradasEmail(itens), [
            {
              nome: `apolices-cadastradas-pelo-email-${hoje}.pdf`,
              conteudo: Buffer.from(pdf),
              tipo: 'application/pdf',
            },
          ]),
        ),
      )
  }
  resultado.central = await enviarUmaVez(db, `resumo:${hoje}:central`, () =>
    enviarEmail([EMAIL_CENTRAL], resumoEquipe(dados, equipe)),
  )
  return Response.json({ ok: true, resultado })
}
