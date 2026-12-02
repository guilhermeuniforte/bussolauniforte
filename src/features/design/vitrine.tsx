'use client'

import { useState } from 'react'
import { Filter, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { CartaoIndicador, ValorReais } from '@/components/padroes/cartao-indicador'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { CarregandoLista, EstadoErro, EstadoVazio } from '@/components/padroes/estados'
import { LinhaDoTempo } from '@/components/padroes/linha-do-tempo'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { Campo } from '@/features/auth/componentes/campo'
import { errosPorCampo } from '@/features/auth/esquemas'
import { SeletorTema } from '@/features/tema/seletor-tema'
import type { Tema } from '@/features/tema/tema'
import {
  cepValido,
  dataBrParaIso,
  documentoValido,
  moedaParaNumero,
  placaValida,
  telefoneValido,
} from '@/lib/br/validacoes'
import { formatarMoeda } from '@/lib/formatadores'

// ------------------------------------------------------------------------------------
// Dados fictícios só para a vitrine
// ------------------------------------------------------------------------------------
type ClienteExemplo = {
  id: string
  nome: string
  documento: string
  ramo: string
  vencimento: Date
  premio: number
  status: 'Vigente' | 'A vencer' | 'Atrasada'
}

const CLIENTES: ClienteExemplo[] = [
  ['Transportes Serra Azul Ltda', '11.222.333/0001-81', 'RCTR-C', 40, 18450.9, 'Vigente'],
  ['Maria Aparecida Souza', '529.982.247-25', 'Auto', 12, 2380.5, 'A vencer'],
  ['Logística Ávila S.A.', '12.ABC.345/01DE-35', 'Transporte nacional', 90, 54210, 'Vigente'],
  ['João Pedro Lima', '111.444.777-35', 'Residencial', -5, 890.2, 'Atrasada'],
  ['Frota Rápida ME', '45.723.174/0001-10', 'Frota', 25, 31200.75, 'A vencer'],
  ['Ana Clara Ribeiro', '390.533.447-05', 'Vida individual', 180, 1290, 'Vigente'],
  ['Comércio Bom Preço', '04.252.011/0001-10', 'Empresarial', 60, 7400, 'Vigente'],
  ['Carlos Eduardo Nunes', '714.602.380-01', 'Auto', 3, 3150.4, 'A vencer'],
  ['Cooperativa Agro Sul', '33.000.167/0001-01', 'Garantia', 120, 22500, 'Vigente'],
  ['Beatriz Fontes', '853.513.468-93', 'Viagem', -12, 310, 'Atrasada'],
  ['Mudanças Express', '60.701.190/0001-04', 'RCF-DC', 33, 9870, 'Vigente'],
  ['Rafael Teixeira', '153.509.460-56', 'Caminhão', 8, 12750, 'A vencer'],
].map(([nome, documento, ramo, dias, premio, status], i) => ({
  id: String(i + 1),
  nome: nome as string,
  documento: documento as string,
  ramo: ramo as string,
  vencimento: new Date(Date.UTC(2026, 11, 2) + (dias as number) * 86_400_000),
  premio: premio as number,
  status: status as ClienteExemplo['status'],
}))

const TOM_STATUS = { Vigente: 'ok', 'A vencer': 'atencao', Atrasada: 'erro' } as const

const COLUNAS: ColunaTabela<ClienteExemplo>[] = [
  { chave: 'nome', titulo: 'Cliente', valor: (c) => c.nome, ordenavel: true },
  { chave: 'documento', titulo: 'CPF/CNPJ', valor: (c) => c.documento },
  { chave: 'ramo', titulo: 'Ramo', valor: (c) => c.ramo, ordenavel: true },
  {
    chave: 'vencimento',
    titulo: 'Vencimento',
    valor: (c) => c.vencimento,
    texto: (c) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(c.vencimento),
    ordenavel: true,
  },
  {
    chave: 'premio',
    titulo: 'Prêmio',
    valor: (c) => c.premio,
    texto: (c) => formatarMoeda(c.premio),
    ordenavel: true,
    alinhar: 'direita',
  },
  {
    chave: 'status',
    titulo: 'Situação',
    valor: (c) => c.status,
    celula: (c) => <Badge tom={TOM_STATUS[c.status]}>{c.status}</Badge>,
    ordenavel: true,
  },
]

// Validação do formulário de exemplo: o mesmo Zod que roda no servidor.
const exemploSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome.'),
  documento: z.string().refine(documentoValido, 'CPF ou CNPJ inválido.'),
  telefone: z.string().refine(telefoneValido, 'Telefone inválido.'),
  cep: z.string().refine(cepValido, 'CEP inválido.'),
  placa: z.string().refine((v) => v === '' || placaValida(v), 'Placa inválida.'),
  nascimento: z.string().refine((v) => dataBrParaIso(v) !== null, 'Data inválida (dd/mm/aaaa).'),
  premio: z.string().refine((v) => (moedaParaNumero(v) ?? 0) > 0, 'Informe o valor.'),
})

