'use client'

import { Pencil, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { Campo } from '@/features/auth/componentes/campo'
import type { TipoDocumento } from '@/lib/supabase/database.types'
import { BotaoExcluir } from './botao-excluir'
import { CampoAtivo, DialogoCadastro } from './dialogo-cadastro'

function FormularioTipo({ tipo }: { tipo?: TipoDocumento }) {
  return (
    <DialogoCadastro
      entidade="tipos_documento"
      id={tipo?.id}
      titulo={tipo ? `Editar ${tipo.nome}` : 'Novo tipo de documento'}
      gatilho={
        tipo ? (
          <Button size="sm" variant="fantasma" aria-label={`Editar ${tipo.nome}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Novo tipo
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <Campo nome="nome" rotulo="Nome" defaultValue={tipo?.nome} erro={e.campos?.nome} />
          <Campo
            nome="ordem"
            rotulo="Ordem na lista"
            inputMode="numeric"
            defaultValue={String(tipo?.ordem ?? 100)}
            erro={e.campos?.ordem}
          />
          <CampoAtivo
            nome="tem_validade"
            rotulo="Tem validade (ex.: CNH) — pede a data e avisa quando vencer"
            marcado={tipo?.tem_validade ?? false}
          />
          <CampoAtivo marcado={tipo?.ativo ?? true} />
        </>
      )}
    </DialogoCadastro>
  )
}

export function ListaTiposDocumento({
  tipos,
  podeEditar,
}: {
  tipos: TipoDocumento[]
  podeEditar: boolean
}) {
  const colunas: ColunaTabela<TipoDocumento>[] = [
    { chave: 'ordem', titulo: 'Ordem', valor: (t) => t.ordem, ordenavel: true, alinhar: 'direita' },
    { chave: 'nome', titulo: 'Tipo', valor: (t) => t.nome, ordenavel: true },
    {
      chave: 'validade',
      titulo: 'Validade',
      valor: (t) => (t.tem_validade ? 'Pede validade' : '—'),
    },
    {
      chave: 'ativo',
      titulo: 'Situação',
      valor: (t) => (t.ativo ? 'Ativo' : 'Inativo'),
      celula: (t) => <Badge tom={t.ativo ? 'ok' : 'neutro'}>{t.ativo ? 'Ativo' : 'Inativo'}</Badge>,
    },
  ]
  if (podeEditar) {
    colunas.push({
      chave: 'acoes',
      titulo: 'Ações',
      valor: () => '',
      celula: (t) => (
        <div className="flex gap-1">
          <FormularioTipo tipo={t} />
          <BotaoExcluir entidade="tipos_documento" id={t.id} nome={t.nome} />
        </div>
      ),
    })
  }
  return (
    <div className="space-y-4">
      {podeEditar && (
        <div className="flex justify-end">
          <FormularioTipo />
        </div>
      )}
      <TabelaDados
        linhas={tipos}
        colunas={colunas}
        chaveLinha={(t) => t.id}
        porPagina={50}
        buscaPlaceholder="Buscar tipo…"
        nomeArquivo="tipos-documento"
      />
    </div>
  )
}
