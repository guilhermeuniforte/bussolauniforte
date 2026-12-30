import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { Building2, Pencil, UserRound } from 'lucide-react'
import { z } from 'zod'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { AbasFicha } from '@/features/clientes/componentes/abas-ficha'
import { SacCliente } from '@/features/sac/componentes/sac-cliente'
import { ListaTarefas } from '@/features/agenda/componentes/tarefas'
import { listarTarefas } from '@/features/agenda/dados'
import { hojeIso, somarDias } from '@/features/agenda/esquemas'
import { AvisoSalvo } from '@/features/clientes/componentes/aviso-salvo'
import { BensCliente } from '@/features/clientes/componentes/bens-cliente'
import { ContatosCliente } from '@/features/clientes/componentes/contatos-cliente'
import { DadosCliente } from '@/features/clientes/componentes/dados-cliente'
import { ApolicesCliente } from '@/features/apolices/componentes/apolices-cliente'
import { buscarApolices } from '@/features/apolices/dados'
import { DocumentosCliente } from '@/features/documentos/componentes/documentos-cliente'
import { buscarDocumentos, listarTipos } from '@/features/documentos/dados'
import { EnderecosCliente } from '@/features/clientes/componentes/enderecos-cliente'
import { ExcluirCliente } from '@/features/clientes/componentes/excluir-cliente'
import { HistoricoCliente } from '@/features/clientes/componentes/historico-cliente'
import { TOM_STATUS } from '@/features/clientes/componentes/lista-clientes'
import { VinculosCliente } from '@/features/clientes/componentes/vinculos-cliente'
import { contextoClientes, corretoresDoCliente, listarCorretores } from '@/features/clientes/dados'
import { STATUS_CLIENTE, TIPOS_CLIENTE, type StatusCliente } from '@/features/clientes/esquemas'
import { mascaraCpfCnpj } from '@/lib/br/mascaras'

export const metadata: Metadata = { title: 'Cliente' }