function Secao({
  titulo,
  descricao,
  children,
}: {
  titulo: string
  descricao?: string
  children: React.ReactNode
}) {
  return (
    <Card className="space-y-4">
      <div>
        <CardTitle>{titulo}</CardTitle>
        {descricao && <CardDescription className="mt-1">{descricao}</CardDescription>}
      </div>
      {children}
    </Card>
  )
}

const CORES = [
  ['Marinho', '#26265B', 'Estrutura, menu, títulos'],
  ['Azul-violeta', '#4F4F97', 'Apoio, gráficos'],
  ['Marinho profundo', '#14143A', 'Fundo do tema escuro'],
  ['Laranja', '#FE5C01', 'Ação principal e 1 destaque'],
  ['Laranja claro', '#FF8541', 'Gradientes'],
  ['Tinta', '#1D1D3F', 'Texto principal'],
  ['Cinza-azulado', '#6E6E8A', 'Texto secundário'],
  ['Gelo', '#F7F7F9', 'Cartões e superfícies'],
]

export function Vitrine({ temaInicial }: { temaInicial: Tema }) {
  const [erros, setErros] = useState<Record<string, string>>({})

  function enviarExemplo(formData: FormData) {
    const r = exemploSchema.safeParse(Object.fromEntries(formData))
    if (!r.success) {
      setErros(errosPorCampo(r.error))
      toast.error('Confira os campos destacados.')
      return
    }
    setErros({})
    toast.success('Tudo certo! (exemplo: nada foi salvo)')
  }

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Componentes"
        descricao="Vitrine do visual da Bússola. Dados fictícios; nada aqui é salvo."
        acoes={
          <>
            <Button variant="contorno">
              <Filter aria-hidden /> Filtrar
            </Button>
            <Button>
              <Plus aria-hidden /> Ação principal
            </Button>
          </>
        }
      />

      <Secao titulo="Tema" descricao="Claro, Escuro ou Automático. Salvo no perfil.">
        <SeletorTema temaInicial={temaInicial} />
      </Secao>

      <Secao
        titulo="Cores"
        descricao="Paleta inspirada na Uniforte. Status (verde, amarelo, vermelho) separados da marca."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CORES.map(([nome, hex, uso]) => (
            <div key={hex} className="rounded-campo border-border overflow-hidden border">
              <div className="h-14" style={{ background: hex }} />
              <div className="bg-background p-3">
                <p className="text-sm font-medium">{nome}</p>
                <p className="text-muted-foreground font-mono text-xs">{hex}</p>
                <p className="text-muted-foreground mt-1 text-xs">{uso}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tom="ok">Paga / renovada</Badge>
          <Badge tom="atencao">A vencer</Badge>
          <Badge tom="erro">Atrasada / perdida</Badge>
          <Badge tom="neutro">Rascunho</Badge>
          <Badge tom="destaque">Destaque</Badge>
        </div>
      </Secao>

      <Secao titulo="Botões">
        <div className="flex flex-wrap gap-3">
          <Button>Principal (laranja)</Button>
          <Button variant="secundario">Secundário</Button>
          <Button variant="contorno">Contorno</Button>
          <Button variant="fantasma">Fantasma</Button>
          <Button variant="perigo">Perigo</Button>
          <Button disabled>Desabilitado</Button>
          <Button size="sm" variant="contorno">
            Pequeno
          </Button>
        </div>
      </Secao>

      <Secao
        titulo="Cartões de indicador"
        descricao="Número grande, centavos em cinza e seta para abrir a lista. Um laranja por painel."
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CartaoIndicador
            rotulo="Comissão prevista no mês"
            valor={<ValorReais valor={48210.35} />}
            detalhe="+12% em relação a novembro"
            href="/design"
            destaque
          />
          <CartaoIndicador
            rotulo="Renovações em 30 dias"
            valor="18"
            detalhe="5 já em cotação"
            href="/design"
          />
          <CartaoIndicador
            rotulo="Parcelas em atraso"
            valor="4"
            detalhe={<span className="text-status-erro">2 há mais de 15 dias</span>}
            href="/design"
          />
          <CartaoIndicador
            rotulo="Prêmio em carteira"
            valor={<ValorReais valor={1284903.1} />}
            detalhe="312 apólices vigentes"
          />
        </div>
      </Secao>

      <Secao
        titulo="Formulário com máscaras"
        descricao="CPF/CNPJ (inclusive o CNPJ com letras), telefone, CEP, placa, data e moeda. Validação com Zod."
      >
        <form action={enviarExemplo} className="grid gap-4 md:grid-cols-2" noValidate>
          <Campo nome="nome" rotulo="Nome ou razão social" erro={erros.nome} />
          <CampoMascara
            nome="documento"
            rotulo="CPF ou CNPJ"
            mascara="cpf-cnpj"
            erro={erros.documento}
          />
          <CampoMascara
            nome="telefone"
            rotulo="Telefone / WhatsApp"
            mascara="telefone"
            erro={erros.telefone}
          />
          <CampoMascara nome="cep" rotulo="CEP" mascara="cep" erro={erros.cep} />
          <CampoMascara
            nome="placa"
            rotulo="Placa (opcional)"
            mascara="placa"
            erro={erros.placa}
            ajuda="Antiga (ABC-1234) ou Mercosul (ABC1D23)"
          />
          <CampoMascara
            nome="nascimento"
            rotulo="Data de nascimento"
            mascara="data"
            erro={erros.nascimento}
          />
          <CampoMascara nome="premio" rotulo="Prêmio" mascara="moeda" erro={erros.premio} />
          <div className="flex items-end">
            <Button type="submit" className="w-full md:w-auto">
              Validar exemplo
            </Button>
          </div>
        </form>
      </Secao>

      <Secao
        titulo="Tabela de dados"
        descricao="Busca (sem acento, por CPF sem pontuação), filtro, ordenação, paginação e CSV. No celular vira cartões."
      >
        <TabelaDados
          linhas={CLIENTES}
          colunas={COLUNAS}
          chaveLinha={(c) => c.id}
          porPagina={5}
          buscaPlaceholder="Buscar por nome, CPF/CNPJ ou ramo…"
          nomeArquivo="clientes-exemplo"
          filtros={[
            {
              chave: 'status',
              titulo: 'Situação',
              opcoes: ['Vigente', 'A vencer', 'Atrasada'].map((s) => ({ valor: s, rotulo: s })),
            },
          ]}
        />
      </Secao>

      <Secao titulo="Página de detalhe com abas e linha do tempo">
        <Tabs defaultValue="resumo">
          <TabsList>
            <TabsTrigger value="resumo">Resumo</TabsTrigger>
            <TabsTrigger value="itens">Itens e coberturas</TabsTrigger>
            <TabsTrigger value="historico">Histórico</TabsTrigger>
            <TabsTrigger value="documentos" disabled>
              Documentos (em breve)
            </TabsTrigger>
          </TabsList>
          <TabsContent value="resumo">
            <dl className="grid gap-4 sm:grid-cols-3">
              {[
                ['Apólice', '01.0531.0012345'],
                ['Vigência', '02/12/2026 a 02/12/2027'],
                ['Prêmio total', formatarMoeda(18450.9)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-campo border-border bg-background border p-4">
                  <dt className="text-muted-foreground text-xs">{k}</dt>
                  <dd className="mt-1 font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </TabsContent>
          <TabsContent value="itens">
            <p className="text-muted-foreground text-sm">
              Exemplo: veículo ABC1D23 — casco 100% FIPE, RCF-V R$ 200.000,00.
            </p>
          </TabsContent>
          <TabsContent value="historico">
            <LinhaDoTempo
              eventos={[
                {
                  id: 3,
                  quando: '2026-12-02T13:20:00Z',
                  titulo: 'Endosso emitido',
                  descricao: 'Substituição de veículo',
                  autor: 'Marco Túlio',
                  tom: 'destaque',
                },
                {
                  id: 2,
                  quando: '2026-11-20T17:05:00Z',
                  titulo: 'Parcela 2 paga',
                  autor: 'Sistema',
                },
                {
                  id: 1,
                  quando: '2026-11-02T12:00:00Z',
                  titulo: 'Apólice cadastrada',
                  autor: 'Francisco',
                },
              ]}
            />
          </TabsContent>
        </Tabs>
      </Secao>

      <Secao titulo="Estados" descricao="Vazio, carregando e erro.">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-campo border-border bg-background border">
            <EstadoVazio
              titulo="Nenhum cliente ainda"
              descricao="Cadastre o primeiro cliente para começar."
              acao={<Button size="sm">Cadastrar cliente</Button>}
            />
          </div>
          <div className="rounded-campo border-border bg-background border p-4">
            <CarregandoLista linhas={4} />
          </div>
          <div className="rounded-campo border-border bg-background border">
            <EstadoErro
              acao={
                <Button size="sm" variant="contorno">
                  Tentar de novo
                </Button>
              }
            />
          </div>
        </div>
      </Secao>

      <Secao titulo="Avisos e confirmação">
        <div className="space-y-3">
          <Alert tom="info">Informação neutra.</Alert>
          <Alert tom="sucesso">Operação concluída.</Alert>
          <Alert tom="erro">Algo deu errado.</Alert>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="contorno" onClick={() => toast.success('Cliente salvo.')}>
            Toast de sucesso
          </Button>
          <Button variant="contorno" onClick={() => toast.error('Não foi possível salvar.')}>
            Toast de erro
          </Button>
          <ConfirmarAcao
            gatilho={
              <Button variant="perigo">
                <Trash2 aria-hidden /> Excluir (confirmação)
              </Button>
            }
            titulo="Excluir este documento?"
            descricao="Ele vai para a lixeira por 30 dias. Depois disso, só o admin consegue apagar de vez."
            textoConfirmar="Excluir documento"
            aoConfirmar={() => {
              toast.success('Exemplo: documento enviado para a lixeira.')
            }}
          />
        </div>
      </Secao>
    </div>
  )
}
