'use client'

import { useActionState, useEffect, useState } from 'react'
import { Copy, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { EstadoVazio } from '@/components/padroes/estados'
import { Campo } from '@/features/auth/componentes/campo'
import { excluirTelefone, salvarTelefone } from '../acoes'
import { linkLigar, type TelefoneUtil } from '../esquemas'

/**
 * Tipo da lista: "seguradora" (assistência 24h de uma seguradora), "atendimento" (0800 da
 * Uniforte) ou "contato" (pessoa da Uniforte com nome e função).
 */
export type TipoListaTelefones = 'seguradora' | 'atendimento' | 'contato'

const TEXTOS: Record<
  TipoListaTelefones,
  { novo: string; rotuloDescricao: string; exemplo: string; vazio: string; dica: string }
> = {
  seguradora: {
    novo: 'Novo número',
    rotuloDescricao: 'Atendimento',
    exemplo: 'ex.: Assistência 24h auto, Sinistro, Guincho',
    vazio: 'Nenhum telefone de assistência cadastrado.',
    dica: 'Cadastre a assistência 24h, o sinistro e o guincho desta seguradora.',
  },
  atendimento: {
    novo: 'Novo número',
    rotuloDescricao: 'Atendimento',
    exemplo: 'ex.: Sinistro de transporte/carga – 24h',
    vazio: 'Nenhum número de atendimento cadastrado.',
    dica: 'Os 0800 e centrais de atendimento da Uniforte.',
  },
  contato: {
    novo: 'Novo contato',
    rotuloDescricao: 'Função',
    exemplo: 'ex.: Prevenção de perdas, Faturamento',
    vazio: 'Nenhum contato cadastrado.',
    dica: 'As pessoas da Uniforte com quem vocês falam, com nome, telefone e função.',
  },
}

function Formulario({
  tipo,
  seguradoraId,
  telefone,
  aoSalvar,
}: {
  tipo: TipoListaTelefones
  seguradoraId: string | null
  telefone?: TelefoneUtil
  aoSalvar: () => void
}) {
  const [estado, acao, enviando] = useActionState(
    salvarTelefone.bind(null, telefone?.id ?? null),
    {},
  )
  useEffect(() => {
    if (estado.ok) {
      toast.success(telefone ? 'Telefone atualizado.' : 'Telefone cadastrado.')
      aoSalvar()
    }
  }, [estado, telefone, aoSalvar])
  const t = TEXTOS[tipo]
  return (
    <form action={acao} className="mt-5 space-y-4" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}
      <input type="hidden" name="seguradora_id" value={seguradoraId ?? ''} />
      {tipo === 'contato' && (
        <Campo
          nome="nome"
          rotulo="Nome"
          defaultValue={telefone?.nome ?? ''}
          erro={estado.campos?.nome}
        />
      )}
      <Campo
        nome="descricao"
        rotulo={t.rotuloDescricao}
        placeholder={t.exemplo}
        defaultValue={telefone?.descricao ?? (tipo === 'seguradora' ? 'Assistência 24h' : '')}
        erro={estado.campos?.descricao}
      />
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <CampoMascara
          nome="numero"
          rotulo="Telefone"
          mascara="telefone-util"
          valorInicial={telefone?.numero ?? ''}
          erro={estado.campos?.numero}
          ajuda="0800, 4004 ou telefone com DDD"
        />
        <Campo
          nome="ordem"
          rotulo="Ordem"
          inputMode="numeric"
          defaultValue={String(telefone?.ordem ?? 0)}
          erro={estado.campos?.ordem}
        />
      </div>
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button type="submit" disabled={enviando}>
          {enviando ? 'Salvando…' : 'Salvar'}
        </Button>
      </div>
    </form>
  )
}

