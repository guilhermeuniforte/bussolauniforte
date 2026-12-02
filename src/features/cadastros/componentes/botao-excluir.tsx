'use client'

import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { excluirCadastro } from '../acoes'
import type { EntidadeCadastro } from '../esquemas'

/** Excluir um cadastro, com confirmação. Se estiver em uso, o banco recusa e explicamos. */
export function BotaoExcluir({
  entidade,
  id,
  nome,
  aoExcluir,
}: {
  entidade: EntidadeCadastro
  id: string
  nome: string
  aoExcluir?: () => void
}) {
  return (
    <ConfirmarAcao
      gatilho={
        <Button type="button" size="sm" variant="fantasma" aria-label={`Excluir ${nome}`}>
          <Trash2 aria-hidden />
        </Button>
      }
      titulo={`Excluir "${nome}"?`}
      descricao="O cadastro some das listas. Se ele já estiver em uso, o sistema não deixa excluir: desative em vez disso. A exclusão fica registrada na auditoria."
      textoConfirmar="Excluir"
      aoConfirmar={async () => {
        const r = await excluirCadastro(entidade, id)
        if (r.erro) toast.error(r.erro)
        else {
          toast.success('Cadastro excluído.')
          aoExcluir?.()
        }
      }}
    />
  )
}
