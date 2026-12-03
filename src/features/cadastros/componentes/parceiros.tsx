'use client'

import { Pencil, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { Campo } from '@/features/auth/componentes/campo'
import type { Parceiro } from '@/lib/supabase/database.types'
import { BotaoExcluir } from './botao-excluir'
import { CampoAtivo, DialogoCadastro } from './dialogo-cadastro'

function FormularioParceiro({ parceiro }: { parceiro?: Parceiro }) {
  return (
    <DialogoCadastro
      entidade="parceiros"
      id={parceiro?.id}
      titulo={parceiro ? `Editar ${parceiro.nome}` : 'Novo parceiro'}
      descricao="Corretoras parceiras de co-corretagem."
      gatilho={
        parceiro ? (
          <Button size="sm" variant="fantasma" aria-label={`Editar ${parceiro.nome}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Novo parceiro
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <Campo nome="nome" rotulo="Nome" defaultValue={parceiro?.nome} erro={e.campos?.nome} />
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoMascara
              nome="cnpj"
              rotulo="CNPJ"
              mascara="cnpj"
              valorInicial={parceiro?.cnpj ?? ''}
              erro={e.campos?.cnpj}
            />
            <Campo
              nome="codigo_susep"
              rotulo="Código SUSEP"
              defaultValue={parceiro?.codigo_susep ?? ''}
              erro={e.campos?.codigo_susep}
            />
            <Campo
              nome="contato_nome"
              rotulo="Contato"
              defaultValue={parceiro?.contato_nome ?? ''}
              erro={e.campos?.contato_nome}
            />
            <CampoMascara
              nome="telefone"
              rotulo="Telefone"
              mascara="telefone"
              valorInicial={parceiro?.telefone ?? ''}
              erro={e.campos?.telefone}
            />
          </div>
          <Campo
            nome="email"
            rotulo="E-mail"
            type="email"
            defaultValue={parceiro?.email ?? ''}
            erro={e.campos?.email}
          />
          <div className="space-y-1.5">
            <label htmlFor="observacoes" className="text-sm font-medium">
              Observações
            </label>
            <Textarea
              id="observacoes"
              name="observacoes"
              defaultValue={parceiro?.observacoes ?? ''}
            />
          </div>
          <CampoAtivo marcado={parceiro?.ativo ?? true} />
        </>
      )}
    </DialogoCadastro>
  )
}

export function ListaParceiros({
  parceiros,
  podeEditar,
}: {
  parceiros: Parceiro[]
  podeEditar: boolean
}) {
  const colunas: ColunaTabela<Parceiro>[] = [
    { chave: 'nome', titulo: 'Parceiro', valor: (p) => p.nome, ordenavel: true },
    { chave: 'cnpj', titulo: 'CNPJ', valor: (p) => p.cnpj ?? '—' },
    { chave: 'susep', titulo: 'SUSEP', valor: (p) => p.codigo_susep ?? '—' },
    {
      chave: 'contato',
      titulo: 'Contato',
      valor: (p) => [p.contato_nome, p.telefone, p.email].filter(Boolean).join(' · ') || '—',
    },
    {
      chave: 'ativo',
      titulo: 'Situação',
      valor: (p) => (p.ativo ? 'Ativo' : 'Inativo'),
      celula: (p) => <Badge tom={p.ativo ? 'ok' : 'neutro'}>{p.ativo ? 'Ativo' : 'Inativo'}</Badge>,
    },
  ]
  if (podeEditar) {
    colunas.push({
      chave: 'acoes',
      titulo: 'Ações',
      valor: () => '',
      celula: (p) => (
        <div className="flex gap-1">
          <FormularioParceiro parceiro={p} />
          <BotaoExcluir entidade="parceiros" id={p.id} nome={p.nome} />
        </div>
      ),
    })
  }
  return (
    <div className="space-y-4">
      {podeEditar && (
        <div className="flex justify-end">
          <FormularioParceiro />
        </div>
      )}
      <TabelaDados
        linhas={parceiros}
        colunas={colunas}
        chaveLinha={(p) => p.id}
        buscaPlaceholder="Buscar parceiro…"
        nomeArquivo="parceiros"
      />
    </div>
  )
}