function DialogoTelefone({
  tipo,
  seguradoraId,
  telefone,
}: {
  tipo: TipoListaTelefones
  seguradoraId: string | null
  telefone?: TelefoneUtil
}) {
  const [aberto, setAberto] = useState(false)
  const t = TEXTOS[tipo]
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        {telefone ? (
          <Button
            size="sm"
            variant="fantasma"
            aria-label={`Editar ${telefone.nome ?? telefone.numero}`}
          >
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button variant="secundario">
            <Plus aria-hidden /> {t.novo}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogTitle>{telefone ? 'Editar telefone' : t.novo}</DialogTitle>
        <DialogDescription className="mt-1">{t.dica}</DialogDescription>
        {aberto && (
          <Formulario
            tipo={tipo}
            seguradoraId={seguradoraId}
            telefone={telefone}
            aoSalvar={() => setAberto(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Botões de ligar e copiar de um número. */
export function AcoesNumero({ numero }: { numero: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <a
        href={linkLigar(numero)}
        className="text-foreground inline-flex items-center gap-1.5 font-medium tabular-nums hover:underline"
      >
        <Phone className="text-muted-foreground size-4" aria-hidden /> {numero}
      </a>
      <Button
        type="button"
        size="sm"
        variant="fantasma"
        aria-label={`Copiar ${numero}`}
        onClick={() => {
          void navigator.clipboard
            .writeText(numero)
            .then(() => toast.success('Número copiado.'))
            .catch(() => toast.error('Não foi possível copiar.'))
        }}
      >
        <Copy aria-hidden />
      </Button>
    </span>
  )
}

/** Lista de telefones com cadastro, edição e exclusão (para quem pode editar). */
export function ListaTelefones({
  tipo,
  telefones,
  seguradoraId = null,
  podeEditar,
  titulo,
}: {
  tipo: TipoListaTelefones
  telefones: TelefoneUtil[]
  seguradoraId?: string | null
  podeEditar: boolean
  titulo: string
}) {
  const t = TEXTOS[tipo]
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{titulo}</h2>
        {podeEditar && <DialogoTelefone tipo={tipo} seguradoraId={seguradoraId} />}
      </div>
      {telefones.length === 0 ? (
        <EstadoVazio titulo={t.vazio} descricao={t.dica} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {telefones.map((tel) => (
            <li key={tel.id}>
              <Card className="h-full p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {tel.nome && <p className="font-medium">{tel.nome}</p>}
                    <p
                      className={tel.nome ? 'text-muted-foreground text-xs' : 'text-sm font-medium'}
                    >
                      {tel.descricao}
                    </p>
                  </div>
                  {podeEditar && (
                    <div className="flex shrink-0">
                      <DialogoTelefone tipo={tipo} seguradoraId={seguradoraId} telefone={tel} />
                      <ConfirmarAcao
                        gatilho={
                          <Button
                            type="button"
                            size="sm"
                            variant="fantasma"
                            aria-label={`Excluir ${tel.numero}`}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        }
                        titulo={`Excluir ${tel.numero}?`}
                        descricao="O telefone some da lista. A exclusão fica registrada na auditoria."
                        textoConfirmar="Excluir"
                        aoConfirmar={async () => {
                          const r = await excluirTelefone(tel.id)
                          if (r.erro) toast.error(r.erro)
                          else toast.success('Telefone excluído.')
                        }}
                      />
                    </div>
                  )}
                </div>
                <div className="mt-3">
                  <AcoesNumero numero={tel.numero} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Bloco só de leitura (ficha da apólice, sinistro): título + números com ligar/copiar. */
export function TelefonesCompactos({
  titulo,
  telefones,
}: {
  titulo: string
  telefones: TelefoneUtil[]
}) {
  if (!telefones.length) return null
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{titulo}</p>
      <ul className="space-y-1.5">
        {telefones.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
            <span className="text-muted-foreground">
              {t.nome ? `${t.nome} · ${t.descricao}` : t.descricao}
            </span>
            <AcoesNumero numero={t.numero} />
          </li>
        ))}
      </ul>
    </div>
  )
}
