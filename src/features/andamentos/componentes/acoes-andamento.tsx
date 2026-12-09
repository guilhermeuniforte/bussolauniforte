'use client'

import { useActionState, useEffect, useRef, useTransition } from 'react'
import { CheckCircle2, Link2, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { Campo } from '@/features/auth/componentes/campo'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import {
  anotarAndamento,
  criarAndamento,
  excluirAndamento,
  excluirMovimento,
  mudarSituacaoAndamento,
  vincularAndamento,
  type EstadoAndamento,
} from '../acoes'
import { ROTULO_TIPO, TIPOS_ANDAMENTO, type TipoAndamento } from '../tipos'

/** Botão "Novo andamento" com o formulário numa janela. */
export function NovoAndamento({ tipoInicial }: { tipoInicial?: TipoAndamento }) {
  return (
    <DialogoFormulario
      acao={criarAndamento}
      titulo="Novo andamento"
      descricao="Para acompanhar um endosso, renovação, cotação ou sinistro que ainda não chegou por e-mail."
      mensagemOk="Caso aberto."
      gatilho={
        <Button>
          <Plus aria-hidden /> Novo andamento
        </Button>
      }
    >
      {(e) => (
        <>
          <CampoSelecao
            nome="tipo"
            rotulo="Tipo"
            defaultValue={tipoInicial ?? 'endosso'}
            erro={e.campos?.tipo}
          >
            {TIPOS_ANDAMENTO.map((t) => (
              <option key={t} value={t}>
                {ROTULO_TIPO[t]}
              </option>
            ))}
          </CampoSelecao>
          <Campo
            nome="titulo"
            rotulo="Título"
            placeholder="Ex.: Inclusão de caminhão na frota"
            erro={e.campos?.titulo}
          />
          <Campo
            nome="referencia"
            rotulo="Nº da apólice, do sinistro ou CPF/CNPJ (opcional)"
            erro={e.campos?.referencia}
          />
          <div className="space-y-1.5">
            <Label htmlFor="nota">Primeira anotação (opcional)</Label>
            <Textarea id="nota" name="nota" rows={3} maxLength={600} />
          </div>
        </>
      )}
    </DialogoFormulario>
  )
}

/** Vincular um caso sem cliente a uma apólice, sinistro ou cliente. */
export function VincularAndamento({ id }: { id: string }) {
  return (
    <DialogoFormulario
      acao={vincularAndamento}
      titulo="Vincular caso"
      descricao="Informe o número da apólice, do sinistro ou o CPF/CNPJ do cliente."
      mensagemOk="Caso vinculado."
      gatilho={
        <Button variant="secundario">
          <Link2 aria-hidden /> Vincular
        </Button>
      }
    >
      {(e) => (
        <>
          <input type="hidden" name="id" value={id} />
          <Campo nome="referencia" rotulo="Nº ou CPF/CNPJ" erro={e.campos?.referencia} autoFocus />
        </>
      )}
    </DialogoFormulario>
  )
}

/** Encerrar ou reabrir. */
export function SituacaoAndamento({ id, situacao }: { id: string; situacao: string }) {
  const [pendente, iniciar] = useTransition()
  const encerrado = situacao === 'encerrado'
  return (
    <Button
      variant={encerrado ? 'contorno' : 'default'}
      disabled={pendente}
      onClick={() =>
        iniciar(async () => {
          const r = await mudarSituacaoAndamento({
            id,
            situacao: encerrado ? 'aberto' : 'encerrado',
          })
          if (r.erro) toast.error(r.erro)
          else toast.success(encerrado ? 'Caso reaberto.' : 'Caso encerrado.')
        })
      }
    >
      {encerrado ? (
        <>
          <RotateCcw aria-hidden /> Reabrir
        </>
      ) : (
        <>
          <CheckCircle2 aria-hidden /> Encerrar
        </>
      )}
    </Button>
  )
}

/** Anotar um andamento no histórico. */
export function AnotarAndamento({ id }: { id: string }) {
  const [estado, enviar, enviando] = useActionState<EstadoAndamento, FormData>(anotarAndamento, {})
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (estado.ok) {
      toast.success('Andamento anotado.')
      form.current?.reset()
    }
  }, [estado])
  return (
    <form ref={form} action={enviar} className="space-y-2" noValidate>
      <input type="hidden" name="id" value={id} />
      <Label htmlFor={`texto-${id}`}>Anotar andamento</Label>
      <Textarea
        id={`texto-${id}`}
        name="texto"
        rows={2}
        maxLength={600}
        placeholder="Ex.: Liguei para o cliente, ele vai mandar o CRLV amanhã."
        aria-invalid={estado.campos?.texto ? true : undefined}
      />
      {(estado.erro || estado.campos?.texto) && (
        <Alert tom="erro">{estado.campos?.texto ?? estado.erro}</Alert>
      )}
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={enviando}>
          {enviando ? 'Salvando…' : 'Anotar'}
        </Button>
      </div>
    </form>
  )
}

/** Remover o caso inteiro (com confirmação). Na ficha, volta para a lista. */
export function ExcluirAndamento({ id, voltarPara }: { id: string; voltarPara?: string }) {
  const router = useRouter()
  return (
    <ConfirmarAcao
      titulo="Remover este caso?"
      descricao="O caso e todo o histórico dele saem do Em andamento. Isso não apaga e-mails, apólices nem sinistros."
      textoConfirmar="Remover caso"
      aoConfirmar={async () => {
        const r = await excluirAndamento(id)
        if (r.erro) toast.error(r.erro)
        else {
          toast.success('Caso removido.')
          if (voltarPara) router.push(voltarPara)
        }
      }}
      gatilho={
        <Button variant="fantasma" size="sm">
          <Trash2 aria-hidden /> Remover
        </Button>
      }
    />
  )
}

/** Remover um item do histórico (com confirmação). */
export function ExcluirMovimento({ id, casoId }: { id: string; casoId: string }) {
  return (
    <ConfirmarAcao
      titulo="Remover este item do histórico?"
      descricao="Só este registro sai do histórico do caso."
      textoConfirmar="Remover item"
      aoConfirmar={async () => {
        const r = await excluirMovimento(id, casoId)
        if (r.erro) toast.error(r.erro)
        else toast.success('Item removido.')
      }}
      gatilho={
        <Button
          variant="fantasma"
          size="sm"
          aria-label="Remover item do histórico"
          title="Remover item"
        >
          <X aria-hidden />
        </Button>
      }
    />
  )
}
