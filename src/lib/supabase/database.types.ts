// Gerado a partir do banco de homologação (conector do Supabase / `supabase gen types`).
// Não edite à mão: gere de novo depois de cada migration.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
  public: {
    Tables: {
      auditoria: {
        Row: {
          acao: string
          criado_em: string
          dados_antes: Json | null
          dados_depois: Json | null
          id: number
          origem: string
          registro_id: string | null
          tabela: string | null
          usuario_id: string | null
        }
        Insert: {
          acao: string
          criado_em?: string
          dados_antes?: Json | null
          dados_depois?: Json | null
          id?: never
          origem?: string
          registro_id?: string | null
          tabela?: string | null
          usuario_id?: string | null
        }
        Update: {
          acao?: string
          criado_em?: string
          dados_antes?: Json | null
          dados_depois?: Json | null
          id?: never
          origem?: string
          registro_id?: string | null
          tabela?: string | null
          usuario_id?: string | null
        }
        Relationships: []
      }
      backups_execucoes: {
        Row: {
          arquivos_storage: number | null
          concluido_em: string
          criado_em: string
          id: number
          iniciado_em: string
          maquina: string | null
          mensagem: string | null
          origem: string
          restauracao_testada: boolean
          status: string
          tamanho_banco_bytes: number | null
        }
        Insert: {
          arquivos_storage?: number | null
          concluido_em: string
          criado_em?: string
          id?: never
          iniciado_em: string
          maquina?: string | null
          mensagem?: string | null
          origem: string
          restauracao_testada?: boolean
          status: string
          tamanho_banco_bytes?: number | null
        }
        Update: {
          arquivos_storage?: number | null
          concluido_em?: string
          criado_em?: string
          id?: never
          iniciado_em?: string
          maquina?: string | null
          mensagem?: string | null
          origem?: string
          restauracao_testada?: boolean
          status?: string
          tamanho_banco_bytes?: number | null
        }
        Relationships: []
      }
      contatos_seguradora: {
        Row: {
          area: string
          atualizado_em: string
          criado_em: string
          email: string | null
          id: string
          nome: string
          observacoes: string | null
          seguradora_id: string
          telefone: string | null
          whatsapp: string | null
        }
        Insert: {
          area?: string
          atualizado_em?: string
          criado_em?: string
          email?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          seguradora_id: string
          telefone?: string | null
          whatsapp?: string | null
        }
        Update: {
          area?: string
          atualizado_em?: string
          criado_em?: string
          email?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          seguradora_id?: string
          telefone?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'contatos_seguradora_seguradora_id_fkey'
            columns: ['seguradora_id']
            isOneToOne: false
            referencedRelation: 'seguradoras'
            referencedColumns: ['id']
          },
        ]
      }
      parceiros: {
        Row: {
          ativo: boolean
          atualizado_em: string
          cnpj: string | null
          codigo_susep: string | null
          contato_nome: string | null
          criado_em: string
          email: string | null
          id: string
          nome: string
          observacoes: string | null
          telefone: string | null
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          cnpj?: string | null
          codigo_susep?: string | null
          contato_nome?: string | null
          criado_em?: string
          email?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          telefone?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          cnpj?: string | null
          codigo_susep?: string | null
          contato_nome?: string | null
          criado_em?: string
          email?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          telefone?: string | null
        }
        Relationships: []
      }
      perfis: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          email: string
          id: string
          nome: string
          papel: Database['public']['Enums']['papel_usuario']
          tema: string
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          email: string
          id: string
          nome: string
          papel?: Database['public']['Enums']['papel_usuario']
          tema?: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          email?: string
          id?: string
          nome?: string
          papel?: Database['public']['Enums']['papel_usuario']
          tema?: string
        }
        Relationships: []
      }
      produto_ramos: {
        Row: { criado_em: string; id: string; produto_id: string; ramo_id: string }
        Insert: { criado_em?: string; id?: string; produto_id: string; ramo_id: string }
        Update: { criado_em?: string; id?: string; produto_id?: string; ramo_id?: string }
        Relationships: [
          {
            foreignKeyName: 'produto_ramos_produto_id_fkey'
            columns: ['produto_id']
            isOneToOne: false
            referencedRelation: 'produtos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'produto_ramos_ramo_id_fkey'
            columns: ['ramo_id']
            isOneToOne: false
            referencedRelation: 'ramos'
            referencedColumns: ['id']
          },
        ]
      }
      produtos: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          id: string
          nome: string
          observacoes: string | null
          seguradora_id: string
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          id?: string
          nome: string
          observacoes?: string | null
          seguradora_id: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          id?: string
          nome?: string
          observacoes?: string | null
          seguradora_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'produtos_seguradora_id_fkey'
            columns: ['seguradora_id']
            isOneToOne: false
            referencedRelation: 'seguradoras'
            referencedColumns: ['id']
          },
        ]
      }
      ramos: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          grupo: string
          id: string
          nome: string
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          grupo: string
          id?: string
          nome: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          grupo?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      regras_comissao: {
        Row: {
          ativa: boolean
          atualizado_em: string
          criado_em: string
          id: string
          observacoes: string | null
          parceiro_id: string | null
          percentual_comissao: number | null
          percentual_parceiro: number | null
          produto_id: string | null
          ramo_id: string | null
          seguradora_id: string | null
        }
        Insert: {
          ativa?: boolean
          atualizado_em?: string
          criado_em?: string
          id?: string
          observacoes?: string | null
          parceiro_id?: string | null
          percentual_comissao?: number | null
          percentual_parceiro?: number | null
          produto_id?: string | null
          ramo_id?: string | null
          seguradora_id?: string | null
        }
        Update: {
          ativa?: boolean
          atualizado_em?: string
          criado_em?: string
          id?: string
          observacoes?: string | null
          parceiro_id?: string | null
          percentual_comissao?: number | null
          percentual_parceiro?: number | null
          produto_id?: string | null
          ramo_id?: string | null
          seguradora_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'regras_comissao_produto_id_fkey'
            columns: ['produto_id']
            isOneToOne: false
            referencedRelation: 'produtos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'regras_comissao_parceiro_id_fkey'
            columns: ['parceiro_id']
            isOneToOne: false
            referencedRelation: 'parceiros'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'regras_comissao_ramo_id_fkey'
            columns: ['ramo_id']
            isOneToOne: false
            referencedRelation: 'ramos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'regras_comissao_seguradora_id_fkey'
            columns: ['seguradora_id']
            isOneToOne: false
            referencedRelation: 'seguradoras'
            referencedColumns: ['id']
          },
        ]
      }
      seguradoras: {
        Row: {
          ativa: boolean
          atualizado_em: string
          cnpj: string | null
          codigo_susep: string | null
          criado_em: string
          id: string
          nome: string
          observacoes: string | null
          portal_corretor: string | null
          razao_social: string | null
          site: string | null
        }
        Insert: {
          ativa?: boolean
          atualizado_em?: string
          cnpj?: string | null
          codigo_susep?: string | null
          criado_em?: string
          id?: string
          nome: string
          observacoes?: string | null
          portal_corretor?: string | null
          razao_social?: string | null
          site?: string | null
        }
        Update: {
          ativa?: boolean
          atualizado_em?: string
          cnpj?: string | null
          codigo_susep?: string | null
          criado_em?: string
          id?: string
          nome?: string
          observacoes?: string | null
          portal_corretor?: string | null
          razao_social?: string | null
          site?: string | null
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      salvar_produto: {
        Args: {
          p_id: string | null
          p_seguradora_id: string
          p_nome: string
          p_ativo: boolean
          p_observacoes: string | null
          p_ramos: string[]
        }
        Returns: string
      }
      registrar_acesso: {
        Args: { acao: string; registro_id?: string; tabela?: string }
        Returns: undefined
      }
      regra_comissao_aplicavel: {
        Args: { p_ramo_id: string; p_seguradora_id: string; p_produto_id?: string }
        Returns: {
          parceiro_id: string
          percentual_comissao: number | null
          percentual_corretores: number | null
          percentual_parceiro: number | null
          regra_comissao_id: string | null
          regra_parceiro_id: string | null
        }[]
      }
    }
    Enums: {
      papel_usuario: 'admin' | 'corretor'
    }
    CompositeTypes: { [_ in never]: never }
  }
}

type Tabelas = Database['public']['Tables']
export type Perfil = Tabelas['perfis']['Row']
export type PapelUsuario = Database['public']['Enums']['papel_usuario']
export type Seguradora = Tabelas['seguradoras']['Row']
export type ContatoSeguradora = Tabelas['contatos_seguradora']['Row']
export type Ramo = Tabelas['ramos']['Row']
export type Produto = Tabelas['produtos']['Row']
export type ProdutoRamo = Tabelas['produto_ramos']['Row']
export type Parceiro = Tabelas['parceiros']['Row']
export type RegraComissao = Tabelas['regras_comissao']['Row']
