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
  MailCheck,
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

/** Menu principal na ordem do plano. Quando um módulo ficar pronto, basta tirar `emBreveModulo`. */
export const SECOES_MENU: SecaoMenu[] = [
  {
    titulo: 'Principal',
    itens: [
      { rotulo: 'Início', href: '/', icone: LayoutDashboard, palavras: ['meu dia', 'resumo'] },
      {
        rotulo: 'Clientes',
        href: '/clientes',
        icone: Users,
        palavras: ['carteira', 'empresas', 'pessoas', 'vínculos'],
      },
      {
        rotulo: 'Apólices',
        href: '/apolices',
        icone: FileText,
        palavras: ['endossos', 'averbações', 'propostas', 'renovar'],
      },
      {
        rotulo: 'Renovações',
        href: '/renovacoes',
        icone: RefreshCw,
        palavras: ['vencimentos', 'funil', 'perdidas', 'alertas'],
      },
      {
        rotulo: 'Crédito e Consórcio',
        href: '/credito',
        icone: HandCoins,
        palavras: ['consórcio', 'home equity', 'financiamento', 'crédito com garantia', 'carta'],
      },
    ],
  },
  {
    titulo: 'Operação',
    itens: [
      {
        rotulo: 'Financeiro',
        href: '/financeiro',
        icone: Wallet,

        palavras: ['comissões', 'parcelas'],
      },
      {
        rotulo: 'Comercial',
        href: '/comercial',
        icone: Handshake,
        palavras: ['cotações', 'funil', 'oportunidades', 'venda cruzada', 'prospect'],
      },
      {
        rotulo: 'Tarefas e Agenda',
        href: '/agenda',
        icone: CalendarCheck,
        palavras: ['tarefas', 'compromisso', 'reunião', 'ata', 'calendário'],
      },
      {
        rotulo: 'Sinistros',
        href: '/sinistros',
        icone: ShieldAlert,
        palavras: ['sinistro', 'indenização', 'checklist', 'regulação', 'vistoria'],
      },
      {
        rotulo: 'Documentos',
        href: '/documentos',
        icone: FileStack,
        palavras: ['arquivos', 'cnh', 'crlv', 'apólice pdf', 'lixeira'],
      },
      {
        rotulo: 'E-mails lidos',
        href: '/emails',
        icone: MailCheck,
        palavras: ['outlook', 'e-mail', 'caixa de entrada', 'relatório'],
      },
      {
        rotulo: 'Cadastros',
        href: '/cadastros',
        icone: Building2,
        palavras: ['seguradoras', 'ramos', 'produtos', 'parceiros', 'comissão', 'regras'],
      },
    ],
  },
  {
    titulo: 'Gestão',
    itens: [
      { rotulo: 'Metas', href: '/metas', icone: Target },
      {
        rotulo: 'Relatórios',
        href: '/relatorios',
        icone: BarChart3,
        palavras: ['painéis'],
      },
      {
        rotulo: 'Jarvis',
        href: '/jarvis',
        icone: Bot,
        palavras: ['assistente', 'comandos', 'voz'],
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
export function itemAtivo(href: string, caminho: string) {
  return href === '/' ? caminho === '/' : caminho === href || caminho.startsWith(`${href}/`)
}
