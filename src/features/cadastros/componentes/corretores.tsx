'use client'

import { Pencil, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { Campo } from '@/features/auth/componentes/campo'
import type { Corretor } from '@/lib/supabase/database.types'
import { BotaoExcluir } from './botao-excluir'
import { CampoAtivo, DialogoCadastro } from './dialogo-cadastro'

export type LinhaCorretor = Corretor & { usuario: string | null; clientes: number }

function FormularioCorretor({ corretor }: { corretor?: LinhaCorretor }) {
  return (
    <DialogoCadastro
      entidade="corretores"
      id={corretor?.id}
      titulo={corretor ? `Editar ${corretor.nome}` : 'Novo corretor'}
      descricao="Corretor que atende clientes. Quem não usa a Bússola entra só aqui, sem usuário."
      gatilho={
        corretor ? (
          <Button size="sm" variant="fantasma" aria-label={`Editar ${corretor.nome}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Novo corretor
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <Campo nome="nome" rotulo="Nome" defaultValue={corretor?.nome} erro={e.campos?.nome} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              nome="email"
              rotulo="E-mail"
              type="email"
              defaultValue={corretor?.email ?? ''}
              erro={e.campos?.email}
            />
            <CampoMascara
              nome="telefone"
              rotulo="Telefone"
              mascara="telefone"
              valorInicial={corretor?.telefone ?? ''}
              erro={e.campos?.telefone}
            />
          </div>
          {corretor?.usuario && (
            <p className="text-muted-foreground text-sm">Ligado ao usuário {corretor.usuario}.</p>
          )}
          <div className="space-y-1.5">
            <label htmlFor="observacoes" className="text-sm font-medium">
              Observações
            </label>
            <Textarea
              id="observacoes"
              name="observacoes"
              defaultValue={corretor?.observacoes ?? ''}
            />
          </div>
          <CampoAtivo marcado={corretor?.ativo ?? true} />
        </>
      )}
    </DialogoCadastro>
  )
}

export function ListaCorretores({
  corretores,
  podeEditar,
}: {
  corretores: LinhaCorretor[]
  podeEditar: boolean
}) {
  const colunas: ColunaTabela<LinhaCorretor>[] = [
    { chave: 'nome', titulo: 'Corretor', valor: (c) => c.nome, ordenavel: true },
    {
      chave: 'usuario',
      titulo: 'Usuário da Bússola',
      valor: (c) => c.usuario ?? 'Sem usuário',
      celula: (c) =>
        c.usuario ? c.usuario : <span className="text-muted-foreground">Sem usuário</span>,
    },
    {
      chave: 'contato',
      titulo: 'Contato',
      valor: (c) => [c.telefone, c.email].filter(Boolean).join(' · ') || '—',
    },
    {
      chave: 'clientes',
      titulo: 'Clientes',
      valor: (c) => c.clientes,
      ordenavel: true,
    },
    {
      chave: 'ativo',
      titulo: 'Situação',
      valor: (c) => (c.ativo ? 'Ativo' : 'Inativo'),
      celula: (c) => <Badge tom={c.ativo ? 'ok' : 'neutro'}>{c.ativo ? 'Ativo' : 'Inativo'}</Badge>,
    },
  ]
  if (podeEditar) {
    colunas.push({
      chave: 'acoes',
      titulo: 'Ações',
      valor: () => '',
      celula: (c) => (
        <div className="flex gap-1">
          <FormularioCorretor corretor={c} />
          {!c.perfil_id && <BotaoExcluir entidade="corretores" id={c.id} nome={c.nome} />}
        </div>
      ),
    })
  }
  return (
    <div className="space-y-4">
      {podeEditar && (
        <div className="flex justify-end">
          <FormularioCorretor />
        </div>
      )}
      <TabelaDados
        linhas={corretores}
        colunas={colunas}
        chaveLinha={(c) => c.id}
        buscaPlaceholder="Buscar corretor…"
        nomeArquivo="corretores"
      />
    </div>
  )
}