async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { supabase, perfil, ehAdmin } = await contextoClientes()

  const { data: cliente } = await supabase.from('clientes').select('*').eq('id', id).maybeSingle()
  if (!cliente) notFound()

  const [
    contatos,
    enderecos,
    bens,
    rede,
    anotacoes,
    historico,
    responsavel,
    documentos,
    tiposDocumento,
    apolices,
    tarefasCliente,
    corretoresTarefa,
    corretoresCliente,
    sacCotacoes,
    sacPropostas,
    sacComissoes,
  ] = await Promise.all([
    supabase
      .from('contatos_cliente')
      .select('*')
      .eq('cliente_id', id)
      .order('principal', { ascending: false })
      .order('nome'),
    supabase
      .from('enderecos_cliente')
      .select('*')
      .eq('cliente_id', id)
      .order('principal', { ascending: false })
      .order('criado_em'),
    supabase.from('bens').select('*').eq('cliente_id', id).order('tipo').order('descricao'),
    supabase.rpc('rede_vinculos', { p_cliente_id: id }),
    supabase
      .from('anotacoes')
      .select('id, texto, criado_em, autor_id, perfis(nome)')
      .eq('cliente_id', id)
      .order('criado_em', { ascending: false }),
    supabase.rpc('historico_cliente', { p_cliente_id: id }),
    cliente.corretor_responsavel_id
      ? supabase
          .from('perfis')
          .select('nome')
          .eq('id', cliente.corretor_responsavel_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    buscarDocumentos(supabase, { cliente: id, limite: 200 }),
    listarTipos(supabase),
    buscarApolices(supabase, { cliente: id, limite: 200 }),
    listarTarefas(supabase, { cliente: id, concluidasDesde: somarDias(hojeIso(), -30) }),
    listarCorretores(supabase),
    corretoresDoCliente(supabase, id),
    supabase
      .from('sac_cotacoes')
      .select(
        'id, cadastro, produto, seguradora, situacao, motivo_nao_fecha, item_segurado, premio_liquido, corretores',
      )
      .or(`cliente_id.eq.${id}${cliente.documento ? `,documento.eq.${cliente.documento}` : ''}`)
      .order('cadastro', { ascending: false })
      .limit(200),
    supabase
      .from('sac_propostas')
      .select('id, cadastro, produto, numero_proposta, numero_cia, premio_liquido, corretores')
      .or(`cliente_id.eq.${id}${cliente.documento ? `,documento.eq.${cliente.documento}` : ''}`)
      .order('cadastro', { ascending: false })
      .limit(200),
    supabase
      .from('sac_comissoes')
      .select('id, deposito, numero_apolice, apolice_id, parcela, valor_liquido, perfis(nome)')
      .eq('cliente_id', id)
      .order('deposito', { ascending: false })
      .limit(100),
    // LGPD: abrir a ficha fica registrado na auditoria.
    supabase.rpc('registrar_acesso', {
      acao: 'visualizacao_sensivel',
      tabela: 'clientes',
      registro_id: id,
    }),
  ])

  const pj = cliente.tipo === 'pj'
  const Icone = pj ? Building2 : UserRound
  return (
    <div className="space-y-6">
      <AvisoSalvo />
      <CabecalhoPagina
        titulo={cliente.nome}
        descricao={[
          TIPOS_CLIENTE[cliente.tipo as 'pf' | 'pj'],
          cliente.documento ? mascaraCpfCnpj(cliente.documento) : null,
          cliente.nome_fantasia,
        ]
          .filter(Boolean)
          .join(' · ')}
        voltarPara="/clientes"
        acoes={
          <div className="flex flex-wrap gap-2">
            {ehAdmin && <ExcluirCliente id={id} nome={cliente.nome} />}
            <Button asChild variant="contorno">
              <Link href={`/clientes/${id}/editar`}>
                <Pencil aria-hidden /> Editar
              </Link>
            </Button>
          </div>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <Icone className="text-muted-foreground size-4" aria-hidden />
        <Badge tom={TOM_STATUS[cliente.status as StatusCliente] ?? 'neutro'}>
          {STATUS_CLIENTE[cliente.status as StatusCliente] ?? cliente.status}
        </Badge>
        {responsavel.data?.nome && (
          <span className="text-muted-foreground text-sm">
            Responsável: {responsavel.data.nome}
          </span>
        )}
        {corretoresCliente.length > 0 && (
          <span className="text-muted-foreground text-sm">
            · Corretores: {corretoresCliente.map((c) => c.nome).join(', ')}
          </span>
        )}
      </div>
      <AbasFicha
        abas={[
          {
            valor: 'dados',
            rotulo: 'Dados',
            conteudo: (
              <DadosCliente
                cliente={cliente}
                responsavel={responsavel.data?.nome ?? null}
                corretores={corretoresCliente.map((c) => c.nome)}
              />
            ),
          },
          {
            valor: 'contatos',
            rotulo: 'Contatos',
            contador: contatos.data?.length,
            conteudo: <ContatosCliente clienteId={id} contatos={contatos.data ?? []} pf={!pj} />,
          },
          {
            valor: 'enderecos',
            rotulo: 'Endereços',
            contador: enderecos.data?.length,
            conteudo: <EnderecosCliente clienteId={id} enderecos={enderecos.data ?? []} />,
          },
          {
            valor: 'bens',
            rotulo: 'Bens',
            contador: bens.data?.length,
            conteudo: <BensCliente clienteId={id} bens={bens.data ?? []} />,
          },
          {
            valor: 'vinculos',
            rotulo: 'Vínculos',
            contador: rede.data?.filter((r) => r.nivel === 1).length,
            conteudo: (
              <VinculosCliente clienteId={id} nomeCliente={cliente.nome} rede={rede.data ?? []} />
            ),
          },
          {
            valor: 'apolices',
            rotulo: 'Apólices',
            contador: apolices.total,
            conteudo: <ApolicesCliente clienteId={id} apolices={apolices.linhas} />,
          },
          {
            valor: 'sac',
            rotulo: 'SAC',
            contador:
              (sacCotacoes.data?.length ?? 0) + (sacPropostas.data?.length ?? 0) || undefined,
            conteudo: (
              <SacCliente
                cotacoes={sacCotacoes.data ?? []}
                propostas={sacPropostas.data ?? []}
                comissoes={(sacComissoes.data ?? []).map((k) => ({
                  ...k,
                  usuario: (k.perfis as { nome: string } | null)?.nome ?? null,
                }))}
              />
            ),
          },
          {
            valor: 'documentos',
            rotulo: 'Documentos',
            contador: documentos.total,
            conteudo: (
              <DocumentosCliente
                clienteId={id}
                documentos={documentos.linhas}
                tipos={tiposDocumento}
                ehAdmin={ehAdmin}
              />
            ),
          },
          {
            valor: 'tarefas',
            rotulo: 'Tarefas',
            contador:
              tarefasCliente.filter((t) => t.status === 'aberta' || t.status === 'em_andamento')
                .length || undefined,
            conteudo: (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <Button asChild size="sm" variant="contorno">
                    <Link href={`/agenda/novo?cliente=${id}`}>Agendar compromisso</Link>
                  </Button>
                </div>
                <ListaTarefas
                  tarefas={tarefasCliente}
                  corretores={corretoresTarefa}
                  usuarioId={perfil.id}
                  hoje={hojeIso()}
                  vinculo={{ cliente_id: id, cliente_nome: cliente.nome }}
                  compacta
                  ehAdmin={ehAdmin}
                />
              </div>
            ),
          },
          {
            valor: 'historico',
            rotulo: 'Histórico',
            conteudo: (
              <HistoricoCliente
                clienteId={id}
                eventos={historico.data ?? []}
                anotacoes={(anotacoes.data ?? []).map((a) => ({
                  id: a.id,
                  texto: a.texto,
                  criado_em: a.criado_em,
                  autor: a.perfis?.nome ?? null,
                  podeApagar: ehAdmin || a.autor_id === perfil.id,
                }))}
              />
            ),
          },
        ]}
      />
    </div>
  )
}

export default function PaginaCliente({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Ficha params={params} />
    </Suspense>
  )
}
