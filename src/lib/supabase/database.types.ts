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
      clientes: {
        Row: {
          id: string
          tipo: string
          nome: string
          nome_fantasia: string | null
          documento: string | null
          data_nascimento: string | null
          profissao: string | null
          cnae: string | null
          rntrc: string | null
          estado_civil: string | null
          cnh_numero: string | null
          cnh_categoria: string | null
          cnh_validade: string | null
          cnpj_consultado_em: string | null
          inscricao_estadual: string | null
          renda_mensal: number | null
          faturamento_anual: number | null
          cliente_desde: string | null
          email: string | null
          telefone: string | null
          whatsapp: string | null
          cep: string | null
          logradouro: string | null
          numero: string | null
          complemento: string | null
          bairro: string | null
          cidade: string | null
          uf: string | null
          origem: string | null
          indicado_por: string | null
          corretor_responsavel_id: string | null
          status: string
          observacoes: string | null
          consentimento_lgpd_em: string | null
          consentimento_lgpd_canal: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          tipo: string
          nome: string
          nome_fantasia?: string | null
          documento?: string | null
          data_nascimento?: string | null
          profissao?: string | null
          cnae?: string | null
          rntrc?: string | null
          estado_civil?: string | null
          cnh_numero?: string | null
          cnh_categoria?: string | null
          cnh_validade?: string | null
          cnpj_consultado_em?: string | null
          inscricao_estadual?: string | null
          renda_mensal?: number | null
          faturamento_anual?: number | null
          cliente_desde?: string | null
          email?: string | null
          telefone?: string | null
          whatsapp?: string | null
          cep?: string | null
          logradouro?: string | null
          numero?: string | null
          complemento?: string | null
          bairro?: string | null
          cidade?: string | null
          uf?: string | null
          origem?: string | null
          indicado_por?: string | null
          corretor_responsavel_id?: string | null
          status?: string
          observacoes?: string | null
          consentimento_lgpd_em?: string | null
          consentimento_lgpd_canal?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          tipo?: string
          nome?: string
          nome_fantasia?: string | null
          documento?: string | null
          data_nascimento?: string | null
          profissao?: string | null
          cnae?: string | null
          rntrc?: string | null
          estado_civil?: string | null
          cnh_numero?: string | null
          cnh_categoria?: string | null
          cnh_validade?: string | null
          cnpj_consultado_em?: string | null
          inscricao_estadual?: string | null
          renda_mensal?: number | null
          faturamento_anual?: number | null
          cliente_desde?: string | null
          email?: string | null
          telefone?: string | null
          whatsapp?: string | null
          cep?: string | null
          logradouro?: string | null
          numero?: string | null
          complemento?: string | null
          bairro?: string | null
          cidade?: string | null
          uf?: string | null
          origem?: string | null
          indicado_por?: string | null
          corretor_responsavel_id?: string | null
          status?: string
          observacoes?: string | null
          consentimento_lgpd_em?: string | null
          consentimento_lgpd_canal?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'clientes_corretor_responsavel_id_fkey'; columns: ['corretor_responsavel_id']; isOneToOne: false; referencedRelation: 'perfis'; referencedColumns: ['id'] },
        ]
      }
      corretores: {
        Row: {
          id: string
          nome: string
          email: string | null
          telefone: string | null
          perfil_id: string | null
          ativo: boolean
          observacoes: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          nome: string
          email?: string | null
          telefone?: string | null
          perfil_id?: string | null
          ativo?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          nome?: string
          email?: string | null
          telefone?: string | null
          perfil_id?: string | null
          ativo?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'corretores_perfil_id_fkey'; columns: ['perfil_id']; isOneToOne: true; referencedRelation: 'perfis'; referencedColumns: ['id'] },
        ]
      }
      andamentos: {
        Row: {
          id: string
          tipo: string
          titulo: string
          cliente_id: string
          apolice_id: string | null
          sinistro_id: string | null
          renovacao_id: string | null
          referencia: string | null
          situacao: string
          origem: string
          ultimo_movimento_em: string
          encerrado_em: string | null
          encerrado_por: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          tipo: string
          titulo: string
          cliente_id: string
          apolice_id?: string | null
          sinistro_id?: string | null
          renovacao_id?: string | null
          referencia?: string | null
          situacao?: string
          origem?: string
          ultimo_movimento_em?: string
          encerrado_em?: string | null
          encerrado_por?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          tipo?: string
          titulo?: string
          cliente_id?: string | null
          apolice_id?: string | null
          sinistro_id?: string | null
          renovacao_id?: string | null
          referencia?: string | null
          situacao?: string
          origem?: string
          ultimo_movimento_em?: string
          encerrado_em?: string | null
          encerrado_por?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'andamentos_cliente_id_fkey'; columns: ['cliente_id']; isOneToOne: false; referencedRelation: 'clientes'; referencedColumns: ['id'] },
          { foreignKeyName: 'andamentos_apolice_id_fkey'; columns: ['apolice_id']; isOneToOne: false; referencedRelation: 'apolices'; referencedColumns: ['id'] },
          { foreignKeyName: 'andamentos_sinistro_id_fkey'; columns: ['sinistro_id']; isOneToOne: false; referencedRelation: 'sinistros'; referencedColumns: ['id'] },
          { foreignKeyName: 'andamentos_renovacao_id_fkey'; columns: ['renovacao_id']; isOneToOne: false; referencedRelation: 'renovacoes'; referencedColumns: ['id'] },
          { foreignKeyName: 'andamentos_encerrado_por_fkey'; columns: ['encerrado_por']; isOneToOne: false; referencedRelation: 'perfis'; referencedColumns: ['id'] },
          { foreignKeyName: 'andamentos_criado_por_fkey'; columns: ['criado_por']; isOneToOne: false; referencedRelation: 'perfis'; referencedColumns: ['id'] },
        ]
      }
      andamento_movimentos: {
        Row: {
          id: string
          andamento_id: string
          quando: string
          tipo: string
          pessoa: string | null
          usuario_id: string | null
          resumo: string
          trecho: string | null
          id_externo: string | null
          criado_em: string
        }
        Insert: {
          id?: string
          andamento_id: string
          quando?: string
          tipo: string
          pessoa?: string | null
          usuario_id?: string | null
          resumo: string
          trecho?: string | null
          id_externo?: string | null
          criado_em?: string
        }
        Update: {
          id?: string
          andamento_id?: string
          quando?: string
          tipo?: string
          pessoa?: string | null
          usuario_id?: string | null
          resumo?: string
          trecho?: string | null
          id_externo?: string | null
          criado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'andamento_movimentos_andamento_id_fkey'; columns: ['andamento_id']; isOneToOne: false; referencedRelation: 'andamentos'; referencedColumns: ['id'] },
          { foreignKeyName: 'andamento_movimentos_usuario_id_fkey'; columns: ['usuario_id']; isOneToOne: false; referencedRelation: 'perfis'; referencedColumns: ['id'] },
        ]
      }
      emails_saida: {
        Row: {
          id: string
          tipo: string
          chave: string
          compromisso_id: string | null
          criado_em: string
          enviado_em: string | null
          tentativas: number
          ultima_tentativa_em: string | null
          destinatarios: number | null
          erro: string | null
        }
        Insert: {
          id?: string
          tipo: string
          chave: string
          compromisso_id?: string | null
          criado_em?: string
          enviado_em?: string | null
          tentativas?: number
          ultima_tentativa_em?: string | null
          destinatarios?: number | null
          erro?: string | null
        }
        Update: {
          id?: string
          tipo?: string
          chave?: string
          compromisso_id?: string | null
          criado_em?: string
          enviado_em?: string | null
          tentativas?: number
          ultima_tentativa_em?: string | null
          destinatarios?: number | null
          erro?: string | null
        }
        Relationships: [
          { foreignKeyName: 'emails_saida_compromisso_id_fkey'; columns: ['compromisso_id']; isOneToOne: false; referencedRelation: 'compromissos'; referencedColumns: ['id'] },
        ]
      }
      pessoas_aniversario: {
        Row: {
          id: string
          nome: string
          data_nascimento: string
          telefone: string | null
          email: string | null
          relacao: string | null
          cliente_id: string | null
          observacoes: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          nome: string
          data_nascimento: string
          telefone?: string | null
          email?: string | null
          relacao?: string | null
          cliente_id?: string | null
          observacoes?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          nome?: string
          data_nascimento?: string
          telefone?: string | null
          email?: string | null
          relacao?: string | null
          cliente_id?: string | null
          observacoes?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'pessoas_aniversario_cliente_id_fkey'; columns: ['cliente_id']; isOneToOne: false; referencedRelation: 'clientes'; referencedColumns: ['id'] },
        ]
      }
      ia_config: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cotacao_dolar: number
          id: boolean
          ligada: boolean
          modelo: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cotacao_dolar?: number
          id?: boolean
          ligada?: boolean
          modelo?: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cotacao_dolar?: number
          id?: boolean
          ligada?: boolean
          modelo?: string
        }
        Relationships: [
          {
            foreignKeyName: "ia_config_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
        ]
      }
      ia_uso: {
        Row: {
          criado_em: string
          custo_brl: number
          custo_usd: number
          id: number
          modelo: string
          tokens_entrada: number
          tokens_saida: number
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          custo_brl?: number
          custo_usd?: number
          id?: never
          modelo: string
          tokens_entrada?: number
          tokens_saida?: number
          usuario_id?: string | null
        }
        Update: {
          criado_em?: string
          custo_brl?: number
          custo_usd?: number
          id?: never
          modelo?: string
          tokens_entrada?: number
          tokens_saida?: number
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ia_uso_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
        ]
      }
      faturas: {
        Row: {
          id: string
          apolice_id: string
          competencia: string
          situacao: string
          enviada_em: string | null
          enviada_por: string | null
          origem: string
          email_assunto: string | null
          observacoes: string | null
          valor: number | null
          enviada_por_nome: string | null
          vencimento_boleto: string | null
          averbacao_id: string | null
          documento_id: string | null
          email_link: string | null
          email_links: Json
          criado_em: string
          atualizado_em: string
          divergencia: string | null
          divergencia_referencia: number | null
          divergencia_conferida_em: string | null
          divergencia_conferida_por: string | null
          divergencia_observacao: string | null
        }
        Insert: {
          id?: string
          apolice_id: string
          competencia: string
          situacao: string
          enviada_em?: string | null
          enviada_por?: string | null
          origem?: string
          email_assunto?: string | null
          observacoes?: string | null
          valor?: number | null
          enviada_por_nome?: string | null
          vencimento_boleto?: string | null
          averbacao_id?: string | null
          documento_id?: string | null
          email_link?: string | null
          email_links?: Json
          criado_em?: string
          atualizado_em?: string
          divergencia?: string | null
          divergencia_referencia?: number | null
          divergencia_conferida_em?: string | null
          divergencia_conferida_por?: string | null
          divergencia_observacao?: string | null
        }
        Update: {
          id?: string
          apolice_id?: string
          competencia?: string
          situacao?: string
          enviada_em?: string | null
          enviada_por?: string | null
          origem?: string
          email_assunto?: string | null
          observacoes?: string | null
          valor?: number | null
          enviada_por_nome?: string | null
          vencimento_boleto?: string | null
          averbacao_id?: string | null
          documento_id?: string | null
          email_link?: string | null
          email_links?: Json
          criado_em?: string
          atualizado_em?: string
          divergencia?: string | null
          divergencia_referencia?: number | null
          divergencia_conferida_em?: string | null
          divergencia_conferida_por?: string | null
          divergencia_observacao?: string | null
        }
        Relationships: [
          { foreignKeyName: 'faturas_apolice_id_fkey'; columns: ['apolice_id']; isOneToOne: false; referencedRelation: 'apolices'; referencedColumns: ['id'] },
        ]
      }
      faturas_fila: {
        Row: {
          assunto: string
          chave: string
          criado_em: string
          email_link: string | null
          enviado_em: string
          faturas_marcadas: number
          id: string
          links: Json
          mensagem_id: string
          pasta: string
          processado_em: string | null
          proxima_tentativa_em: string
          remetente: string
          remetente_nome: string | null
          situacao: string
          tentativas: number
          ultimo_erro: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          assunto?: string
          chave: string
          criado_em?: string
          email_link?: string | null
          enviado_em: string
          faturas_marcadas?: number
          id?: string
          links?: Json
          mensagem_id: string
          pasta: string
          processado_em?: string | null
          proxima_tentativa_em?: string
          remetente?: string
          remetente_nome?: string | null
          situacao?: string
          tentativas?: number
          ultimo_erro?: string | null
          usuario_id: string
        }
        Update: {
          assunto?: string
          chave?: string
          criado_em?: string
          email_link?: string | null
          enviado_em?: string
          faturas_marcadas?: number
          id?: string
          links?: Json
          mensagem_id?: string
          pasta?: string
          processado_em?: string | null
          proxima_tentativa_em?: string
          remetente?: string
          remetente_nome?: string | null
          situacao?: string
          tentativas?: number
          ultimo_erro?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "faturas_fila_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
        ]
      }
      cliente_corretores: {
        Row: { id: string; cliente_id: string; corretor_id: string; criado_em: string }
        Insert: { id?: string; cliente_id: string; corretor_id: string; criado_em?: string }
        Update: { id?: string; cliente_id?: string; corretor_id?: string; criado_em?: string }
        Relationships: [
          { foreignKeyName: 'cliente_corretores_cliente_id_fkey'; columns: ['cliente_id']; isOneToOne: false; referencedRelation: 'clientes'; referencedColumns: ['id'] },
          { foreignKeyName: 'cliente_corretores_corretor_id_fkey'; columns: ['corretor_id']; isOneToOne: false; referencedRelation: 'corretores'; referencedColumns: ['id'] },
        ]
      }
      contatos_cliente: {
        Row: {
          id: string
          cliente_id: string
          nome: string
          cargo: string | null
          email: string | null
          telefone: string | null
          whatsapp: string | null
          telefones: string[]
          emails: string[]
          principal: boolean
          observacoes: string | null
          data_nascimento: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          cliente_id: string
          nome: string
          cargo?: string | null
          email?: string | null
          telefone?: string | null
          whatsapp?: string | null
          telefones?: string[]
          emails?: string[]
          principal?: boolean
          observacoes?: string | null
          data_nascimento?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          cliente_id?: string
          nome?: string
          cargo?: string | null
          email?: string | null
          telefone?: string | null
          whatsapp?: string | null
          telefones?: string[]
          emails?: string[]
          principal?: boolean
          observacoes?: string | null
          data_nascimento?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'contatos_cliente_cliente_id_fkey'; columns: ['cliente_id']; isOneToOne: false; referencedRelation: 'clientes'; referencedColumns: ['id'] },
        ]
      }
      bens: {
        Row: {
          id: string
          cliente_id: string
          tipo: string
          descricao: string
          placa: string | null
          dados: Json
          ativo: boolean
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          cliente_id: string
          tipo: string
          descricao: string
          placa?: string | null
          dados?: Json
          ativo?: boolean
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          cliente_id?: string
          tipo?: string
          descricao?: string
          placa?: string | null
          dados?: Json
          ativo?: boolean
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'bens_cliente_id_fkey'; columns: ['cliente_id']; isOneToOne: false; referencedRelation: 'clientes'; referencedColumns: ['id'] },
        ]
      }
      vinculos_cliente: {
        Row: {
          id: string
          cliente_origem_id: string
          cliente_destino_id: string
          tipo: string
          participacao: number | null
          descricao: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          cliente_origem_id: string
          cliente_destino_id: string
          tipo: string
          participacao?: number | null
          descricao?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          cliente_origem_id?: string
          cliente_destino_id?: string
          tipo?: string
          participacao?: number | null
          descricao?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'vinculos_cliente_cliente_origem_id_fkey'; columns: ['cliente_origem_id']; isOneToOne: false; referencedRelation: 'clientes'; referencedColumns: ['id'] },
          { foreignKeyName: 'vinculos_cliente_cliente_destino_id_fkey'; columns: ['cliente_destino_id']; isOneToOne: false; referencedRelation: 'clientes'; referencedColumns: ['id'] },
        ]
      }
      anotacoes: {
        Row: {
          id: string
          cliente_id: string
          autor_id: string | null
          texto: string
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          cliente_id: string
          autor_id?: string | null
          texto: string
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          cliente_id?: string
          autor_id?: string | null
          texto?: string
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'anotacoes_cliente_id_fkey'; columns: ['cliente_id']; isOneToOne: false; referencedRelation: 'clientes'; referencedColumns: ['id'] },
          { foreignKeyName: 'anotacoes_autor_id_fkey'; columns: ['autor_id']; isOneToOne: false; referencedRelation: 'perfis'; referencedColumns: ['id'] },
        ]
      }
      enderecos_cliente: {
        Row: {
          id: string
          cliente_id: string
          tipo: string
          cep: string | null
          logradouro: string | null
          numero: string | null
          complemento: string | null
          bairro: string | null
          cidade: string | null
          uf: string | null
          principal: boolean
          observacoes: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          cliente_id: string
          tipo?: string
          cep?: string | null
          logradouro?: string | null
          numero?: string | null
          complemento?: string | null
          bairro?: string | null
          cidade?: string | null
          uf?: string | null
          principal?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          cliente_id?: string
          tipo?: string
          cep?: string | null
          logradouro?: string | null
          numero?: string | null
          complemento?: string | null
          bairro?: string | null
          cidade?: string | null
          uf?: string | null
          principal?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'enderecos_cliente_cliente_id_fkey'; columns: ['cliente_id']; isOneToOne: false; referencedRelation: 'clientes'; referencedColumns: ['id'] },
        ]
      }
      tipos_documento: {
        Row: {
          id: string
          nome: string
          tem_validade: boolean
          ordem: number
          ativo: boolean
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          nome: string
          tem_validade?: boolean
          ordem?: number
          ativo?: boolean
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          nome?: string
          tem_validade?: boolean
          ordem?: number
          ativo?: boolean
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [

        ]
      }
      documentos: {
        Row: {
          operacao_id: string | null
          id: string
          cliente_id: string
          apolice_id: string | null
          endosso_id: string | null
          sinistro_id: string | null
          cotacao_id: string | null
          tipo_id: string
          nome: string
          descricao: string | null
          validade: string | null
          versao_atual: number
          enviado_por: string | null
          excluido_em: string | null
          excluido_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          operacao_id?: string | null
          id?: string
          cliente_id: string
          apolice_id?: string | null
          endosso_id?: string | null
          sinistro_id?: string | null
          cotacao_id?: string | null
          tipo_id: string
          nome: string
          descricao?: string | null
          validade?: string | null
          versao_atual?: number
          enviado_por?: string | null
          excluido_em?: string | null
          excluido_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          operacao_id?: string | null
          id?: string
          cliente_id?: string
          apolice_id?: string | null
          endosso_id?: string | null
          sinistro_id?: string | null
          cotacao_id?: string | null
          tipo_id?: string
          nome?: string
          descricao?: string | null
          validade?: string | null
          versao_atual?: number
          enviado_por?: string | null
          excluido_em?: string | null
          excluido_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'documentos_sinistro_fk'
            columns: ['sinistro_id']
            isOneToOne: false
            referencedRelation: 'sinistros'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'documentos_operacao_id_fkey'
            columns: ['operacao_id']
            isOneToOne: false
            referencedRelation: 'operacoes_financeiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'documentos_cotacao_fk'
            columns: ['cotacao_id']
            isOneToOne: false
            referencedRelation: 'cotacoes'
            referencedColumns: ['id']
          },
          { foreignKeyName: 'documentos_cliente_id_fkey'; columns: ['cliente_id']; isOneToOne: false; referencedRelation: 'clientes'; referencedColumns: ['id'] },
          { foreignKeyName: 'documentos_tipo_id_fkey'; columns: ['tipo_id']; isOneToOne: false; referencedRelation: 'tipos_documento'; referencedColumns: ['id'] },
          { foreignKeyName: 'documentos_enviado_por_fkey'; columns: ['enviado_por']; isOneToOne: false; referencedRelation: 'perfis'; referencedColumns: ['id'] },
          { foreignKeyName: 'documentos_excluido_por_fkey'; columns: ['excluido_por']; isOneToOne: false; referencedRelation: 'perfis'; referencedColumns: ['id'] },
        ]
      }
      documento_versoes: {
        Row: {
          id: string
          documento_id: string
          versao: number
          caminho: string
          nome_arquivo: string
          tamanho: number
          mime: string
          hash_sha256: string
          enviado_por: string | null
          criado_em: string
        }
        Insert: {
          id?: string
          documento_id: string
          versao: number
          caminho: string
          nome_arquivo: string
          tamanho: number
          mime: string
          hash_sha256: string
          enviado_por?: string | null
          criado_em?: string
        }
        Update: {
          id?: string
          documento_id?: string
          versao?: number
          caminho?: string
          nome_arquivo?: string
          tamanho?: number
          mime?: string
          hash_sha256?: string
          enviado_por?: string | null
          criado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'documento_versoes_documento_id_fkey'; columns: ['documento_id']; isOneToOne: false; referencedRelation: 'documentos'; referencedColumns: ['id'] },
          { foreignKeyName: 'documento_versoes_enviado_por_fkey'; columns: ['enviado_por']; isOneToOne: false; referencedRelation: 'perfis'; referencedColumns: ['id'] },
        ]
      }
      apolices: {
        Row: {
          id: string
          cliente_id: string
          seguradora_id: string
          ramo_id: string
          produto_id: string | null
          parceiro_id: string | null
          numero_apolice: string | null
          numero_proposta: string | null
          tipo: string
          inicio_vigencia: string
          fim_vigencia: string
          premio_liquido: number
          iof: number
          outros_adicionais: number
          comissao_recebimento: string
          comissao_pagamento: string
          custo_apolice: number
          percentual_iof: number | null
          premio_total: number
          forma_pagamento: string | null
          qtd_parcelas: number
          percentual_comissao: number | null
          percentual_parceiro: number
          comissao_total: number
          emitida_em: string | null
          cancelada_em: string | null
          apolice_anterior_id: string | null
          observacoes: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          cliente_id: string
          seguradora_id: string
          ramo_id: string
          produto_id?: string | null
          parceiro_id?: string | null
          numero_apolice?: string | null
          numero_proposta?: string | null
          tipo?: string
          inicio_vigencia: string
          fim_vigencia: string
          premio_liquido?: number
          iof?: number
          outros_adicionais?: number
          custo_apolice?: number
          comissao_recebimento?: string
          comissao_pagamento?: string
          percentual_iof?: number | null
          premio_total?: never
          forma_pagamento?: string | null
          qtd_parcelas?: number
          percentual_comissao?: number | null
          percentual_parceiro?: number
          comissao_total?: never
          emitida_em?: string | null
          cancelada_em?: string | null
          apolice_anterior_id?: string | null
          observacoes?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          cliente_id?: string
          seguradora_id?: string
          ramo_id?: string
          produto_id?: string | null
          parceiro_id?: string | null
          numero_apolice?: string | null
          numero_proposta?: string | null
          tipo?: string
          inicio_vigencia?: string
          fim_vigencia?: string
          premio_liquido?: number
          iof?: number
          outros_adicionais?: number
          custo_apolice?: number
          comissao_recebimento?: string
          comissao_pagamento?: string
          percentual_iof?: number | null
          premio_total?: never
          forma_pagamento?: string | null
          qtd_parcelas?: number
          percentual_comissao?: number | null
          percentual_parceiro?: number
          comissao_total?: never
          emitida_em?: string | null
          cancelada_em?: string | null
          apolice_anterior_id?: string | null
          observacoes?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'apolices_cliente_id_fkey'; columns: ['cliente_id']; isOneToOne: false; referencedRelation: 'clientes'; referencedColumns: ['id'] },
          { foreignKeyName: 'apolices_seguradora_id_fkey'; columns: ['seguradora_id']; isOneToOne: false; referencedRelation: 'seguradoras'; referencedColumns: ['id'] },
          { foreignKeyName: 'apolices_ramo_id_fkey'; columns: ['ramo_id']; isOneToOne: false; referencedRelation: 'ramos'; referencedColumns: ['id'] },
          { foreignKeyName: 'apolices_produto_id_fkey'; columns: ['produto_id']; isOneToOne: false; referencedRelation: 'produtos'; referencedColumns: ['id'] },
          { foreignKeyName: 'apolices_parceiro_id_fkey'; columns: ['parceiro_id']; isOneToOne: false; referencedRelation: 'parceiros'; referencedColumns: ['id'] },
        ]
      }
      apolice_corretores: {
        Row: {
          id: string
          apolice_id: string
          corretor_id: string
          percentual: number
        }
        Insert: {
          id?: string
          apolice_id: string
          corretor_id: string
          percentual: number
        }
        Update: {
          id?: string
          apolice_id?: string
          corretor_id?: string
          percentual?: number
        }
        Relationships: [
          { foreignKeyName: 'apolice_corretores_apolice_id_fkey'; columns: ['apolice_id']; isOneToOne: false; referencedRelation: 'apolices'; referencedColumns: ['id'] },
          { foreignKeyName: 'apolice_corretores_corretor_id_fkey'; columns: ['corretor_id']; isOneToOne: false; referencedRelation: 'perfis'; referencedColumns: ['id'] },
        ]
      }
      endossos: {
        Row: {
          id: string
          apolice_id: string
          numero_endosso: string | null
          tipo: string
          data_emissao: string | null
          inicio_efeito: string | null
          descricao: string | null
          premio_endosso: number
          iof: number
          percentual_comissao: number | null
          comissao_endosso: number
          status: string
          mudancas: Json
          aplicado_em: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          apolice_id: string
          numero_endosso?: string | null
          tipo: string
          data_emissao?: string | null
          inicio_efeito?: string | null
          descricao?: string | null
          premio_endosso?: number
          iof?: number
          percentual_comissao?: number | null
          comissao_endosso?: never
          status?: string
          mudancas?: Json
          aplicado_em?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          apolice_id?: string
          numero_endosso?: string | null
          tipo?: string
          data_emissao?: string | null
          inicio_efeito?: string | null
          descricao?: string | null
          premio_endosso?: number
          iof?: number
          percentual_comissao?: number | null
          comissao_endosso?: never
          status?: string
          mudancas?: Json
          aplicado_em?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'endossos_apolice_id_fkey'; columns: ['apolice_id']; isOneToOne: false; referencedRelation: 'apolices'; referencedColumns: ['id'] },
        ]
      }
      itens_apolice: {
        Row: {
          id: string
          apolice_id: string
          bem_id: string | null
          descricao: string
          dados: Json
          ativo: boolean
          incluido_endosso_id: string | null
          excluido_endosso_id: string | null
          substitui_item_id: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          apolice_id: string
          bem_id?: string | null
          descricao: string
          dados?: Json
          ativo?: boolean
          incluido_endosso_id?: string | null
          excluido_endosso_id?: string | null
          substitui_item_id?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          apolice_id?: string
          bem_id?: string | null
          descricao?: string
          dados?: Json
          ativo?: boolean
          incluido_endosso_id?: string | null
          excluido_endosso_id?: string | null
          substitui_item_id?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'itens_apolice_apolice_id_fkey'; columns: ['apolice_id']; isOneToOne: false; referencedRelation: 'apolices'; referencedColumns: ['id'] },
          { foreignKeyName: 'itens_apolice_bem_id_fkey'; columns: ['bem_id']; isOneToOne: false; referencedRelation: 'bens'; referencedColumns: ['id'] },
        ]
      }
      coberturas: {
        Row: {
          id: string
          apolice_id: string
          item_id: string | null
          nome: string
          lmi: number | null
          franquia: string | null
          premio: number | null
          ativa: boolean
          incluida_endosso_id: string | null
          excluida_endosso_id: string | null
          substitui_cobertura_id: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          apolice_id: string
          item_id?: string | null
          nome: string
          lmi?: number | null
          franquia?: string | null
          premio?: number | null
          ativa?: boolean
          incluida_endosso_id?: string | null
          excluida_endosso_id?: string | null
          substitui_cobertura_id?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          apolice_id?: string
          item_id?: string | null
          nome?: string
          lmi?: number | null
          franquia?: string | null
          premio?: number | null
          ativa?: boolean
          incluida_endosso_id?: string | null
          excluida_endosso_id?: string | null
          substitui_cobertura_id?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'coberturas_apolice_id_fkey'; columns: ['apolice_id']; isOneToOne: false; referencedRelation: 'apolices'; referencedColumns: ['id'] },
          { foreignKeyName: 'coberturas_item_id_fkey'; columns: ['item_id']; isOneToOne: false; referencedRelation: 'itens_apolice'; referencedColumns: ['id'] },
        ]
      }
      averbacoes: {
        Row: {
          id: string
          apolice_id: string
          competencia: string
          qtd_embarques: number | null
          importancia_segurada: number | null
          premio_liquido: number
          iof: number
          premio_total: number
          vencimento: string | null
          percentual_comissao: number | null
          comissao: number
          status: string
          observacoes: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          apolice_id: string
          competencia: string
          qtd_embarques?: number | null
          importancia_segurada?: number | null
          premio_liquido?: number
          iof?: number
          premio_total?: never
          vencimento?: string | null
          percentual_comissao?: number | null
          comissao?: never
          status?: string
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          apolice_id?: string
          competencia?: string
          qtd_embarques?: number | null
          importancia_segurada?: number | null
          premio_liquido?: number
          iof?: number
          premio_total?: never
          vencimento?: string | null
          percentual_comissao?: number | null
          comissao?: never
          status?: string
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          { foreignKeyName: 'averbacoes_apolice_id_fkey'; columns: ['apolice_id']; isOneToOne: false; referencedRelation: 'apolices'; referencedColumns: ['id'] },
        ]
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
          foto_caminho: string | null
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
          foto_caminho?: string | null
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
          dias_renovacao: number
          grupo: string
          id: string
          nome: string
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          dias_renovacao?: number
          grupo: string
          id?: string
          nome: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          dias_renovacao?: number
          grupo?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      renovacoes: {
        Row: {
          id: string
          apolice_id: string
          data_vencimento: string
          etapa: string
          motivo_perda: string | null
          nova_apolice_id: string | null
          observacoes: string | null
          criada_pela_rotina: boolean
          concluida_em: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          apolice_id: string
          data_vencimento: string
          etapa?: string
          motivo_perda?: string | null
          nova_apolice_id?: string | null
          observacoes?: string | null
        }
        Update: {
          etapa?: string
          motivo_perda?: string | null
          nova_apolice_id?: string | null
          observacoes?: string | null
          data_vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: 'renovacoes_apolice_id_fkey'
            columns: ['apolice_id']
            isOneToOne: true
            referencedRelation: 'apolices'
            referencedColumns: ['id']
          },
        ]
      }
      renovacao_responsaveis: {
        Row: { renovacao_id: string; corretor_id: string; criado_em: string }
        Insert: { renovacao_id: string; corretor_id: string; criado_em?: string }
        Update: { renovacao_id?: string; corretor_id?: string }
        Relationships: [
          {
            foreignKeyName: 'renovacao_responsaveis_renovacao_id_fkey'
            columns: ['renovacao_id']
            isOneToOne: false
            referencedRelation: 'renovacoes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'renovacao_responsaveis_corretor_id_fkey'
            columns: ['corretor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      notificacoes: {
        Row: {
          id: string
          usuario_id: string
          tipo: string
          titulo: string
          mensagem: string | null
          link: string | null
          lida: boolean
          lida_em: string | null
          canais: string[]
          chave: string | null
          grupo: string | null
          enviar_push_apos: string
          push_status: string | null
          push_enviada_em: string | null
          criado_em: string
        }
        Insert: { usuario_id: string; tipo: string; titulo: string; mensagem?: string | null; link?: string | null }
        Update: { lida?: boolean }
        Relationships: []
      }
      preferencias_notificacao: {
        Row: {
          usuario_id: string
          push_ativo: boolean
          tipos_desligados: string[]
          silencio_inicio: string | null
          silencio_fim: string | null
          atualizado_em: string
        }
        Insert: {
          usuario_id: string
          push_ativo?: boolean
          tipos_desligados?: string[]
          silencio_inicio?: string | null
          silencio_fim?: string | null
        }
        Update: {
          push_ativo?: boolean
          tipos_desligados?: string[]
          silencio_inicio?: string | null
          silencio_fim?: string | null
        }
        Relationships: []
      }
      push_inscricoes: {
        Row: {
          id: string
          usuario_id: string
          endpoint: string
          p256dh: string
          auth: string
          aparelho: string | null
          criado_em: string
          ultimo_envio_em: string | null
        }
        Insert: { usuario_id: string; endpoint: string; p256dh: string; auth: string; aparelho?: string | null }
        Update: { aparelho?: string | null }
        Relationships: []
      }
      rotinas_execucoes: {
        Row: {
          id: number
          rotina: string
          iniciado_em: string
          concluido_em: string | null
          status: string
          detalhes: Json
        }
        Insert: {
          rotina: string
          iniciado_em?: string
          concluido_em?: string | null
          status?: string
          detalhes?: Json
        }
        Update: { status?: string; concluido_em?: string | null; detalhes?: Json }
        Relationships: []
      }
      oportunidades: {
        Row: {
          id: string
          cliente_id: string
          corretor_id: string
          corretor2_id: string | null
          corretor3_id: string | null
          ramo_id: string | null
          tipo: string
          etapa: string
          titulo: string | null
          valor_estimado: number | null
          probabilidade: number | null
          data_prevista: string | null
          proximo_contato: string | null
          origem: string | null
          motivo_perda: string | null
          apolice_id: string | null
          apolice_origem_id: string | null
          observacoes: string | null
          concluida_em: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          cliente_id: string
          corretor_id: string
          corretor2_id?: string | null
          corretor3_id?: string | null
          ramo_id?: string | null
          tipo?: string
          etapa?: string
          titulo?: string | null
          valor_estimado?: number | null
          probabilidade?: number | null
          data_prevista?: string | null
          proximo_contato?: string | null
          origem?: string | null
          motivo_perda?: string | null
          apolice_id?: string | null
          apolice_origem_id?: string | null
          observacoes?: string | null
        }
        Update: {
          cliente_id?: string
          corretor_id?: string
          corretor2_id?: string | null
          corretor3_id?: string | null
          ramo_id?: string | null
          tipo?: string
          etapa?: string
          titulo?: string | null
          valor_estimado?: number | null
          probabilidade?: number | null
          data_prevista?: string | null
          proximo_contato?: string | null
          origem?: string | null
          motivo_perda?: string | null
          apolice_id?: string | null
          observacoes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'oportunidades_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'oportunidades_corretor_id_fkey'
            columns: ['corretor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'oportunidades_corretor2_id_fkey'
            columns: ['corretor2_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'oportunidades_corretor3_id_fkey'
            columns: ['corretor3_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'oportunidades_ramo_id_fkey'
            columns: ['ramo_id']
            isOneToOne: false
            referencedRelation: 'ramos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'oportunidades_apolice_id_fkey'
            columns: ['apolice_id']
            isOneToOne: false
            referencedRelation: 'apolices'
            referencedColumns: ['id']
          },
        ]
      }
      oportunidade_etapas: {
        Row: { id: number; oportunidade_id: string; etapa: string; usuario_id: string | null; em: string }
        Insert: { oportunidade_id: string; etapa: string }
        Update: { etapa?: string }
        Relationships: [
          {
            foreignKeyName: 'oportunidade_etapas_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      cotacoes: {
        Row: {
          id: string
          oportunidade_id: string | null
          renovacao_id: string | null
          seguradora_id: string
          produto_id: string | null
          numero_cotacao: string | null
          premio_liquido: number | null
          premio_total: number | null
          forma_pagamento: string | null
          qtd_parcelas: number | null
          franquia: string | null
          coberturas: string | null
          percentual_comissao: number | null
          validade: string | null
          status: string
          observacoes: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          oportunidade_id?: string | null
          renovacao_id?: string | null
          seguradora_id: string
          produto_id?: string | null
          numero_cotacao?: string | null
          premio_liquido?: number | null
          premio_total?: number | null
          forma_pagamento?: string | null
          qtd_parcelas?: number | null
          franquia?: string | null
          coberturas?: string | null
          percentual_comissao?: number | null
          validade?: string | null
          status?: string
          observacoes?: string | null
        }
        Update: {
          seguradora_id?: string
          produto_id?: string | null
          numero_cotacao?: string | null
          premio_liquido?: number | null
          premio_total?: number | null
          forma_pagamento?: string | null
          qtd_parcelas?: number | null
          franquia?: string | null
          coberturas?: string | null
          percentual_comissao?: number | null
          validade?: string | null
          status?: string
          observacoes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'cotacoes_seguradora_id_fkey'
            columns: ['seguradora_id']
            isOneToOne: false
            referencedRelation: 'seguradoras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cotacoes_produto_id_fkey'
            columns: ['produto_id']
            isOneToOne: false
            referencedRelation: 'produtos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cotacoes_oportunidade_id_fkey'
            columns: ['oportunidade_id']
            isOneToOne: false
            referencedRelation: 'oportunidades'
            referencedColumns: ['id']
          },
        ]
      }
      instituicoes_financeiras: {
        Row: {
          id: string
          nome: string
          tipo: string
          cnpj: string | null
          site: string | null
          portal: string | null
          contato_nome: string | null
          contato_telefone: string | null
          contato_email: string | null
          ativa: boolean
          observacoes: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          nome: string
          tipo?: string
          cnpj?: string | null
          site?: string | null
          portal?: string | null
          contato_nome?: string | null
          contato_telefone?: string | null
          contato_email?: string | null
          ativa?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          nome?: string
          tipo?: string
          cnpj?: string | null
          site?: string | null
          portal?: string | null
          contato_nome?: string | null
          contato_telefone?: string | null
          contato_email?: string | null
          ativa?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: []
      }
      produtos_financeiros: {
        Row: {
          id: string
          instituicao_id: string
          nome: string
          modalidade: string
          bem: string | null
          base_comissao: string
          percentual_comissao: number | null
          meses_comissao: number
          recebimento: string
          ativo: boolean
          observacoes: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          instituicao_id: string
          nome: string
          modalidade: string
          bem?: string | null
          base_comissao: string
          percentual_comissao?: number | null
          meses_comissao?: number
          recebimento?: string
          ativo?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          instituicao_id?: string
          nome?: string
          modalidade?: string
          bem?: string | null
          base_comissao?: string
          percentual_comissao?: number | null
          meses_comissao?: number
          recebimento?: string
          ativo?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'produtos_financeiros_instituicao_id_fkey'
            columns: ['instituicao_id']
            isOneToOne: false
            referencedRelation: 'instituicoes_financeiras'
            referencedColumns: ['id']
          },]
      }
      operacoes_financeiras: {
        Row: {
          proxima_assembleia: string | null
          lance_percentual: number | null
          id: string
          cliente_id: string
          produto_id: string
          etapa: string
          valor_carta: number | null
          valor_solicitado: number | null
          valor_liberado: number | null
          prazo_meses: number | null
          valor_parcela: number | null
          taxa: number | null
          grupo: string | null
          cota: string | null
          numero_contrato: string | null
          data_contratacao: string | null
          data_liberacao: string | null
          bem_id: string | null
          garantia: string | null
          base_comissao: string
          percentual_comissao: number | null
          meses_comissao: number
          recebimento: string
          percentual_parceiro: number
          motivo: string | null
          observacoes: string | null
          concluida_em: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          proxima_assembleia?: string | null
          lance_percentual?: number | null
          id?: string
          cliente_id: string
          produto_id: string
          etapa?: string
          valor_carta?: number | null
          valor_solicitado?: number | null
          valor_liberado?: number | null
          prazo_meses?: number | null
          valor_parcela?: number | null
          taxa?: number | null
          grupo?: string | null
          cota?: string | null
          numero_contrato?: string | null
          data_contratacao?: string | null
          data_liberacao?: string | null
          bem_id?: string | null
          garantia?: string | null
          base_comissao?: string
          percentual_comissao?: number | null
          meses_comissao?: number
          recebimento?: string
          percentual_parceiro?: number
          motivo?: string | null
          observacoes?: string | null
          concluida_em?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          proxima_assembleia?: string | null
          lance_percentual?: number | null
          id?: string
          cliente_id?: string
          produto_id?: string
          etapa?: string
          valor_carta?: number | null
          valor_solicitado?: number | null
          valor_liberado?: number | null
          prazo_meses?: number | null
          valor_parcela?: number | null
          taxa?: number | null
          grupo?: string | null
          cota?: string | null
          numero_contrato?: string | null
          data_contratacao?: string | null
          data_liberacao?: string | null
          bem_id?: string | null
          garantia?: string | null
          base_comissao?: string
          percentual_comissao?: number | null
          meses_comissao?: number
          recebimento?: string
          percentual_parceiro?: number
          motivo?: string | null
          observacoes?: string | null
          concluida_em?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'operacoes_financeiras_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'operacoes_financeiras_produto_id_fkey'
            columns: ['produto_id']
            isOneToOne: false
            referencedRelation: 'produtos_financeiros'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'operacoes_financeiras_bem_id_fkey'
            columns: ['bem_id']
            isOneToOne: false
            referencedRelation: 'bens'
            referencedColumns: ['id']
          },]
      }
      operacao_corretores: {
        Row: {
          operacao_id: string
          corretor_id: string
          percentual: number
        }
        Insert: {
          operacao_id: string
          corretor_id: string
          percentual: number
        }
        Update: {
          operacao_id?: string
          corretor_id?: string
          percentual?: number
        }
        Relationships: [
          {
            foreignKeyName: 'operacao_corretores_operacao_id_fkey'
            columns: ['operacao_id']
            isOneToOne: false
            referencedRelation: 'operacoes_financeiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'operacao_corretores_corretor_id_fkey'
            columns: ['corretor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },]
      }
      comissoes_credito: {
        Row: {
          id: string
          operacao_id: string
          numero: number
          competencia: string
          valor_base: number
          percentual: number | null
          valor_bruto: number
          percentual_parceiro: number
          valor_parceiro: number
          valor_corretora: number
          recebimento: string
          status: string
          valor_recebido: number | null
          data_recebimento: string | null
          diferenca: number | null
          ajuste_manual: boolean
          observacoes: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          operacao_id: string
          numero?: number
          competencia: string
          valor_base?: number
          percentual?: number | null
          valor_bruto: number
          percentual_parceiro?: number
          valor_parceiro?: number
          valor_corretora?: number
          recebimento?: string
          status?: string
          valor_recebido?: number | null
          data_recebimento?: string | null
          diferenca?: number | null
          ajuste_manual?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          operacao_id?: string
          numero?: number
          competencia?: string
          valor_base?: number
          percentual?: number | null
          valor_bruto?: number
          percentual_parceiro?: number
          valor_parceiro?: number
          valor_corretora?: number
          recebimento?: string
          status?: string
          valor_recebido?: number | null
          data_recebimento?: string | null
          diferenca?: number | null
          ajuste_manual?: boolean
          observacoes?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'comissoes_credito_operacao_id_fkey'
            columns: ['operacao_id']
            isOneToOne: false
            referencedRelation: 'operacoes_financeiras'
            referencedColumns: ['id']
          },]
      }
      comissao_credito_corretores: {
        Row: {
          comissao_id: string
          corretor_id: string
          percentual: number
          valor: number
        }
        Insert: {
          comissao_id: string
          corretor_id: string
          percentual: number
          valor: number
        }
        Update: {
          comissao_id?: string
          corretor_id?: string
          percentual?: number
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: 'comissao_credito_corretores_comissao_id_fkey'
            columns: ['comissao_id']
            isOneToOne: false
            referencedRelation: 'comissoes_credito'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'comissao_credito_corretores_corretor_id_fkey'
            columns: ['corretor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },]
      }
      compromissos: {
        Row: {
          id: string
          dono_id: string
          titulo: string
          descricao: string | null
          tipo: string
          privado: boolean
          inicio: string
          fim: string
          dia_inteiro: boolean
          local: string | null
          link: string | null
          cliente_id: string | null
          oportunidade_id: string | null
          pauta: string | null
          ata: string | null
          lembrete_minutos: number | null
          lembrete_em: string | null
          lembrete_enviado: boolean
          cancelado: boolean
          id_externo: string | null
          origem: string
          outlook_sincronizado_em: string | null
          outlook_modificado_em: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          dono_id?: string
          titulo: string
          descricao?: string | null
          tipo?: string
          privado?: boolean
          inicio: string
          fim: string
          dia_inteiro?: boolean
          local?: string | null
          link?: string | null
          cliente_id?: string | null
          oportunidade_id?: string | null
          pauta?: string | null
          ata?: string | null
          lembrete_minutos?: number | null
          lembrete_em?: string | null
          lembrete_enviado?: boolean
          cancelado?: boolean
          id_externo?: string | null
          origem?: string
          outlook_sincronizado_em?: string | null
          outlook_modificado_em?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          dono_id?: string
          titulo?: string
          descricao?: string | null
          tipo?: string
          privado?: boolean
          inicio?: string
          fim?: string
          dia_inteiro?: boolean
          local?: string | null
          link?: string | null
          cliente_id?: string | null
          oportunidade_id?: string | null
          pauta?: string | null
          ata?: string | null
          lembrete_minutos?: number | null
          lembrete_em?: string | null
          lembrete_enviado?: boolean
          cancelado?: boolean
          id_externo?: string | null
          origem?: string
          outlook_sincronizado_em?: string | null
          outlook_modificado_em?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'compromissos_dono_id_fkey'
            columns: ['dono_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'compromissos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'compromissos_oportunidade_id_fkey'
            columns: ['oportunidade_id']
            isOneToOne: false
            referencedRelation: 'oportunidades'
            referencedColumns: ['id']
          },]
      }
      compromisso_participantes: {
        Row: {
          compromisso_id: string
          usuario_id: string
        }
        Insert: {
          compromisso_id: string
          usuario_id: string
        }
        Update: {
          compromisso_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'compromisso_participantes_compromisso_id_fkey'
            columns: ['compromisso_id']
            isOneToOne: false
            referencedRelation: 'compromissos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'compromisso_participantes_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },]
      }
      telefones_uteis: {
        Row: {
          id: string
          seguradora_id: string | null
          nome: string | null
          descricao: string
          numero: string
          ordem: number
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          seguradora_id?: string | null
          nome?: string | null
          descricao: string
          numero: string
          ordem?: number
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          seguradora_id?: string | null
          nome?: string | null
          descricao?: string
          numero?: string
          ordem?: number
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'telefones_uteis_seguradora_id_fkey'
            columns: ['seguradora_id']
            isOneToOne: false
            referencedRelation: 'seguradoras'
            referencedColumns: ['id']
          },
        ]
      }
      tarefa_participantes: {
        Row: {
          criado_em: string
          tarefa_id: string
          usuario_id: string
        }
        Insert: {
          criado_em?: string
          tarefa_id: string
          usuario_id: string
        }
        Update: {
          criado_em?: string
          tarefa_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'tarefa_participantes_tarefa_id_fkey'
            columns: ['tarefa_id']
            isOneToOne: false
            referencedRelation: 'tarefas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tarefa_participantes_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      tarefas: {
        Row: {
          id: string
          titulo: string
          descricao: string | null
          responsavel_id: string
          prazo: string | null
          hora: string | null
          prioridade: string
          status: string
          concluida_em: string | null
          concluida_por: string | null
          cliente_id: string | null
          apolice_id: string | null
          oportunidade_id: string | null
          operacao_id: string | null
          compromisso_id: string | null
          recorrencia: string
          recorrencia_ate: string | null
          serie_id: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          titulo: string
          descricao?: string | null
          responsavel_id: string
          prazo?: string | null
          hora?: string | null
          prioridade?: string
          status?: string
          concluida_em?: string | null
          concluida_por?: string | null
          cliente_id?: string | null
          apolice_id?: string | null
          oportunidade_id?: string | null
          operacao_id?: string | null
          compromisso_id?: string | null
          recorrencia?: string
          recorrencia_ate?: string | null
          serie_id?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          titulo?: string
          descricao?: string | null
          responsavel_id?: string
          prazo?: string | null
          hora?: string | null
          prioridade?: string
          status?: string
          concluida_em?: string | null
          concluida_por?: string | null
          cliente_id?: string | null
          apolice_id?: string | null
          oportunidade_id?: string | null
          operacao_id?: string | null
          compromisso_id?: string | null
          recorrencia?: string
          recorrencia_ate?: string | null
          serie_id?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'tarefas_responsavel_id_fkey'
            columns: ['responsavel_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tarefas_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tarefas_concluida_por_fkey'
            columns: ['concluida_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tarefas_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tarefas_apolice_id_fkey'
            columns: ['apolice_id']
            isOneToOne: false
            referencedRelation: 'apolices'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tarefas_oportunidade_id_fkey'
            columns: ['oportunidade_id']
            isOneToOne: false
            referencedRelation: 'oportunidades'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tarefas_operacao_id_fkey'
            columns: ['operacao_id']
            isOneToOne: false
            referencedRelation: 'operacoes_financeiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tarefas_compromisso_id_fkey'
            columns: ['compromisso_id']
            isOneToOne: false
            referencedRelation: 'compromissos'
            referencedColumns: ['id']
          },]
      }
      tipos_sinistro: {
        Row: {
          id: string
          nome: string
          ramos: string[]
          ordem: number
          ativo: boolean
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          nome: string
          ramos?: string[]
          ordem?: number
          ativo?: boolean
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          nome?: string
          ramos?: string[]
          ordem?: number
          ativo?: boolean
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: []
      }
      checklist_sinistro_modelo: {
        Row: {
          id: string
          tipo_sinistro_id: string
          documento: string
          obrigatorio: boolean
          ordem: number
          ativo: boolean
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          tipo_sinistro_id: string
          documento: string
          obrigatorio?: boolean
          ordem?: number
          ativo?: boolean
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          tipo_sinistro_id?: string
          documento?: string
          obrigatorio?: boolean
          ordem?: number
          ativo?: boolean
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'checklist_sinistro_modelo_tipo_sinistro_id_fkey'
            columns: ['tipo_sinistro_id']
            isOneToOne: false
            referencedRelation: 'tipos_sinistro'
            referencedColumns: ['id']
          },]
      }
      sinistros: {
        Row: {
          id: string
          apolice_id: string
          cliente_id: string
          item_id: string | null
          tipo_sinistro_id: string | null
          responsavel_id: string
          numero_sinistro: string | null
          etapa: string
          data_ocorrencia: string
          hora_ocorrencia: string | null
          local_ocorrencia: string | null
          descricao: string | null
          terceiros: string | null
          data_aviso_seguradora: string | null
          regulador: string | null
          oficina: string | null
          valor_prejuizo: number | null
          valor_franquia: number | null
          valor_indenizado: number | null
          data_pagamento: string | null
          motivo_negativa: string | null
          concluido_em: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          apolice_id: string
          cliente_id?: string
          item_id?: string | null
          tipo_sinistro_id?: string | null
          responsavel_id: string
          numero_sinistro?: string | null
          etapa?: string
          data_ocorrencia: string
          hora_ocorrencia?: string | null
          local_ocorrencia?: string | null
          descricao?: string | null
          terceiros?: string | null
          data_aviso_seguradora?: string | null
          regulador?: string | null
          oficina?: string | null
          valor_prejuizo?: number | null
          valor_franquia?: number | null
          valor_indenizado?: number | null
          data_pagamento?: string | null
          motivo_negativa?: string | null
          concluido_em?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          apolice_id?: string
          cliente_id?: string
          item_id?: string | null
          tipo_sinistro_id?: string | null
          responsavel_id?: string
          numero_sinistro?: string | null
          etapa?: string
          data_ocorrencia?: string
          hora_ocorrencia?: string | null
          local_ocorrencia?: string | null
          descricao?: string | null
          terceiros?: string | null
          data_aviso_seguradora?: string | null
          regulador?: string | null
          oficina?: string | null
          valor_prejuizo?: number | null
          valor_franquia?: number | null
          valor_indenizado?: number | null
          data_pagamento?: string | null
          motivo_negativa?: string | null
          concluido_em?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sinistros_apolice_id_fkey'
            columns: ['apolice_id']
            isOneToOne: false
            referencedRelation: 'apolices'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sinistros_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sinistros_item_id_fkey'
            columns: ['item_id']
            isOneToOne: false
            referencedRelation: 'itens_apolice'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sinistros_tipo_sinistro_id_fkey'
            columns: ['tipo_sinistro_id']
            isOneToOne: false
            referencedRelation: 'tipos_sinistro'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sinistros_responsavel_id_fkey'
            columns: ['responsavel_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },]
      }
      sinistro_checklist: {
        Row: {
          id: string
          sinistro_id: string
          documento: string
          obrigatorio: boolean
          status: string
          documento_id: string | null
          ordem: number
          atualizado_por: string | null
          atualizado_em: string
          criado_em: string
        }
        Insert: {
          id?: string
          sinistro_id: string
          documento: string
          obrigatorio?: boolean
          status?: string
          documento_id?: string | null
          ordem?: number
          atualizado_por?: string | null
          atualizado_em?: string
          criado_em?: string
        }
        Update: {
          id?: string
          sinistro_id?: string
          documento?: string
          obrigatorio?: boolean
          status?: string
          documento_id?: string | null
          ordem?: number
          atualizado_por?: string | null
          atualizado_em?: string
          criado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sinistro_checklist_sinistro_id_fkey'
            columns: ['sinistro_id']
            isOneToOne: false
            referencedRelation: 'sinistros'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sinistro_checklist_documento_id_fkey'
            columns: ['documento_id']
            isOneToOne: false
            referencedRelation: 'documentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sinistro_checklist_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },]
      }
      emails_processados: {
        Row: {
          id: string
          usuario_id: string
          id_externo: string
          recebido_em: string
          remetente: string
          assunto: string | null
          link_outlook: string | null
          categoria: string
          seguradora_id: string | null
          cliente_id: string | null
          apolice_id: string | null
          sinistro_id: string | null
          situacao: string
          resumo: string
          reconhecido: Json
          acoes: Json
          relatado: boolean
          criado_em: string
        }
        Insert: {
          id?: string
          usuario_id: string
          id_externo: string
          recebido_em: string
          remetente: string
          assunto?: string | null
          link_outlook?: string | null
          categoria: string
          seguradora_id?: string | null
          cliente_id?: string | null
          apolice_id?: string | null
          sinistro_id?: string | null
          situacao: string
          resumo: string
          reconhecido?: Json
          acoes?: Json
          relatado?: boolean
          criado_em?: string
        }
        Update: {
          situacao?: string
          relatado?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'emails_processados_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'emails_processados_apolice_id_fkey'
            columns: ['apolice_id']
            isOneToOne: false
            referencedRelation: 'apolices'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'emails_processados_seguradora_id_fkey'
            columns: ['seguradora_id']
            isOneToOne: false
            referencedRelation: 'seguradoras'
            referencedColumns: ['id']
          },
        ]
      }
      modelos_leitura_email: {
        Row: {
          id: string
          seguradora_id: string | null
          categoria: string
          assunto_contem: string | null
          regex_apolice: string | null
          regex_sinistro: string | null
          regex_endosso: string | null
          ativo: boolean
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          seguradora_id?: string | null
          categoria: string
          assunto_contem?: string | null
          regex_apolice?: string | null
          regex_sinistro?: string | null
          regex_endosso?: string | null
          ativo?: boolean
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          seguradora_id?: string | null
          categoria?: string
          assunto_contem?: string | null
          regex_apolice?: string | null
          regex_sinistro?: string | null
          regex_endosso?: string | null
          ativo?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'modelos_leitura_email_seguradora_id_fkey'
            columns: ['seguradora_id']
            isOneToOne: false
            referencedRelation: 'seguradoras'
            referencedColumns: ['id']
          },
        ]
      }
      integracoes_outlook: {
        Row: {
          usuario_id: string
          email: string
          token_secret_id: string | null
          delta_link: string | null
          janela_inicio: string | null
          janela_fim: string | null
          conectado_em: string
          ultima_sincronizacao: string | null
          ultimo_erro: string | null
          ativo: boolean
          emails_ativo: boolean
          emails_desde: string | null
          emails_delta_link: string | null
          enviados_delta_link: string | null
          faturas_entrada_delta_link: string | null
          faturas_varredura_cursor: string | null
          faturas_varredura_em: string | null
          emails_ultima_leitura: string | null
        }
        Insert: {
          usuario_id: string
          email: string
          token_secret_id?: string | null
          delta_link?: string | null
          janela_inicio?: string | null
          janela_fim?: string | null
          conectado_em?: string
          ultima_sincronizacao?: string | null
          ultimo_erro?: string | null
          ativo?: boolean
          emails_ativo?: boolean
          emails_desde?: string | null
          emails_delta_link?: string | null
          enviados_delta_link?: string | null
          faturas_entrada_delta_link?: string | null
          faturas_varredura_cursor?: string | null
          faturas_varredura_em?: string | null
          emails_ultima_leitura?: string | null
        }
        Update: {
          usuario_id?: string
          email?: string
          token_secret_id?: string | null
          delta_link?: string | null
          janela_inicio?: string | null
          janela_fim?: string | null
          conectado_em?: string
          ultima_sincronizacao?: string | null
          ultimo_erro?: string | null
          ativo?: boolean
          emails_ativo?: boolean
          emails_desde?: string | null
          emails_delta_link?: string | null
          enviados_delta_link?: string | null
          faturas_entrada_delta_link?: string | null
          faturas_varredura_cursor?: string | null
          faturas_varredura_em?: string | null
          emails_ultima_leitura?: string | null
        }
        Relationships: []
      }
      outlook_exclusoes: {
        Row: { id: number; usuario_id: string; id_externo: string; criado_em: string }
        Insert: { id?: number; usuario_id: string; id_externo: string; criado_em?: string }
        Update: { id?: number; usuario_id?: string; id_externo?: string; criado_em?: string }
        Relationships: []
      }
      jornada_etapas: {
        Row: {
          id: string
          cliente_id: string
          etapa: string
          quando: string
          email_assunto: string | null
          email_link: string | null
          origem: string
          criado_por: string | null
          criado_em: string
        }
        Insert: {
          id?: string
          cliente_id: string
          etapa: string
          quando?: string
          email_assunto?: string | null
          email_link?: string | null
          origem?: string
          criado_por?: string | null
          criado_em?: string
        }
        Update: {
          id?: string
          cliente_id?: string
          etapa?: string
          quando?: string
          email_assunto?: string | null
          email_link?: string | null
          origem?: string
          criado_por?: string | null
          criado_em?: string
        }
        Relationships: []
      }
      jarvis_atalhos: {
        Row: {
          id: string
          frase: string
          frase_normalizada: string
          comando: string
          usuario_id: string | null
          usos: number
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          frase: string
          frase_normalizada: string
          comando: string
          usuario_id?: string | null
          usos?: number
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          frase?: string
          frase_normalizada?: string
          comando?: string
          usuario_id?: string | null
          usos?: number
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'jarvis_atalhos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      jarvis_nao_entendidas: {
        Row: {
          id: string
          usuario_id: string
          frase: string
          frase_normalizada: string
          vezes: number
          ultima_vez: string
        }
        Insert: {
          id?: string
          usuario_id?: string
          frase: string
          frase_normalizada: string
          vezes?: number
          ultima_vez?: string
        }
        Update: {
          id?: string
          usuario_id?: string
          frase?: string
          frase_normalizada?: string
          vezes?: number
          ultima_vez?: string
        }
        Relationships: []
      }
      metas: {
        Row: {
          id: string
          usuario_id: string | null
          titulo: string | null
          indicador: string
          inicio: string
          fim: string
          valor_alvo: number
          observacoes: string | null
          ativa: boolean
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          usuario_id?: string | null
          titulo?: string | null
          indicador: string
          inicio: string
          fim: string
          valor_alvo: number
          observacoes?: string | null
          ativa?: boolean
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          usuario_id?: string | null
          titulo?: string | null
          indicador?: string
          inicio?: string
          fim?: string
          valor_alvo?: number
          observacoes?: string | null
          ativa?: boolean
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'metas_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'metas_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      meta_lancamentos: {
        Row: {
          id: string
          meta_id: string
          data: string
          valor: number
          descricao: string | null
          usuario_id: string | null
          criado_em: string
        }
        Insert: {
          id?: string
          meta_id: string
          data?: string
          valor: number
          descricao?: string | null
          usuario_id?: string | null
          criado_em?: string
        }
        Update: {
          id?: string
          meta_id?: string
          data?: string
          valor?: number
          descricao?: string | null
          usuario_id?: string | null
          criado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'meta_lancamentos_meta_id_fkey'
            columns: ['meta_id']
            isOneToOne: false
            referencedRelation: 'metas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'meta_lancamentos_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      sinistro_andamentos: {
        Row: {
          id: string
          sinistro_id: string
          texto: string
          etapa: string | null
          usuario_id: string | null
          criado_em: string
        }
        Insert: {
          id?: string
          sinistro_id: string
          texto: string
          etapa?: string | null
          usuario_id?: string | null
          criado_em?: string
        }
        Update: {
          id?: string
          sinistro_id?: string
          texto?: string
          etapa?: string | null
          usuario_id?: string | null
          criado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sinistro_andamentos_sinistro_id_fkey'
            columns: ['sinistro_id']
            isOneToOne: false
            referencedRelation: 'sinistros'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sinistro_andamentos_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },]
      }
      regras_venda_cruzada: {
        Row: {
          id: string
          nome: string
          tem_ramos: string[]
          nao_tem_ramos: string[]
          tipo_cliente: string | null
          ramo_sugerido_id: string
          ativo: boolean
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          nome: string
          tem_ramos?: string[]
          nao_tem_ramos?: string[]
          tipo_cliente?: string | null
          ramo_sugerido_id: string
          ativo?: boolean
        }
        Update: {
          nome?: string
          tem_ramos?: string[]
          nao_tem_ramos?: string[]
          tipo_cliente?: string | null
          ramo_sugerido_id?: string
          ativo?: boolean
        }
        Relationships: []
      }
      parcelas: {
        Row: {
          id: string
          apolice_id: string
          endosso_id: string | null
          averbacao_id: string | null
          numero: number
          vencimento: string
          valor: number
          status: string
          data_pagamento: string | null
          editada: boolean
          observacoes: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          apolice_id: string
          endosso_id?: string | null
          numero: number
          vencimento: string
          valor: number
          status?: string
          data_pagamento?: string | null
          observacoes?: string | null
        }
        Update: {
          vencimento?: string
          valor?: number
          status?: string
          data_pagamento?: string | null
          observacoes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'parcelas_apolice_id_fkey'
            columns: ['apolice_id']
            isOneToOne: false
            referencedRelation: 'apolices'
            referencedColumns: ['id']
          },
        ]
      }
      comissoes: {
        Row: {
          id: string
          apolice_id: string
          endosso_id: string | null
          averbacao_id: string | null
          parcela_id: string | null
          origem: string
          tipo: string
          numero: number
          competencia: string
          valor_base: number
          percentual: number | null
          valor_bruto: number
          percentual_parceiro: number
          valor_parceiro: number
          valor_corretora: number
          recebimento: string
          status: string
          valor_recebido: number | null
          data_recebimento: string | null
          diferenca: number | null
          ajuste_manual: boolean
          metodo_estorno: string | null
          observacoes: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          apolice_id: string
          origem: string
          competencia: string
          valor_bruto: number
          tipo?: string
          numero?: number
        }
        Update: {
          valor_bruto?: number
          percentual_parceiro?: number
          valor_recebido?: number | null
          data_recebimento?: string | null
          observacoes?: string | null
          competencia?: string
        }
        Relationships: [
          {
            foreignKeyName: 'comissoes_apolice_id_fkey'
            columns: ['apolice_id']
            isOneToOne: false
            referencedRelation: 'apolices'
            referencedColumns: ['id']
          },
        ]
      }
      comissao_corretores: {
        Row: { comissao_id: string; corretor_id: string; percentual: number; valor: number }
        Insert: { comissao_id: string; corretor_id: string; percentual: number; valor: number }
        Update: { valor?: number }
        Relationships: [
          {
            foreignKeyName: 'comissao_corretores_comissao_id_fkey'
            columns: ['comissao_id']
            isOneToOne: false
            referencedRelation: 'comissoes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'comissao_corretores_corretor_id_fkey'
            columns: ['corretor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      modelos_importacao: {
        Row: {
          id: string
          nome: string
          origem: string
          seguradora_id: string | null
          mapeamento: Json
          linha_cabecalho: number
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          nome: string
          origem: string
          seguradora_id?: string | null
          mapeamento: Json
          linha_cabecalho?: number
        }
        Update: {
          nome?: string
          origem?: string
          seguradora_id?: string | null
          mapeamento?: Json
          linha_cabecalho?: number
        }
        Relationships: []
      }
      importacoes: {
        Row: {
          id: string
          usuario_id: string | null
          arquivo: string
          situacao: string
          opcoes: Json
          totais: Json
          relatorio: Json
          erro: string | null
          criado_em: string
          concluida_em: string | null
          desfeita_em: string | null
          desfeita_por: string | null
        }
        Insert: {
          id?: string
          usuario_id?: string | null
          arquivo: string
          situacao?: string
          opcoes?: Json
          totais?: Json
          relatorio?: Json
          erro?: string | null
          criado_em?: string
          concluida_em?: string | null
          desfeita_em?: string | null
          desfeita_por?: string | null
        }
        Update: {
          id?: string
          usuario_id?: string | null
          arquivo?: string
          situacao?: string
          opcoes?: Json
          totais?: Json
          relatorio?: Json
          erro?: string | null
          criado_em?: string
          concluida_em?: string | null
          desfeita_em?: string | null
          desfeita_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'importacoes_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      importacao_registros: {
        Row: { importacao_id: string; tabela: string; registro_id: string }
        Insert: { importacao_id: string; tabela: string; registro_id: string }
        Update: { importacao_id?: string; tabela?: string; registro_id?: string }
        Relationships: []
      }
      importacao_de_para: {
        Row: {
          id: string
          tipo: string
          origem: string
          acao: string
          destino_id: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          tipo: string
          origem: string
          acao: string
          destino_id?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          tipo?: string
          origem?: string
          acao?: string
          destino_id?: string | null
          criado_por?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: []
      }
      importacoes_comissao: {
        Row: {
          id: string
          modelo_id: string | null
          arquivo_nome: string
          total_linhas: number
          casadas: number
          divergentes: number
          pendentes: number
          valor_total: number
          desfeita_em: string | null
          criado_por: string | null
          criado_em: string
        }
        Insert: { arquivo_nome: string; modelo_id?: string | null }
        Update: { desfeita_em?: string | null }
        Relationships: [
          {
            foreignKeyName: 'importacoes_comissao_modelo_id_fkey'
            columns: ['modelo_id']
            isOneToOne: false
            referencedRelation: 'modelos_importacao'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'importacoes_comissao_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      importacao_linhas: {
        Row: {
          id: string
          importacao_id: string
          linha: number
          numero_apolice: string | null
          numero_endosso: string | null
          parcela: number | null
          valor: number
          data_pagamento: string | null
          cliente: string | null
          status: string
          comissao_id: string | null
          observacao: string | null
        }
        Insert: { importacao_id: string; linha: number; valor: number }
        Update: { status?: string }
        Relationships: [
          {
            foreignKeyName: 'importacao_linhas_comissao_id_fkey'
            columns: ['comissao_id']
            isOneToOne: false
            referencedRelation: 'comissoes'
            referencedColumns: ['id']
          },
        ]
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
          dominios_email: string[]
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
          dominios_email?: string[]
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
          dominios_email?: string[]
          razao_social?: string | null
          site?: string | null
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      email_contexto: { Args: never; Returns: Json }
      email_achar: {
        Args: { p_apolices: string[]; p_sinistros: string[]; p_documentos: string[]; p_placas: string[]; p_seguradora: string }
        Returns: Json
      }
      email_documento_por_hash: { Args: { p_hash: string }; Returns: string | null }
      email_registrar_documento: {
        Args: {
          p_usuario: string
          p_documento: string
          p_cliente: string
          p_apolice: string
          p_endosso: string
          p_sinistro: string
          p_tipo: string
          p_nome: string
          p_caminho: string
          p_nome_arquivo: string
          p_tamanho: number
          p_hash: string
        }
        Returns: string
      }
      email_emitir_apolice: { Args: { p_usuario: string; p_apolice: string; p_numero: string; p_data: string }; Returns: Json }
      email_registrar_endosso: {
        Args: { p_usuario: string; p_apolice: string; p_numero: string; p_tipo: string; p_data: string; p_descricao: string }
        Returns: string | null
      }
      email_sinistro: {
        Args: { p_usuario: string; p_apolice: string; p_sinistro: string; p_numero: string; p_data: string; p_texto: string }
        Returns: Json
      }
      email_registrar: { Args: { p_usuario: string; p: Json }; Returns: string | null }
      email_ja_processado: { Args: { p_usuario: string; p_ids: string[] }; Returns: string[] }
      email_desfazer: { Args: { p_id: string }; Returns: string }
      importar_itens: { Args: { p_importacao: string; p_itens: Json; p_opcoes?: Json }; Returns: Json }
      desfazer_importacao_planilha: { Args: { p_id: string }; Returns: Json }
      vinculos_usuario: { Args: { p_id: string }; Returns: Json }
      excluir_usuario: { Args: { p_id: string; p_destino?: string }; Returns: Json }
      rotina_relatorio_emails: { Args: never; Returns: Json }
      jarvis_usar_atalho: { Args: { p_id: string }; Returns: undefined }
      jarvis_registrar_nao_entendida: { Args: { p_frase: string; p_normalizada: string }; Returns: undefined }
      outlook_salvar_conexao: {
        Args: { p_usuario: string; p_email: string; p_token: string }
        Returns: undefined
      }
      outlook_trocar_token: { Args: { p_usuario: string; p_token: string }; Returns: undefined }
      outlook_token: { Args: { p_usuario: string }; Returns: string | null }
      conferir_segredo_rotina: { Args: { p_segredo: string }; Returns: boolean }
      outlook_pendentes: {
        Args: { p_usuario: string }
        Returns: Database['public']['Tables']['compromissos']['Row'][]
      }
      outlook_marcar: {
        Args: { p_id: string; p_externo: string | null; p_modificado: string | null }
        Returns: undefined
      }
      outlook_aplicar_evento: { Args: { p_usuario: string; p: Json }; Returns: string }
      rotina_outlook: { Args: never; Returns: boolean }
      metas_com_progresso: {
        Args: { p_situacao?: string; p_usuario?: string }
        Returns: {
          id: string
          usuario_id: string | null
          usuario: string
          titulo: string | null
          indicador: string
          inicio: string
          fim: string
          valor_alvo: number
          realizado: number
          percentual: number
          esperado_hoje: number
          observacoes: string | null
          ativa: boolean
          criado_por: string | null
          criado_por_nome: string | null
          criado_em: string
        }[]
      }
      valor_indicador: {
        Args: { p_indicador: string; p_usuario?: string; p_inicio: string; p_fim: string }
        Returns: number
      }
      rotina_metas: { Args: never; Returns: Json }
      painel_inicio: { Args: never; Returns: Json }
      painel_areas: { Args: never; Returns: Json }
      relatorio: {
        Args: { p_base: string; p_inicio: string; p_fim: string; p_agrupar?: string; p_corretor?: string }
        Returns: {
          chave: string
          rotulo: string
          quantidade: number
          valor_a: number
          valor_b: number
        }[]
      }
      buscar_funil: {
        Args: {
          p_corretor?: string
          p_ramo?: string
          p_tipo?: string
          p_incluir_renovacoes?: boolean
          p_concluidas_desde?: string
          p_cliente?: string
        }
        Returns: {
          id: string
          origem: string
          tipo: string
          etapa: string
          cliente_id: string
          cliente_nome: string
          cliente_status: string
          corretores: { id: string; nome: string }[]
          ramo: string | null
          ramo_id: string | null
          titulo: string | null
          valor: number | null
          probabilidade: number | null
          data_prevista: string | null
          proximo_contato: string | null
          motivo_perda: string | null
          cotacoes: number
          apolice_id: string | null
          criado_em: string
          concluida_em: string | null
        }[]
      }
      oportunidades_carteira: {
        Args: { p_corretor?: string }
        Returns: {
          regra_id: string
          regra: string
          cliente_id: string
          cliente_nome: string
          cliente_tipo: string
          ramo_sugerido_id: string
          ramo_sugerido: string
          corretor_id: string | null
          corretor: string | null
          ramos_atuais: string | null
        }[]
      }
      indicadores_comercial: {
        Args: { p_inicio: string; p_fim: string; p_corretor?: string }
        Returns: {
          total: number
          abertas: number
          ganhas: number
          perdidas: number
          valor_aberto: number
          valor_ponderado: number
          valor_ganho: number
          conversao: number | null
          dias_fechamento: number | null
          por_etapa: { etapa: string; qtd: number }[]
          por_corretor: { nome: string; total: number; ganhas: number; perdidas: number; conversao: number | null }[]
          por_ramo: { nome: string; total: number; ganhas: number; perdidas: number; conversao: number | null }[]
          motivos: { motivo: string; qtd: number }[]
          cotacoes_vencendo: number
        }
      }
      ganhar_oportunidade: { Args: { p_oportunidade: string; p_apolice?: string }; Returns: undefined }
      rotina_comercial: { Args: { p_hoje?: string }; Returns: Json }
      buscar_parcelas: {
        Args: {
          p_status?: string
          p_mes?: string
          p_cliente?: string
          p_apolice?: string
          p_termo?: string
          p_limite?: number
        }
        Returns: {
          id: string
          apolice_id: string
          cliente_id: string
          cliente_nome: string
          numero_apolice: string | null
          seguradora: string
          ramo: string
          origem: string
          origem_descricao: string
          numero: number
          qtd: number
          vencimento: string
          valor: number
          status: string
          data_pagamento: string | null
          editada: boolean
        }[]
      }
      buscar_comissoes: {
        Args: {
          p_mes?: string
          p_status?: string
          p_recebimento?: string
          p_seguradora?: string
          p_corretor?: string
          p_cliente?: string
          p_apolice?: string
          p_termo?: string
          p_limite?: number
        }
        Returns: {
          id: string
          apolice_id: string
          cliente_id: string
          cliente_nome: string
          numero_apolice: string | null
          seguradora: string
          ramo: string
          origem: string
          origem_descricao: string
          tipo: string
          numero: number
          competencia: string
          valor_base: number
          percentual: number | null
          valor_bruto: number
          percentual_parceiro: number
          valor_parceiro: number
          valor_corretora: number
          recebimento: string
          status: string
          valor_recebido: number | null
          data_recebimento: string | null
          diferenca: number | null
          ajuste_manual: boolean
          metodo_estorno: string | null
          observacoes: string | null
          corretores: { id: string; nome: string; percentual: number; valor: number }[]
        }[]
      }
      buscar_operacoes: {
        Args: {
          p_etapa?: string
          p_modalidade?: string
          p_instituicao?: string
          p_corretor?: string
          p_cliente?: string
          p_termo?: string
          p_limite?: number
        }
        Returns: {
          id: string
          cliente_id: string
          cliente_nome: string
          produto: string
          modalidade: string
          instituicao: string
          etapa: string
          valor_carta: number | null
          valor_liberado: number | null
          valor_solicitado: number | null
          base_comissao: string
          percentual_comissao: number | null
          comissao_total: number
          comissao_recebida: number
          numero_contrato: string | null
          grupo: string | null
          cota: string | null
          data_contratacao: string | null
          criado_em: string
          corretores: { id: string; nome: string; percentual: number }[]
        }[]
      }
      indicadores_credito: {
        Args: { p_mes: string }
        Returns: {
          em_andamento: number
          valor_andamento: number
          fechadas_mes: number
          volume_mes: number
          comissao_prevista: number
          comissao_recebida: number
          comissao_atrasada: number
        }
      }
      salvar_operacao: { Args: { p_id: string | null; p_dados: Json; p_corretores: Json }; Returns: string }
      agenda_ocupado: {
        Args: { p_inicio: string; p_fim: string }
        Returns: { chave: string; dono_id: string; dono: string; inicio: string; fim: string; dia_inteiro: boolean }[]
      }
      rotina_tarefas: { Args: { p_hoje?: string }; Returns: Json }
      rotina_lembretes_agenda: { Args: Record<string, never>; Returns: Json }
      buscar_sinistros: {
        Args: {
          p_etapa?: string
          p_responsavel?: string
          p_seguradora?: string
          p_cliente?: string
          p_apolice?: string
          p_termo?: string
        }
        Returns: {
          id: string
          cliente_id: string
          cliente_nome: string
          apolice_id: string
          numero_apolice: string | null
          seguradora: string
          ramo: string
          tipo: string | null
          etapa: string
          numero_sinistro: string | null
          data_ocorrencia: string
          responsavel_id: string
          responsavel: string
          docs_pendentes: number
          docs_total: number
          dias_parado: number
          valor_prejuizo: number | null
          valor_indenizado: number | null
          item: string | null
          criado_em: string
          concluido_em: string | null
        }[]
      }
      indicadores_sinistros: {
        Args: { p_ano: number }
        Returns: {
          abertos: number
          parados: number
          docs_pendentes: number
          abertos_ano: number
          indenizados_ano: number
          valor_indenizado_ano: number
          negados_ano: number
          dias_medio: number | null
        }
      }
      rotina_sinistros: { Args: { p_hoje?: string }; Returns: Json }
      extrato_corretor: {
        Args: { p_mes?: string; p_corretor?: string }
        Returns: {
          comissao_id: string
          corretor_id: string
          corretor: string
          competencia: string
          cliente_nome: string
          apolice_id: string | null
          numero_apolice: string | null
          seguradora: string
          ramo: string
          tipo: string
          origem: string
          valor_bruto: number
          percentual: number
          valor: number
          status: string
          data_recebimento: string | null
          operacao_id: string | null
        }[]
      }
      indicadores_financeiro: {
        Args: { p_mes: string }
        Returns: {
          parcelas_atrasadas: number
          valor_atrasado: number
          parcelas_sem_informacao?: number
          parcelas_mes: number
          valor_parcelas_mes: number
          comissao_prevista: number
          comissao_a_receber: number
          comissao_recebida: number
          divergentes: number
          linhas_pendentes: number
          atrasadas_anteriores: number
        }
      }
      faturas_divergentes: {
        Args: { p_conferidas?: boolean }
        Returns: {
          id: string
          apolice_id: string
          cliente_id: string
          cliente_nome: string
          numero_apolice: string | null
          seguradora: string
          ramo: string
          competencia: string
          valor: number
          referencia: number | null
          divergencia: string
          variacao: number | null
          historico: Json
          email_link: string | null
          conferida_em: string | null
          conferida_por: string | null
          observacao: string | null
        }[]
      }
      fatura_conferir_divergencia: {
        Args: { p_fatura: string; p_conferida: boolean; p_observacao?: string }
        Returns: undefined
      }
      inadimplentes: {
        Args: Record<PropertyKey, never>
        Returns: {
          cliente_id: string
          cliente_nome: string
          documento: string | null
          telefone: string | null
          whatsapp: string | null
          email: string | null
          corretor_nome: string | null
          parcelas: number
          valor: number
          desde: string
          dias_atraso: number
          apolices: string[]
          ultimo_pagamento: string | null
        }[]
      }
      regerar_parcelas: { Args: { p_apolice_id: string; p_primeiro_vencimento?: string }; Returns: number }
      calcular_estorno: {
        Args: { p_apolice_id: string; p_metodo: string; p_data: string; p_valor?: number }
        Returns: {
          metodo: string
          comissao_total: number
          estorno_bruto: number
          estorno_corretora: number
          comissoes_canceladas: number
          dias_restantes: number
          dias_vigencia: number
          parcelas_nao_pagas: number
          parcelas_total: number
        }
      }
      registrar_estorno: {
        Args: {
          p_apolice_id: string
          p_metodo: string
          p_data: string
          p_valor?: number
          p_cancelar_parcelas?: boolean
          p_observacoes?: string
        }
        Returns: Json
      }
      importar_comissoes: {
        Args: { p_modelo_id: string; p_arquivo: string; p_linhas: Json }
        Returns: string
      }
      resolver_linha: { Args: { p_linha: string; p_acao: string; p_comissao?: string }; Returns: string }
      desfazer_importacao: { Args: { p_importacao_id: string }; Returns: number }
      rotina_financeiro: { Args: { p_hoje?: string }; Returns: Json }
      buscar_renovacoes: {
        Args: {
          p_mes?: string
          p_corretor?: string
          p_seguradora?: string
          p_ramo?: string
          p_etapa?: string
          p_termo?: string
        }
        Returns: {
          id: string
          apolice_id: string
          cliente_id: string
          cliente_nome: string
          numero_apolice: string | null
          seguradora: string
          ramo: string
          data_vencimento: string
          dias: number
          etapa: string
          motivo_perda: string | null
          nova_apolice_id: string | null
          premio_total: number
          comissao_total: number
          responsaveis: { id: string; nome: string }[]
        }[]
      }
      indicadores_renovacoes: {
        Args: { p_mes?: string; p_corretor?: string; p_seguradora?: string; p_ramo?: string }
        Returns: {
          total: number
          abertas: number
          renovadas: number
          perdidas: number
          nao_renovar: number
          taxa: number | null
          premio_aberto: number
          motivos: { motivo: string; qtd: number }[]
        }
      }
      criar_renovacao: { Args: { p_apolice_id: string }; Returns: string }
      rotina_renovacoes: { Args: { p_hoje?: string }; Returns: Json }
      marcar_notificacoes_lidas: { Args: { p_ids?: string[] }; Returns: number }
      registrar_push: {
        Args: { p_endpoint: string; p_p256dh: string; p_auth: string; p_aparelho: string }
        Returns: undefined
      }
      chave_publica_push: { Args: never; Returns: string | null }
      disparar_envio_push: { Args: never; Returns: boolean }
      notificacao_teste: { Args: never; Returns: boolean }
      buscar_clientes: {
        Args: {
          p_termo?: string
          p_status?: string
          p_responsavel?: string
          p_origem?: string
          p_limite?: number
          p_deslocamento?: number
          p_corretor?: string
        }
        Returns: {
          id: string
          tipo: string
          nome: string
          nome_fantasia: string | null
          documento: string | null
          telefone: string | null
          whatsapp: string | null
          email: string | null
          cidade: string | null
          uf: string | null
          status: string
          origem: string | null
          corretor_responsavel_id: string | null
          responsavel: string | null
          corretores: string | null
          total: number
        }[]
      }
      andamento_registrar_enviado: {
        Args: { p_usuario: string; p: Json }
        Returns: string | null
      }
      email_cadastrar_apolice: {
        Args: { p_usuario: string; p: Json }
        Returns: string | null
      }
      consorcios_contemplacao: {
        Args: { p_limite?: number }
        Returns: {
          id: string
          cliente_id: string
          cliente_nome: string
          produto: string
          instituicao: string
          grupo: string | null
          cota: string | null
          numero_contrato: string | null
          valor_carta: number | null
          data_contratacao: string | null
          prazo_meses: number | null
          meses_pagos: number | null
          percentual_prazo: number | null
          proxima_assembleia: string | null
          lance_percentual: number | null
        }[]
      }
      painel_consorcios: { Args: { p_mes: string }; Returns: Json }
      comissoes_consorcio_analise: { Args: { p_de: string; p_ate: string }; Returns: Json }
      email_sinistro_transporte: {
        Args: { p_usuario: string; p_cliente: string; p: Json }
        Returns: Json
      }
      email_jornada_etapa: {
        Args: {
          p_usuario: string
          p_cliente: string
          p_etapa: string
          p_quando: string
          p_assunto: string
          p_link: string
        }
        Returns: undefined
      }
      jornada_marcar: { Args: { p_cliente: string; p_etapa: string }; Returns: undefined }
      rotina_jornadas: { Args: never; Returns: Json }
      email_registrar_comissao: {
        Args: { p_usuario: string; p_cliente: string; p_percentual: number; p_assunto: string }
        Returns: undefined
      }
      email_criar_prospect: {
        Args: { p_usuario: string; p: Json }
        Returns: string | null
      }
      email_oportunidade_prospect: {
        Args: {
          p_usuario: string
          p_cliente: string
          p_etapa: string
          p_remetente: string
          p_titulo: string
        }
        Returns: string | null
      }
      andamento_movimentos_sem_trecho: {
        Args: { p_usuario: string; p_limite?: number }
        Returns: { id: string; id_externo: string }[]
      }
      andamento_gravar_trecho: {
        Args: { p_id: string; p_trecho: string }
        Returns: undefined
      }
      andamentos_listar: {
        Args: { p_tipo?: string | null; p_situacao?: string | null }
        Returns: {
          id: string
          tipo: string
          titulo: string
          situacao: string
          origem: string
          referencia: string | null
          cliente_id: string | null
          cliente_nome: string | null
          apolice_id: string | null
          numero_apolice: string | null
          ramo: string | null
          seguradora: string | null
          sinistro_id: string | null
          numero_sinistro: string | null
          renovacao_id: string | null
          ultimo_movimento_em: string
          movimentos: number
          ultimo_resumo: string | null
          ultima_pessoa: string | null
          criado_em: string
        }[]
      }
      contar_andamentos: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      andamento_criar: {
        Args: { p_tipo: string; p_titulo: string; p_referencia?: string | null; p_nota?: string | null }
        Returns: string
      }
      andamento_anotar: {
        Args: { p_id: string; p_texto: string }
        Returns: undefined
      }
      andamento_situacao: {
        Args: { p_id: string; p_situacao: string }
        Returns: undefined
      }
      andamento_excluir: {
        Args: { p_id: string }
        Returns: undefined
      }
      andamento_excluir_movimento: {
        Args: { p_id: string }
        Returns: undefined
      }
      andamento_vincular: {
        Args: { p_id: string; p_referencia: string }
        Returns: undefined
      }
      emails_apolices_vencendo: {
        Args: { p_inicio: string; p_fim: string }
        Returns: {
          id: string
          cliente: string
          ramo: string
          seguradora: string
          numero: string | null
          inicio_vigencia: string
          fim_vigencia: string
          premio_total: number
          corretores: string | null
          etapa_renovacao: string | null
          telefone: string | null
        }[]
      }
      emails_agenda_dia: {
        Args: { p_usuario: string; p_dia: string }
        Returns: {
          id: string
          titulo: string
          inicio: string
          fim: string
          dia_inteiro: boolean
          privado: boolean
          dono: string
        }[]
      }
      emails_compromisso: {
        Args: { p_id: string }
        Returns: Json
      }
      rotina_emails: {
        Args: { p_tipo: string }
        Returns: boolean
      }
      renovacao_anotar: {
        Args: { p_apolice: string; p_texto: string }
        Returns: string
      }
      renovacoes_proximas: {
        Args: { p_dias?: number }
        Returns: {
          andamento_id: string | null
          apolice_id: string
          cliente_id: string
          cliente_nome: string
          corretores: string | null
          dias: number
          etapa: string
          fim_vigencia: string
          movimentos: number
          numero_apolice: string | null
          premio_total: number
          ramo: string
          renovacao_id: string | null
          seguradora: string
          ultimo_em: string | null
          ultimo_resumo: string | null
        }[]
      }
      rotina_faturas_fila: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      rotina_status_clientes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      fatura_fila_concluir: {
        Args: {
          p_erro: string
          p_id: string
          p_marcadas: number
          p_situacao: string
        }
        Returns: undefined
      }
      fatura_fila_dispensar: { Args: { p_id: string }; Returns: undefined }
      fatura_fila_enfileirar: {
        Args: { p: Json; p_usuario: string }
        Returns: boolean
      }
      fatura_fila_proximos: {
        Args: { p_limite?: number }
        Returns: {
          assunto: string
          chave: string
          criado_em: string
          email_link: string | null
          enviado_em: string
          faturas_marcadas: number
          id: string
          links: Json
          mensagem_id: string
          pasta: string
          processado_em: string | null
          proxima_tentativa_em: string
          remetente: string
          remetente_nome: string | null
          situacao: string
          tentativas: number
          ultimo_erro: string | null
          usuario_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "faturas_fila"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      faturas_fila_aguardando: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      faturas_nao_identificadas: {
        Args: { p_mes: string }
        Returns: {
          assunto: string
          email_caixas: string | null
          email_link: string | null
          enviado_em: string
          id: string
          remetente: string
          remetente_nome: string | null
          situacao: string
          ultimo_erro: string | null
        }[]
      }
      perfil_definir_foto: { Args: { p_caminho: string }; Returns: undefined }
      ia_gasto_mes: { Args: Record<PropertyKey, never>; Returns: number }
      ia_registrar_uso: {
        Args: {
          p_custo_usd: number
          p_entrada: number
          p_modelo: string
          p_saida: number
        }
        Returns: undefined
      }
      ia_resumo_mes: {
        Args: Record<PropertyKey, never>
        Returns: {
          conversas: number
          custo_brl: number
          tokens_entrada: number
          tokens_saida: number
          usuario: string
        }[]
      }
      ia_salvar_config: {
        Args: { p_cotacao: number; p_ligada: boolean; p_modelo: string }
        Returns: undefined
      }
      faturas_do_mes: {
        Args: { p_competencia: string }
        Returns: {
          apolice_id: string
          cliente_id: string
          cliente_nome: string
          numero_apolice: string | null
          seguradora: string
          ramo: string
          corretores: string | null
          vencimento: string
          situacao: string
          enviada_em: string | null
          enviada_por: string | null
          origem: string | null
          email_assunto: string | null
          observacoes: string | null
          email_link: string | null
          email_caixas: string | null
          valor: number | null
          vencimento_boleto: string | null
          versao_id: string | null
        }[]
      }
      resumo_faturamento: {
        Args: { p_competencia: string }
        Returns: Json
      }
      painel_faturamento: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      marcar_faturas: {
        Args: { p_apolices: string[]; p_competencia: string; p_situacao: string; p_observacoes?: string | null }
        Returns: number
      }
      fatura_achar_no_email: {
        Args: { p_competencia: string | null; p_enviado_em: string; p_textos: string[] }
        Returns: { indice: number; apolice_id: string; cliente_id: string }[]
      }
      fatura_registrar: {
        Args: { p_usuario: string; p: Json }
        Returns: string
      }
      aniversariantes: {
        Args: { p_inicio: string; p_fim: string }
        Returns: {
          id: string
          tipo: string
          nome: string
          nome_fantasia: string | null
          data_original: string
          dia: string
          anos: number
          telefone: string | null
          email: string | null
          corretores: string | null
          origem: string
          vinculo: string | null
          cliente_id: string | null
        }[]
      }
      empresas_sem_fundacao: {
        Args: { p_limite?: number }
        Returns: { id: string; documento: string }[]
      }
      gravar_fundacao: {
        Args: { p_cliente: string; p_data: string | null }
        Returns: undefined
      }
      rotina_datas_fundacao: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      salvar_corretores_cliente: {
        Args: { p_cliente_id: string; p_corretores: string[] }
        Returns: undefined
      }
      cliente_por_documento: {
        Args: { p_documento: string }
        Returns: { cliente_id: string | null; nome: string | null; responsavel: string | null; pode_ver: boolean }[]
      }
      rede_vinculos: {
        Args: { p_cliente_id: string; p_profundidade?: number }
        Returns: {
          vinculo_id: string
          nivel: number
          de_id: string
          para_id: string
          para_nome: string
          para_tipo: string
          tipo: string
          sentido: string
          participacao: number | null
          descricao: string | null
        }[]
      }
      historico_cliente: {
        Args: { p_cliente_id: string }
        Returns: { criado_em: string; acao: string; tabela: string; autor: string | null; campos: string[] | null }[]
      }
      importar_socios_receita: {
        Args: { p_cliente_id: string; p_socios: Json }
        Returns: number
      }
      registrar_documento: {
        Args: {
          p_documento_id: string
          p_cliente_id: string
          p_tipo_id: string
          p_nome: string
          p_validade: string | null
          p_caminho: string
          p_nome_arquivo: string
          p_tamanho: number
          p_mime: string
          p_hash: string
          p_nova_versao: boolean
        }
        Returns: number
      }
      documento_por_hash: {
        Args: { p_hash: string }
        Returns: {
          documento_id: string
          cliente_id: string
          cliente_nome: string
          nome: string
          versao: number
          na_lixeira: boolean
        }[]
      }
      buscar_documentos: {
        Args: {
          p_termo?: string
          p_tipo?: string
          p_situacao?: string
          p_cliente?: string
          p_limite?: number
          p_deslocamento?: number
        }
        Returns: {
          id: string
          cliente_id: string
          cliente_nome: string
          tipo_id: string
          tipo_nome: string
          nome: string
          validade: string | null
          versao_atual: number
          excluido_em: string | null
          criado_em: string
          enviado_por: string | null
          versao_id: string | null
          mime: string | null
          tamanho: number | null
          nome_arquivo: string | null
          total: number
        }[]
      }
      r2_pode_enviar: {
        Args: { p_tamanho: number }
        Returns: boolean
      }
      espaco_armazenamento: {
        Args: Record<string, never>
        Returns: { r2: number; supabase: number }[]
      }
      espaco_documentos: {
        Args: Record<string, never>
        Returns: number
      }
      salvar_apolice: {
        Args: { p_id: string | null; p_dados: Json; p_corretores: Json }
        Returns: string
      }
      aplicar_endosso: {
        Args: { p_endosso_id: string }
        Returns: undefined
      }
      historico_apolice: {
        Args: { p_apolice_id: string }
        Returns: { criado_em: string; acao: string; tabela: string; autor: string | null; campos: string[] | null }[]
      }
      buscar_apolices: {
        Args: {
          p_termo?: string
          p_situacao?: string
          p_seguradora?: string
          p_ramo?: string
          p_corretor?: string
          p_vencimento?: string
          p_cliente?: string
          p_limite?: number
          p_deslocamento?: number
        }
        Returns: {
          id: string
          cliente_id: string
          cliente_nome: string
          seguradora: string
          ramo: string
          produto: string | null
          numero_apolice: string | null
          numero_proposta: string | null
          tipo: string
          inicio_vigencia: string
          fim_vigencia: string
          premio_total: number
          comissao_total: number
          situacao: string
          corretores: string | null
          total: number
        }[]
      }
      transferir_carteira: {
        Args: { p_para: string; p_de?: string; p_clientes?: string[] }
        Returns: number
      }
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
export type Corretor = Tabelas['corretores']['Row']
export type RegraComissao = Tabelas['regras_comissao']['Row']
export type Cliente = Tabelas['clientes']['Row']
export type ContatoCliente = Tabelas['contatos_cliente']['Row']
export type Bem = Tabelas['bens']['Row']
export type EnderecoCliente = Tabelas['enderecos_cliente']['Row']
export type VinculoCliente = Tabelas['vinculos_cliente']['Row']
export type Anotacao = Tabelas['anotacoes']['Row']
export type TipoDocumento = Tabelas['tipos_documento']['Row']
export type Documento = Tabelas['documentos']['Row']
export type DocumentoVersao = Tabelas['documento_versoes']['Row']
export type Apolice = Tabelas['apolices']['Row']
export type ApoliceCorretor = Tabelas['apolice_corretores']['Row']
export type Endosso = Tabelas['endossos']['Row']
export type ItemApolice = Tabelas['itens_apolice']['Row']
export type Cobertura = Tabelas['coberturas']['Row']
export type Averbacao = Tabelas['averbacoes']['Row']
export type Renovacao = Tabelas['renovacoes']['Row']
export type Notificacao = Tabelas['notificacoes']['Row']
export type Parcela = Tabelas['parcelas']['Row']
export type Comissao = Tabelas['comissoes']['Row']
export type ModeloImportacao = Tabelas['modelos_importacao']['Row']
export type Oportunidade = Tabelas['oportunidades']['Row']
export type Cotacao = Tabelas['cotacoes']['Row']
export type Sinistro = Tabelas['sinistros']['Row']
export type Meta = Tabelas['metas']['Row']
export type Tarefa = Tabelas['tarefas']['Row']
export type Compromisso = Tabelas['compromissos']['Row']
export type OperacaoFinanceira = Tabelas['operacoes_financeiras']['Row']
export type ProdutoFinanceiro = Tabelas['produtos_financeiros']['Row']
export type InstituicaoFinanceira = Tabelas['instituicoes_financeiras']['Row']
export type PreferenciasNotificacao = Tabelas['preferencias_notificacao']['Row']
