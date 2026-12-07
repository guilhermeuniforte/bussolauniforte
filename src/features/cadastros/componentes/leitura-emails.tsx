'use client'

import { Pencil, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { Campo } from '@/features/auth/componentes/campo'
import { CATEGORIAS_EMAIL } from '../esquemas'
import { BotaoExcluir } from './botao-excluir'
import { CampoAtivo, CampoSelecao, DialogoCadastro } from './dialogo-cadastro'

export type ModeloLinha = {
  id: string
  seguradora_id: string | null
  seguradora: string | null
  categoria: string
  assunto_contem: string | null
  regex_apolice: string | null
  regex_sinistro: string | null
  regex_endosso: string | null
  ativo: boolean
}

function FormularioModelo({
  modelo,
  seguradoras,
}: {
  modelo?: ModeloLinha
  seguradoras: { id: string; nome: string }[]
}) {
  return (
    <DialogoCadastro
      entidade="modelos_leitura_email"
      id={modelo?.id}
      titulo={modelo ? 'Editar regra de leitura' : 'Nova regra de leitura'}
      gatilho={
        modelo ? (
          <Button size="sm" variant="fantasma" aria-label="Editar regra">
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Nova regra
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoSelecao
              nome="seguradora_id"
              rotulo="Seguradora"
              defaultValue={modelo?.seguradora_id ?? ''}
              erro={e.campos?.seguradora_id}
            >
              <option value="">Todas</option>
              {seguradoras.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </CampoSelecao>
            <CampoSelecao
              nome="categoria"
              rotulo="Tipo do e-mail"
              defaultValue={modelo?.categoria ?? 'apolice_emitida'}
              erro={e.campos?.categoria}
            >
              {Object.entries(CATEGORIAS_EMAIL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </CampoSelecao>
          </div>
          <Campo
            nome="assunto_contem"
            rotulo="Quando o assunto contém"
            placeholder='ex.: "Documento do Seguro"'
            defaultValue={modelo?.assunto_contem ?? ''}
            erro={e.campos?.assunto_contem}
          />
          <p className="text-muted-foreground text-xs">
            Opcional, para quem conhece expressões regulares: como achar o número no texto ou no PDF
            desta seguradora, com um grupo ( ) em volta do número. Ex.:{' '}
            <code>Apólice:\s*([0-9.]+)</code>
          </p>
          <Campo
            nome="regex_apolice"
            rotulo="Número da apólice"
            defaultValue={modelo?.regex_apolice ?? ''}
            erro={e.campos?.regex_apolice}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              nome="regex_sinistro"
              rotulo="Número do sinistro"
              defaultValue={modelo?.regex_sinistro ?? ''}
              erro={e.campos?.regex_sinistro}
            />
            <Campo
              nome="regex_endosso"
              rotulo="Número do endosso"
              defaultValue={modelo?.regex_endosso ?? ''}
              erro={e.campos?.regex_endosso}
            />
          </div>
          <CampoAtivo marcado={modelo?.ativo ?? true} />
        </>
      )}
    </DialogoCadastro>
  )
}

export function ListaModelosLeitura({
  modelos,
  seguradoras,
  podeEditar,
}: {
  modelos: ModeloLinha[]
  seguradoras: { id: string; nome: string }[]
  podeEditar: boolean
}) {
  const colunas: ColunaTabela<ModeloLinha>[] = [
    {
      chave: 'seguradora',
      titulo: 'Seguradora',
      valor: (m) => m.seguradora ?? 'Todas',
      ordenavel: true,
    },
    {
      chave: 'categoria',
      titulo: 'Tipo',
      valor: (m) => CATEGORIAS_EMAIL[m.categoria as keyof typeof CATEGORIAS_EMAIL] ?? m.categoria,
      ordenavel: true,
    },
    { chave: 'assunto', titulo: 'Assunto contém', valor: (m) => m.assunto_contem ?? '—' },
    {
      chave: 'expressoes',
      titulo: 'Expressões',
      valor: (m) =>
        [m.regex_apolice && 'apólice', m.regex_sinistro && 'sinistro', m.regex_endosso && 'endosso']
          .filter(Boolean)
          .join(', ') || '—',
      ocultarNoCelular: true,
    },
    {
      chave: 'ativo',
      titulo: 'Situação',
      valor: (m) => (m.ativo ? 'Ativa' : 'Inativa'),
      celula: (m) => <Badge tom={m.ativo ? 'ok' : 'neutro'}>{m.ativo ? 'Ativa' : 'Inativa'}</Badge>,
    },
  ]
  if (podeEditar)
    colunas.push({
      chave: 'acoes',
      titulo: 'Ações',
      valor: () => '',
      celula: (m) => (
        <div className="flex gap-1">
          <FormularioModelo modelo={m} seguradoras={seguradoras} />
          <BotaoExcluir entidade="modelos_leitura_email" id={m.id} nome="esta regra" />
        </div>
      ),
    })
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground max-w-3xl text-sm">
        A Bússola lê os e-mails do Outlook por regras (sem IA). As regras gerais já reconhecem os
        assuntos mais comuns (apólice emitida, endosso, sinistro, boleto, renovação, cotação). Aqui
        você ensina o jeito de cada seguradora, quando ela foge do padrão.
      </p>
      {podeEditar && (
        <div className="flex justify-end">
          <FormularioModelo seguradoras={seguradoras} />
        </div>
      )}
      <TabelaDados
        linhas={modelos}
        colunas={colunas}
        chaveLinha={(m) => m.id}
        porPagina={50}
        buscaPlaceholder="Buscar regra…"
        nomeArquivo="regras-leitura-emails"
      />
    </div>
  )
}
