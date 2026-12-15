'use client'

import { startTransition, useActionState, useState } from 'react'
import { Lock } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { EscolherCliente } from '@/features/apolices/componentes/formulario-apolice'
import { formatarData } from '@/lib/formatadores'
import { salvarCompromisso, type EstadoAgenda } from '../acoes'
import { LEMBRETES, TIPOS_COMPROMISSO } from '../esquemas'

type Opcao = { id: string; nome: string }
export type ValoresCompromisso = Partial<{
  titulo: string
  tipo: string
  dono_id: string
  data: string
  hora_inicio: string | null
  hora_fim: string | null
  data_fim: string | null
  dia_inteiro: boolean
  local: string | null
  link: string | null
  descricao: string | null
  cliente_id: string | null
  cliente_nome: string | null
  oportunidade_id: string | null
  lembrete_minutos: number | null
  participantes: string[]
}>

function Campo({
  nome,
  rotulo,
  erro,
  ...props
}: React.ComponentProps<typeof Input> & { nome: string; rotulo: string; erro?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={nome}>{rotulo}</Label>
      <Input id={nome} name={nome} aria-invalid={erro ? true : undefined} {...props} />
      {erro && <p className="text-status-erro text-sm">{erro}</p>}
    </div>
  )
}

export function FormularioCompromisso({
  id,
  inicial,
  pessoas,
  usuarioId,
}: {
  id: string | null
  inicial: ValoresCompromisso
  pessoas: Opcao[]
  usuarioId: string
}) {
  const [estado, enviar, enviando] = useActionState<EstadoAgenda, FormData>(
    salvarCompromisso.bind(null, id),
    {},
  )
  const e = estado.campos ?? {}
  const [tipo, setTipo] = useState(inicial.tipo ?? 'reuniao')
  const [diaInteiro, setDiaInteiro] = useState(inicial.dia_inteiro ?? false)
  const [variosDias, setVariosDias] = useState(
    !!inicial.data_fim && inicial.data_fim !== inicial.data,
  )
  const [dono, setDono] = useState(inicial.dono_id ?? usuarioId)
  const [cliente, setCliente] = useState<Opcao | null>(
    inicial.cliente_id ? { id: inicial.cliente_id, nome: inicial.cliente_nome ?? '' } : null,
  )
  const [participantes, setParticipantes] = useState<string[]>(inicial.participantes ?? [])
  const particular = tipo === 'pessoal'

  return (
    <form
      className="space-y-6"
      noValidate
      // Envio manual (sem action=): o React não limpa os campos quando volta um aviso ou erro.
      onSubmit={(ev) => {
        ev.preventDefault()
        const dados = new FormData(ev.currentTarget)
        startTransition(() => enviar(dados))
      }}
    >
      {estado.erro && (
        <Alert tom={estado.confirmarPassado ? 'atencao' : 'erro'}>{estado.erro}</Alert>
      )}
      {estado.confirmarPassado && <input type="hidden" name="confirmar_passado" value="1" />}
      <input type="hidden" name="cliente_id" value={particular ? '' : (cliente?.id ?? '')} />
      <input
        type="hidden"
        name="oportunidade_id"
        value={particular ? '' : (inicial.oportunidade_id ?? '')}
      />
      <input
        type="hidden"
        name="participantes"
        value={JSON.stringify(particular ? [] : participantes)}
      />
      {particular && <input type="hidden" name="dono_id" value={usuarioId} />}

      <Card className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
          <Campo
            nome="titulo"
            rotulo="Título"
            defaultValue={inicial.titulo ?? ''}
            erro={e.titulo}
            autoFocus
          />
          <CampoSelecao
            nome="tipo"
            rotulo="Tipo"
            value={tipo}
            onChange={(ev) => setTipo(ev.target.value)}
            erro={e.tipo}
          >
            {Object.entries(TIPOS_COMPROMISSO).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </CampoSelecao>
        </div>
        {particular ? (
          <p className="bg-muted text-muted-foreground rounded-campo flex items-start gap-2 p-3 text-sm">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            Compromisso particular: todos veem na agenda, com a marca de particular. Só você pode
            alterar ou excluir. O conteúdo não vai para o histórico do sistema.
          </p>
        ) : (
          <CampoSelecao
            nome="dono_id"
            rotulo="Na agenda de"
            value={dono}
            onChange={(ev) => setDono(ev.target.value)}
            erro={e.dono_id}
          >
            {pessoas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id === usuarioId ? `${p.nome} (eu)` : p.nome}
              </option>
            ))}
          </CampoSelecao>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <CampoMascara
            nome="data"
            rotulo={variosDias ? 'Começa em' : 'Dia'}
            mascara="data"
            valorInicial={inicial.data ? formatarData(inicial.data) : ''}
            erro={e.data}
          />
          {!diaInteiro && (
            <>
              <Campo
                nome="hora_inicio"
                rotulo="Início"
                type="time"
                defaultValue={inicial.hora_inicio ?? ''}
                erro={e.hora_inicio}
              />
              <Campo
                nome="hora_fim"
                rotulo="Fim"
                type="time"
                defaultValue={inicial.hora_fim ?? ''}
                erro={e.hora_fim}
              />
            </>
          )}
          {variosDias && (
            <CampoMascara
              nome="data_fim"
              rotulo="Termina em"
              mascara="data"
              valorInicial={inicial.data_fim ? formatarData(inicial.data_fim) : ''}
              erro={e.data_fim}
            />
          )}
        </div>
        <div className="flex flex-wrap gap-6">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="dia_inteiro"
              checked={diaInteiro}
              onChange={(ev) => setDiaInteiro(ev.target.checked)}
              className="size-5 accent-[var(--menu-ativo)]"
            />
            Dia inteiro
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={variosDias}
              onChange={(ev) => setVariosDias(ev.target.checked)}
              className="size-5 accent-[var(--menu-ativo)]"
            />
            Mais de um dia
          </label>
        </div>
        {!variosDias && <input type="hidden" name="data_fim" value="" />}
        {diaInteiro && (
          <>
            <input type="hidden" name="hora_inicio" value="" />
            <input type="hidden" name="hora_fim" value="" />
          </>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo nome="local" rotulo="Local" defaultValue={inicial.local ?? ''} erro={e.local} />
          <Campo
            nome="link"
            rotulo="Link da reunião online"
            defaultValue={inicial.link ?? ''}
            erro={e.link}
            placeholder="Teams, Meet…"
          />
          <CampoSelecao
            nome="lembrete_minutos"
            rotulo="Lembrete"
            defaultValue={
              inicial.lembrete_minutos === undefined ? '15' : String(inicial.lembrete_minutos ?? '')
            }
          >
            {Object.entries(LEMBRETES).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </CampoSelecao>
        </div>
      </Card>

      {!particular && (
        <Card className="space-y-4 p-5">
          <div className="space-y-1.5">
            <Label>Cliente (opcional)</Label>
            <EscolherCliente
              valor={cliente}
              aoEscolher={(c) => setCliente(c ? { id: c.id, nome: c.nome } : null)}
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Participantes</legend>
            <div className="flex flex-wrap gap-2">
              {pessoas
                .filter((p) => p.id !== dono)
                .map((p) => {
                  const marcado = participantes.includes(p.id)
                  return (
                    <label
                      key={p.id}
                      className="border-border has-[:checked]:border-azul-violeta has-[:checked]:bg-muted flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={() =>
                          setParticipantes((a) =>
                            marcado ? a.filter((x) => x !== p.id) : [...a, p.id],
                          )
                        }
                        className="accent-[var(--menu-ativo)]"
                      />
                      {p.nome}
                    </label>
                  )
                })}
            </div>
            <p className="text-muted-foreground text-xs">
              Quem for incluído recebe um aviso e o lembrete.
            </p>
          </fieldset>
        </Card>
      )}

      <Card className="space-y-2 p-5">
        <Label htmlFor="descricao">Descrição</Label>
        <Textarea id="descricao" name="descricao" rows={3} defaultValue={inicial.descricao ?? ''} />
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={enviando}>
          {enviando ? 'Salvando…' : id ? 'Salvar alterações' : 'Criar compromisso'}
        </Button>
      </div>
    </form>
  )
}
