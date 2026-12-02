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
    }
    Views: { [_ in never]: never }
    Functions: {
      registrar_acesso: {
        Args: { acao: string; registro_id?: string; tabela?: string }
        Returns: undefined
      }
    }
    Enums: {
      papel_usuario: 'admin' | 'corretor'
    }
    CompositeTypes: { [_ in never]: never }
  }
}

export type Perfil = Database['public']['Tables']['perfis']['Row']
export type PapelUsuario = Database['public']['Enums']['papel_usuario']
