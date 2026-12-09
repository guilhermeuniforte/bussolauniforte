import {
  BarChart3,
  Building2,
  Bot,
  CalendarCheck,
  FileStack,
  FileText,
  Handshake,
  HandCoins,
  LayoutDashboard,
  RefreshCw,
  Settings,
  ShieldAlert,
  Target,
  Users,
  Wallet,
  type LucideIcon,
  Cake,
  FileCheck2,
  ListTodo,
} from 'lucide-react'

export type ItemMenu = {
  rotulo: string
  href: string
  icone: LucideIcon
  /** Módulo do plano em que a tela chega. Sem valor = já disponível. */
  emBreveModulo?: number
  /** Busca global: palavras extras para achar o item. */
  palavras?: string[]
}

export type SecaoMenu = { titulo: string; itens: ItemMenu[] }

/** Menu principal por áreas (D138): as mesmas da tela inicial. */
export const SECOES_MENU: SecaoMenu[] = [
  {
    titulo: 'Meu dia',
    itens: [
      { rotulo: 'Início', href: '/', icone: LayoutDashboard, palavras: ['meu dia', 'resumo'] },
      {
        rotulo: 'Tarefas e Agenda',
        href: '/agenda',
        icone: CalendarCheck,
        palavras: ['tarefas', 'compromisso', 'reunião', 'ata', 'calendário'],
      },
      {
        rotulo: 'Jarvis',
        href: '/jarvis',
        icone: Bot,
        palavras: ['assistente', 'comandos', 'voz'],
      },
    ],
  },
  {
    titulo: 'Clientes',
    itens: [
      {
        rotulo: 'Clientes',
        href: '/clientes',
        icone: Users,
        palavras: ['carteira', 'empresas', 'pessoas', 'vínculos'],
      },
      {
        rotulo: 'Aniversariantes',
        href: '/clientes/aniversariantes',
        icone: Cake,
        palavras: ['aniversário', 'parabéns', 'fundação', 'nascimento'],
      },
    ],
  },
  {
    titulo: 'Vendas',
    itens: [
      {
        rotulo: 'Comercial',
        href: '/comercial',
        icone: Handshake,
        palavras: ['cotações', 'funil', 'oportunidades', 'venda cruzada', 'prospect'],
      },
      {
        rotulo: 'Renovações',
        href: '/renovacoes',
        icone: RefreshCw,
        palavras: ['vencimentos', 'funil', 'perdidas', 'alertas'],
      },
      { rotulo: 'Metas', href: '/metas', icone: Target },
    ],
  },
  {
    titulo: 'Seguros',
    itens: [
      {
        rotulo: 'Apólices',
        href: '/apolices',
        icone: FileText,
        palavras: ['endossos', 'averbações', 'propostas', 'renovar'],
      },
      {
        rotulo: 'Em andamento',
        href: '/andamentos',
        icone: ListTodo,
        palavras: ['endossos', 'renovações', 'cotações', 'sinistros', 'follow up', 'histórico'],
      },
      {
        rotulo: 'Sinistros',
        href: '/sinistros',
        icone: ShieldAlert,
        palavras: ['sinistro', 'indenização', 'checklist', 'regulação', 'vistoria'],
      },
      {
        rotulo: 'Faturamento',
        href: '/faturamento',
        icone: FileCheck2,
        palavras: ['faturas', 'boletos', 'averbação', 'transporte', 'cobrança'],
      },
      {
        rotulo: 'Documentos',
        href: '/documentos',
        icone: FileStack,
        palavras: ['arquivos', 'cnh', 'crlv', 'apólice pdf', 'lixeira'],
      },
    ],
  },
  {
    titulo: 'Crédito e Consórcio',
    itens: [
      {
        rotulo: 'Operações',
        href: '/credito',
        icone: HandCoins,
        palavras: ['consórcio', 'home equity', 'financiamento', 'crédito com garantia', 'carta'],
      },
    ],
  },
  {
    titulo: 'Gestão',
    itens: [
      {
        rotulo: 'Financeiro',
        href: '/financeiro',
        icone: Wallet,
        palavras: ['comissões', 'parcelas'],
      },
      {
        rotulo: 'Relatórios',
        href: '/relatorios',
        icone: BarChart3,
        palavras: ['painéis'],
      },
      {
        rotulo: 'Cadastros',
        href: '/cadastros',
        icone: Building2,
        palavras: ['seguradoras', 'ramos', 'produtos', 'parceiros', 'comissão', 'regras'],
      },
    ],
  },
]

export const ITEM_CONFIGURACOES: ItemMenu = {
  rotulo: 'Configurações',
  href: '/configuracoes',
  icone: Settings,
  palavras: ['usuários', 'perfil', 'tema'],
}

/** Atalhos da barra inferior do celular (o resto fica em "Mais"). */
export const ATALHOS_CELULAR = ['/', '/clientes', '/apolices', '/renovacoes']

export const TODOS_ITENS: ItemMenu[] = [...SECOES_MENU.flatMap((s) => s.itens), ITEM_CONFIGURACOES]

/** Item ativo: "/" só na raiz; os demais pelo começo do caminho. */
const casa = (href: string, caminho: string) =>
  href === '/' ? caminho === '/' : caminho === href || caminho.startsWith(`${href}/`)

/** Item do menu ativo no caminho atual; se outro item mais específico também casar, ele vence. */
export function itemAtivo(href: string, caminho: string) {
  if (!casa(href, caminho)) return false
  return !TODOS_ITENS.some((i) => i.href.length > href.length && casa(i.href, caminho))
}
