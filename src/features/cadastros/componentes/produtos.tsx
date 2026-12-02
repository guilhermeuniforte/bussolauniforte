'use client'

import { Pencil, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { Campo } from '@/features/auth/componentes/campo'
import type { Produto } from '@/lib/supabase/database.types'
import { BotaoExcluir } from './botao-excluir'
import { CampoAtivo, CampoSelecao, DialogoCadastro } from './dialogo-cadastro'

export type Opcao = { id: string; nome: string }
type ProdutoLista = Produto & { seguradora: string; ramo: string }

function FormularioProduto({
  produto,
  seguradoras,
  ramos,
}: {
  produto?: ProdutoLista
  seguradoras: Opcao[]
  ramos: Opcao[]
}) {
  return (
    <DialogoCadastro
      entidade="produtos"
      id={produto?.id}
      titulo={produto ? 'Editar produto' : 'Novo produto'}
      descricao="Combinação de seguradora e ramo. O nome do produto é opcional."
      gatilho={
        produto ? (
          <Button size="sm" variant="fantasma" aria-label="Editar produto">
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Novo produto
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <CampoSelecao
            nome="seguradora_id"
            rotulo="Seguradora"
            defaultValue={produto?.seguradora_id ?? ''}
            erro={e.campos?.seguradora_id}
          >
            <option value="" disabled>
              Escolha…
            </option>
            {seguradoras.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </CampoSelecao>
          <CampoSelecao
            nome="ramo_id"
            rotulo="Ramo"
            defaultValue={produto?.ramo_id ?? ''}
            erro={e.campos?.ramo_id}
          >
            <option value="" disabled>
              Escolha…
            </option>
            {ramos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </CampoSelecao>
          <Campo
            nome="nome"
            rotulo="Nome do produto (opcional)"
            defaultValue={produto?.nome ?? ''}
            erro={e.campos?.nome}
          />
          <CampoAtivo marcado={produto?.ativo ?? true} />
        </>
      )}
    </DialogoCadastro>
  )
}

export function ListaProdutos({
  produtos,
  seguradoras,
  ramos,
  podeEditar,
}: {
  produtos: ProdutoLista[]
  seguradoras: Opcao[]
  ramos: Opcao[]
  podeEditar: boolean
}) {
  const colunas: ColunaTabela<ProdutoLista>[] = [
    { chave: 'seguradora', titulo: 'Seguradora', valor: (p) => p.seguradora, ordenavel: true },
    { chave: 'ramo', titulo: 'Ramo', valor: (p) => p.ramo, ordenavel: true },
    { chave: 'nome', titulo: 'Produto', valor: (p) => p.nome ?? '—', ordenavel: true },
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
          <FormularioProduto produto={p} seguradoras={seguradoras} ramos={ramos} />
          <BotaoExcluir entidade="produtos" id={p.id} nome={`${p.seguradora} · ${p.ramo}`} />
        </div>
      ),
    })
  }
  return (
    <div className="space-y-4">
      {podeEditar && (
        <div className="flex justify-end">
          <FormularioProduto seguradoras={seguradoras} ramos={ramos} />
        </div>
      )}
      <TabelaDados
        linhas={produtos}
        colunas={colunas}
        chaveLinha={(p) => p.id}
        buscaPlaceholder="Buscar por seguradora, ramo ou produto…"
        nomeArquivo="produtos"
        vazio={
          <p className="text-muted-foreground py-8 text-center text-sm">
            Nenhum produto ainda. Cadastre só quando precisar distinguir produtos de uma seguradora
            no mesmo ramo.
          </p>
        }
      />
    </div>
  )
}
