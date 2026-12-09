'use client'

import { Pencil, Trash2, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { Campo } from '@/features/auth/componentes/campo'
import { formatarData } from '@/lib/formatadores'
import { excluirPessoaAniversario, salvarPessoaAniversario } from '../acoes-aniversarios'

export type PessoaAniversario = {
  id: string
  nome: string
  data_nascimento: string
  telefone: string | null
  email: string | null
  relacao: string | null
  observacoes: string | null
}

/** Incluir ou editar uma pessoa na lista de aniversários. */
export function FormularioPessoaAniversario({ pessoa }: { pessoa?: PessoaAniversario }) {
  return (
    <DialogoFormulario
      acao={salvarPessoaAniversario.bind(null, pessoa?.id ?? null)}
      titulo={pessoa ? `Editar ${pessoa.nome}` : 'Incluir pessoa nos aniversários'}
      descricao="Para quem não é cliente: sócio, parceiro, funcionário de seguradora, amigo… Contatos de clientes ganham a data no próprio cadastro do contato."
      mensagemOk={pessoa ? 'Pessoa atualizada.' : 'Pessoa incluída.'}
      gatilho={
        pessoa ? (
          <Button size="sm" variant="fantasma" aria-label={`Editar ${pessoa.nome}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <UserPlus aria-hidden /> Incluir pessoa
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo nome="nome" rotulo="Nome" defaultValue={pessoa?.nome} erro={e.campos?.nome} />
            <CampoMascara
              nome="data_nascimento"
              rotulo="Data de nascimento"
              mascara="data"
              inputMode="numeric"
              placeholder="dd/mm/aaaa"
              valorInicial={pessoa ? formatarData(pessoa.data_nascimento) : ''}
              erro={e.campos?.data_nascimento}
            />
            <CampoMascara
              nome="telefone"
              rotulo="Telefone / WhatsApp"
              mascara="telefone"
              inputMode="tel"
              valorInicial={pessoa?.telefone ?? ''}
              erro={e.campos?.telefone}
            />
            <Campo
              nome="email"
              rotulo="E-mail"
              type="email"
              defaultValue={pessoa?.email ?? ''}
              erro={e.campos?.email}
            />
          </div>
          <Campo
            nome="relacao"
            rotulo="Empresa ou relação"
            placeholder="Ex.: sócio da Kronos, gerente da Sompo, parceiro"
            defaultValue={pessoa?.relacao ?? ''}
            erro={e.campos?.relacao}
          />
          <div className="space-y-1.5">
            <Label htmlFor="observacoes">Observações</Label>
            <Textarea
              id="observacoes"
              name="observacoes"
              maxLength={500}
              defaultValue={pessoa?.observacoes ?? ''}
            />
          </div>
        </>
      )}
    </DialogoFormulario>
  )
}

/** Remover uma pessoa da lista (com confirmação). */
export function ExcluirPessoaAniversario({ id, nome }: { id: string; nome: string }) {
  return (
    <ConfirmarAcao
      titulo={`Remover ${nome} dos aniversários?`}
      descricao="A pessoa sai da lista de aniversários. Clientes e contatos não são afetados."
      textoConfirmar="Remover pessoa"
      aoConfirmar={async () => {
        const r = await excluirPessoaAniversario(id)
        if (r.erro) toast.error(r.erro)
        else toast.success('Pessoa removida.')
      }}
      gatilho={
        <Button size="sm" variant="fantasma" aria-label={`Remover ${nome}`}>
          <Trash2 aria-hidden />
        </Button>
      }
    />
  )
}
