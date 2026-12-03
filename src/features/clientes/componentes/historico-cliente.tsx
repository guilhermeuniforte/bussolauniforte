'use client'

import { useActionState, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { LinhaDoTempo, type EventoLinhaDoTempo } from '@/components/padroes/linha-do-tempo'
import { EstadoVazio } from '@/components/padroes/estados'
import { salvarItem, type EstadoForm } from '../acoes'
import { BotaoExcluirItem } from './botao-excluir-item'

export type EventoHistorico = {
  criado_em: string
  acao: string
  tabela: string
  autor: string | null
  campos: string[] | null
}
export type AnotacaoFicha = {
  id: string
  texto: string
  criado_em: string
  autor: string | null
  podeApagar: boolean
}

const OBJETO: Record<string, string> = {
  clientes: 'cadastro',
  contatos_cliente: 'contato',
  enderecos_cliente: 'endereço',
  bens: 'bem',
  vinculos_cliente: 'vínculo',
  anotacoes: 'anotação',
}
const VERBO: Record<string, string> = { insert: 'incluído', update: 'alterado', delete: 'excluído' }
const CAMPO: Record<string, string> = {
  nome: 'nome',
  nome_fantasia: 'nome fantasia',
  documento: 'CPF/CNPJ',
  data_nascimento: 'data de nascimento/fundação',
  profissao: 'profissão',
  cnae: 'atividade',
  rntrc: 'RNTRC',
  estado_civil: 'estado civil',
  cnh_numero: 'CNH',
  cnh_categoria: 'categoria da CNH',
  cnh_validade: 'validade da CNH',
  inscricao_estadual: 'inscrição estadual',
  renda_mensal: 'renda',
  faturamento_anual: 'faturamento',
  cliente_desde: 'cliente desde',
  email: 'e-mail',
  telefone: 'telefone',
  whatsapp: 'WhatsApp',
  cep: 'CEP',
  logradouro: 'logradouro',
  numero: 'número',
  complemento: 'complemento',
  bairro: 'bairro',
  cidade: 'cidade',
  uf: 'UF',
  origem: 'origem',
  indicado_por: 'indicação',
  corretor_responsavel_id: 'corretor responsável',
  status: 'situação',
  observacoes: 'observações',
  consentimento_lgpd_em: 'consentimento LGPD',
  consentimento_lgpd_canal: 'canal do consentimento',
  tipo: 'tipo',
  descricao: 'descrição',
  placa: 'placa',
  dados: 'detalhes',
  cargo: 'cargo',
  principal: 'contato principal',
  participacao: 'participação',
  texto: 'texto',
}

function tituloEvento(e: EventoHistorico) {
  const obj = OBJETO[e.tabela] ?? e.tabela
  if (e.tabela === 'clientes' && e.acao === 'insert') return 'Cliente cadastrado'
  const verbo = VERBO[e.acao] ?? e.acao
  const genero = ['anotação'].includes(obj) ? verbo.replace(/o$/, 'a') : verbo
  return `${obj[0].toUpperCase()}${obj.slice(1)} ${genero}`
}

export function HistoricoCliente({
  clienteId,
  anotacoes,
  eventos,
}: {
  clienteId: string
  anotacoes: AnotacaoFicha[]
  eventos: EventoHistorico[]
}) {
  const formulario = useRef<HTMLFormElement>(null)
  const [estado, enviar, enviando] = useActionState<EstadoForm, FormData>(
    salvarItem.bind(null, 'anotacoes', clienteId, null),
    {},
  )
  // Cada resultado é tratado uma vez só (a tela pode ficar guardada e voltar a aparecer).
  const tratado = useRef<EstadoForm | null>(null)
  useEffect(() => {
    if (estado.ok && tratado.current !== estado) {
      tratado.current = estado
      toast.success('Anotação registrada.')
      formulario.current?.reset()
    }
  }, [estado])

  const linha: (EventoLinhaDoTempo & { anotacao?: AnotacaoFicha })[] = [
    ...anotacoes.map((a) => ({
      id: `a-${a.id}`,
      quando: a.criado_em,
      titulo: 'Anotação',
      descricao: a.texto,
      autor: a.autor ?? undefined,
      tom: 'destaque' as const,
      anotacao: a,
    })),
    ...eventos
      .filter((e) => e.tabela !== 'anotacoes')
      .map((e, i) => ({
        id: `h-${i}`,
        quando: e.criado_em,
        titulo: tituloEvento(e),
        descricao: e.campos?.length
          ? `Campos: ${e.campos.map((c) => CAMPO[c] ?? c).join(', ')}`
          : undefined,
        autor: e.autor ?? undefined,
        tom: e.acao === 'delete' ? ('erro' as const) : ('padrao' as const),
      })),
  ].sort((a, b) => new Date(b.quando).getTime() - new Date(a.quando).getTime())

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <form ref={formulario} action={enviar} className="space-y-3">
          {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
          <Label htmlFor="texto">Nova anotação</Label>
          <Textarea
            id="texto"
            name="texto"
            rows={3}
            placeholder="Ligação, visita, combinado com o cliente…"
            aria-invalid={estado.campos?.texto ? true : undefined}
          />
          {estado.campos?.texto && (
            <p className="text-status-erro text-sm">{estado.campos.texto}</p>
          )}
          <div className="flex justify-end">
            <Button type="submit" disabled={enviando}>
              {enviando ? 'Salvando…' : 'Registrar'}
            </Button>
          </div>
        </form>
      </Card>
      {linha.length === 0 ? (
        <EstadoVazio titulo="Sem histórico ainda" />
      ) : (
        <>
          <LinhaDoTempo eventos={linha} />
          {anotacoes.some((a) => a.podeApagar) && (
            <details className="text-sm">
              <summary className="text-muted-foreground cursor-pointer">
                Apagar uma anotação sua
              </summary>
              <ul className="mt-2 space-y-1">
                {anotacoes
                  .filter((a) => a.podeApagar)
                  .map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{a.texto}</span>
                      <BotaoExcluirItem
                        item="anotacoes"
                        clienteId={clienteId}
                        id={a.id}
                        nome="anotação"
                        texto="Apagar"
                      />
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </>
      )}
      <p className="text-muted-foreground text-xs">
        O histórico mostra o que mudou e quem mudou, sem os valores antigos (LGPD).
      </p>
    </div>
  )
}
