'use client'

import { Pencil, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { Campo } from '@/features/auth/componentes/campo'
import type { Ramo } from '@/lib/supabase/database.types'
import { GRUPOS_RAMO, type GrupoRamo } from '../esquemas'
import { BotaoExcluir } from './botao-excluir'
import { CampoAtivo, CampoSelecao, DialogoCadastro } from './dialogo-cadastro'

function FormularioRamo({ ramo }: { ramo?: Ramo }) {
  return (
    <DialogoCadastro
      entidade="ramos"
      id={ramo?.id}
      titulo={ramo ? `Editar ${ramo.nome}` : 'Novo ramo'}
      gatilho={
        ramo ? (
          <Button size="sm" variant="fantasma" aria-label={`Editar ${ramo.nome}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Novo ramo
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <Campo nome="nome" rotulo="Nome" defaultValue={ramo?.nome} erro={e.campos?.nome} />
          <CampoSelecao
            nome="grupo"
            rotulo="Grupo"
            defaultValue={ramo?.grupo ?? ''}
            erro={e.campos?.grupo}
          >
            <option value="" disabled>
              Escolha…
            </option>
            {Object.entries(GRUPOS_RAMO).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </CampoSelecao>
          <Campo
            nome="dias_renovacao"
            rotulo="Renovação começa quantos dias antes do vencimento"
            inputMode="numeric"
            defaultValue={String(ramo?.dias_renovacao ?? 45)}
            erro={e.campos?.dias_renovacao}
          />
          <CampoAtivo marcado={ramo?.ativo ?? true} />
        </>
      )}
    </DialogoCadastro>
  )
}

export function ListaRamos({ ramos, podeEditar }: { ramos: Ramo[]; podeEditar: boolean }) {
  const colunas: ColunaTabela<Ramo>[] = [
    { chave: 'nome', titulo: 'Ramo', valor: (r) => r.nome, ordenavel: true },
    {
      chave: 'grupo',
      titulo: 'Grupo',
      valor: (r) => GRUPOS_RAMO[r.grupo as GrupoRamo] ?? r.grupo,
      ordenavel: true,
    },
    {
      chave: 'dias_renovacao',
      titulo: 'Renovação',
      valor: (r) => `${r.dias_renovacao} dias antes`,
      ordenavel: true,
    },
    {
      chave: 'ativo',
      titulo: 'Situação',
      valor: (r) => (r.ativo ? 'Ativo' : 'Inativo'),
      celula: (r) => <Badge tom={r.ativo ? 'ok' : 'neutro'}>{r.ativo ? 'Ativo' : 'Inativo'}</Badge>,
    },
  ]
  if (podeEditar) {
    colunas.push({
      chave: 'acoes',
      titulo: 'Ações',
      valor: () => '',
      ocultarNoCelular: false,
      celula: (r) => (
        <div className="flex gap-1">
          <FormularioRamo ramo={r} />
          <BotaoExcluir entidade="ramos" id={r.id} nome={r.nome} />
        </div>
      ),
    })
  }
  return (
    <div className="space-y-4">
      {podeEditar && (
        <div className="flex justify-end">
          <FormularioRamo />
        </div>
      )}
      <TabelaDados
        linhas={ramos}
        colunas={colunas}
        chaveLinha={(r) => r.id}
        porPagina={25}
        buscaPlaceholder="Buscar ramo…"
        nomeArquivo="ramos"
        filtros={[
          {
            chave: 'grupo',
            titulo: 'Grupo',
            opcoes: Object.values(GRUPOS_RAMO).map((g) => ({ valor: g, rotulo: g })),
          },
          {
            chave: 'ativo',
            titulo: 'Situação',
            opcoes: ['Ativo', 'Inativo'].map((s) => ({ valor: s, rotulo: s })),
          },
        ]}
      />
    </div>
  )
}
