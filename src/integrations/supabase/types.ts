export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      _studio_daily_counter: {
        Row: {
          count: number
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          day?: string
          user_id: string
        }
        Update: {
          count?: number
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      ad_accounts: {
        Row: {
          connection_id: string
          created_at: string
          currency: string | null
          external_account_id: string
          id: string
          name: string | null
          platform: string
          timezone: string | null
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          created_at?: string
          currency?: string | null
          external_account_id: string
          id?: string
          name?: string | null
          platform: string
          timezone?: string | null
        }
        Update: {
          connection_id?: string
          created_at?: string
          currency?: string | null
          external_account_id?: string
          id?: string
          name?: string | null
          platform?: string
          timezone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_accounts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "ad_platform_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_metric_reconciliations: {
        Row: {
          applied_at: string | null
          campaign_id: string
          first_seen_at: string
          id: string
          missing_dates: NonNullable<Json>
          prior_metrics: NonNullable<Json>
          range_end: string
          range_start: string
          response_hash: string
          state: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          campaign_id: string
          first_seen_at?: string
          id?: string
          missing_dates: NonNullable<Json>
          prior_metrics: NonNullable<Json>
          range_end: string
          range_start: string
          response_hash: string
          state?: string
          verified_at?: string | null
        }
        Update: {
          applied_at?: string | null
          campaign_id?: string
          first_seen_at?: string
          id?: string
          missing_dates?: NonNullable<Json>
          prior_metrics?: NonNullable<Json>
          range_end?: string
          range_start?: string
          response_hash?: string
          state?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_metric_reconciliations_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_oauth_states: {
        Row: {
          expires_at: string
          imobiliaria: string | null
          nonce_hash: string
          platform: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          imobiliaria?: string | null
          nonce_hash: string
          platform: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          expires_at?: string
          imobiliaria?: string | null
          nonce_hash?: string
          platform?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      ad_platform_connections: {
        Row: {
          access_token: string | null
          account_label: string | null
          app_id: string | null
          app_secret_ref: string | null
          capabilities: NonNullable<Json>
          created_at: string
          credential_mode: string
          credential_ref: string | null
          encrypted_access_token: string | null
          encrypted_refresh_token: string | null
          expires_at: string | null
          external_account_id: string | null
          id: string
          imobiliaria: string | null
          last_diagnosed_at: string | null
          last_error: string | null
          page_credential_ref: string | null
          page_id: string | null
          platform: string
          refresh_token: string | null
          scopes: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          account_label?: string | null
          app_id?: string | null
          app_secret_ref?: string | null
          capabilities?: NonNullable<Json>
          created_at?: string
          credential_mode?: string
          credential_ref?: string | null
          encrypted_access_token?: string | null
          encrypted_refresh_token?: string | null
          expires_at?: string | null
          external_account_id?: string | null
          id?: string
          imobiliaria?: string | null
          last_diagnosed_at?: string | null
          last_error?: string | null
          page_credential_ref?: string | null
          page_id?: string | null
          platform: string
          refresh_token?: string | null
          scopes?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string | null
          account_label?: string | null
          app_id?: string | null
          app_secret_ref?: string | null
          capabilities?: NonNullable<Json>
          created_at?: string
          credential_mode?: string
          credential_ref?: string | null
          encrypted_access_token?: string | null
          encrypted_refresh_token?: string | null
          expires_at?: string | null
          external_account_id?: string | null
          id?: string
          imobiliaria?: string | null
          last_diagnosed_at?: string | null
          last_error?: string | null
          page_credential_ref?: string | null
          page_id?: string | null
          platform?: string
          refresh_token?: string | null
          scopes?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ad_sync_jobs: {
        Row: {
          ad_account_id: string | null
          attempts: number
          campaign_id: string
          checkpoint: Json | null
          error: string | null
          finished_at: string | null
          id: string
          lease_until: string | null
          next_attempt_at: string
          range_end: string | null
          range_start: string | null
          requested_by: string | null
          started_at: string
          status: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          ad_account_id?: string | null
          attempts?: number
          campaign_id: string
          checkpoint?: Json | null
          error?: string | null
          finished_at?: string | null
          id?: string
          lease_until?: string | null
          next_attempt_at?: string
          range_end?: string | null
          range_start?: string | null
          requested_by?: string | null
          started_at?: string
          status?: string
          worker_id?: string | null
        }
        Update: {
          ad_account_id?: string | null
          attempts?: number
          campaign_id?: string
          checkpoint?: Json | null
          error?: string | null
          finished_at?: string | null
          id?: string
          lease_until?: string | null
          next_attempt_at?: string
          range_end?: string | null
          range_start?: string | null
          requested_by?: string | null
          started_at?: string
          status?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_sync_jobs_ad_account_id_fkey"
            columns: ["ad_account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_sync_jobs_campaign_account_fkey"
            columns: ["campaign_id", "ad_account_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id", "ad_account_id"]
          },
          {
            foreignKeyName: "ad_sync_jobs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      agenciamento_bonus_item_changes: {
        Row: {
          agenciamento_incluido_id: string | null
          agenciamento_removido_id: string | null
          bonus_id: string
          feito_em: string
          feito_por_id: string | null
          feito_por_nome: string | null
          id: string
          incluido_rotulo: string | null
          motivo: string
          origem: string
          removido_rotulo: string | null
        }
        ComputedFields: never
        Insert: {
          agenciamento_incluido_id?: string | null
          agenciamento_removido_id?: string | null
          bonus_id: string
          feito_em?: string
          feito_por_id?: string | null
          feito_por_nome?: string | null
          id?: string
          incluido_rotulo?: string | null
          motivo: string
          origem: string
          removido_rotulo?: string | null
        }
        Update: {
          agenciamento_incluido_id?: string | null
          agenciamento_removido_id?: string | null
          bonus_id?: string
          feito_em?: string
          feito_por_id?: string | null
          feito_por_nome?: string | null
          id?: string
          incluido_rotulo?: string | null
          motivo?: string
          origem?: string
          removido_rotulo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agenciamento_bonus_item_changes_agenciamento_incluido_id_fkey"
            columns: ["agenciamento_incluido_id"]
            isOneToOne: false
            referencedRelation: "agenciamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenciamento_bonus_item_changes_agenciamento_removido_id_fkey"
            columns: ["agenciamento_removido_id"]
            isOneToOne: false
            referencedRelation: "agenciamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenciamento_bonus_item_changes_bonus_id_fkey"
            columns: ["bonus_id"]
            isOneToOne: false
            referencedRelation: "agenciamento_bonuses"
            referencedColumns: ["id"]
          },
        ]
      }
      agenciamento_bonus_items: {
        Row: {
          agenciamento_id: string | null
          ativo: boolean
          bonus_id: string
          codigo_cordial: string | null
          codigo_morar: string | null
          endereco_curto: string | null
          id: string
          origem: string
          vinculado_em: string
          vinculado_por_id: string | null
        }
        ComputedFields: never
        Insert: {
          agenciamento_id?: string | null
          ativo?: boolean
          bonus_id: string
          codigo_cordial?: string | null
          codigo_morar?: string | null
          endereco_curto?: string | null
          id?: string
          origem: string
          vinculado_em?: string
          vinculado_por_id?: string | null
        }
        Update: {
          agenciamento_id?: string | null
          ativo?: boolean
          bonus_id?: string
          codigo_cordial?: string | null
          codigo_morar?: string | null
          endereco_curto?: string | null
          id?: string
          origem?: string
          vinculado_em?: string
          vinculado_por_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agenciamento_bonus_items_agenciamento_id_fkey"
            columns: ["agenciamento_id"]
            isOneToOne: false
            referencedRelation: "agenciamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenciamento_bonus_items_bonus_id_fkey"
            columns: ["bonus_id"]
            isOneToOne: false
            referencedRelation: "agenciamento_bonuses"
            referencedColumns: ["id"]
          },
        ]
      }
      agenciamento_bonuses: {
        Row: {
          achieved_at: string
          cancelamento_origem: string | null
          categoria: string
          corretor_id: string
          corretor_nome: string | null
          created_at: string
          id: string
          listings_count: number
          nivel: number
          periodo_ref: string | null
          placas_count: number
          status: string
          updated_at: string
          agenciamento_bonus_notify: undefined | null
        }
        ComputedFields: "agenciamento_bonus_notify"
        Insert: {
          achieved_at?: string
          cancelamento_origem?: string | null
          categoria: string
          corretor_id: string
          corretor_nome?: string | null
          created_at?: string
          id?: string
          listings_count?: number
          nivel: number
          periodo_ref?: string | null
          placas_count?: number
          status?: string
          updated_at?: string
        }
        Update: {
          achieved_at?: string
          cancelamento_origem?: string | null
          categoria?: string
          corretor_id?: string
          corretor_nome?: string | null
          created_at?: string
          id?: string
          listings_count?: number
          nivel?: number
          periodo_ref?: string | null
          placas_count?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      agenciamentos: {
        Row: {
          bairro: string | null
          cadastrado_cordial: boolean
          cadastrado_morar: boolean
          cadastrado_site: boolean
          cidade: string | null
          codigo_cordial: string | null
          codigo_morar: string | null
          corretor_id: string
          corretor_nome: string
          created_at: string
          created_by: string
          criado_por_nome: string | null
          data_agenciamento: string
          descricao_imovel: string | null
          drive_folder_url: string | null
          endereco: string
          finalidade: string | null
          fotos_drive: boolean
          fotos_horizontal: boolean
          fotos_realizadas: boolean
          fotos_vertical: boolean
          id: string
          imobiliaria: string
          observacoes_internas: string | null
          origem: string
          placa_foto_mime: string | null
          placa_foto_path: string | null
          placa_foto_uploaded_at: string | null
          placa_instalada: boolean
          property_id: string | null
          proprietario_contato_preferencial: string | null
          proprietario_nome: string
          proprietario_observacoes: string | null
          proprietario_telefone: string
          reprovado_em: string | null
          reprovado_motivo: string | null
          reprovado_por_id: string | null
          reprovado_por_nome: string | null
          site_url: string | null
          source: string
          source_operation_key: string | null
          status: string
          tipo_imovel: string
          updated_at: string
          validado: boolean
          validado_em: string | null
          validado_por_id: string | null
          validado_por_nome: string | null
          video_realizado: boolean
          agenciamento_bonus_countable: boolean | null
          agenciamento_bonus_short_address: string | null
        }
        ComputedFields:
          | "agenciamento_bonus_countable"
          | "agenciamento_bonus_short_address"
        Insert: {
          bairro?: string | null
          cadastrado_cordial?: boolean
          cadastrado_morar?: boolean
          cadastrado_site?: boolean
          cidade?: string | null
          codigo_cordial?: string | null
          codigo_morar?: string | null
          corretor_id: string
          corretor_nome: string
          created_at?: string
          created_by: string
          criado_por_nome?: string | null
          data_agenciamento: string
          descricao_imovel?: string | null
          drive_folder_url?: string | null
          endereco: string
          finalidade?: string | null
          fotos_drive?: boolean
          fotos_horizontal?: boolean
          fotos_realizadas?: boolean
          fotos_vertical?: boolean
          id?: string
          imobiliaria: string
          observacoes_internas?: string | null
          origem?: string
          placa_foto_mime?: string | null
          placa_foto_path?: string | null
          placa_foto_uploaded_at?: string | null
          placa_instalada?: boolean
          property_id?: string | null
          proprietario_contato_preferencial?: string | null
          proprietario_nome: string
          proprietario_observacoes?: string | null
          proprietario_telefone: string
          reprovado_em?: string | null
          reprovado_motivo?: string | null
          reprovado_por_id?: string | null
          reprovado_por_nome?: string | null
          site_url?: string | null
          source?: string
          source_operation_key?: string | null
          status?: string
          tipo_imovel: string
          updated_at?: string
          validado?: boolean
          validado_em?: string | null
          validado_por_id?: string | null
          validado_por_nome?: string | null
          video_realizado?: boolean
        }
        Update: {
          bairro?: string | null
          cadastrado_cordial?: boolean
          cadastrado_morar?: boolean
          cadastrado_site?: boolean
          cidade?: string | null
          codigo_cordial?: string | null
          codigo_morar?: string | null
          corretor_id?: string
          corretor_nome?: string
          created_at?: string
          created_by?: string
          criado_por_nome?: string | null
          data_agenciamento?: string
          descricao_imovel?: string | null
          drive_folder_url?: string | null
          endereco?: string
          finalidade?: string | null
          fotos_drive?: boolean
          fotos_horizontal?: boolean
          fotos_realizadas?: boolean
          fotos_vertical?: boolean
          id?: string
          imobiliaria?: string
          observacoes_internas?: string | null
          origem?: string
          placa_foto_mime?: string | null
          placa_foto_path?: string | null
          placa_foto_uploaded_at?: string | null
          placa_instalada?: boolean
          property_id?: string | null
          proprietario_contato_preferencial?: string | null
          proprietario_nome?: string
          proprietario_observacoes?: string | null
          proprietario_telefone?: string
          reprovado_em?: string | null
          reprovado_motivo?: string | null
          reprovado_por_id?: string | null
          reprovado_por_nome?: string | null
          site_url?: string | null
          source?: string
          source_operation_key?: string | null
          status?: string
          tipo_imovel?: string
          updated_at?: string
          validado?: boolean
          validado_em?: string | null
          validado_por_id?: string | null
          validado_por_nome?: string | null
          video_realizado?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "agenciamentos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "agenciamentos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "agenciamentos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenciamentos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "agenciamentos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "agenciamentos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenciamentos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_event_attachments: {
        Row: {
          created_at: string
          created_by: string | null
          event_id: string
          file_name: string | null
          file_path: string | null
          id: string
          kind: string
          label: string | null
          mime_type: string | null
          purpose: string
          size_bytes: number | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          event_id: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          kind?: string
          label?: string | null
          mime_type?: string | null
          purpose?: string
          size_bytes?: number | null
          url?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          event_id?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          kind?: string
          label?: string | null
          mime_type?: string | null
          purpose?: string
          size_bytes?: number | null
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agenda_event_attachments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "agenda_events"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_event_checklist: {
        Row: {
          created_at: string
          done: boolean
          event_id: string
          id: string
          label: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done?: boolean
          event_id: string
          id?: string
          label: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          done?: boolean
          event_id?: string
          id?: string
          label?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_event_checklist_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "agenda_events"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_event_google_syncs: {
        Row: {
          calendar_id: string
          created_at: string
          event_id: string
          google_event_id: string
          id: string
          last_error: string | null
          last_synced_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calendar_id?: string
          created_at?: string
          event_id: string
          google_event_id: string
          id?: string
          last_error?: string | null
          last_synced_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          calendar_id?: string
          created_at?: string
          event_id?: string
          google_event_id?: string
          id?: string
          last_error?: string | null
          last_synced_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_event_google_syncs_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "agenda_events"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_event_guests: {
        Row: {
          created_at: string
          email: string
          event_id: string
          id: string
          nome: string | null
          response_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          event_id: string
          id?: string
          nome?: string | null
          response_status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          event_id?: string
          id?: string
          nome?: string | null
          response_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_event_guests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "agenda_events"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_event_participants: {
        Row: {
          created_at: string
          event_id: string
          id: string
          nome: string
          papel: Database["public"]["Enums"]["agenda_participant_papel"]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          nome: string
          papel?: Database["public"]["Enums"]["agenda_participant_papel"]
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          nome?: string
          papel?: Database["public"]["Enums"]["agenda_participant_papel"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agenda_event_participants_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "agenda_events"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_event_reminders: {
        Row: {
          antecedencia_min: number
          ativo: boolean
          canal_futuro: boolean
          created_at: string
          event_id: string
          id: string
          tipo: Database["public"]["Enums"]["agenda_reminder_tipo"]
        }
        ComputedFields: never
        Insert: {
          antecedencia_min?: number
          ativo?: boolean
          canal_futuro?: boolean
          created_at?: string
          event_id: string
          id?: string
          tipo?: Database["public"]["Enums"]["agenda_reminder_tipo"]
        }
        Update: {
          antecedencia_min?: number
          ativo?: boolean
          canal_futuro?: boolean
          created_at?: string
          event_id?: string
          id?: string
          tipo?: Database["public"]["Enums"]["agenda_reminder_tipo"]
        }
        Relationships: [
          {
            foreignKeyName: "agenda_event_reminders_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "agenda_events"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_events: {
        Row: {
          agenciamento_id: string | null
          assistant_operation_id: string | null
          atendimento_id: string | null
          attendance_visit_request_id: string | null
          cliente_id: string | null
          cliente_nome: string | null
          concluido_em: string | null
          created_at: string
          created_by: string
          criado_por_nome: string | null
          deleted_at: string | null
          descricao: string | null
          dia_inteiro: boolean
          duracao_min: number | null
          fim: string | null
          google_calendar_sync_error: string | null
          google_calendar_sync_status: string
          google_event_id: string | null
          google_synced_at: string | null
          id: string
          imobiliaria: Database["public"]["Enums"]["agenda_imobiliaria"]
          imovel_descricao: string | null
          imovel_endereco: string | null
          imovel_id: string | null
          imovel_nome: string | null
          inicio: string
          local: string | null
          observacoes: string | null
          owner_user_id: string | null
          prioridade: Database["public"]["Enums"]["agenda_prioridade"]
          repeticao: string
          responsavel_nome: string | null
          status: Database["public"]["Enums"]["agenda_status"]
          tipo: Database["public"]["Enums"]["agenda_tipo"]
          titulo: string
          updated_at: string
          video_call_url: string | null
        }
        ComputedFields: never
        Insert: {
          agenciamento_id?: string | null
          assistant_operation_id?: string | null
          atendimento_id?: string | null
          attendance_visit_request_id?: string | null
          cliente_id?: string | null
          cliente_nome?: string | null
          concluido_em?: string | null
          created_at?: string
          created_by: string
          criado_por_nome?: string | null
          deleted_at?: string | null
          descricao?: string | null
          dia_inteiro?: boolean
          duracao_min?: number | null
          fim?: string | null
          google_calendar_sync_error?: string | null
          google_calendar_sync_status?: string
          google_event_id?: string | null
          google_synced_at?: string | null
          id?: string
          imobiliaria?: Database["public"]["Enums"]["agenda_imobiliaria"]
          imovel_descricao?: string | null
          imovel_endereco?: string | null
          imovel_id?: string | null
          imovel_nome?: string | null
          inicio: string
          local?: string | null
          observacoes?: string | null
          owner_user_id?: string | null
          prioridade?: Database["public"]["Enums"]["agenda_prioridade"]
          repeticao?: string
          responsavel_nome?: string | null
          status?: Database["public"]["Enums"]["agenda_status"]
          tipo?: Database["public"]["Enums"]["agenda_tipo"]
          titulo: string
          updated_at?: string
          video_call_url?: string | null
        }
        Update: {
          agenciamento_id?: string | null
          assistant_operation_id?: string | null
          atendimento_id?: string | null
          attendance_visit_request_id?: string | null
          cliente_id?: string | null
          cliente_nome?: string | null
          concluido_em?: string | null
          created_at?: string
          created_by?: string
          criado_por_nome?: string | null
          deleted_at?: string | null
          descricao?: string | null
          dia_inteiro?: boolean
          duracao_min?: number | null
          fim?: string | null
          google_calendar_sync_error?: string | null
          google_calendar_sync_status?: string
          google_event_id?: string | null
          google_synced_at?: string | null
          id?: string
          imobiliaria?: Database["public"]["Enums"]["agenda_imobiliaria"]
          imovel_descricao?: string | null
          imovel_endereco?: string | null
          imovel_id?: string | null
          imovel_nome?: string | null
          inicio?: string
          local?: string | null
          observacoes?: string | null
          owner_user_id?: string | null
          prioridade?: Database["public"]["Enums"]["agenda_prioridade"]
          repeticao?: string
          responsavel_nome?: string | null
          status?: Database["public"]["Enums"]["agenda_status"]
          tipo?: Database["public"]["Enums"]["agenda_tipo"]
          titulo?: string
          updated_at?: string
          video_call_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agenda_events_agenciamento_id_fkey"
            columns: ["agenciamento_id"]
            isOneToOne: false
            referencedRelation: "agenciamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_google_sync_queue: {
        Row: {
          attempts: number
          created_at: string
          event_id: string
          last_error: string | null
          next_attempt_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          event_id: string
          last_error?: string | null
          next_attempt_at?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          event_id?: string
          last_error?: string | null
          next_attempt_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_google_sync_queue_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "agenda_events"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_reminder_deliveries: {
        Row: {
          channel: string
          delivered_at: string
          event_id: string
          offset_min: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          delivered_at?: string
          event_id: string
          offset_min: number
          user_id: string
        }
        Update: {
          channel?: string
          delivered_at?: string
          event_id?: string
          offset_min?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_reminder_deliveries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "agenda_events"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      assistant_action_receipts: {
        Row: {
          action_id: string
          created_at: string
          result: NonNullable<Json>
          revision: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_id: string
          created_at?: string
          result: NonNullable<Json>
          revision: number
          user_id: string
        }
        Update: {
          action_id?: string
          created_at?: string
          result?: NonNullable<Json>
          revision?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_action_receipts_action_id_fkey"
            columns: ["action_id"]
            isOneToOne: true
            referencedRelation: "assistant_actions"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_actions: {
        Row: {
          bot_id: string
          confirmation_proof: string | null
          confirmed_at: string | null
          conversation_id: string | null
          created_at: string
          error_code: string | null
          executed_at: string | null
          expected_state: NonNullable<Json>
          expires_at: string
          external_request_hash: string | null
          external_request_id: string | null
          id: string
          origin_client_id: string | null
          origin_client_revision: number | null
          payload: NonNullable<Json>
          result: Json | null
          revision: number
          schema_version: number
          scope_key: string
          status: string
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bot_id: string
          confirmation_proof?: string | null
          confirmed_at?: string | null
          conversation_id?: string | null
          created_at?: string
          error_code?: string | null
          executed_at?: string | null
          expected_state?: NonNullable<Json>
          expires_at?: string
          external_request_hash?: string | null
          external_request_id?: string | null
          id?: string
          origin_client_id?: string | null
          origin_client_revision?: number | null
          payload: NonNullable<Json>
          result?: Json | null
          revision?: number
          schema_version?: number
          scope_key: string
          status?: string
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bot_id?: string
          confirmation_proof?: string | null
          confirmed_at?: string | null
          conversation_id?: string | null
          created_at?: string
          error_code?: string | null
          executed_at?: string | null
          expected_state?: NonNullable<Json>
          expires_at?: string
          external_request_hash?: string | null
          external_request_id?: string | null
          id?: string
          origin_client_id?: string | null
          origin_client_revision?: number | null
          payload?: NonNullable<Json>
          result?: Json | null
          revision?: number
          schema_version?: number
          scope_key?: string
          status?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_actions_conversation_id_user_id_fkey"
            columns: ["conversation_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assistant_conversations"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "assistant_actions_origin_client_id_fkey"
            columns: ["origin_client_id"]
            isOneToOne: false
            referencedRelation: "assistant_mcp_clients"
            referencedColumns: ["client_id"]
          },
        ]
      }
      assistant_audit: {
        Row: {
          bot_id: string
          conversation_id: string | null
          created_at: string
          duration_ms: number
          id: string
          params: NonNullable<Json>
          result_summary: NonNullable<Json>
          scope_key: string
          tool: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bot_id: string
          conversation_id?: string | null
          created_at?: string
          duration_ms?: number
          id?: string
          params?: NonNullable<Json>
          result_summary?: NonNullable<Json>
          scope_key: string
          tool: string
          user_id: string
        }
        Update: {
          bot_id?: string
          conversation_id?: string | null
          created_at?: string
          duration_ms?: number
          id?: string
          params?: NonNullable<Json>
          result_summary?: NonNullable<Json>
          scope_key?: string
          tool?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_audit_conversation_id_user_id_fkey"
            columns: ["conversation_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assistant_conversations"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      assistant_bot_configs: {
        Row: {
          activation_generation: number
          bot_id: string
          enabled: boolean
          instructions: string
          revision: number
          suggestions: Json | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activation_generation?: number
          bot_id: string
          enabled?: boolean
          instructions?: string
          revision?: number
          suggestions?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activation_generation?: number
          bot_id?: string
          enabled?: boolean
          instructions?: string
          revision?: number
          suggestions?: Json | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      assistant_conversations: {
        Row: {
          bot_id: string
          created_at: string
          id: string
          pending_action: Json | null
          pending_choice: Json | null
          scope_key: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bot_id: string
          created_at?: string
          id?: string
          pending_action?: Json | null
          pending_choice?: Json | null
          scope_key: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bot_id?: string
          created_at?: string
          id?: string
          pending_action?: Json | null
          pending_choice?: Json | null
          scope_key?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      assistant_daily_usage: {
        Row: {
          turns: number
          usage_day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          turns: number
          usage_day: string
          user_id: string
        }
        Update: {
          turns?: number
          usage_day?: string
          user_id?: string
        }
        Relationships: []
      }
      assistant_delegations: {
        Row: {
          client_id: string
          lease_id: string | null
          lease_until: string | null
          secret_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          lease_id?: string | null
          lease_until?: string | null
          secret_id?: string | null
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string
          lease_id?: string | null
          lease_until?: string | null
          secret_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      assistant_facts: {
        Row: {
          created_at: string
          expires_at: string | null
          id: string
          ref_id: string | null
          texto: string
          tipo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: string
          ref_id?: string | null
          texto: string
          tipo: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: string
          ref_id?: string | null
          texto?: string
          tipo?: string
          user_id?: string
        }
        Relationships: []
      }
      assistant_match_seen: {
        Row: {
          client_id: string
          property_id: string
          scope_key: string
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          property_id: string
          scope_key: string
          seen_at?: string
          user_id: string
        }
        Update: {
          client_id?: string
          property_id?: string
          scope_key?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: []
      }
      assistant_mcp_clients: {
        Row: {
          approved: boolean
          client_id: string
          name: string
          revision: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          client_id: string
          name: string
          revision?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          approved?: boolean
          client_id?: string
          name?: string
          revision?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      assistant_memory: {
        Row: {
          preferences: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          preferences: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          preferences?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      assistant_messages: {
        Row: {
          card_summary: NonNullable<Json>
          content: string
          conversation_id: string
          created_at: string
          id: string
          results: NonNullable<Json>
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_summary?: NonNullable<Json>
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          results?: NonNullable<Json>
          role: string
          user_id: string
        }
        Update: {
          card_summary?: NonNullable<Json>
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          results?: NonNullable<Json>
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_messages_conversation_id_user_id_fkey"
            columns: ["conversation_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assistant_conversations"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      assistant_oauth_states: {
        Row: {
          expires_at: string
          state_hash: string
          user_id: string
          verifier_secret_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string
          state_hash: string
          user_id: string
          verifier_secret_id: string
        }
        Update: {
          expires_at?: string
          state_hash?: string
          user_id?: string
          verifier_secret_id?: string
        }
        Relationships: []
      }
      assistant_routine_runs: {
        Row: {
          attempts: number
          bot_generation: number
          finished_at: string | null
          id: string
          lease_id: string | null
          lease_until: string | null
          local_day: string
          next_attempt_at: string
          result_refs: NonNullable<Json>
          routine_id: string
          routine_revision: number
          scheduled_at: string
          scope_key: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          bot_generation?: number
          finished_at?: string | null
          id?: string
          lease_id?: string | null
          lease_until?: string | null
          local_day: string
          next_attempt_at?: string
          result_refs?: NonNullable<Json>
          routine_id: string
          routine_revision?: number
          scheduled_at: string
          scope_key?: string | null
          status?: string
          user_id: string
        }
        Update: {
          attempts?: number
          bot_generation?: number
          finished_at?: string | null
          id?: string
          lease_id?: string | null
          lease_until?: string | null
          local_day?: string
          next_attempt_at?: string
          result_refs?: NonNullable<Json>
          routine_id?: string
          routine_revision?: number
          scheduled_at?: string
          scope_key?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_routine_runs_routine_id_user_id_fkey"
            columns: ["routine_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assistant_routines"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      assistant_routines: {
        Row: {
          bot_generation: number
          client_cursor: string | null
          created_at: string
          day_of_week: number | null
          days: string
          hour: number
          id: string
          minute: number
          name: string
          next_run_at: string
          revision: number
          status: string
          template: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bot_generation?: number
          client_cursor?: string | null
          created_at?: string
          day_of_week?: number | null
          days?: string
          hour?: number
          id?: string
          minute?: number
          name: string
          next_run_at: string
          revision?: number
          status?: string
          template: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bot_generation?: number
          client_cursor?: string | null
          created_at?: string
          day_of_week?: number | null
          days?: string
          hour?: number
          id?: string
          minute?: number
          name?: string
          next_run_at?: string
          revision?: number
          status?: string
          template?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      assistant_usage: {
        Row: {
          bot_id: string
          cached_tokens: number | null
          completion_tokens: number | null
          conversation_id: string | null
          created_at: string
          duration_ms: number
          estimated_cost_usd: number | null
          id: string
          model: string
          prompt_tokens: number | null
          rate_version: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bot_id: string
          cached_tokens?: number | null
          completion_tokens?: number | null
          conversation_id?: string | null
          created_at?: string
          duration_ms?: number
          estimated_cost_usd?: number | null
          id?: string
          model: string
          prompt_tokens?: number | null
          rate_version?: string | null
          user_id: string
        }
        Update: {
          bot_id?: string
          cached_tokens?: number | null
          completion_tokens?: number | null
          conversation_id?: string | null
          created_at?: string
          duration_ms?: number
          estimated_cost_usd?: number | null
          id?: string
          model?: string
          prompt_tokens?: number | null
          rate_version?: string | null
          user_id?: string
        }
        Relationships: []
      }
      attendance_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          attendance_id: string
          broker_id: string
          cancelled_at: string | null
          created_at: string
          first_opened_at: string | null
          first_opened_by: string | null
          id: string
          imobiliaria: string | null
          response_time_seconds: number | null
          status: Database["public"]["Enums"]["attendance_assignment_status"]
          superseded_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          attendance_id: string
          broker_id: string
          cancelled_at?: string | null
          created_at?: string
          first_opened_at?: string | null
          first_opened_by?: string | null
          id?: string
          imobiliaria?: string | null
          response_time_seconds?: number | null
          status?: Database["public"]["Enums"]["attendance_assignment_status"]
          superseded_at?: string | null
          updated_at?: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          attendance_id?: string
          broker_id?: string
          cancelled_at?: string | null
          created_at?: string
          first_opened_at?: string | null
          first_opened_by?: string | null
          id?: string
          imobiliaria?: string | null
          response_time_seconds?: number | null
          status?: Database["public"]["Enums"]["attendance_assignment_status"]
          superseded_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_assignments_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendances"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_history: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          attendance_id: string
          client_id: string | null
          created_at: string
          description: string | null
          event_type: string
          id: string
          metadata: NonNullable<Json>
          new_value: Json | null
          previous_value: Json | null
          source: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          attendance_id: string
          client_id?: string | null
          created_at?: string
          description?: string | null
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          new_value?: Json | null
          previous_value?: Json | null
          source?: string
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          attendance_id?: string
          client_id?: string | null
          created_at?: string
          description?: string | null
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          new_value?: Json | null
          previous_value?: Json | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_history_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendances"
            referencedColumns: ["id"]
          },
        ]
      }
      attendances: {
        Row: {
          bairro_interesse: string | null
          cliente_convertido_id: string | null
          cliente_id: string | null
          cliente_nome: string
          contato_preferencial: string
          convertido_em_cliente: boolean
          corretor_id: string | null
          corretor_nome: string | null
          created_at: string
          created_by: string
          dormitorios: string | null
          email: string | null
          finalidade: string
          fonte_prospeccao: string | null
          historico_inicial: string | null
          id: string
          imobiliaria: string
          imovel_bairro: string | null
          imovel_cidade: string | null
          imovel_codigo: string | null
          imovel_descricao: string | null
          imovel_endereco: string | null
          imovel_id: string | null
          imovel_ref: string | null
          imovel_tipo: string | null
          imovel_valor: number | null
          interesse_descricao: string | null
          motivo_perda: string | null
          observacoes: string | null
          opened_at: string | null
          opened_by: string | null
          orcamento_max: number | null
          orcamento_min: number | null
          origem: string
          pipeline_stage: Database["public"]["Enums"]["pipeline_stage"]
          prioridade: string
          proximo_passo: string | null
          proximo_retorno: string | null
          status: string
          telefone: string
          tipo_imovel: string
          updated_at: string
          venda_id: string | null
        }
        ComputedFields: never
        Insert: {
          bairro_interesse?: string | null
          cliente_convertido_id?: string | null
          cliente_id?: string | null
          cliente_nome: string
          contato_preferencial?: string
          convertido_em_cliente?: boolean
          corretor_id?: string | null
          corretor_nome?: string | null
          created_at?: string
          created_by: string
          dormitorios?: string | null
          email?: string | null
          finalidade?: string
          fonte_prospeccao?: string | null
          historico_inicial?: string | null
          id?: string
          imobiliaria: string
          imovel_bairro?: string | null
          imovel_cidade?: string | null
          imovel_codigo?: string | null
          imovel_descricao?: string | null
          imovel_endereco?: string | null
          imovel_id?: string | null
          imovel_ref?: string | null
          imovel_tipo?: string | null
          imovel_valor?: number | null
          interesse_descricao?: string | null
          motivo_perda?: string | null
          observacoes?: string | null
          opened_at?: string | null
          opened_by?: string | null
          orcamento_max?: number | null
          orcamento_min?: number | null
          origem?: string
          pipeline_stage?: Database["public"]["Enums"]["pipeline_stage"]
          prioridade?: string
          proximo_passo?: string | null
          proximo_retorno?: string | null
          status?: string
          telefone: string
          tipo_imovel?: string
          updated_at?: string
          venda_id?: string | null
        }
        Update: {
          bairro_interesse?: string | null
          cliente_convertido_id?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          contato_preferencial?: string
          convertido_em_cliente?: boolean
          corretor_id?: string | null
          corretor_nome?: string | null
          created_at?: string
          created_by?: string
          dormitorios?: string | null
          email?: string | null
          finalidade?: string
          fonte_prospeccao?: string | null
          historico_inicial?: string | null
          id?: string
          imobiliaria?: string
          imovel_bairro?: string | null
          imovel_cidade?: string | null
          imovel_codigo?: string | null
          imovel_descricao?: string | null
          imovel_endereco?: string | null
          imovel_id?: string | null
          imovel_ref?: string | null
          imovel_tipo?: string | null
          imovel_valor?: number | null
          interesse_descricao?: string | null
          motivo_perda?: string | null
          observacoes?: string | null
          opened_at?: string | null
          opened_by?: string | null
          orcamento_max?: number | null
          orcamento_min?: number | null
          origem?: string
          pipeline_stage?: Database["public"]["Enums"]["pipeline_stage"]
          prioridade?: string
          proximo_passo?: string | null
          proximo_retorno?: string | null
          status?: string
          telefone?: string
          tipo_imovel?: string
          updated_at?: string
          venda_id?: string | null
        }
        Relationships: []
      }
      backup_20260923_address_fix: {
        Row: {
          complemento_novo: string | null
          complemento_original: string | null
          numero_novo: string | null
          numero_original: string | null
          property_id: string
          saved_at: string
        }
        ComputedFields: never
        Insert: {
          complemento_novo?: string | null
          complemento_original?: string | null
          numero_novo?: string | null
          numero_original?: string | null
          property_id: string
          saved_at?: string
        }
        Update: {
          complemento_novo?: string | null
          complemento_original?: string | null
          numero_novo?: string | null
          numero_original?: string | null
          property_id?: string
          saved_at?: string
        }
        Relationships: []
      }
      backup_20260923_image_links: {
        Row: {
          attempts: number | null
          content_hash: string | null
          created_at: string | null
          deleted_at: string | null
          delivery_file_name: string | null
          desired_state: string | null
          error_class: string | null
          external_image_id: string | null
          id: string | null
          image_id: string | null
          is_cover: boolean | null
          last_error_message: string | null
          last_op: string | null
          last_op_state: string | null
          next_retry_at: string | null
          pending_delete_at: string | null
          provider: Database["public"]["Enums"]["imobi_provider"] | null
          publication_id: string | null
          remote_destaque: boolean | null
          remote_url: string | null
          replacement_of_image_id: string | null
          snapshot_at: string | null
          status: string | null
          synced_at: string | null
          synced_position: number | null
          updated_at: string | null
          verification: Json | null
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          content_hash?: string | null
          created_at?: string | null
          deleted_at?: string | null
          delivery_file_name?: string | null
          desired_state?: string | null
          error_class?: string | null
          external_image_id?: string | null
          id?: string | null
          image_id?: string | null
          is_cover?: boolean | null
          last_error_message?: string | null
          last_op?: string | null
          last_op_state?: string | null
          next_retry_at?: string | null
          pending_delete_at?: string | null
          provider?: Database["public"]["Enums"]["imobi_provider"] | null
          publication_id?: string | null
          remote_destaque?: boolean | null
          remote_url?: string | null
          replacement_of_image_id?: string | null
          snapshot_at?: string | null
          status?: string | null
          synced_at?: string | null
          synced_position?: number | null
          updated_at?: string | null
          verification?: Json | null
          verified_at?: string | null
        }
        Update: {
          attempts?: number | null
          content_hash?: string | null
          created_at?: string | null
          deleted_at?: string | null
          delivery_file_name?: string | null
          desired_state?: string | null
          error_class?: string | null
          external_image_id?: string | null
          id?: string | null
          image_id?: string | null
          is_cover?: boolean | null
          last_error_message?: string | null
          last_op?: string | null
          last_op_state?: string | null
          next_retry_at?: string | null
          pending_delete_at?: string | null
          provider?: Database["public"]["Enums"]["imobi_provider"] | null
          publication_id?: string | null
          remote_destaque?: boolean | null
          remote_url?: string | null
          replacement_of_image_id?: string | null
          snapshot_at?: string | null
          status?: string | null
          synced_at?: string | null
          synced_position?: number | null
          updated_at?: string | null
          verification?: Json | null
          verified_at?: string | null
        }
        Relationships: []
      }
      backup_20260923_policies_060000: {
        Row: {
          cmd: string | null
          policyname: unknown
          qual: string | null
          roles: string | null
          saved_at: string | null
          tablename: unknown
          with_check: string | null
        }
        ComputedFields: never
        Insert: {
          cmd?: string | null
          policyname?: unknown
          qual?: string | null
          roles?: string | null
          saved_at?: string | null
          tablename?: unknown
          with_check?: string | null
        }
        Update: {
          cmd?: string | null
          policyname?: unknown
          qual?: string | null
          roles?: string | null
          saved_at?: string | null
          tablename?: unknown
          with_check?: string | null
        }
        Relationships: []
      }
      backup_20260923_property_images: {
        Row: {
          alt_text: string | null
          batch_id: string | null
          content_hash: string | null
          created_at: string | null
          destination_hash: string | null
          file_name: string | null
          height: number | null
          id: string | null
          is_cover: boolean | null
          mime_type: string | null
          orientation_override: string | null
          original_checksum: string | null
          original_storage_path: string | null
          pending_remote_delete: boolean | null
          position: number | null
          processed_at: string | null
          processed_checksum: string | null
          processed_storage_path: string | null
          processing_error_code: string | null
          processing_error_message: string | null
          processing_finished_at: string | null
          processing_started_at: string | null
          processing_status: string | null
          property_id: string | null
          replacement_target_image_id: string | null
          size_bytes: number | null
          snapshot_at: string | null
          storage_path: string | null
          thumbnail_storage_path: string | null
          updated_at: string | null
          upload_status: string | null
          uploaded_by: string | null
          watermark_variant: string | null
          watermark_version: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          batch_id?: string | null
          content_hash?: string | null
          created_at?: string | null
          destination_hash?: string | null
          file_name?: string | null
          height?: number | null
          id?: string | null
          is_cover?: boolean | null
          mime_type?: string | null
          orientation_override?: string | null
          original_checksum?: string | null
          original_storage_path?: string | null
          pending_remote_delete?: boolean | null
          position?: number | null
          processed_at?: string | null
          processed_checksum?: string | null
          processed_storage_path?: string | null
          processing_error_code?: string | null
          processing_error_message?: string | null
          processing_finished_at?: string | null
          processing_started_at?: string | null
          processing_status?: string | null
          property_id?: string | null
          replacement_target_image_id?: string | null
          size_bytes?: number | null
          snapshot_at?: string | null
          storage_path?: string | null
          thumbnail_storage_path?: string | null
          updated_at?: string | null
          upload_status?: string | null
          uploaded_by?: string | null
          watermark_variant?: string | null
          watermark_version?: string | null
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          batch_id?: string | null
          content_hash?: string | null
          created_at?: string | null
          destination_hash?: string | null
          file_name?: string | null
          height?: number | null
          id?: string | null
          is_cover?: boolean | null
          mime_type?: string | null
          orientation_override?: string | null
          original_checksum?: string | null
          original_storage_path?: string | null
          pending_remote_delete?: boolean | null
          position?: number | null
          processed_at?: string | null
          processed_checksum?: string | null
          processed_storage_path?: string | null
          processing_error_code?: string | null
          processing_error_message?: string | null
          processing_finished_at?: string | null
          processing_started_at?: string | null
          processing_status?: string | null
          property_id?: string | null
          replacement_target_image_id?: string | null
          size_bytes?: number | null
          snapshot_at?: string | null
          storage_path?: string | null
          thumbnail_storage_path?: string | null
          updated_at?: string | null
          upload_status?: string | null
          uploaded_by?: string | null
          watermark_variant?: string | null
          watermark_version?: string | null
          width?: number | null
        }
        Relationships: []
      }
      backup_20260923_publications: {
        Row: {
          archived_at: string | null
          baseline_at: string | null
          characteristic_codes: Json | null
          characteristic_sync_incomplete: boolean | null
          characteristic_synced_at: string | null
          commercial_reference: string | null
          confirmed_field_snapshot: Json | null
          confirmed_revision: number | null
          conflict_count: number | null
          create_absent_checks: number | null
          create_ambiguous_at: string | null
          create_lock_expires_at: string | null
          create_lock_worker: string | null
          create_state: string | null
          created_at: string | null
          desired_availability: string | null
          echo_expires_at: string | null
          echo_payload_hash: string | null
          enabled: boolean | null
          external_property_id: string | null
          external_public_url: string | null
          external_reference: string | null
          gallery_revision: number | null
          id: string | null
          import_run_id: string | null
          last_error_category: string | null
          last_error_code: string | null
          last_error_message: string | null
          last_field_verification: Json | null
          last_imported_at: string | null
          last_media_synced_at: string | null
          last_media_verified_at: string | null
          last_payload_hash: string | null
          last_payload_snapshot: Json | null
          last_payload_synced_at: string | null
          last_published_hash: string | null
          last_repair_requested_at: string | null
          last_repair_signature: string | null
          last_synced_at: string | null
          last_synced_revision: number | null
          last_verified_at: string | null
          local_desired_hash: string | null
          media_dirty_at: string | null
          media_dirty_revision: number | null
          media_expected_count: number | null
          media_failed_count: number | null
          media_order_guarantee: string | null
          media_rebuild_state: Json | null
          media_recovery_attempts: number | null
          media_recovery_next_at: string | null
          media_remote_count: number | null
          media_status: string | null
          media_synced_count: number | null
          property_id: string | null
          provider: Database["public"]["Enums"]["imobi_provider"] | null
          publication_intent_revision: number | null
          remote_codigo_corretor: string | null
          remote_codigo_proprietario: string | null
          remote_codigo_usuario_adicional: string | null
          remote_field_snapshot: Json | null
          remote_links_synced_at: string | null
          remote_match_checked_at: string | null
          remote_match_count: number | null
          remote_match_ids: string[] | null
          remote_observed_hash: string | null
          remote_read_state: string | null
          remote_snapshot_at: string | null
          snapshot_at: string | null
          status:
            | Database["public"]["Enums"]["property_publication_status"]
            | null
          synced_gallery_revision: number | null
          system_managed: boolean | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          baseline_at?: string | null
          characteristic_codes?: Json | null
          characteristic_sync_incomplete?: boolean | null
          characteristic_synced_at?: string | null
          commercial_reference?: string | null
          confirmed_field_snapshot?: Json | null
          confirmed_revision?: number | null
          conflict_count?: number | null
          create_absent_checks?: number | null
          create_ambiguous_at?: string | null
          create_lock_expires_at?: string | null
          create_lock_worker?: string | null
          create_state?: string | null
          created_at?: string | null
          desired_availability?: string | null
          echo_expires_at?: string | null
          echo_payload_hash?: string | null
          enabled?: boolean | null
          external_property_id?: string | null
          external_public_url?: string | null
          external_reference?: string | null
          gallery_revision?: number | null
          id?: string | null
          import_run_id?: string | null
          last_error_category?: string | null
          last_error_code?: string | null
          last_error_message?: string | null
          last_field_verification?: Json | null
          last_imported_at?: string | null
          last_media_synced_at?: string | null
          last_media_verified_at?: string | null
          last_payload_hash?: string | null
          last_payload_snapshot?: Json | null
          last_payload_synced_at?: string | null
          last_published_hash?: string | null
          last_repair_requested_at?: string | null
          last_repair_signature?: string | null
          last_synced_at?: string | null
          last_synced_revision?: number | null
          last_verified_at?: string | null
          local_desired_hash?: string | null
          media_dirty_at?: string | null
          media_dirty_revision?: number | null
          media_expected_count?: number | null
          media_failed_count?: number | null
          media_order_guarantee?: string | null
          media_rebuild_state?: Json | null
          media_recovery_attempts?: number | null
          media_recovery_next_at?: string | null
          media_remote_count?: number | null
          media_status?: string | null
          media_synced_count?: number | null
          property_id?: string | null
          provider?: Database["public"]["Enums"]["imobi_provider"] | null
          publication_intent_revision?: number | null
          remote_codigo_corretor?: string | null
          remote_codigo_proprietario?: string | null
          remote_codigo_usuario_adicional?: string | null
          remote_field_snapshot?: Json | null
          remote_links_synced_at?: string | null
          remote_match_checked_at?: string | null
          remote_match_count?: number | null
          remote_match_ids?: string[] | null
          remote_observed_hash?: string | null
          remote_read_state?: string | null
          remote_snapshot_at?: string | null
          snapshot_at?: string | null
          status?:
            | Database["public"]["Enums"]["property_publication_status"]
            | null
          synced_gallery_revision?: number | null
          system_managed?: boolean | null
          updated_at?: string | null
        }
        Update: {
          archived_at?: string | null
          baseline_at?: string | null
          characteristic_codes?: Json | null
          characteristic_sync_incomplete?: boolean | null
          characteristic_synced_at?: string | null
          commercial_reference?: string | null
          confirmed_field_snapshot?: Json | null
          confirmed_revision?: number | null
          conflict_count?: number | null
          create_absent_checks?: number | null
          create_ambiguous_at?: string | null
          create_lock_expires_at?: string | null
          create_lock_worker?: string | null
          create_state?: string | null
          created_at?: string | null
          desired_availability?: string | null
          echo_expires_at?: string | null
          echo_payload_hash?: string | null
          enabled?: boolean | null
          external_property_id?: string | null
          external_public_url?: string | null
          external_reference?: string | null
          gallery_revision?: number | null
          id?: string | null
          import_run_id?: string | null
          last_error_category?: string | null
          last_error_code?: string | null
          last_error_message?: string | null
          last_field_verification?: Json | null
          last_imported_at?: string | null
          last_media_synced_at?: string | null
          last_media_verified_at?: string | null
          last_payload_hash?: string | null
          last_payload_snapshot?: Json | null
          last_payload_synced_at?: string | null
          last_published_hash?: string | null
          last_repair_requested_at?: string | null
          last_repair_signature?: string | null
          last_synced_at?: string | null
          last_synced_revision?: number | null
          last_verified_at?: string | null
          local_desired_hash?: string | null
          media_dirty_at?: string | null
          media_dirty_revision?: number | null
          media_expected_count?: number | null
          media_failed_count?: number | null
          media_order_guarantee?: string | null
          media_rebuild_state?: Json | null
          media_recovery_attempts?: number | null
          media_recovery_next_at?: string | null
          media_remote_count?: number | null
          media_status?: string | null
          media_synced_count?: number | null
          property_id?: string | null
          provider?: Database["public"]["Enums"]["imobi_provider"] | null
          publication_intent_revision?: number | null
          remote_codigo_corretor?: string | null
          remote_codigo_proprietario?: string | null
          remote_codigo_usuario_adicional?: string | null
          remote_field_snapshot?: Json | null
          remote_links_synced_at?: string | null
          remote_match_checked_at?: string | null
          remote_match_count?: number | null
          remote_match_ids?: string[] | null
          remote_observed_hash?: string | null
          remote_read_state?: string | null
          remote_snapshot_at?: string | null
          snapshot_at?: string | null
          status?:
            | Database["public"]["Enums"]["property_publication_status"]
            | null
          synced_gallery_revision?: number | null
          system_managed?: boolean | null
          updated_at?: string | null
        }
        Relationships: []
      }
      backup_20260923_sync_jobs: {
        Row: {
          action: Database["public"]["Enums"]["property_sync_action"] | null
          attempts: number | null
          changed_fields: string[] | null
          checkpoint: Json | null
          correlation_id: string | null
          created_at: string | null
          finished_at: string | null
          id: string | null
          last_error_category: string | null
          last_error_message: string | null
          last_http_status: number | null
          lease_token: string | null
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number | null
          next_recovery_at: string | null
          next_run_at: string | null
          property_id: string | null
          provider: Database["public"]["Enums"]["imobi_provider"] | null
          publication_intent_revision: number | null
          recovery_attempts: number | null
          requested_by: string | null
          requested_revision: number | null
          snapshot_at: string | null
          status: Database["public"]["Enums"]["property_sync_job_status"] | null
          superseded_by: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          action?: Database["public"]["Enums"]["property_sync_action"] | null
          attempts?: number | null
          changed_fields?: string[] | null
          checkpoint?: Json | null
          correlation_id?: string | null
          created_at?: string | null
          finished_at?: string | null
          id?: string | null
          last_error_category?: string | null
          last_error_message?: string | null
          last_http_status?: number | null
          lease_token?: string | null
          lock_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number | null
          next_recovery_at?: string | null
          next_run_at?: string | null
          property_id?: string | null
          provider?: Database["public"]["Enums"]["imobi_provider"] | null
          publication_intent_revision?: number | null
          recovery_attempts?: number | null
          requested_by?: string | null
          requested_revision?: number | null
          snapshot_at?: string | null
          status?:
            | Database["public"]["Enums"]["property_sync_job_status"]
            | null
          superseded_by?: string | null
          updated_at?: string | null
        }
        Update: {
          action?: Database["public"]["Enums"]["property_sync_action"] | null
          attempts?: number | null
          changed_fields?: string[] | null
          checkpoint?: Json | null
          correlation_id?: string | null
          created_at?: string | null
          finished_at?: string | null
          id?: string | null
          last_error_category?: string | null
          last_error_message?: string | null
          last_http_status?: number | null
          lease_token?: string | null
          lock_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number | null
          next_recovery_at?: string | null
          next_run_at?: string | null
          property_id?: string | null
          provider?: Database["public"]["Enums"]["imobi_provider"] | null
          publication_intent_revision?: number | null
          recovery_attempts?: number | null
          requested_by?: string | null
          requested_revision?: number | null
          snapshot_at?: string | null
          status?:
            | Database["public"]["Enums"]["property_sync_job_status"]
            | null
          superseded_by?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      backup_20260923_targets_trigger_def: {
        Row: {
          def: string | null
          saved_at: string | null
        }
        ComputedFields: never
        Insert: {
          def?: string | null
          saved_at?: string | null
        }
        Update: {
          def?: string | null
          saved_at?: string | null
        }
        Relationships: []
      }
      billing_account_events: {
        Row: {
          account_id: string
          actor: string | null
          created_at: string
          detalhe: NonNullable<Json>
          id: string
          mensagem: string | null
          ok: boolean
          tipo: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          actor?: string | null
          created_at?: string
          detalhe?: NonNullable<Json>
          id?: string
          mensagem?: string | null
          ok: boolean
          tipo: string
        }
        Update: {
          account_id?: string
          actor?: string | null
          created_at?: string
          detalhe?: NonNullable<Json>
          id?: string
          mensagem?: string | null
          ok?: boolean
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_account_events_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "billing_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_accounts: {
        Row: {
          ambiente: string
          apelido: string
          autenticado_em: string | null
          beneficiario_mascara: string | null
          brand: string
          configurado: boolean
          consulta_ok_em: string | null
          cooperativa_mascara: string | null
          created_at: string
          emissao_habilitada: boolean
          encargos: NonNullable<Json>
          id: string
          liberado_em: string | null
          liberado_por: string | null
          posto_mascara: string | null
          provider: string
          ultimo_teste_em: string | null
          ultimo_teste_mensagem: string | null
          ultimo_teste_ok: boolean | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ambiente: string
          apelido?: string
          autenticado_em?: string | null
          beneficiario_mascara?: string | null
          brand: string
          configurado?: boolean
          consulta_ok_em?: string | null
          cooperativa_mascara?: string | null
          created_at?: string
          emissao_habilitada?: boolean
          encargos?: NonNullable<Json>
          id?: string
          liberado_em?: string | null
          liberado_por?: string | null
          posto_mascara?: string | null
          provider?: string
          ultimo_teste_em?: string | null
          ultimo_teste_mensagem?: string | null
          ultimo_teste_ok?: boolean | null
          updated_at?: string
        }
        Update: {
          ambiente?: string
          apelido?: string
          autenticado_em?: string | null
          beneficiario_mascara?: string | null
          brand?: string
          configurado?: boolean
          consulta_ok_em?: string | null
          cooperativa_mascara?: string | null
          created_at?: string
          emissao_habilitada?: boolean
          encargos?: NonNullable<Json>
          id?: string
          liberado_em?: string | null
          liberado_por?: string | null
          posto_mascara?: string | null
          provider?: string
          ultimo_teste_em?: string | null
          ultimo_teste_mensagem?: string | null
          ultimo_teste_ok?: boolean | null
          updated_at?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          approximate_income: number | null
          assigned_broker_id: string | null
          assigned_broker_name: string | null
          bedrooms: string | null
          brand: string
          client_type: string
          contact_preference: string
          created_at: string
          created_by: string
          document: string | null
          email: string | null
          full_name: string
          id: string
          lead_origin: string
          max_budget: number | null
          min_budget: number | null
          neighborhood: string | null
          next_follow_up_at: string | null
          next_step: string | null
          notes: string | null
          phone: string
          profession: string | null
          property_type: string
          purpose: string
          restrictions: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approximate_income?: number | null
          assigned_broker_id?: string | null
          assigned_broker_name?: string | null
          bedrooms?: string | null
          brand?: string
          client_type?: string
          contact_preference?: string
          created_at?: string
          created_by?: string
          document?: string | null
          email?: string | null
          full_name: string
          id?: string
          lead_origin?: string
          max_budget?: number | null
          min_budget?: number | null
          neighborhood?: string | null
          next_follow_up_at?: string | null
          next_step?: string | null
          notes?: string | null
          phone?: string
          profession?: string | null
          property_type?: string
          purpose?: string
          restrictions?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          approximate_income?: number | null
          assigned_broker_id?: string | null
          assigned_broker_name?: string | null
          bedrooms?: string | null
          brand?: string
          client_type?: string
          contact_preference?: string
          created_at?: string
          created_by?: string
          document?: string | null
          email?: string | null
          full_name?: string
          id?: string
          lead_origin?: string
          max_budget?: number | null
          min_budget?: number | null
          neighborhood?: string | null
          next_follow_up_at?: string | null
          next_step?: string | null
          notes?: string | null
          phone?: string
          profession?: string | null
          property_type?: string
          purpose?: string
          restrictions?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      cordial_site_audit: {
        Row: {
          action: string
          actor: string | null
          after_value: Json | null
          before_value: Json | null
          created_at: string
          entity: string
          entity_id: string
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          after_value?: Json | null
          before_value?: Json | null
          created_at?: string
          entity: string
          entity_id: string
          id?: never
        }
        Update: {
          action?: string
          actor?: string | null
          after_value?: Json | null
          before_value?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string
          id?: never
        }
        Relationships: []
      }
      cordial_site_featured_events: {
        Row: {
          created_at: string
          detail: NonNullable<Json>
          id: number
          kind: string
          photo_id: string | null
          week_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          kind: string
          photo_id?: string | null
          week_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          kind?: string
          photo_id?: string | null
          week_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cordial_site_featured_events_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_featured_authorized_photos"
            referencedColumns: ["photo_id"]
          },
          {
            foreignKeyName: "cordial_site_featured_events_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_featured_photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cordial_site_featured_events_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_featured_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      cordial_site_featured_items: {
        Row: {
          expected_photos: number
          id: string
          property_id: string
          public_id: string
          slot: number
          week_id: string
        }
        ComputedFields: never
        Insert: {
          expected_photos: number
          id?: string
          property_id: string
          public_id: string
          slot: number
          week_id: string
        }
        Update: {
          expected_photos?: number
          id?: string
          property_id?: string
          public_id?: string
          slot?: number
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cordial_site_featured_items_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_featured_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      cordial_site_featured_photos: {
        Row: {
          attempts: number
          checksum: string | null
          error: string | null
          height: number | null
          id: string
          item_id: string
          lease: string | null
          lease_until: string | null
          media_id: string
          media_version: string
          model: string | null
          ordinal: number
          parameters: Json | null
          prepared_at: string | null
          publication_reused: boolean
          source_position: number
          state: string
          storage_prefix: string | null
          treatment_version: string | null
          variants: NonNullable<Json>
          width: number | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          checksum?: string | null
          error?: string | null
          height?: number | null
          id?: string
          item_id: string
          lease?: string | null
          lease_until?: string | null
          media_id: string
          media_version: string
          model?: string | null
          ordinal: number
          parameters?: Json | null
          prepared_at?: string | null
          publication_reused?: boolean
          source_position: number
          state?: string
          storage_prefix?: string | null
          treatment_version?: string | null
          variants?: NonNullable<Json>
          width?: number | null
        }
        Update: {
          attempts?: number
          checksum?: string | null
          error?: string | null
          height?: number | null
          id?: string
          item_id?: string
          lease?: string | null
          lease_until?: string | null
          media_id?: string
          media_version?: string
          model?: string | null
          ordinal?: number
          parameters?: Json | null
          prepared_at?: string | null
          publication_reused?: boolean
          source_position?: number
          state?: string
          storage_prefix?: string | null
          treatment_version?: string | null
          variants?: NonNullable<Json>
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cordial_site_featured_photos_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_featured_items"
            referencedColumns: ["id"]
          },
        ]
      }
      cordial_site_featured_weeks: {
        Row: {
          active_from: string | null
          active_until: string | null
          approval_basis: NonNullable<Json>
          approved_at: string
          approved_by: string | null
          created_at: string
          expected_items: number
          id: string
          state: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          active_from?: string | null
          active_until?: string | null
          approval_basis: NonNullable<Json>
          approved_at: string
          approved_by?: string | null
          created_at?: string
          expected_items: number
          id?: string
          state?: string
          week_start: string
        }
        Update: {
          active_from?: string | null
          active_until?: string | null
          approval_basis?: NonNullable<Json>
          approved_at?: string
          approved_by?: string | null
          created_at?: string
          expected_items?: number
          id?: string
          state?: string
          week_start?: string
        }
        Relationships: []
      }
      cordial_site_leads: {
        Row: {
          attendance_id: string | null
          campaign: NonNullable<Json>
          city: string | null
          consent_at: string
          created_at: string
          email: string | null
          entry_path: string
          fingerprint: string
          id: string
          kind: string
          message: string
          name: string
          operation: string | null
          phone: string
          privacy_version: string
          property_id: string | null
          property_type: string | null
          public_reference: string | null
          request_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attendance_id?: string | null
          campaign?: NonNullable<Json>
          city?: string | null
          consent_at?: string
          created_at?: string
          email?: string | null
          entry_path: string
          fingerprint: string
          id?: string
          kind: string
          message: string
          name: string
          operation?: string | null
          phone: string
          privacy_version: string
          property_id?: string | null
          property_type?: string | null
          public_reference?: string | null
          request_id: string
          status?: string
        }
        Update: {
          attendance_id?: string | null
          campaign?: NonNullable<Json>
          city?: string | null
          consent_at?: string
          created_at?: string
          email?: string | null
          entry_path?: string
          fingerprint?: string
          id?: string
          kind?: string
          message?: string
          name?: string
          operation?: string | null
          phone?: string
          privacy_version?: string
          property_id?: string | null
          property_type?: string | null
          public_reference?: string | null
          request_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "cordial_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cordial_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cordial_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      cordial_site_media: {
        Row: {
          approved_at: string
          approved_by: string | null
          approved_signature: string
          id: string
          image_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          approved_by?: string | null
          approved_signature: string
          id?: string
          image_id: string
        }
        Update: {
          approved_at?: string
          approved_by?: string | null
          approved_signature?: string
          id?: string
          image_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cordial_site_media_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: true
            referencedRelation: "property_images"
            referencedColumns: ["id"]
          },
        ]
      }
      cordial_site_pages: {
        Row: {
          body: string
          kind: string
          published: boolean
          published_at: string | null
          slug: string
          summary: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          kind?: string
          published?: boolean
          published_at?: string | null
          slug: string
          summary?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          kind?: string
          published?: boolean
          published_at?: string | null
          slug?: string
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      cordial_site_publications: {
        Row: {
          admin_release_at: string | null
          admin_release_by: string | null
          admin_release_reason: string | null
          area_units_confirmed: boolean
          availability_confirmed: boolean
          cordial_authorized: boolean
          decision_at: string | null
          decision_by: string | null
          decision_revision: number | null
          decision_source: string | null
          own_decision: string | null
          property_id: string
          public_id: string
          public_reference: string
          published_at: string | null
          reviewed_by: string | null
          reviewed_content_hash: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_release_at?: string | null
          admin_release_by?: string | null
          admin_release_reason?: string | null
          area_units_confirmed?: boolean
          availability_confirmed?: boolean
          cordial_authorized?: boolean
          decision_at?: string | null
          decision_by?: string | null
          decision_revision?: number | null
          decision_source?: string | null
          own_decision?: string | null
          property_id: string
          public_id?: string
          public_reference: string
          published_at?: string | null
          reviewed_by?: string | null
          reviewed_content_hash?: string | null
          state?: string
          updated_at?: string
        }
        Update: {
          admin_release_at?: string | null
          admin_release_by?: string | null
          admin_release_reason?: string | null
          area_units_confirmed?: boolean
          availability_confirmed?: boolean
          cordial_authorized?: boolean
          decision_at?: string | null
          decision_by?: string | null
          decision_revision?: number | null
          decision_source?: string | null
          own_decision?: string | null
          property_id?: string
          public_id?: string
          public_reference?: string
          published_at?: string | null
          reviewed_by?: string | null
          reviewed_content_hash?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cordial_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cordial_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cordial_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      cordial_site_rate_limits: {
        Row: {
          bucket: string
          expires_at: string
          hits: number
        }
        ComputedFields: never
        Insert: {
          bucket: string
          expires_at: string
          hits: number
        }
        Update: {
          bucket?: string
          expires_at?: string
          hits?: number
        }
        Relationships: []
      }
      cordial_site_redirects: {
        Row: {
          confirmed_at: string
          confirmed_by: string | null
          old_path: string
          publication_id: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string
          confirmed_by?: string | null
          old_path: string
          publication_id: string
        }
        Update: {
          confirmed_at?: string
          confirmed_by?: string | null
          old_path?: string
          publication_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cordial_site_redirects_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_authorized_videos"
            referencedColumns: ["public_id"]
          },
          {
            foreignKeyName: "cordial_site_redirects_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["public_id"]
          },
          {
            foreignKeyName: "cordial_site_redirects_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["public_id"]
          },
          {
            foreignKeyName: "cordial_site_redirects_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_legacy_photo_media"
            referencedColumns: ["public_id"]
          },
          {
            foreignKeyName: "cordial_site_redirects_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_publications"
            referencedColumns: ["public_id"]
          },
        ]
      }
      cordial_site_responsibles: {
        Row: {
          active: boolean
          display_name: string
          display_role: string
          photo_url: string | null
          profile_id: string
          reviewed_by: string | null
          updated_at: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          display_name: string
          display_role?: string
          photo_url?: string | null
          profile_id: string
          reviewed_by?: string | null
          updated_at?: string
          whatsapp: string
        }
        Update: {
          active?: boolean
          display_name?: string
          display_role?: string
          photo_url?: string | null
          profile_id?: string
          reviewed_by?: string | null
          updated_at?: string
          whatsapp?: string
        }
        Relationships: []
      }
      cordial_site_settings: {
        Row: {
          content: NonNullable<Json>
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          id?: boolean
          updated_at?: string
        }
        Update: {
          content?: NonNullable<Json>
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      cordial_site_showcase_attempts: {
        Row: {
          attempt_no: number
          finished_at: string | null
          id: string
          message: string | null
          outcome: string | null
          requested_by: string | null
          started_at: string
          week_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_no: number
          finished_at?: string | null
          id?: string
          message?: string | null
          outcome?: string | null
          requested_by?: string | null
          started_at?: string
          week_id: string
        }
        Update: {
          attempt_no?: number
          finished_at?: string | null
          id?: string
          message?: string | null
          outcome?: string | null
          requested_by?: string | null
          started_at?: string
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cordial_site_showcase_attempts_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_showcase_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      cordial_site_showcase_lock: {
        Row: {
          id: boolean
          lease: string | null
          lease_until: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          lease?: string | null
          lease_until?: string | null
        }
        Update: {
          id?: boolean
          lease?: string | null
          lease_until?: string | null
        }
        Relationships: []
      }
      cordial_site_showcase_settings: {
        Row: {
          activate_hour: number
          featured_policy: Json | null
          id: boolean
          last_run_at: string | null
          last_run_summary: string | null
          paused: boolean
          prepare_dow: number
          prepare_hour: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activate_hour?: number
          featured_policy?: Json | null
          id?: boolean
          last_run_at?: string | null
          last_run_summary?: string | null
          paused?: boolean
          prepare_dow?: number
          prepare_hour?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activate_hour?: number
          featured_policy?: Json | null
          id?: boolean
          last_run_at?: string | null
          last_run_summary?: string | null
          paused?: boolean
          prepare_dow?: number
          prepare_hour?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      cordial_site_showcase_weeks: {
        Row: {
          active_from: string | null
          active_until: string | null
          approved_at: string | null
          approved_by: string | null
          attempts: number
          checksum: string | null
          created_at: string
          created_by: string | null
          error: string | null
          focal_x: number
          focal_y: number
          height: number | null
          id: string
          lease: string | null
          lease_until: string | null
          media_id: string
          media_version: string
          model: string | null
          prompt_version: string | null
          property_id: string
          public_id: string
          score: number | null
          score_reason: string | null
          source: string
          state: string
          storage_path: string | null
          updated_at: string
          use_original: boolean
          week_start: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          active_from?: string | null
          active_until?: string | null
          approved_at?: string | null
          approved_by?: string | null
          attempts?: number
          checksum?: string | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          focal_x?: number
          focal_y?: number
          height?: number | null
          id?: string
          lease?: string | null
          lease_until?: string | null
          media_id: string
          media_version: string
          model?: string | null
          prompt_version?: string | null
          property_id: string
          public_id: string
          score?: number | null
          score_reason?: string | null
          source?: string
          state?: string
          storage_path?: string | null
          updated_at?: string
          use_original?: boolean
          week_start: string
          width?: number | null
        }
        Update: {
          active_from?: string | null
          active_until?: string | null
          approved_at?: string | null
          approved_by?: string | null
          attempts?: number
          checksum?: string | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          focal_x?: number
          focal_y?: number
          height?: number | null
          id?: string
          lease?: string | null
          lease_until?: string | null
          media_id?: string
          media_version?: string
          model?: string | null
          prompt_version?: string | null
          property_id?: string
          public_id?: string
          score?: number | null
          score_reason?: string | null
          source?: string
          state?: string
          storage_path?: string | null
          updated_at?: string
          use_original?: boolean
          week_start?: string
          width?: number | null
        }
        Relationships: []
      }
      cordial_site_tours: {
        Row: {
          approved: boolean
          measured_height: number
          measured_width: number
          media_id: string
          property_id: string
          reviewed_by: string
          signature: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          measured_height: number
          measured_width: number
          media_id: string
          property_id: string
          reviewed_by: string
          signature: string
          type?: string
          updated_at?: string
        }
        Update: {
          approved?: boolean
          measured_height?: number
          measured_width?: number
          media_id?: string
          property_id?: string
          reviewed_by?: string
          signature?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cordial_site_tours_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_legacy_photo_media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cordial_site_tours_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cordial_site_tours_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_tours_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_tours_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cordial_site_tours_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_tours_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "cordial_site_tours_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cordial_site_tours_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      cordial_site_video_assets: {
        Row: {
          approved: boolean
          duration_seconds: number | null
          error_code: string | null
          height: number | null
          id: string
          output_version: string | null
          processed_storage_path: string | null
          processing_token: string | null
          processing_until: string | null
          reviewed_by: string | null
          size_bytes: number | null
          source_signature: string
          state: string
          updated_at: string
          video_id: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          duration_seconds?: number | null
          error_code?: string | null
          height?: number | null
          id?: string
          output_version?: string | null
          processed_storage_path?: string | null
          processing_token?: string | null
          processing_until?: string | null
          reviewed_by?: string | null
          size_bytes?: number | null
          source_signature: string
          state?: string
          updated_at?: string
          video_id: string
          width?: number | null
        }
        Update: {
          approved?: boolean
          duration_seconds?: number | null
          error_code?: string | null
          height?: number | null
          id?: string
          output_version?: string | null
          processed_storage_path?: string | null
          processing_token?: string | null
          processing_until?: string | null
          reviewed_by?: string | null
          size_bytes?: number | null
          source_signature?: string
          state?: string
          updated_at?: string
          video_id?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cordial_site_video_assets_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: true
            referencedRelation: "property_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      email_dispatch_claims: {
        Row: {
          claim_key: string
          created_at: string
          error_message: string | null
          source: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          claim_key: string
          created_at?: string
          error_message?: string | null
          source: string
          status?: string
          updated_at?: string
        }
        Update: {
          claim_key?: string
          created_at?: string
          error_message?: string | null
          source?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_logs: {
        Row: {
          attendance_id: string
          created_at: string
          created_by: string | null
          email_type: string
          error_message: string | null
          id: string
          provider: string | null
          provider_message_id: string | null
          recipient_email: string | null
          sent_at: string | null
          status: string
          subject: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attendance_id: string
          created_at?: string
          created_by?: string | null
          email_type: string
          error_message?: string | null
          id?: string
          provider?: string | null
          provider_message_id?: string | null
          recipient_email?: string | null
          sent_at?: string | null
          status: string
          subject?: string | null
          updated_at?: string
        }
        Update: {
          attendance_id?: string
          created_at?: string
          created_by?: string | null
          email_type?: string
          error_message?: string | null
          id?: string
          provider?: string | null
          provider_message_id?: string | null
          recipient_email?: string | null
          sent_at?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_logs_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendances"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      financeiro_lancamentos: {
        Row: {
          categoria: string
          corretor_id: string | null
          created_at: string
          data_competencia: string
          data_pagamento: string | null
          deleted_at: string | null
          descricao: string
          id: string
          imobiliaria: string
          observacoes: string | null
          origem: string | null
          origem_id: string | null
          origem_ref: string | null
          status: string
          tipo: string
          updated_at: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria: string
          corretor_id?: string | null
          created_at?: string
          data_competencia: string
          data_pagamento?: string | null
          deleted_at?: string | null
          descricao: string
          id?: string
          imobiliaria: string
          observacoes?: string | null
          origem?: string | null
          origem_id?: string | null
          origem_ref?: string | null
          status?: string
          tipo: string
          updated_at?: string
          user_id: string
          valor: number
        }
        Update: {
          categoria?: string
          corretor_id?: string | null
          created_at?: string
          data_competencia?: string
          data_pagamento?: string | null
          deleted_at?: string | null
          descricao?: string
          id?: string
          imobiliaria?: string
          observacoes?: string | null
          origem?: string | null
          origem_id?: string | null
          origem_ref?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          user_id?: string
          valor?: number
        }
        Relationships: []
      }
      financeiro_sheet_config: {
        Row: {
          created_at: string
          header_row: number
          id: string
          last_import_at: string | null
          last_import_count: number | null
          range: string
          sheet_name: string
          spreadsheet_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          header_row?: number
          id?: string
          last_import_at?: string | null
          last_import_count?: number | null
          range?: string
          sheet_name?: string
          spreadsheet_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          header_row?: number
          id?: string
          last_import_at?: string | null
          last_import_count?: number | null
          range?: string
          sheet_name?: string
          spreadsheet_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      financeiro_sync_log: {
        Row: {
          config_id: string | null
          created_at: string
          duration_ms: number | null
          error_message: string | null
          errors: NonNullable<Json>
          id: string
          inserted: number
          ok: boolean
          ran_at: string
          skipped: number
          soft_deleted: number
          triggered_by: string
          updated: number
        }
        ComputedFields: never
        Insert: {
          config_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          errors?: NonNullable<Json>
          id?: string
          inserted?: number
          ok?: boolean
          ran_at?: string
          skipped?: number
          soft_deleted?: number
          triggered_by?: string
          updated?: number
        }
        Update: {
          config_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          errors?: NonNullable<Json>
          id?: string
          inserted?: number
          ok?: boolean
          ran_at?: string
          skipped?: number
          soft_deleted?: number
          triggered_by?: string
          updated?: number
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_sync_log_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "financeiro_sheet_config"
            referencedColumns: ["id"]
          },
        ]
      }
      google_ad_commands: {
        Row: {
          actor_id: string
          draft_id: string
          draft_revision: number
          error_code: string | null
          evidence: Json | null
          external_campaign_id: string | null
          id: string
          local_campaign_id: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          draft_id: string
          draft_revision: number
          error_code?: string | null
          evidence?: Json | null
          external_campaign_id?: string | null
          id?: string
          local_campaign_id?: string | null
          state: string
          updated_at?: string
        }
        Update: {
          actor_id?: string
          draft_id?: string
          draft_revision?: number
          error_code?: string | null
          evidence?: Json | null
          external_campaign_id?: string | null
          id?: string
          local_campaign_id?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_ad_commands_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "google_ad_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "google_ad_commands_local_campaign_id_fkey"
            columns: ["local_campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      google_ad_drafts: {
        Row: {
          account_id: string
          connection_id: string
          created_by: string
          id: string
          imobiliaria: string
          payload: NonNullable<Json>
          revision: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          connection_id: string
          created_by: string
          id?: string
          imobiliaria: string
          payload: NonNullable<Json>
          revision?: number
          updated_at?: string
        }
        Update: {
          account_id?: string
          connection_id?: string
          created_by?: string
          id?: string
          imobiliaria?: string
          payload?: NonNullable<Json>
          revision?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_ad_drafts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "ad_platform_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_connections: {
        Row: {
          access_token: string
          calendar_id: string
          created_at: string
          expires_at: string
          google_email: string
          last_error: string | null
          refresh_token: string
          scope: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          calendar_id?: string
          created_at?: string
          expires_at: string
          google_email: string
          last_error?: string | null
          refresh_token: string
          scope?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          calendar_id?: string
          created_at?: string
          expires_at?: string
          google_email?: string
          last_error?: string | null
          refresh_token?: string
          scope?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      inspection_documents: {
        Row: {
          byte_size: number
          created_at: string
          created_by: string
          external_file_name: string | null
          external_inspected_on: string | null
          external_object_id: string | null
          external_source_id: string | null
          id: string
          inspection_id: string
          origin: string
          sha256: string
          snapshot: Json | null
          storage_path: string
          version: number
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          created_at?: string
          created_by: string
          external_file_name?: string | null
          external_inspected_on?: string | null
          external_object_id?: string | null
          external_source_id?: string | null
          id?: string
          inspection_id: string
          origin?: string
          sha256: string
          snapshot?: Json | null
          storage_path: string
          version: number
        }
        Update: {
          byte_size?: number
          created_at?: string
          created_by?: string
          external_file_name?: string | null
          external_inspected_on?: string | null
          external_object_id?: string | null
          external_source_id?: string | null
          id?: string
          inspection_id?: string
          origin?: string
          sha256?: string
          snapshot?: Json | null
          storage_path?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "inspection_documents_external_source_id_fkey"
            columns: ["external_source_id"]
            isOneToOne: false
            referencedRelation: "rental_contract_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_documents_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection_events: {
        Row: {
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          event: string
          id: string
          inspection_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event: string
          id?: string
          inspection_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event?: string
          id?: string
          inspection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspection_events_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection_items: {
        Row: {
          category: string
          color: string | null
          created_at: string
          damage: string | null
          id: string
          inspection_id: string
          material: string | null
          name: string
          notes: string | null
          position: number
          quantity: number | null
          revision: number
          room_id: string
          state: string
          untested_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          color?: string | null
          created_at?: string
          damage?: string | null
          id?: string
          inspection_id: string
          material?: string | null
          name: string
          notes?: string | null
          position?: number
          quantity?: number | null
          revision?: number
          room_id: string
          state?: string
          untested_reason?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          color?: string | null
          created_at?: string
          damage?: string | null
          id?: string
          inspection_id?: string
          material?: string | null
          name?: string
          notes?: string | null
          position?: number
          quantity?: number | null
          revision?: number
          room_id?: string
          state?: string
          untested_reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspection_items_room_id_inspection_id_fkey"
            columns: ["room_id", "inspection_id"]
            isOneToOne: false
            referencedRelation: "inspection_rooms"
            referencedColumns: ["id", "inspection_id"]
          },
        ]
      }
      inspection_media: {
        Row: {
          caption: string | null
          client_key: string
          created_at: string
          created_by: string
          height: number | null
          id: string
          inspection_id: string
          item_id: string | null
          meter: string | null
          mime: string
          position: number
          revision: number
          room_id: string
          size_bytes: number
          status: string
          storage_path: string
          taken_at: string | null
          time_source: string
          updated_at: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          client_key: string
          created_at?: string
          created_by?: string
          height?: number | null
          id?: string
          inspection_id: string
          item_id?: string | null
          meter?: string | null
          mime: string
          position?: number
          revision?: number
          room_id: string
          size_bytes: number
          status?: string
          storage_path: string
          taken_at?: string | null
          time_source?: string
          updated_at?: string
          width?: number | null
        }
        Update: {
          caption?: string | null
          client_key?: string
          created_at?: string
          created_by?: string
          height?: number | null
          id?: string
          inspection_id?: string
          item_id?: string | null
          meter?: string | null
          mime?: string
          position?: number
          revision?: number
          room_id?: string
          size_bytes?: number
          status?: string
          storage_path?: string
          taken_at?: string | null
          time_source?: string
          updated_at?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inspection_media_item_id_room_id_fkey"
            columns: ["item_id", "room_id"]
            isOneToOne: false
            referencedRelation: "inspection_items"
            referencedColumns: ["id", "room_id"]
          },
          {
            foreignKeyName: "inspection_media_room_id_inspection_id_fkey"
            columns: ["room_id", "inspection_id"]
            isOneToOne: false
            referencedRelation: "inspection_rooms"
            referencedColumns: ["id", "inspection_id"]
          },
        ]
      }
      inspection_notes: {
        Row: {
          approved_text: string | null
          audio_mime: string | null
          audio_path: string | null
          audio_seconds: number | null
          client_key: string
          created_at: string
          created_by: string
          id: string
          inspection_id: string
          item_id: string | null
          revision: number
          room_id: string
          source: string
          status: string
          suggestion: Json | null
          transcript_original: string | null
          transcription_attempts: number
          transcription_error: string | null
          transcription_lease_token: string | null
          transcription_lease_until: string | null
          transcription_next_at: string | null
          transcription_state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_text?: string | null
          audio_mime?: string | null
          audio_path?: string | null
          audio_seconds?: number | null
          client_key: string
          created_at?: string
          created_by?: string
          id?: string
          inspection_id: string
          item_id?: string | null
          revision?: number
          room_id: string
          source: string
          status?: string
          suggestion?: Json | null
          transcript_original?: string | null
          transcription_attempts?: number
          transcription_error?: string | null
          transcription_lease_token?: string | null
          transcription_lease_until?: string | null
          transcription_next_at?: string | null
          transcription_state?: string | null
          updated_at?: string
        }
        Update: {
          approved_text?: string | null
          audio_mime?: string | null
          audio_path?: string | null
          audio_seconds?: number | null
          client_key?: string
          created_at?: string
          created_by?: string
          id?: string
          inspection_id?: string
          item_id?: string | null
          revision?: number
          room_id?: string
          source?: string
          status?: string
          suggestion?: Json | null
          transcript_original?: string | null
          transcription_attempts?: number
          transcription_error?: string | null
          transcription_lease_token?: string | null
          transcription_lease_until?: string | null
          transcription_next_at?: string | null
          transcription_state?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspection_notes_item_id_room_id_fkey"
            columns: ["item_id", "room_id"]
            isOneToOne: false
            referencedRelation: "inspection_items"
            referencedColumns: ["id", "room_id"]
          },
          {
            foreignKeyName: "inspection_notes_room_id_inspection_id_fkey"
            columns: ["room_id", "inspection_id"]
            isOneToOne: false
            referencedRelation: "inspection_rooms"
            referencedColumns: ["id", "inspection_id"]
          },
        ]
      }
      inspection_pdf_photo_copies: {
        Row: {
          byte_size: number
          jpeg_base64: string
          media_id: string
          prepared_at: string
          profile: string
          source_version: string
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          jpeg_base64: string
          media_id: string
          prepared_at?: string
          profile: string
          source_version: string
        }
        Update: {
          byte_size?: number
          jpeg_base64?: string
          media_id?: string
          prepared_at?: string
          profile?: string
          source_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspection_pdf_photo_copies_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "inspection_media"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection_rooms: {
        Row: {
          created_at: string
          id: string
          inspection_id: string
          kind: string
          name: string
          no_photo_reason: string | null
          position: number
          revision: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inspection_id: string
          kind?: string
          name: string
          no_photo_reason?: string | null
          position?: number
          revision?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          inspection_id?: string
          kind?: string
          name?: string
          no_photo_reason?: string | null
          position?: number
          revision?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspection_rooms_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      inspections: {
        Row: {
          agency: string
          cleaning: string
          completed_at: string | null
          conclusion: string | null
          created_at: string
          created_by: string
          current_version: number
          entry_inspection_id: string | null
          furnished: string
          general_notes: string | null
          id: string
          inspected_at: string | null
          keys: NonNullable<Json>
          kind: string
          meters: NonNullable<Json>
          numero: number
          participants: NonNullable<Json>
          plan_confirmed: boolean
          property_id: string | null
          property_snapshot: NonNullable<Json>
          rental_contract_id: string | null
          rental_kind: string | null
          rental_property_id: string | null
          responsible_id: string
          responsible_name: string | null
          revision: number
          status: string
          term_address: string | null
          term_city: string | null
          term_conditions: NonNullable<Json>
          term_purpose: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency?: string
          cleaning?: string
          completed_at?: string | null
          conclusion?: string | null
          created_at?: string
          created_by?: string
          current_version?: number
          entry_inspection_id?: string | null
          furnished?: string
          general_notes?: string | null
          id?: string
          inspected_at?: string | null
          keys?: NonNullable<Json>
          kind: string
          meters?: NonNullable<Json>
          numero?: never
          participants?: NonNullable<Json>
          plan_confirmed?: boolean
          property_id?: string | null
          property_snapshot: NonNullable<Json>
          rental_contract_id?: string | null
          rental_kind?: string | null
          rental_property_id?: string | null
          responsible_id: string
          responsible_name?: string | null
          revision?: number
          status?: string
          term_address?: string | null
          term_city?: string | null
          term_conditions?: NonNullable<Json>
          term_purpose?: string | null
          updated_at?: string
        }
        Update: {
          agency?: string
          cleaning?: string
          completed_at?: string | null
          conclusion?: string | null
          created_at?: string
          created_by?: string
          current_version?: number
          entry_inspection_id?: string | null
          furnished?: string
          general_notes?: string | null
          id?: string
          inspected_at?: string | null
          keys?: NonNullable<Json>
          kind?: string
          meters?: NonNullable<Json>
          numero?: never
          participants?: NonNullable<Json>
          plan_confirmed?: boolean
          property_id?: string | null
          property_snapshot?: NonNullable<Json>
          rental_contract_id?: string | null
          rental_kind?: string | null
          rental_property_id?: string | null
          responsible_id?: string
          responsible_name?: string | null
          revision?: number
          status?: string
          term_address?: string | null
          term_city?: string | null
          term_conditions?: NonNullable<Json>
          term_purpose?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspections_entry_inspection_id_fkey"
            columns: ["entry_inspection_id"]
            isOneToOne: false
            referencedRelation: "inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "inspections_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "inspections_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "inspections_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "inspections_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_rental_contract_id_fkey"
            columns: ["rental_contract_id"]
            isOneToOne: false
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_rental_property_id_fkey"
            columns: ["rental_property_id"]
            isOneToOne: false
            referencedRelation: "rental_properties"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_documents: {
        Row: {
          category: string
          created_at: string
          description: string | null
          file_name: string
          file_path: string
          id: string
          mime_type: string | null
          size_bytes: number | null
          title: string
          updated_at: string
          uploaded_by: string | null
          uploaded_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          file_name: string
          file_path: string
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          title: string
          updated_at?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          file_name?: string
          file_path?: string
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          title?: string
          updated_at?: string
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Relationships: []
      }
      marketing_action_grants: {
        Row: {
          action: string
          granted_at: string
          imobiliaria: string
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          granted_at?: string
          imobiliaria: string
          reason: string
          user_id: string
        }
        Update: {
          action?: string
          granted_at?: string
          imobiliaria?: string
          reason?: string
          user_id?: string
        }
        Relationships: []
      }
      marketing_campaigns: {
        Row: {
          ad_account_id: string | null
          canal: string
          connection_id: string | null
          created_at: string
          data_fim: string
          data_inicio: string
          diagnostico: string | null
          external_account_id: string | null
          external_campaign_id: string | null
          id: string
          imobiliaria: string
          investimento: number
          last_synced_at: string | null
          leads_esperados: number | null
          nome: string
          objetivo: string
          observacoes: string | null
          period_insights: Json | null
          platform: string | null
          provider_state: Json | null
          referencia_url: string | null
          responsavel: string | null
          source_url: string | null
          status: string
          sync_error: string | null
          sync_status: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ad_account_id?: string | null
          canal: string
          connection_id?: string | null
          created_at?: string
          data_fim: string
          data_inicio: string
          diagnostico?: string | null
          external_account_id?: string | null
          external_campaign_id?: string | null
          id?: string
          imobiliaria: string
          investimento?: number
          last_synced_at?: string | null
          leads_esperados?: number | null
          nome: string
          objetivo: string
          observacoes?: string | null
          period_insights?: Json | null
          platform?: string | null
          provider_state?: Json | null
          referencia_url?: string | null
          responsavel?: string | null
          source_url?: string | null
          status?: string
          sync_error?: string | null
          sync_status?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          ad_account_id?: string | null
          canal?: string
          connection_id?: string | null
          created_at?: string
          data_fim?: string
          data_inicio?: string
          diagnostico?: string | null
          external_account_id?: string | null
          external_campaign_id?: string | null
          id?: string
          imobiliaria?: string
          investimento?: number
          last_synced_at?: string | null
          leads_esperados?: number | null
          nome?: string
          objetivo?: string
          observacoes?: string | null
          period_insights?: Json | null
          platform?: string | null
          provider_state?: Json | null
          referencia_url?: string | null
          responsavel?: string | null
          source_url?: string | null
          status?: string
          sync_error?: string | null
          sync_status?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaigns_ad_account_id_fkey"
            columns: ["ad_account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_campaigns_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "ad_platform_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_daily_metrics: {
        Row: {
          accesses: number
          attributed_leads: number | null
          campaign_id: string
          clicks: number
          conversion_event: string | null
          conversions: number | null
          cpc: number | null
          cpm: number | null
          created_at: string
          ctr: number | null
          data: string
          frequency: number | null
          id: string
          impressions: number | null
          investimento: number
          landing_page_views: number | null
          lead_action_type: string | null
          leads: number
          metric_source: string
          provider_actions: Json | null
          reach: number | null
          spend: number | null
          updated_at: string
          user_id: string
          views: number
        }
        ComputedFields: never
        Insert: {
          accesses?: number
          attributed_leads?: number | null
          campaign_id: string
          clicks?: number
          conversion_event?: string | null
          conversions?: number | null
          cpc?: number | null
          cpm?: number | null
          created_at?: string
          ctr?: number | null
          data: string
          frequency?: number | null
          id?: string
          impressions?: number | null
          investimento?: number
          landing_page_views?: number | null
          lead_action_type?: string | null
          leads?: number
          metric_source?: string
          provider_actions?: Json | null
          reach?: number | null
          spend?: number | null
          updated_at?: string
          user_id: string
          views?: number
        }
        Update: {
          accesses?: number
          attributed_leads?: number | null
          campaign_id?: string
          clicks?: number
          conversion_event?: string | null
          conversions?: number | null
          cpc?: number | null
          cpm?: number | null
          created_at?: string
          ctr?: number | null
          data?: string
          frequency?: number | null
          id?: string
          impressions?: number | null
          investimento?: number
          landing_page_views?: number | null
          lead_action_type?: string | null
          leads?: number
          metric_source?: string
          provider_actions?: Json | null
          reach?: number | null
          spend?: number | null
          updated_at?: string
          user_id?: string
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "marketing_daily_metrics_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_reports: {
        Row: {
          attempts: number
          author_id: string
          completed_at: string | null
          created_at: string
          error_code: string | null
          fence: number
          financial: boolean
          id: string
          imobiliaria: string
          kind: string
          lease_until: string | null
          next_attempt_at: string
          row_count: number
          scope: NonNullable<Json>
          snapshot: NonNullable<Json>
          snapshot_hash: string
          status: string
          storage_path: string | null
          version: number
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          author_id: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          fence?: number
          financial: boolean
          id?: string
          imobiliaria: string
          kind: string
          lease_until?: string | null
          next_attempt_at?: string
          row_count: number
          scope: NonNullable<Json>
          snapshot: NonNullable<Json>
          snapshot_hash: string
          status?: string
          storage_path?: string | null
          version?: number
          worker_id?: string | null
        }
        Update: {
          attempts?: number
          author_id?: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          fence?: number
          financial?: boolean
          id?: string
          imobiliaria?: string
          kind?: string
          lease_until?: string | null
          next_attempt_at?: string
          row_count?: number
          scope?: NonNullable<Json>
          snapshot?: NonNullable<Json>
          snapshot_hash?: string
          status?: string
          storage_path?: string | null
          version?: number
          worker_id?: string | null
        }
        Relationships: []
      }
      meta_ad_command_events: {
        Row: {
          actor_id: string
          command_id: string
          created_at: string
          detail: NonNullable<Json>
          id: number
          stage: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          command_id: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          stage: string
        }
        Update: {
          actor_id?: string
          command_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_ad_command_events_command_id_fkey"
            columns: ["command_id"]
            isOneToOne: false
            referencedRelation: "meta_ad_commands"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_ad_commands: {
        Row: {
          actor_id: string
          connection_id: string
          created_at: string
          draft_id: string
          draft_revision: number
          fence: number
          id: string
          imobiliaria: string
          intent_key: string
          kind: string
          last_error: string | null
          lease_until: string | null
          payload: NonNullable<Json>
          state: string
          steps: NonNullable<Json>
          updated_at: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          connection_id: string
          created_at?: string
          draft_id: string
          draft_revision: number
          fence?: number
          id?: string
          imobiliaria: string
          intent_key: string
          kind: string
          last_error?: string | null
          lease_until?: string | null
          payload?: NonNullable<Json>
          state?: string
          steps?: NonNullable<Json>
          updated_at?: string
          worker_id?: string | null
        }
        Update: {
          actor_id?: string
          connection_id?: string
          created_at?: string
          draft_id?: string
          draft_revision?: number
          fence?: number
          id?: string
          imobiliaria?: string
          intent_key?: string
          kind?: string
          last_error?: string | null
          lease_until?: string | null
          payload?: NonNullable<Json>
          state?: string
          steps?: NonNullable<Json>
          updated_at?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meta_ad_commands_draft_id_connection_id_imobiliaria_fkey"
            columns: ["draft_id", "connection_id", "imobiliaria"]
            isOneToOne: false
            referencedRelation: "meta_ad_drafts"
            referencedColumns: ["id", "connection_id", "imobiliaria"]
          },
        ]
      }
      meta_ad_drafts: {
        Row: {
          account_id: string
          connection_id: string
          created_at: string
          created_by: string
          id: string
          imobiliaria: string
          page_id: string
          payload: NonNullable<Json>
          revision: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          connection_id: string
          created_at?: string
          created_by: string
          id?: string
          imobiliaria: string
          page_id: string
          payload: NonNullable<Json>
          revision?: number
          status?: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          connection_id?: string
          created_at?: string
          created_by?: string
          id?: string
          imobiliaria?: string
          page_id?: string
          payload?: NonNullable<Json>
          revision?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_ad_drafts_connection_id_imobiliaria_fkey"
            columns: ["connection_id", "imobiliaria"]
            isOneToOne: false
            referencedRelation: "ad_platform_connections"
            referencedColumns: ["id", "imobiliaria"]
          },
        ]
      }
      meta_ad_hierarchy: {
        Row: {
          account_id: string
          configured_status: string | null
          connection_id: string
          effective_status: string | null
          external_id: string
          imobiliaria: string
          level: string
          name: string
          parent_external_id: string | null
          read_at: string
          revision_hash: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          account_id: string
          configured_status?: string | null
          connection_id: string
          effective_status?: string | null
          external_id: string
          imobiliaria: string
          level: string
          name: string
          parent_external_id?: string | null
          read_at?: string
          revision_hash: string
          snapshot?: NonNullable<Json>
        }
        Update: {
          account_id?: string
          configured_status?: string | null
          connection_id?: string
          effective_status?: string | null
          external_id?: string
          imobiliaria?: string
          level?: string
          name?: string
          parent_external_id?: string | null
          read_at?: string
          revision_hash?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "meta_ad_hierarchy_connection_id_imobiliaria_fkey"
            columns: ["connection_id", "imobiliaria"]
            isOneToOne: false
            referencedRelation: "ad_platform_connections"
            referencedColumns: ["id", "imobiliaria"]
          },
        ]
      }
      meta_ad_pause_intents: {
        Row: {
          actor_id: string
          campaign_id: string
          checked_at: string | null
          connection_id: string
          created_at: string
          external_ad_id: string
          external_adset_id: string
          id: string
          revision: string
          state: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          campaign_id: string
          checked_at?: string | null
          connection_id: string
          created_at?: string
          external_ad_id: string
          external_adset_id: string
          id?: string
          revision: string
          state: string
        }
        Update: {
          actor_id?: string
          campaign_id?: string
          checked_at?: string | null
          connection_id?: string
          created_at?: string
          external_ad_id?: string
          external_adset_id?: string
          id?: string
          revision?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_ad_pause_intents_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_ad_pause_intents_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "ad_platform_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_entity_insights: {
        Row: {
          breakdown: NonNullable<Json>
          date_start: string
          date_stop: string
          entity_id: string
          job_id: string
          metrics: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          breakdown?: NonNullable<Json>
          date_start: string
          date_stop: string
          entity_id: string
          job_id: string
          metrics: NonNullable<Json>
        }
        Update: {
          breakdown?: NonNullable<Json>
          date_start?: string
          date_stop?: string
          entity_id?: string
          job_id?: string
          metrics?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "meta_entity_insights_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "meta_insight_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_insight_jobs: {
        Row: {
          account_id: string
          after_cursor: string | null
          api_version: string
          attempts: number
          attribution_requested: NonNullable<Json>
          breakdown: string
          campaign_id: string
          completed_at: string | null
          connection_id: string
          coverage: string
          created_at: string
          currency: string | null
          cursors: string[]
          diagnostics: Json | null
          error_code: string | null
          external_campaign_id: string
          grain: string
          id: string
          imobiliaria: string
          lease_until: string | null
          level: string
          next_attempt_at: string
          pages: number
          progress: number
          report_run_id: string | null
          requested_by: string
          since: string
          status: string
          timezone: string | null
          until: string
          updated_at: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          after_cursor?: string | null
          api_version: string
          attempts?: number
          attribution_requested?: NonNullable<Json>
          breakdown?: string
          campaign_id: string
          completed_at?: string | null
          connection_id: string
          coverage?: string
          created_at?: string
          currency?: string | null
          cursors?: string[]
          diagnostics?: Json | null
          error_code?: string | null
          external_campaign_id: string
          grain: string
          id?: string
          imobiliaria: string
          lease_until?: string | null
          level: string
          next_attempt_at?: string
          pages?: number
          progress?: number
          report_run_id?: string | null
          requested_by: string
          since: string
          status?: string
          timezone?: string | null
          until: string
          updated_at?: string
          worker_id?: string | null
        }
        Update: {
          account_id?: string
          after_cursor?: string | null
          api_version?: string
          attempts?: number
          attribution_requested?: NonNullable<Json>
          breakdown?: string
          campaign_id?: string
          completed_at?: string | null
          connection_id?: string
          coverage?: string
          created_at?: string
          currency?: string | null
          cursors?: string[]
          diagnostics?: Json | null
          error_code?: string | null
          external_campaign_id?: string
          grain?: string
          id?: string
          imobiliaria?: string
          lease_until?: string | null
          level?: string
          next_attempt_at?: string
          pages?: number
          progress?: number
          report_run_id?: string | null
          requested_by?: string
          since?: string
          status?: string
          timezone?: string | null
          until?: string
          updated_at?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meta_insight_jobs_campaign_id_connection_id_account_id_imo_fkey"
            columns: [
              "campaign_id",
              "connection_id",
              "account_id",
              "imobiliaria",
              "external_campaign_id",
            ]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: [
              "id",
              "connection_id",
              "external_account_id",
              "imobiliaria",
              "external_campaign_id",
            ]
          },
          {
            foreignKeyName: "meta_insight_jobs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_insight_jobs_connection_id_account_id_fkey"
            columns: ["connection_id", "account_id"]
            isOneToOne: false
            referencedRelation: "ad_accounts"
            referencedColumns: ["connection_id", "external_account_id"]
          },
          {
            foreignKeyName: "meta_insight_jobs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "ad_platform_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_lead_events: {
        Row: {
          id: string
          imobiliaria: string | null
          occurred_at: string
          previous_status: string | null
          status: string
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          imobiliaria?: string | null
          occurred_at?: string
          previous_status?: string | null
          status: string
          submission_id: string
        }
        Update: {
          id?: string
          imobiliaria?: string | null
          occurred_at?: string
          previous_status?: string | null
          status?: string
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_lead_events_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "meta_lead_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_lead_form_mappings: {
        Row: {
          app_id: string
          broker_id: string | null
          connection_id: string
          created_by: string
          enabled: boolean
          field_mapping: NonNullable<Json>
          finalidade: string | null
          form_id: string
          id: string
          imobiliaria: string
          page_id: string
          property_id: string | null
          tipo_imovel: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          app_id: string
          broker_id?: string | null
          connection_id: string
          created_by: string
          enabled?: boolean
          field_mapping?: NonNullable<Json>
          finalidade?: string | null
          form_id: string
          id?: string
          imobiliaria: string
          page_id: string
          property_id?: string | null
          tipo_imovel?: string | null
          updated_at?: string
        }
        Update: {
          app_id?: string
          broker_id?: string | null
          connection_id?: string
          created_by?: string
          enabled?: boolean
          field_mapping?: NonNullable<Json>
          finalidade?: string | null
          form_id?: string
          id?: string
          imobiliaria?: string
          page_id?: string
          property_id?: string | null
          tipo_imovel?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_lead_form_mappings_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_lead_form_mappings_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "ad_platform_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_lead_form_mappings_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "meta_lead_form_mappings_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "meta_lead_form_mappings_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_lead_form_mappings_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "meta_lead_form_mappings_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "meta_lead_form_mappings_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_lead_form_mappings_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_lead_recovery_jobs: {
        Row: {
          attempts: number
          created_at: string
          cursor_after: string | null
          cursor_history: string[]
          error_code: string | null
          id: string
          lease_until: string | null
          mapping_id: string
          next_attempt_at: string
          pages: number
          processed: number
          range_end: string
          range_start: string
          requested_by: string
          status: string
          updated_at: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          cursor_after?: string | null
          cursor_history?: string[]
          error_code?: string | null
          id?: string
          lease_until?: string | null
          mapping_id: string
          next_attempt_at?: string
          pages?: number
          processed?: number
          range_end: string
          range_start: string
          requested_by: string
          status?: string
          updated_at?: string
          worker_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          cursor_after?: string | null
          cursor_history?: string[]
          error_code?: string | null
          id?: string
          lease_until?: string | null
          mapping_id?: string
          next_attempt_at?: string
          pages?: number
          processed?: number
          range_end?: string
          range_start?: string
          requested_by?: string
          status?: string
          updated_at?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meta_lead_recovery_jobs_mapping_id_fkey"
            columns: ["mapping_id"]
            isOneToOne: false
            referencedRelation: "meta_lead_form_mappings"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_lead_submissions: {
        Row: {
          ad_id: string | null
          adset_id: string | null
          app_id: string
          attempts: number
          attendance_id: string | null
          broker_id: string | null
          campaign_id: string | null
          client_id: string | null
          completed_at: string | null
          connection_id: string | null
          email: string | null
          external_campaign_id: string | null
          field_data: Json | null
          form_id: string | null
          full_name: string | null
          id: string
          imobiliaria: string | null
          is_synthetic: boolean
          last_error: string | null
          leadgen_id: string
          lease_until: string | null
          meta_created_at: string | null
          next_attempt_at: string
          page_id: string
          phone: string | null
          privacy_deleted_at: string | null
          received_at: string
          status: string
          updated_at: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          ad_id?: string | null
          adset_id?: string | null
          app_id: string
          attempts?: number
          attendance_id?: string | null
          broker_id?: string | null
          campaign_id?: string | null
          client_id?: string | null
          completed_at?: string | null
          connection_id?: string | null
          email?: string | null
          external_campaign_id?: string | null
          field_data?: Json | null
          form_id?: string | null
          full_name?: string | null
          id?: string
          imobiliaria?: string | null
          is_synthetic?: boolean
          last_error?: string | null
          leadgen_id: string
          lease_until?: string | null
          meta_created_at?: string | null
          next_attempt_at?: string
          page_id: string
          phone?: string | null
          privacy_deleted_at?: string | null
          received_at?: string
          status: string
          updated_at?: string
          worker_id?: string | null
        }
        Update: {
          ad_id?: string | null
          adset_id?: string | null
          app_id?: string
          attempts?: number
          attendance_id?: string | null
          broker_id?: string | null
          campaign_id?: string | null
          client_id?: string | null
          completed_at?: string | null
          connection_id?: string | null
          email?: string | null
          external_campaign_id?: string | null
          field_data?: Json | null
          form_id?: string | null
          full_name?: string | null
          id?: string
          imobiliaria?: string | null
          is_synthetic?: boolean
          last_error?: string | null
          leadgen_id?: string
          lease_until?: string | null
          meta_created_at?: string | null
          next_attempt_at?: string
          page_id?: string
          phone?: string | null
          privacy_deleted_at?: string | null
          received_at?: string
          status?: string
          updated_at?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meta_lead_submissions_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_lead_submissions_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_lead_submissions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_lead_submissions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_lead_submissions_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "ad_platform_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_lead_test_authorizations: {
        Row: {
          app_id: string
          authorized_by: string
          broker_id: string
          connection_id: string
          created_at: string
          enabled: boolean
          expires_at: string
          field_mapping: NonNullable<Json>
          finalidade: string
          form_id: string
          id: string
          imobiliaria: string
          leadgen_id: string
          page_id: string
          tipo_imovel: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          app_id: string
          authorized_by: string
          broker_id: string
          connection_id: string
          created_at?: string
          enabled?: boolean
          expires_at: string
          field_mapping?: NonNullable<Json>
          finalidade: string
          form_id: string
          id?: string
          imobiliaria: string
          leadgen_id: string
          page_id: string
          tipo_imovel: string
          verified_at: string
        }
        Update: {
          app_id?: string
          authorized_by?: string
          broker_id?: string
          connection_id?: string
          created_at?: string
          enabled?: boolean
          expires_at?: string
          field_mapping?: NonNullable<Json>
          finalidade?: string
          form_id?: string
          id?: string
          imobiliaria?: string
          leadgen_id?: string
          page_id?: string
          tipo_imovel?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_lead_test_authorizations_authorized_by_fkey"
            columns: ["authorized_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_lead_test_authorizations_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meta_lead_test_authorizations_connection_id_imobiliaria_fkey"
            columns: ["connection_id", "imobiliaria"]
            isOneToOne: false
            referencedRelation: "ad_platform_connections"
            referencedColumns: ["id", "imobiliaria"]
          },
        ]
      }
      morar_site_activation_batches: {
        Row: {
          id: string
          result: NonNullable<Json>
          reviewed_at: string
          reviewed_by: string
          snapshot: NonNullable<Json>
          snapshot_hash: string
        }
        ComputedFields: never
        Insert: {
          id: string
          result: NonNullable<Json>
          reviewed_at?: string
          reviewed_by: string
          snapshot: NonNullable<Json>
          snapshot_hash: string
        }
        Update: {
          id?: string
          result?: NonNullable<Json>
          reviewed_at?: string
          reviewed_by?: string
          snapshot?: NonNullable<Json>
          snapshot_hash?: string
        }
        Relationships: []
      }
      morar_site_audit: {
        Row: {
          action: string
          actor: string | null
          after_value: Json | null
          before_value: Json | null
          created_at: string
          entity: string
          entity_id: string
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          after_value?: Json | null
          before_value?: Json | null
          created_at?: string
          entity: string
          entity_id: string
          id?: never
        }
        Update: {
          action?: string
          actor?: string | null
          after_value?: Json | null
          before_value?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string
          id?: never
        }
        Relationships: []
      }
      morar_site_featured_events: {
        Row: {
          created_at: string
          detail: NonNullable<Json>
          id: number
          kind: string
          photo_id: string | null
          week_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          kind: string
          photo_id?: string | null
          week_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          kind?: string
          photo_id?: string | null
          week_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "morar_site_featured_events_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "morar_site_featured_authorized_photos"
            referencedColumns: ["photo_id"]
          },
          {
            foreignKeyName: "morar_site_featured_events_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "morar_site_featured_photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "morar_site_featured_events_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "morar_site_featured_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      morar_site_featured_items: {
        Row: {
          expected_photos: number
          id: string
          property_id: string
          public_id: string
          slot: number
          week_id: string
        }
        ComputedFields: never
        Insert: {
          expected_photos: number
          id?: string
          property_id: string
          public_id: string
          slot: number
          week_id: string
        }
        Update: {
          expected_photos?: number
          id?: string
          property_id?: string
          public_id?: string
          slot?: number
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "morar_site_featured_items_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "morar_site_featured_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      morar_site_featured_photos: {
        Row: {
          attempts: number
          checksum: string | null
          error: string | null
          height: number | null
          id: string
          item_id: string
          lease: string | null
          lease_until: string | null
          media_id: string
          media_version: string
          model: string | null
          ordinal: number
          parameters: Json | null
          prepared_at: string | null
          publication_reused: boolean
          source_position: number
          state: string
          storage_prefix: string | null
          treatment_version: string | null
          variants: NonNullable<Json>
          width: number | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          checksum?: string | null
          error?: string | null
          height?: number | null
          id?: string
          item_id: string
          lease?: string | null
          lease_until?: string | null
          media_id: string
          media_version: string
          model?: string | null
          ordinal: number
          parameters?: Json | null
          prepared_at?: string | null
          publication_reused?: boolean
          source_position: number
          state?: string
          storage_prefix?: string | null
          treatment_version?: string | null
          variants?: NonNullable<Json>
          width?: number | null
        }
        Update: {
          attempts?: number
          checksum?: string | null
          error?: string | null
          height?: number | null
          id?: string
          item_id?: string
          lease?: string | null
          lease_until?: string | null
          media_id?: string
          media_version?: string
          model?: string | null
          ordinal?: number
          parameters?: Json | null
          prepared_at?: string | null
          publication_reused?: boolean
          source_position?: number
          state?: string
          storage_prefix?: string | null
          treatment_version?: string | null
          variants?: NonNullable<Json>
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "morar_site_featured_photos_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "morar_site_featured_items"
            referencedColumns: ["id"]
          },
        ]
      }
      morar_site_featured_weeks: {
        Row: {
          active_from: string | null
          active_until: string | null
          approval_basis: NonNullable<Json>
          approved_at: string
          approved_by: string | null
          created_at: string
          expected_items: number
          id: string
          state: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          active_from?: string | null
          active_until?: string | null
          approval_basis: NonNullable<Json>
          approved_at: string
          approved_by?: string | null
          created_at?: string
          expected_items: number
          id?: string
          state?: string
          week_start: string
        }
        Update: {
          active_from?: string | null
          active_until?: string | null
          approval_basis?: NonNullable<Json>
          approved_at?: string
          approved_by?: string | null
          created_at?: string
          expected_items?: number
          id?: string
          state?: string
          week_start?: string
        }
        Relationships: []
      }
      morar_site_leads: {
        Row: {
          attendance_id: string | null
          campaign: NonNullable<Json>
          city: string | null
          consent_at: string
          created_at: string
          email: string | null
          entry_path: string
          fingerprint: string
          id: string
          kind: string
          message: string
          name: string
          operation: string | null
          phone: string
          privacy_version: string
          property_id: string | null
          property_type: string | null
          public_reference: string | null
          request_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attendance_id?: string | null
          campaign?: NonNullable<Json>
          city?: string | null
          consent_at?: string
          created_at?: string
          email?: string | null
          entry_path: string
          fingerprint: string
          id?: string
          kind: string
          message: string
          name: string
          operation?: string | null
          phone: string
          privacy_version: string
          property_id?: string | null
          property_type?: string | null
          public_reference?: string | null
          request_id: string
          status?: string
        }
        Update: {
          attendance_id?: string | null
          campaign?: NonNullable<Json>
          city?: string | null
          consent_at?: string
          created_at?: string
          email?: string | null
          entry_path?: string
          fingerprint?: string
          id?: string
          kind?: string
          message?: string
          name?: string
          operation?: string | null
          phone?: string
          privacy_version?: string
          property_id?: string | null
          property_type?: string | null
          public_reference?: string | null
          request_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "morar_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "morar_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "morar_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "morar_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "morar_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "morar_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "morar_site_leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      morar_site_media: {
        Row: {
          approved_at: string
          approved_by: string | null
          approved_signature: string
          id: string
          image_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          approved_by?: string | null
          approved_signature: string
          id?: string
          image_id: string
        }
        Update: {
          approved_at?: string
          approved_by?: string | null
          approved_signature?: string
          id?: string
          image_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "morar_site_media_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: true
            referencedRelation: "property_images"
            referencedColumns: ["id"]
          },
        ]
      }
      morar_site_pages: {
        Row: {
          body: string
          kind: string
          published: boolean
          published_at: string | null
          slug: string
          summary: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          kind?: string
          published?: boolean
          published_at?: string | null
          slug: string
          summary?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          kind?: string
          published?: boolean
          published_at?: string | null
          slug?: string
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      morar_site_publications: {
        Row: {
          admin_release_at: string | null
          admin_release_by: string | null
          admin_release_reason: string | null
          area_units_confirmed: boolean
          availability_confirmed: boolean
          decision_revision: number | null
          decision_source: string
          manual_withdrawn: boolean
          morar_authorized: boolean
          property_id: string
          public_id: string
          public_reference: string
          published_at: string | null
          reviewed_by: string | null
          reviewed_content_hash: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_release_at?: string | null
          admin_release_by?: string | null
          admin_release_reason?: string | null
          area_units_confirmed?: boolean
          availability_confirmed?: boolean
          decision_revision?: number | null
          decision_source?: string
          manual_withdrawn?: boolean
          morar_authorized?: boolean
          property_id: string
          public_id?: string
          public_reference: string
          published_at?: string | null
          reviewed_by?: string | null
          reviewed_content_hash?: string | null
          state?: string
          updated_at?: string
        }
        Update: {
          admin_release_at?: string | null
          admin_release_by?: string | null
          admin_release_reason?: string | null
          area_units_confirmed?: boolean
          availability_confirmed?: boolean
          decision_revision?: number | null
          decision_source?: string
          manual_withdrawn?: boolean
          morar_authorized?: boolean
          property_id?: string
          public_id?: string
          public_reference?: string
          published_at?: string | null
          reviewed_by?: string | null
          reviewed_content_hash?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "morar_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "morar_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "morar_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "morar_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "morar_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "morar_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "morar_site_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      morar_site_rate_limits: {
        Row: {
          bucket: string
          expires_at: string
          hits: number
        }
        ComputedFields: never
        Insert: {
          bucket: string
          expires_at: string
          hits: number
        }
        Update: {
          bucket?: string
          expires_at?: string
          hits?: number
        }
        Relationships: []
      }
      morar_site_redirects: {
        Row: {
          confirmed_at: string
          confirmed_by: string | null
          old_path: string
          publication_id: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string
          confirmed_by?: string | null
          old_path: string
          publication_id: string
        }
        Update: {
          confirmed_at?: string
          confirmed_by?: string | null
          old_path?: string
          publication_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "morar_site_redirects_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["public_id"]
          },
          {
            foreignKeyName: "morar_site_redirects_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["public_id"]
          },
          {
            foreignKeyName: "morar_site_redirects_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "morar_site_legacy_photo_media"
            referencedColumns: ["public_id"]
          },
          {
            foreignKeyName: "morar_site_redirects_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "morar_site_publications"
            referencedColumns: ["public_id"]
          },
        ]
      }
      morar_site_settings: {
        Row: {
          content: NonNullable<Json>
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          id?: boolean
          updated_at?: string
        }
        Update: {
          content?: NonNullable<Json>
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      morar_site_showcase_attempts: {
        Row: {
          attempt_no: number
          finished_at: string | null
          id: string
          message: string | null
          outcome: string | null
          requested_by: string | null
          started_at: string
          week_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_no: number
          finished_at?: string | null
          id?: string
          message?: string | null
          outcome?: string | null
          requested_by?: string | null
          started_at?: string
          week_id: string
        }
        Update: {
          attempt_no?: number
          finished_at?: string | null
          id?: string
          message?: string | null
          outcome?: string | null
          requested_by?: string | null
          started_at?: string
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "morar_site_showcase_attempts_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "morar_site_showcase_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      morar_site_showcase_lock: {
        Row: {
          id: boolean
          lease: string | null
          lease_until: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          lease?: string | null
          lease_until?: string | null
        }
        Update: {
          id?: boolean
          lease?: string | null
          lease_until?: string | null
        }
        Relationships: []
      }
      morar_site_showcase_settings: {
        Row: {
          activate_hour: number
          featured_policy: Json | null
          id: boolean
          last_run_at: string | null
          last_run_summary: string | null
          paused: boolean
          prepare_dow: number
          prepare_hour: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activate_hour?: number
          featured_policy?: Json | null
          id?: boolean
          last_run_at?: string | null
          last_run_summary?: string | null
          paused?: boolean
          prepare_dow?: number
          prepare_hour?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activate_hour?: number
          featured_policy?: Json | null
          id?: boolean
          last_run_at?: string | null
          last_run_summary?: string | null
          paused?: boolean
          prepare_dow?: number
          prepare_hour?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      morar_site_showcase_weeks: {
        Row: {
          active_from: string | null
          active_until: string | null
          approved_at: string | null
          approved_by: string | null
          attempts: number
          checksum: string | null
          created_at: string
          created_by: string | null
          error: string | null
          focal_x: number
          focal_y: number
          height: number | null
          id: string
          lease: string | null
          lease_until: string | null
          media_id: string
          media_version: string
          model: string | null
          prompt_version: string | null
          property_id: string
          public_id: string
          score: number | null
          score_reason: string | null
          source: string
          state: string
          storage_path: string | null
          updated_at: string
          use_original: boolean
          week_start: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          active_from?: string | null
          active_until?: string | null
          approved_at?: string | null
          approved_by?: string | null
          attempts?: number
          checksum?: string | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          focal_x?: number
          focal_y?: number
          height?: number | null
          id?: string
          lease?: string | null
          lease_until?: string | null
          media_id: string
          media_version: string
          model?: string | null
          prompt_version?: string | null
          property_id: string
          public_id: string
          score?: number | null
          score_reason?: string | null
          source?: string
          state?: string
          storage_path?: string | null
          updated_at?: string
          use_original?: boolean
          week_start: string
          width?: number | null
        }
        Update: {
          active_from?: string | null
          active_until?: string | null
          approved_at?: string | null
          approved_by?: string | null
          attempts?: number
          checksum?: string | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          focal_x?: number
          focal_y?: number
          height?: number | null
          id?: string
          lease?: string | null
          lease_until?: string | null
          media_id?: string
          media_version?: string
          model?: string | null
          prompt_version?: string | null
          property_id?: string
          public_id?: string
          score?: number | null
          score_reason?: string | null
          source?: string
          state?: string
          storage_path?: string | null
          updated_at?: string
          use_original?: boolean
          week_start?: string
          width?: number | null
        }
        Relationships: []
      }
      nfse_provider_settings: {
        Row: {
          aliquota_iss: number
          brand: string
          cidade_tom: string
          cnpj: string
          codigo_ibge_municipio: string
          codigo_item_lista_servico: string
          codigo_nbs: string | null
          config_version: number
          created_at: string
          endpoint_url: string
          fiscal_approved_at: string | null
          fiscal_approved_by: string | null
          fiscal_approved_config_version: number | null
          fiscal_profile: NonNullable<Json>
          ibs_cbs_c_class_trib: string
          ibs_cbs_c_ind_op: string
          ibs_cbs_cst: string
          id: string
          inscricao_municipal: string | null
          modo_teste: boolean
          production_authorized_at: string | null
          production_authorized_by: string | null
          production_authorized_config_version: number | null
          razao_social: string | null
          simples_nacional: boolean
          situacao_tributaria: string
          tributa_municipio_prestador: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aliquota_iss: number
          brand: string
          cidade_tom?: string
          cnpj?: string
          codigo_ibge_municipio?: string
          codigo_item_lista_servico: string
          codigo_nbs?: string | null
          config_version?: number
          created_at?: string
          endpoint_url?: string
          fiscal_approved_at?: string | null
          fiscal_approved_by?: string | null
          fiscal_approved_config_version?: number | null
          fiscal_profile?: NonNullable<Json>
          ibs_cbs_c_class_trib: string
          ibs_cbs_c_ind_op: string
          ibs_cbs_cst: string
          id?: string
          inscricao_municipal?: string | null
          modo_teste?: boolean
          production_authorized_at?: string | null
          production_authorized_by?: string | null
          production_authorized_config_version?: number | null
          razao_social?: string | null
          simples_nacional?: boolean
          situacao_tributaria?: string
          tributa_municipio_prestador?: string
          updated_at?: string
        }
        Update: {
          aliquota_iss?: number
          brand?: string
          cidade_tom?: string
          cnpj?: string
          codigo_ibge_municipio?: string
          codigo_item_lista_servico?: string
          codigo_nbs?: string | null
          config_version?: number
          created_at?: string
          endpoint_url?: string
          fiscal_approved_at?: string | null
          fiscal_approved_by?: string | null
          fiscal_approved_config_version?: number | null
          fiscal_profile?: NonNullable<Json>
          ibs_cbs_c_class_trib?: string
          ibs_cbs_c_ind_op?: string
          ibs_cbs_cst?: string
          id?: string
          inscricao_municipal?: string | null
          modo_teste?: boolean
          production_authorized_at?: string | null
          production_authorized_by?: string | null
          production_authorized_config_version?: number | null
          razao_social?: string | null
          simples_nacional?: boolean
          situacao_tributaria?: string
          tributa_municipio_prestador?: string
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_id: string | null
          assignment_id: string | null
          category: string
          created_at: string
          dedup_key: string | null
          entity_id: string | null
          entity_type: string | null
          id: string
          imobiliaria: string | null
          lida: boolean
          link: string | null
          mensagem: string | null
          metadata: NonNullable<Json>
          read_at: string | null
          tipo: string
          titulo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          assignment_id?: string | null
          category?: string
          created_at?: string
          dedup_key?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          imobiliaria?: string | null
          lida?: boolean
          link?: string | null
          mensagem?: string | null
          metadata?: NonNullable<Json>
          read_at?: string | null
          tipo: string
          titulo: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          assignment_id?: string | null
          category?: string
          created_at?: string
          dedup_key?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          imobiliaria?: string | null
          lida?: boolean
          link?: string | null
          mensagem?: string | null
          metadata?: NonNullable<Json>
          read_at?: string | null
          tipo?: string
          titulo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "attendance_assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      owned_channel_inventory: {
        Row: {
          cordial_state: string | null
          id: number
          media_checksum: string
          morar_state: string | null
          property_checksum: string
          property_id: string
          snapshot: string
          taken_at: string
        }
        ComputedFields: never
        Insert: {
          cordial_state?: string | null
          id?: number
          media_checksum: string
          morar_state?: string | null
          property_checksum: string
          property_id: string
          snapshot: string
          taken_at?: string
        }
        Update: {
          cordial_state?: string | null
          id?: number
          media_checksum?: string
          morar_state?: string | null
          property_checksum?: string
          property_id?: string
          snapshot?: string
          taken_at?: string
        }
        Relationships: []
      }
      owned_photo_analysis: {
        Row: {
          attempts: number
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          image_id: string
          lease: string | null
          lease_until: string | null
          next_at: string
          plan: Json | null
          property_id: string
          provider_calls: number
          provider_id: string | null
          source_checksum: string | null
          source_path: string
          source_version: string
          state: string
          submitted_at: string | null
          treatment_version: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          image_id: string
          lease?: string | null
          lease_until?: string | null
          next_at?: string
          plan?: Json | null
          property_id: string
          provider_calls?: number
          provider_id?: string | null
          source_checksum?: string | null
          source_path: string
          source_version: string
          state?: string
          submitted_at?: string | null
          treatment_version: string
        }
        Update: {
          attempts?: number
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          image_id?: string
          lease?: string | null
          lease_until?: string | null
          next_at?: string
          plan?: Json | null
          property_id?: string
          provider_calls?: number
          provider_id?: string | null
          source_checksum?: string | null
          source_path?: string
          source_version?: string
          state?: string
          submitted_at?: string | null
          treatment_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "owned_photo_analysis_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "owned_photo_analysis_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "owned_photo_analysis_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owned_photo_analysis_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "owned_photo_analysis_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "owned_photo_analysis_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owned_photo_analysis_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      owned_photo_assets: {
        Row: {
          analysis_id: string
          attempts: number
          brand: string
          error: string | null
          id: string
          lease: string | null
          lease_until: string | null
          next_at: string
          render_version: string
          requested: boolean
          state: string
          variants: Json | null
        }
        ComputedFields: never
        Insert: {
          analysis_id: string
          attempts?: number
          brand: string
          error?: string | null
          id?: string
          lease?: string | null
          lease_until?: string | null
          next_at?: string
          render_version: string
          requested?: boolean
          state?: string
          variants?: Json | null
        }
        Update: {
          analysis_id?: string
          attempts?: number
          brand?: string
          error?: string | null
          id?: string
          lease?: string | null
          lease_until?: string | null
          next_at?: string
          render_version?: string
          requested?: boolean
          state?: string
          variants?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "owned_photo_assets_analysis_id_fkey"
            columns: ["analysis_id"]
            isOneToOne: false
            referencedRelation: "owned_photo_analysis"
            referencedColumns: ["id"]
          },
        ]
      }
      owned_photo_galleries: {
        Row: {
          active: NonNullable<Json>
          brand: string
          legacy: NonNullable<Json>
          property_id: string
          wanted: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          active?: NonNullable<Json>
          brand: string
          legacy?: NonNullable<Json>
          property_id: string
          wanted?: NonNullable<Json>
        }
        Update: {
          active?: NonNullable<Json>
          brand?: string
          legacy?: NonNullable<Json>
          property_id?: string
          wanted?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "owned_photo_galleries_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "owned_photo_galleries_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "owned_photo_galleries_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owned_photo_galleries_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "owned_photo_galleries_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "owned_photo_galleries_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owned_photo_galleries_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      owned_photo_worker_state: {
        Row: {
          dispatch_at: string | null
          id: boolean
          supplier_pause_until: string
          supplier_starts: number
          supplier_window: string
        }
        ComputedFields: never
        Insert: {
          dispatch_at?: string | null
          id?: boolean
          supplier_pause_until?: string
          supplier_starts?: number
          supplier_window?: string
        }
        Update: {
          dispatch_at?: string | null
          id?: boolean
          supplier_pause_until?: string
          supplier_starts?: number
          supplier_window?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          cargo: string | null
          created_at: string
          email: string
          id: string
          iniciais: string | null
          is_internal: boolean
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cargo?: string | null
          created_at?: string
          email: string
          id: string
          iniciais?: string | null
          is_internal?: boolean
          nome: string
          updated_at?: string
        }
        Update: {
          cargo?: string | null
          created_at?: string
          email?: string
          id?: string
          iniciais?: string | null
          is_internal?: boolean
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      properties: {
        Row: {
          aceita_financiamento: boolean | null
          acomodacoes: number | null
          ano_construcao: string | null
          archive_reason: string | null
          archived_at: string | null
          area_construida: number | null
          area_construida_unidade: string | null
          area_principal: number | null
          area_principal_unidade: string | null
          area_privativa: number | null
          area_privativa_unidade: string | null
          area_terreno: number | null
          area_terreno_unidade: string | null
          area_tipo: string | null
          area_total: number | null
          area_total_unidade: string | null
          area_util: number | null
          area_util_unidade: string | null
          autorizacao: boolean | null
          averbada: boolean | null
          bairro: string | null
          banheiros: number | null
          caracteristicas: string[]
          carteira: string
          cep: string | null
          cidade: string | null
          client_intent_key: string | null
          codigo: string | null
          codigo_cordial: string | null
          codigo_morar: string | null
          com_placa: boolean | null
          complemento: string | null
          corretor_id: string | null
          corretor_nome: string | null
          created_at: string
          created_by: string | null
          descricao_empreendimento: string | null
          descricao_imovel: string | null
          destaque_inicial: boolean | null
          disparar_periodico: boolean | null
          disponibilidade: string | null
          disponibilizar_exportacao: boolean | null
          dormitorios: number | null
          em_condominio: boolean | null
          entrega_previsao_empreendimento: string | null
          escriturada: boolean | null
          estagio_empreendimento: string | null
          exclusividade: boolean | null
          exibir_corretor: boolean | null
          exibir_endereco_portal_personalizado: string[] | null
          exibir_endereco_site: string | null
          exibir_endereco_site_personalizado: string[] | null
          exibir_imovel: boolean
          finalidade: Database["public"]["Enums"]["property_finalidade"] | null
          gallery_revision: number
          id: string
          inicio_previsao_empreendimento: string | null
          is_draft: boolean
          last_user_edit_at: string | null
          local_chave: string | null
          localizacao_exibida: string | null
          localizacao_maps_coords: string | null
          localizacao_maps_url: string | null
          logradouro: string | null
          mapa: string | null
          mobiliado: string | null
          nome_condominio: string | null
          nome_empreendimento: string | null
          numero: string | null
          numero_andar: string | null
          numero_torre: string | null
          observacao_imovel: string | null
          operacao: string
          origem_captacao: string | null
          outras_informacoes: string | null
          pavimento: string | null
          permuta: boolean | null
          ponto_referencia: string | null
          pontos_fortes: string | null
          portais_convencional: boolean | null
          portais_destaque: boolean | null
          portais_super_destaque: boolean | null
          portais_super_destaque2: boolean | null
          proprietario_email: string | null
          proprietario_nome: string | null
          proprietario_telefone: string | null
          publish_targets: string[]
          recent_sort_at: string | null
          referencia: string | null
          regiao: string | null
          registration_ad: boolean
          registration_completed_at: string | null
          removal_state: string | null
          revision: number
          salas: number | null
          seo_descricao: string | null
          seo_titulo: string | null
          seo_url: string | null
          source: string
          source_catalog_page: number | null
          source_catalog_url: string | null
          source_import_batch: string | null
          source_property_id: string
          source_property_url: string | null
          suites: number | null
          super_destaque_inicial: boolean | null
          tarja_imagem: string | null
          terreno_direita: number | null
          terreno_direita_unidade: string | null
          terreno_esquerda: number | null
          terreno_esquerda_unidade: string | null
          terreno_frente: number | null
          terreno_frente_unidade: string | null
          terreno_fundo: number | null
          terreno_fundo_unidade: string | null
          tipo: string | null
          torre_unica: boolean | null
          tour_virtual: string | null
          tratar_empreendimento: boolean | null
          uf: string | null
          unidade: string | null
          updated_at: string
          vagas: number | null
          valor: number | null
          valor_condominio: number | null
          valor_exibido: string | null
          valor_iptu: number | null
          valor_modo: string
          valor_observacao: string | null
          valor_taxas: number | null
          video: string | null
          zona: string | null
          cordial_site_content_hash: string | null
          cordial_site_public_features: string[] | null
          morar_site_content_hash: string | null
          morar_site_public_features: string[] | null
          morar_site_snapshot_hash: string | null
          property_registration_ad_content: Json | null
          shared_selection_property_eligible: boolean | null
        }
        ComputedFields:
          | "cordial_site_content_hash"
          | "cordial_site_public_features"
          | "morar_site_content_hash"
          | "morar_site_public_features"
          | "morar_site_snapshot_hash"
          | "property_registration_ad_content"
          | "shared_selection_property_eligible"
        Insert: {
          aceita_financiamento?: boolean | null
          acomodacoes?: number | null
          ano_construcao?: string | null
          archive_reason?: string | null
          archived_at?: string | null
          area_construida?: number | null
          area_construida_unidade?: string | null
          area_principal?: number | null
          area_principal_unidade?: string | null
          area_privativa?: number | null
          area_privativa_unidade?: string | null
          area_terreno?: number | null
          area_terreno_unidade?: string | null
          area_tipo?: string | null
          area_total?: number | null
          area_total_unidade?: string | null
          area_util?: number | null
          area_util_unidade?: string | null
          autorizacao?: boolean | null
          averbada?: boolean | null
          bairro?: string | null
          banheiros?: number | null
          caracteristicas?: string[]
          carteira?: string
          cep?: string | null
          cidade?: string | null
          client_intent_key?: string | null
          codigo?: string | null
          codigo_cordial?: string | null
          codigo_morar?: string | null
          com_placa?: boolean | null
          complemento?: string | null
          corretor_id?: string | null
          corretor_nome?: string | null
          created_at?: string
          created_by?: string | null
          descricao_empreendimento?: string | null
          descricao_imovel?: string | null
          destaque_inicial?: boolean | null
          disparar_periodico?: boolean | null
          disponibilidade?: string | null
          disponibilizar_exportacao?: boolean | null
          dormitorios?: number | null
          em_condominio?: boolean | null
          entrega_previsao_empreendimento?: string | null
          escriturada?: boolean | null
          estagio_empreendimento?: string | null
          exclusividade?: boolean | null
          exibir_corretor?: boolean | null
          exibir_endereco_portal_personalizado?: string[] | null
          exibir_endereco_site?: string | null
          exibir_endereco_site_personalizado?: string[] | null
          exibir_imovel?: boolean
          finalidade?: Database["public"]["Enums"]["property_finalidade"] | null
          gallery_revision?: number
          id?: string
          inicio_previsao_empreendimento?: string | null
          is_draft?: boolean
          last_user_edit_at?: string | null
          local_chave?: string | null
          localizacao_exibida?: string | null
          localizacao_maps_coords?: string | null
          localizacao_maps_url?: string | null
          logradouro?: string | null
          mapa?: string | null
          mobiliado?: string | null
          nome_condominio?: string | null
          nome_empreendimento?: string | null
          numero?: string | null
          numero_andar?: string | null
          numero_torre?: string | null
          observacao_imovel?: string | null
          operacao?: string
          origem_captacao?: string | null
          outras_informacoes?: string | null
          pavimento?: string | null
          permuta?: boolean | null
          ponto_referencia?: string | null
          pontos_fortes?: string | null
          portais_convencional?: boolean | null
          portais_destaque?: boolean | null
          portais_super_destaque?: boolean | null
          portais_super_destaque2?: boolean | null
          proprietario_email?: string | null
          proprietario_nome?: string | null
          proprietario_telefone?: string | null
          publish_targets?: string[]
          recent_sort_at?: never
          referencia?: string | null
          regiao?: string | null
          registration_ad?: boolean
          registration_completed_at?: string | null
          removal_state?: string | null
          revision?: number
          salas?: number | null
          seo_descricao?: string | null
          seo_titulo?: string | null
          seo_url?: string | null
          source?: string
          source_catalog_page?: number | null
          source_catalog_url?: string | null
          source_import_batch?: string | null
          source_property_id: string
          source_property_url?: string | null
          suites?: number | null
          super_destaque_inicial?: boolean | null
          tarja_imagem?: string | null
          terreno_direita?: number | null
          terreno_direita_unidade?: string | null
          terreno_esquerda?: number | null
          terreno_esquerda_unidade?: string | null
          terreno_frente?: number | null
          terreno_frente_unidade?: string | null
          terreno_fundo?: number | null
          terreno_fundo_unidade?: string | null
          tipo?: string | null
          torre_unica?: boolean | null
          tour_virtual?: string | null
          tratar_empreendimento?: boolean | null
          uf?: string | null
          unidade?: string | null
          updated_at?: string
          vagas?: number | null
          valor?: number | null
          valor_condominio?: number | null
          valor_exibido?: string | null
          valor_iptu?: number | null
          valor_modo?: string
          valor_observacao?: string | null
          valor_taxas?: number | null
          video?: string | null
          zona?: string | null
        }
        Update: {
          aceita_financiamento?: boolean | null
          acomodacoes?: number | null
          ano_construcao?: string | null
          archive_reason?: string | null
          archived_at?: string | null
          area_construida?: number | null
          area_construida_unidade?: string | null
          area_principal?: number | null
          area_principal_unidade?: string | null
          area_privativa?: number | null
          area_privativa_unidade?: string | null
          area_terreno?: number | null
          area_terreno_unidade?: string | null
          area_tipo?: string | null
          area_total?: number | null
          area_total_unidade?: string | null
          area_util?: number | null
          area_util_unidade?: string | null
          autorizacao?: boolean | null
          averbada?: boolean | null
          bairro?: string | null
          banheiros?: number | null
          caracteristicas?: string[]
          carteira?: string
          cep?: string | null
          cidade?: string | null
          client_intent_key?: string | null
          codigo?: string | null
          codigo_cordial?: string | null
          codigo_morar?: string | null
          com_placa?: boolean | null
          complemento?: string | null
          corretor_id?: string | null
          corretor_nome?: string | null
          created_at?: string
          created_by?: string | null
          descricao_empreendimento?: string | null
          descricao_imovel?: string | null
          destaque_inicial?: boolean | null
          disparar_periodico?: boolean | null
          disponibilidade?: string | null
          disponibilizar_exportacao?: boolean | null
          dormitorios?: number | null
          em_condominio?: boolean | null
          entrega_previsao_empreendimento?: string | null
          escriturada?: boolean | null
          estagio_empreendimento?: string | null
          exclusividade?: boolean | null
          exibir_corretor?: boolean | null
          exibir_endereco_portal_personalizado?: string[] | null
          exibir_endereco_site?: string | null
          exibir_endereco_site_personalizado?: string[] | null
          exibir_imovel?: boolean
          finalidade?: Database["public"]["Enums"]["property_finalidade"] | null
          gallery_revision?: number
          id?: string
          inicio_previsao_empreendimento?: string | null
          is_draft?: boolean
          last_user_edit_at?: string | null
          local_chave?: string | null
          localizacao_exibida?: string | null
          localizacao_maps_coords?: string | null
          localizacao_maps_url?: string | null
          logradouro?: string | null
          mapa?: string | null
          mobiliado?: string | null
          nome_condominio?: string | null
          nome_empreendimento?: string | null
          numero?: string | null
          numero_andar?: string | null
          numero_torre?: string | null
          observacao_imovel?: string | null
          operacao?: string
          origem_captacao?: string | null
          outras_informacoes?: string | null
          pavimento?: string | null
          permuta?: boolean | null
          ponto_referencia?: string | null
          pontos_fortes?: string | null
          portais_convencional?: boolean | null
          portais_destaque?: boolean | null
          portais_super_destaque?: boolean | null
          portais_super_destaque2?: boolean | null
          proprietario_email?: string | null
          proprietario_nome?: string | null
          proprietario_telefone?: string | null
          publish_targets?: string[]
          recent_sort_at?: never
          referencia?: string | null
          regiao?: string | null
          registration_ad?: boolean
          registration_completed_at?: string | null
          removal_state?: string | null
          revision?: number
          salas?: number | null
          seo_descricao?: string | null
          seo_titulo?: string | null
          seo_url?: string | null
          source?: string
          source_catalog_page?: number | null
          source_catalog_url?: string | null
          source_import_batch?: string | null
          source_property_id?: string
          source_property_url?: string | null
          suites?: number | null
          super_destaque_inicial?: boolean | null
          tarja_imagem?: string | null
          terreno_direita?: number | null
          terreno_direita_unidade?: string | null
          terreno_esquerda?: number | null
          terreno_esquerda_unidade?: string | null
          terreno_frente?: number | null
          terreno_frente_unidade?: string | null
          terreno_fundo?: number | null
          terreno_fundo_unidade?: string | null
          tipo?: string | null
          torre_unica?: boolean | null
          tour_virtual?: string | null
          tratar_empreendimento?: boolean | null
          uf?: string | null
          unidade?: string | null
          updated_at?: string
          vagas?: number | null
          valor?: number | null
          valor_condominio?: number | null
          valor_exibido?: string | null
          valor_iptu?: number | null
          valor_modo?: string
          valor_observacao?: string | null
          valor_taxas?: number | null
          video?: string | null
          zona?: string | null
        }
        Relationships: []
      }
      property_ad_ai_limits: {
        Row: {
          actor: string
          attempts: number
          usage_day: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          attempts: number
          usage_day: string
        }
        Update: {
          actor?: string
          attempts?: number
          usage_day?: string
        }
        Relationships: []
      }
      property_archive_events: {
        Row: {
          actor_id: string | null
          created_at: string
          detail: NonNullable<Json>
          id: string
          property_id: string
          transition: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          property_id: string
          transition: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          property_id?: string
          transition?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_archive_events_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_archive_events_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_archive_events_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_archive_events_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_archive_events_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_archive_events_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_archive_events_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_drive_files: {
        Row: {
          category: string
          created_at: string
          drive_file_id: string | null
          drive_file_name: string | null
          drive_photo_id: string | null
          id: string
          image_id: string | null
          last_error_code: string | null
          last_error_message: string | null
          mime_type: string | null
          property_id: string
          resumable_expires_at: string | null
          resumable_offset: number
          resumable_session_url: string | null
          retry_count: number
          size_bytes: number | null
          source_checksum: string | null
          sync_status: string
          updated_at: string
          uploaded_at: string | null
          verified_at: string | null
          video_id: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          drive_file_id?: string | null
          drive_file_name?: string | null
          drive_photo_id?: string | null
          id?: string
          image_id?: string | null
          last_error_code?: string | null
          last_error_message?: string | null
          mime_type?: string | null
          property_id: string
          resumable_expires_at?: string | null
          resumable_offset?: number
          resumable_session_url?: string | null
          retry_count?: number
          size_bytes?: number | null
          source_checksum?: string | null
          sync_status?: string
          updated_at?: string
          uploaded_at?: string | null
          verified_at?: string | null
          video_id?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          drive_file_id?: string | null
          drive_file_name?: string | null
          drive_photo_id?: string | null
          id?: string
          image_id?: string | null
          last_error_code?: string | null
          last_error_message?: string | null
          mime_type?: string | null
          property_id?: string
          resumable_expires_at?: string | null
          resumable_offset?: number
          resumable_session_url?: string | null
          retry_count?: number
          size_bytes?: number | null
          source_checksum?: string | null
          sync_status?: string
          updated_at?: string
          uploaded_at?: string | null
          verified_at?: string | null
          video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_drive_files_drive_photo_id_fkey"
            columns: ["drive_photo_id"]
            isOneToOne: false
            referencedRelation: "property_drive_photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_drive_files_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: false
            referencedRelation: "property_images"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_drive_files_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_files_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_files_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_drive_files_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_files_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_files_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_drive_files_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_drive_files_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "property_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      property_drive_folders: {
        Row: {
          created_at: string
          folder_name: string
          horizontal_folder_id: string | null
          id: string
          last_error_code: string | null
          last_error_message: string | null
          property_folder_id: string | null
          property_folder_url: string | null
          property_id: string
          root_folder_id: string
          status: string
          updated_at: string
          verified_at: string | null
          vertical_folder_id: string | null
          videos_folder_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          folder_name: string
          horizontal_folder_id?: string | null
          id?: string
          last_error_code?: string | null
          last_error_message?: string | null
          property_folder_id?: string | null
          property_folder_url?: string | null
          property_id: string
          root_folder_id: string
          status?: string
          updated_at?: string
          verified_at?: string | null
          vertical_folder_id?: string | null
          videos_folder_id?: string | null
        }
        Update: {
          created_at?: string
          folder_name?: string
          horizontal_folder_id?: string | null
          id?: string
          last_error_code?: string | null
          last_error_message?: string | null
          property_folder_id?: string | null
          property_folder_url?: string | null
          property_id?: string
          root_folder_id?: string
          status?: string
          updated_at?: string
          verified_at?: string | null
          vertical_folder_id?: string | null
          videos_folder_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_drive_folders_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_folders_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_folders_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_drive_folders_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_folders_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_folders_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_drive_folders_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_drive_jobs: {
        Row: {
          attempts: number
          correlation_id: string | null
          created_at: string
          cursor: Json | null
          id: string
          last_error_code: string | null
          last_error_message: string | null
          lease_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          property_id: string
          run_after: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          correlation_id?: string | null
          created_at?: string
          cursor?: Json | null
          id?: string
          last_error_code?: string | null
          last_error_message?: string | null
          lease_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          property_id: string
          run_after?: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          correlation_id?: string | null
          created_at?: string
          cursor?: Json | null
          id?: string
          last_error_code?: string | null
          last_error_message?: string | null
          lease_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          property_id?: string
          run_after?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_drive_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_drive_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_drive_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_drive_photos: {
        Row: {
          checksum: string | null
          created_at: string
          file_name: string
          id: string
          mime_type: string
          position: number
          property_id: string
          size_bytes: number | null
          storage_path: string
          updated_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          checksum?: string | null
          created_at?: string
          file_name: string
          id?: string
          mime_type?: string
          position?: number
          property_id: string
          size_bytes?: number | null
          storage_path: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          checksum?: string | null
          created_at?: string
          file_name?: string
          id?: string
          mime_type?: string
          position?: number
          property_id?: string
          size_bytes?: number | null
          storage_path?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_drive_photos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_photos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_photos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_drive_photos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_photos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_drive_photos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_drive_photos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_field_conflicts: {
        Row: {
          applied_value: Json | null
          classification: string
          confirmed_value: Json | null
          created_at: string
          detected_revision: number | null
          field: string
          id: string
          local_value: Json | null
          property_id: string
          provider: Database["public"]["Enums"]["imobi_provider"]
          publication_id: string | null
          remote_value: Json | null
          resolution: string
          resolved_at: string | null
          resolved_by: string | null
          scope: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applied_value?: Json | null
          classification: string
          confirmed_value?: Json | null
          created_at?: string
          detected_revision?: number | null
          field: string
          id?: string
          local_value?: Json | null
          property_id: string
          provider: Database["public"]["Enums"]["imobi_provider"]
          publication_id?: string | null
          remote_value?: Json | null
          resolution?: string
          resolved_at?: string | null
          resolved_by?: string | null
          scope?: string
          updated_at?: string
        }
        Update: {
          applied_value?: Json | null
          classification?: string
          confirmed_value?: Json | null
          created_at?: string
          detected_revision?: number | null
          field?: string
          id?: string
          local_value?: Json | null
          property_id?: string
          provider?: Database["public"]["Enums"]["imobi_provider"]
          publication_id?: string | null
          remote_value?: Json | null
          resolution?: string
          resolved_at?: string | null
          resolved_by?: string | null
          scope?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_field_conflicts_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_field_conflicts_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_field_conflicts_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_field_conflicts_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_field_conflicts_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_field_conflicts_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_field_conflicts_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_field_conflicts_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "property_provider_publications"
            referencedColumns: ["id"]
          },
        ]
      }
      property_gallery_upload_order: {
        Row: {
          ordered_keys: string[]
          property_id: string
        }
        ComputedFields: never
        Insert: {
          ordered_keys: string[]
          property_id: string
        }
        Update: {
          ordered_keys?: string[]
          property_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_gallery_upload_order_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_gallery_upload_order_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_gallery_upload_order_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_gallery_upload_order_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_gallery_upload_order_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_gallery_upload_order_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_gallery_upload_order_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_history: {
        Row: {
          actor_kind: string
          actor_name: string
          actor_user_id: string | null
          category: string
          changes: NonNullable<Json>
          created_at: string
          id: string
          property_id: string
          request_id: string | null
          summary: string | null
          title: string
          tx_id: number
        }
        ComputedFields: never
        Insert: {
          actor_kind?: string
          actor_name?: string
          actor_user_id?: string | null
          category: string
          changes?: NonNullable<Json>
          created_at?: string
          id?: string
          property_id: string
          request_id?: string | null
          summary?: string | null
          title: string
          tx_id?: number
        }
        Update: {
          actor_kind?: string
          actor_name?: string
          actor_user_id?: string | null
          category?: string
          changes?: NonNullable<Json>
          created_at?: string
          id?: string
          property_id?: string
          request_id?: string | null
          summary?: string | null
          title?: string
          tx_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "property_history_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_history_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_history_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_history_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_history_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_history_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_history_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_hotspot_cleanup: {
        Row: {
          check_result: Json | null
          classification: string
          codigo: string | null
          created_at: string
          expected_final: string
          external_id: string
          id: string
          last_checked_at: string | null
          local_internal_text: string | null
          local_pontos_fortes: string | null
          marked_cleaned_at: string | null
          marked_cleaned_by: string | null
          priority: number
          property_id: string
          provider: Database["public"]["Enums"]["imobi_provider"]
          public_url: string | null
          publication_status: string | null
          remote_pontos_fortes: string | null
          remote_snapshot: Json | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          check_result?: Json | null
          classification?: string
          codigo?: string | null
          created_at?: string
          expected_final?: string
          external_id: string
          id?: string
          last_checked_at?: string | null
          local_internal_text?: string | null
          local_pontos_fortes?: string | null
          marked_cleaned_at?: string | null
          marked_cleaned_by?: string | null
          priority?: number
          property_id: string
          provider: Database["public"]["Enums"]["imobi_provider"]
          public_url?: string | null
          publication_status?: string | null
          remote_pontos_fortes?: string | null
          remote_snapshot?: Json | null
          state?: string
          updated_at?: string
        }
        Update: {
          check_result?: Json | null
          classification?: string
          codigo?: string | null
          created_at?: string
          expected_final?: string
          external_id?: string
          id?: string
          last_checked_at?: string | null
          local_internal_text?: string | null
          local_pontos_fortes?: string | null
          marked_cleaned_at?: string | null
          marked_cleaned_by?: string | null
          priority?: number
          property_id?: string
          provider?: Database["public"]["Enums"]["imobi_provider"]
          public_url?: string | null
          publication_status?: string | null
          remote_pontos_fortes?: string | null
          remote_snapshot?: Json | null
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_hotspot_cleanup_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_hotspot_cleanup_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_hotspot_cleanup_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_hotspot_cleanup_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_hotspot_cleanup_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_hotspot_cleanup_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_hotspot_cleanup_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_image_batches: {
        Row: {
          created_at: string
          created_by: string | null
          duplicated_count: number
          expected_count: number
          failed_count: number
          id: string
          property_id: string
          registered_count: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          duplicated_count?: number
          expected_count: number
          failed_count?: number
          id?: string
          property_id: string
          registered_count?: number
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          duplicated_count?: number
          expected_count?: number
          failed_count?: number
          id?: string
          property_id?: string
          registered_count?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_image_batches_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_image_batches_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_image_batches_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_image_batches_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_image_batches_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_image_batches_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_image_batches_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_image_dispatch_state: {
        Row: {
          id: boolean
          last_dispatched_at: string | null
          last_error: string | null
          last_request_id: number | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          last_dispatched_at?: string | null
          last_error?: string | null
          last_request_id?: number | null
        }
        Update: {
          id?: boolean
          last_dispatched_at?: string | null
          last_error?: string | null
          last_request_id?: number | null
        }
        Relationships: []
      }
      property_image_jobs: {
        Row: {
          attempts: number
          correlation_id: string | null
          created_at: string
          destination_hash: string
          id: string
          image_id: string
          last_error_code: string | null
          last_error_message: string | null
          lease_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          property_id: string
          run_after: string
          status: string
          updated_at: string
          watermark_variant: string
          watermark_version: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          correlation_id?: string | null
          created_at?: string
          destination_hash: string
          id?: string
          image_id: string
          last_error_code?: string | null
          last_error_message?: string | null
          lease_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          property_id: string
          run_after?: string
          status?: string
          updated_at?: string
          watermark_variant: string
          watermark_version: string
        }
        Update: {
          attempts?: number
          correlation_id?: string | null
          created_at?: string
          destination_hash?: string
          id?: string
          image_id?: string
          last_error_code?: string | null
          last_error_message?: string | null
          lease_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          property_id?: string
          run_after?: string
          status?: string
          updated_at?: string
          watermark_variant?: string
          watermark_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_image_jobs_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: false
            referencedRelation: "property_images"
            referencedColumns: ["id"]
          },
        ]
      }
      property_image_legacy_review: {
        Row: {
          category: string
          created_at: string
          current_hash: string | null
          expected_hash: string | null
          image_id: string
          property_id: string
          review_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          current_hash?: string | null
          expected_hash?: string | null
          image_id: string
          property_id: string
          review_status?: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          current_hash?: string | null
          expected_hash?: string | null
          image_id?: string
          property_id?: string
          review_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_image_legacy_review_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: true
            referencedRelation: "property_images"
            referencedColumns: ["id"]
          },
        ]
      }
      property_image_provider_publications: {
        Row: {
          attempts: number
          content_hash: string | null
          created_at: string
          deleted_at: string | null
          delivery_file_name: string | null
          desired_state: string
          error_class: string | null
          external_image_id: string | null
          id: string
          image_id: string
          is_cover: boolean
          last_error_message: string | null
          last_op: string | null
          last_op_state: string | null
          next_retry_at: string | null
          pending_delete_at: string | null
          provider: Database["public"]["Enums"]["imobi_provider"]
          publication_id: string
          remote_destaque: boolean | null
          remote_url: string | null
          replacement_of_image_id: string | null
          status: string
          synced_at: string | null
          synced_position: number | null
          updated_at: string
          verification: Json | null
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          content_hash?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_file_name?: string | null
          desired_state?: string
          error_class?: string | null
          external_image_id?: string | null
          id?: string
          image_id: string
          is_cover?: boolean
          last_error_message?: string | null
          last_op?: string | null
          last_op_state?: string | null
          next_retry_at?: string | null
          pending_delete_at?: string | null
          provider: Database["public"]["Enums"]["imobi_provider"]
          publication_id: string
          remote_destaque?: boolean | null
          remote_url?: string | null
          replacement_of_image_id?: string | null
          status?: string
          synced_at?: string | null
          synced_position?: number | null
          updated_at?: string
          verification?: Json | null
          verified_at?: string | null
        }
        Update: {
          attempts?: number
          content_hash?: string | null
          created_at?: string
          deleted_at?: string | null
          delivery_file_name?: string | null
          desired_state?: string
          error_class?: string | null
          external_image_id?: string | null
          id?: string
          image_id?: string
          is_cover?: boolean
          last_error_message?: string | null
          last_op?: string | null
          last_op_state?: string | null
          next_retry_at?: string | null
          pending_delete_at?: string | null
          provider?: Database["public"]["Enums"]["imobi_provider"]
          publication_id?: string
          remote_destaque?: boolean | null
          remote_url?: string | null
          replacement_of_image_id?: string | null
          status?: string
          synced_at?: string | null
          synced_position?: number | null
          updated_at?: string
          verification?: Json | null
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_image_provider_publications_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: false
            referencedRelation: "property_images"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_image_provider_publications_publication_id_fkey"
            columns: ["publication_id"]
            isOneToOne: false
            referencedRelation: "property_provider_publications"
            referencedColumns: ["id"]
          },
        ]
      }
      property_image_upload_reservations: {
        Row: {
          attempts: number
          batch_id: string | null
          content_hash: string
          created_at: string
          error_code: string | null
          file_name: string
          id: string
          image_id: string | null
          mime_type: string | null
          next_check_at: string
          property_id: string
          replacement_for: string | null
          resolved_at: string | null
          size_bytes: number | null
          status: string
          storage_cleaned_at: string | null
          storage_path: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          batch_id?: string | null
          content_hash: string
          created_at?: string
          error_code?: string | null
          file_name: string
          id?: string
          image_id?: string | null
          mime_type?: string | null
          next_check_at?: string
          property_id: string
          replacement_for?: string | null
          resolved_at?: string | null
          size_bytes?: number | null
          status?: string
          storage_cleaned_at?: string | null
          storage_path: string
          uploaded_by: string
        }
        Update: {
          attempts?: number
          batch_id?: string | null
          content_hash?: string
          created_at?: string
          error_code?: string | null
          file_name?: string
          id?: string
          image_id?: string | null
          mime_type?: string | null
          next_check_at?: string
          property_id?: string
          replacement_for?: string | null
          resolved_at?: string | null
          size_bytes?: number | null
          status?: string
          storage_cleaned_at?: string | null
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_image_upload_reservations_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "property_image_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_image_upload_reservations_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: false
            referencedRelation: "property_images"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_image_upload_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_image_upload_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_image_upload_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_image_upload_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_image_upload_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_image_upload_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_image_upload_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_images: {
        Row: {
          alt_text: string | null
          batch_id: string | null
          content_hash: string | null
          created_at: string
          desired_destination_hash: string | null
          destination_hash: string | null
          file_name: string
          height: number | null
          id: string
          is_cover: boolean
          mime_type: string | null
          orientation_override: string | null
          original_checksum: string | null
          original_storage_path: string | null
          owned_photo_slot: string | null
          pending_remote_delete: boolean
          position: number
          processed_at: string | null
          processed_checksum: string | null
          processed_storage_path: string | null
          processing_error_code: string | null
          processing_error_message: string | null
          processing_finished_at: string | null
          processing_started_at: string | null
          processing_status: string
          property_id: string
          replacement_target_image_id: string | null
          size_bytes: number | null
          storage_path: string
          thumbnail_storage_path: string | null
          updated_at: string
          upload_status: string
          uploaded_by: string | null
          watermark_variant: string | null
          watermark_version: string | null
          width: number | null
          cordial_site_image_signature: string | null
          morar_site_image_signature: string | null
          owned_photo_source_version: string | null
        }
        ComputedFields:
          | "cordial_site_image_signature"
          | "morar_site_image_signature"
          | "owned_photo_source_version"
        Insert: {
          alt_text?: string | null
          batch_id?: string | null
          content_hash?: string | null
          created_at?: string
          desired_destination_hash?: string | null
          destination_hash?: string | null
          file_name: string
          height?: number | null
          id?: string
          is_cover?: boolean
          mime_type?: string | null
          orientation_override?: string | null
          original_checksum?: string | null
          original_storage_path?: string | null
          owned_photo_slot?: string | null
          pending_remote_delete?: boolean
          position?: number
          processed_at?: string | null
          processed_checksum?: string | null
          processed_storage_path?: string | null
          processing_error_code?: string | null
          processing_error_message?: string | null
          processing_finished_at?: string | null
          processing_started_at?: string | null
          processing_status?: string
          property_id: string
          replacement_target_image_id?: string | null
          size_bytes?: number | null
          storage_path: string
          thumbnail_storage_path?: string | null
          updated_at?: string
          upload_status?: string
          uploaded_by?: string | null
          watermark_variant?: string | null
          watermark_version?: string | null
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          batch_id?: string | null
          content_hash?: string | null
          created_at?: string
          desired_destination_hash?: string | null
          destination_hash?: string | null
          file_name?: string
          height?: number | null
          id?: string
          is_cover?: boolean
          mime_type?: string | null
          orientation_override?: string | null
          original_checksum?: string | null
          original_storage_path?: string | null
          owned_photo_slot?: string | null
          pending_remote_delete?: boolean
          position?: number
          processed_at?: string | null
          processed_checksum?: string | null
          processed_storage_path?: string | null
          processing_error_code?: string | null
          processing_error_message?: string | null
          processing_finished_at?: string | null
          processing_started_at?: string | null
          processing_status?: string
          property_id?: string
          replacement_target_image_id?: string | null
          size_bytes?: number | null
          storage_path?: string
          thumbnail_storage_path?: string | null
          updated_at?: string
          upload_status?: string
          uploaded_by?: string | null
          watermark_variant?: string | null
          watermark_version?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "property_images_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "property_image_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_import_candidates: {
        Row: {
          created_at: string
          external_property_id: string
          external_reference: string | null
          id: string
          images_count: number
          last_error_message: string | null
          match_confidence: number | null
          match_property_id: string | null
          match_reason: string | null
          normalized: NonNullable<Json>
          provider: Database["public"]["Enums"]["imobi_provider"]
          remote_hash: string | null
          remote_payload: NonNullable<Json>
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          run_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_property_id: string
          external_reference?: string | null
          id?: string
          images_count?: number
          last_error_message?: string | null
          match_confidence?: number | null
          match_property_id?: string | null
          match_reason?: string | null
          normalized?: NonNullable<Json>
          provider: Database["public"]["Enums"]["imobi_provider"]
          remote_hash?: string | null
          remote_payload?: NonNullable<Json>
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          run_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          external_property_id?: string
          external_reference?: string | null
          id?: string
          images_count?: number
          last_error_message?: string | null
          match_confidence?: number | null
          match_property_id?: string | null
          match_reason?: string | null
          normalized?: NonNullable<Json>
          provider?: Database["public"]["Enums"]["imobi_provider"]
          remote_hash?: string | null
          remote_payload?: NonNullable<Json>
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          run_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_import_candidates_match_property_id_fkey"
            columns: ["match_property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_import_candidates_match_property_id_fkey"
            columns: ["match_property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_import_candidates_match_property_id_fkey"
            columns: ["match_property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_import_candidates_match_property_id_fkey"
            columns: ["match_property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_import_candidates_match_property_id_fkey"
            columns: ["match_property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_import_candidates_match_property_id_fkey"
            columns: ["match_property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_import_candidates_match_property_id_fkey"
            columns: ["match_property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_import_candidates_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "property_import_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      property_import_jobs: {
        Row: {
          attempts: number
          correlation_id: string
          created_at: string
          external_property_id: string | null
          finished_at: string | null
          id: string
          idempotency_key: string
          job_type: string
          last_error_category: string | null
          last_error_message: string | null
          lease_token: string | null
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          next_run_at: string
          page: number | null
          payload: NonNullable<Json>
          provider: Database["public"]["Enums"]["imobi_provider"]
          recovery_attempts: number
          run_id: string
          status: Database["public"]["Enums"]["property_sync_job_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          correlation_id?: string
          created_at?: string
          external_property_id?: string | null
          finished_at?: string | null
          id?: string
          idempotency_key: string
          job_type: string
          last_error_category?: string | null
          last_error_message?: string | null
          lease_token?: string | null
          lock_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          next_run_at?: string
          page?: number | null
          payload?: NonNullable<Json>
          provider: Database["public"]["Enums"]["imobi_provider"]
          recovery_attempts?: number
          run_id: string
          status?: Database["public"]["Enums"]["property_sync_job_status"]
          updated_at?: string
        }
        Update: {
          attempts?: number
          correlation_id?: string
          created_at?: string
          external_property_id?: string | null
          finished_at?: string | null
          id?: string
          idempotency_key?: string
          job_type?: string
          last_error_category?: string | null
          last_error_message?: string | null
          lease_token?: string | null
          lock_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          next_run_at?: string
          page?: number | null
          payload?: NonNullable<Json>
          provider?: Database["public"]["Enums"]["imobi_provider"]
          recovery_attempts?: number
          run_id?: string
          status?: Database["public"]["Enums"]["property_sync_job_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_import_jobs_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "property_import_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      property_import_runs: {
        Row: {
          checkpoint: NonNullable<Json>
          created_at: string
          finished_at: string | null
          id: string
          images_discovered: number
          images_errored: number
          images_imported: number
          last_error_message: string | null
          mode: string
          pages_discovered: number
          pages_processed: number
          properties_ambiguous: number
          properties_created: number
          properties_discovered: number
          properties_errored: number
          properties_ignored: number
          properties_linked: number
          properties_updated: number
          provider: Database["public"]["Enums"]["imobi_provider"]
          requested_by: string | null
          started_at: string | null
          status: string
          summary: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checkpoint?: NonNullable<Json>
          created_at?: string
          finished_at?: string | null
          id?: string
          images_discovered?: number
          images_errored?: number
          images_imported?: number
          last_error_message?: string | null
          mode?: string
          pages_discovered?: number
          pages_processed?: number
          properties_ambiguous?: number
          properties_created?: number
          properties_discovered?: number
          properties_errored?: number
          properties_ignored?: number
          properties_linked?: number
          properties_updated?: number
          provider: Database["public"]["Enums"]["imobi_provider"]
          requested_by?: string | null
          started_at?: string | null
          status?: string
          summary?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          checkpoint?: NonNullable<Json>
          created_at?: string
          finished_at?: string | null
          id?: string
          images_discovered?: number
          images_errored?: number
          images_imported?: number
          last_error_message?: string | null
          mode?: string
          pages_discovered?: number
          pages_processed?: number
          properties_ambiguous?: number
          properties_created?: number
          properties_discovered?: number
          properties_errored?: number
          properties_ignored?: number
          properties_linked?: number
          properties_updated?: number
          provider?: Database["public"]["Enums"]["imobi_provider"]
          requested_by?: string | null
          started_at?: string | null
          status?: string
          summary?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      property_incident_audit: {
        Row: {
          action: string
          after_state: Json | null
          before_state: Json | null
          created_at: string
          entity: string
          entity_id: string
          id: string
          incident: string
          revert_hint: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          after_state?: Json | null
          before_state?: Json | null
          created_at?: string
          entity: string
          entity_id: string
          id?: string
          incident: string
          revert_hint?: string | null
        }
        Update: {
          action?: string
          after_state?: Json | null
          before_state?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string
          id?: string
          incident?: string
          revert_hint?: string | null
        }
        Relationships: []
      }
      property_provider_publications: {
        Row: {
          archive_intent_revision: number | null
          archived_at: string | null
          baseline_at: string | null
          characteristic_codes: Json | null
          characteristic_sync_incomplete: boolean
          characteristic_synced_at: string | null
          commercial_reference: string | null
          confirmed_field_snapshot: Json | null
          confirmed_revision: number | null
          conflict_count: number
          create_absent_checks: number
          create_absent_checks_before: number | null
          create_ambiguous_at: string | null
          create_first_requested_at: string | null
          create_lock_expires_at: string | null
          create_lock_worker: string | null
          create_prepared_at: string | null
          create_state: string | null
          create_state_before: string | null
          created_at: string
          desired_availability: string
          echo_expires_at: string | null
          echo_payload_hash: string | null
          enabled: boolean
          external_property_id: string | null
          external_public_url: string | null
          external_reference: string
          gallery_revision: number | null
          id: string
          import_run_id: string | null
          last_error_category: string | null
          last_error_code: string | null
          last_error_message: string | null
          last_field_verification: Json | null
          last_imported_at: string | null
          last_media_synced_at: string | null
          last_media_verified_at: string | null
          last_payload_hash: string | null
          last_payload_snapshot: Json | null
          last_payload_synced_at: string | null
          last_published_hash: string | null
          last_repair_requested_at: string | null
          last_repair_signature: string | null
          last_synced_at: string | null
          last_synced_revision: number | null
          last_verified_at: string | null
          local_desired_hash: string | null
          media_attention_reason: string | null
          media_dirty_at: string | null
          media_dirty_revision: number | null
          media_expected_count: number | null
          media_failed_count: number | null
          media_no_progress_runs: number
          media_order_guarantee: string | null
          media_read_unreliable_streak: number
          media_rebuild_state: Json | null
          media_recovery_attempts: number
          media_recovery_next_at: string | null
          media_remote_count: number | null
          media_status: string | null
          media_synced_count: number | null
          property_id: string
          provider: Database["public"]["Enums"]["imobi_provider"]
          publication_intent_revision: number
          remote_codigo_corretor: string | null
          remote_codigo_proprietario: string | null
          remote_codigo_usuario_adicional: string | null
          remote_field_snapshot: Json | null
          remote_links_synced_at: string | null
          remote_match_checked_at: string | null
          remote_match_count: number | null
          remote_match_ids: string[] | null
          remote_observed_hash: string | null
          remote_read_state: string | null
          remote_snapshot_at: string | null
          status: Database["public"]["Enums"]["property_publication_status"]
          synced_gallery_revision: number | null
          system_managed: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archive_intent_revision?: number | null
          archived_at?: string | null
          baseline_at?: string | null
          characteristic_codes?: Json | null
          characteristic_sync_incomplete?: boolean
          characteristic_synced_at?: string | null
          commercial_reference?: string | null
          confirmed_field_snapshot?: Json | null
          confirmed_revision?: number | null
          conflict_count?: number
          create_absent_checks?: number
          create_absent_checks_before?: number | null
          create_ambiguous_at?: string | null
          create_first_requested_at?: string | null
          create_lock_expires_at?: string | null
          create_lock_worker?: string | null
          create_prepared_at?: string | null
          create_state?: string | null
          create_state_before?: string | null
          created_at?: string
          desired_availability?: string
          echo_expires_at?: string | null
          echo_payload_hash?: string | null
          enabled?: boolean
          external_property_id?: string | null
          external_public_url?: string | null
          external_reference: string
          gallery_revision?: number | null
          id?: string
          import_run_id?: string | null
          last_error_category?: string | null
          last_error_code?: string | null
          last_error_message?: string | null
          last_field_verification?: Json | null
          last_imported_at?: string | null
          last_media_synced_at?: string | null
          last_media_verified_at?: string | null
          last_payload_hash?: string | null
          last_payload_snapshot?: Json | null
          last_payload_synced_at?: string | null
          last_published_hash?: string | null
          last_repair_requested_at?: string | null
          last_repair_signature?: string | null
          last_synced_at?: string | null
          last_synced_revision?: number | null
          last_verified_at?: string | null
          local_desired_hash?: string | null
          media_attention_reason?: string | null
          media_dirty_at?: string | null
          media_dirty_revision?: number | null
          media_expected_count?: number | null
          media_failed_count?: number | null
          media_no_progress_runs?: number
          media_order_guarantee?: string | null
          media_read_unreliable_streak?: number
          media_rebuild_state?: Json | null
          media_recovery_attempts?: number
          media_recovery_next_at?: string | null
          media_remote_count?: number | null
          media_status?: string | null
          media_synced_count?: number | null
          property_id: string
          provider: Database["public"]["Enums"]["imobi_provider"]
          publication_intent_revision?: number
          remote_codigo_corretor?: string | null
          remote_codigo_proprietario?: string | null
          remote_codigo_usuario_adicional?: string | null
          remote_field_snapshot?: Json | null
          remote_links_synced_at?: string | null
          remote_match_checked_at?: string | null
          remote_match_count?: number | null
          remote_match_ids?: string[] | null
          remote_observed_hash?: string | null
          remote_read_state?: string | null
          remote_snapshot_at?: string | null
          status?: Database["public"]["Enums"]["property_publication_status"]
          synced_gallery_revision?: number | null
          system_managed?: boolean
          updated_at?: string
        }
        Update: {
          archive_intent_revision?: number | null
          archived_at?: string | null
          baseline_at?: string | null
          characteristic_codes?: Json | null
          characteristic_sync_incomplete?: boolean
          characteristic_synced_at?: string | null
          commercial_reference?: string | null
          confirmed_field_snapshot?: Json | null
          confirmed_revision?: number | null
          conflict_count?: number
          create_absent_checks?: number
          create_absent_checks_before?: number | null
          create_ambiguous_at?: string | null
          create_first_requested_at?: string | null
          create_lock_expires_at?: string | null
          create_lock_worker?: string | null
          create_prepared_at?: string | null
          create_state?: string | null
          create_state_before?: string | null
          created_at?: string
          desired_availability?: string
          echo_expires_at?: string | null
          echo_payload_hash?: string | null
          enabled?: boolean
          external_property_id?: string | null
          external_public_url?: string | null
          external_reference?: string
          gallery_revision?: number | null
          id?: string
          import_run_id?: string | null
          last_error_category?: string | null
          last_error_code?: string | null
          last_error_message?: string | null
          last_field_verification?: Json | null
          last_imported_at?: string | null
          last_media_synced_at?: string | null
          last_media_verified_at?: string | null
          last_payload_hash?: string | null
          last_payload_snapshot?: Json | null
          last_payload_synced_at?: string | null
          last_published_hash?: string | null
          last_repair_requested_at?: string | null
          last_repair_signature?: string | null
          last_synced_at?: string | null
          last_synced_revision?: number | null
          last_verified_at?: string | null
          local_desired_hash?: string | null
          media_attention_reason?: string | null
          media_dirty_at?: string | null
          media_dirty_revision?: number | null
          media_expected_count?: number | null
          media_failed_count?: number | null
          media_no_progress_runs?: number
          media_order_guarantee?: string | null
          media_read_unreliable_streak?: number
          media_rebuild_state?: Json | null
          media_recovery_attempts?: number
          media_recovery_next_at?: string | null
          media_remote_count?: number | null
          media_status?: string | null
          media_synced_count?: number | null
          property_id?: string
          provider?: Database["public"]["Enums"]["imobi_provider"]
          publication_intent_revision?: number
          remote_codigo_corretor?: string | null
          remote_codigo_proprietario?: string | null
          remote_codigo_usuario_adicional?: string | null
          remote_field_snapshot?: Json | null
          remote_links_synced_at?: string | null
          remote_match_checked_at?: string | null
          remote_match_count?: number | null
          remote_match_ids?: string[] | null
          remote_observed_hash?: string | null
          remote_read_state?: string | null
          remote_snapshot_at?: string | null
          status?: Database["public"]["Enums"]["property_publication_status"]
          synced_gallery_revision?: number | null
          system_managed?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_provider_publications_import_run_id_fkey"
            columns: ["import_run_id"]
            isOneToOne: false
            referencedRelation: "property_import_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_provider_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_provider_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_provider_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_provider_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_provider_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_provider_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_provider_publications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_provider_recovery_circuit: {
        Row: {
          auth_error_count: number
          blocked_until: string | null
          last_auth_error_at: string | null
          last_auth_status: number | null
          last_probe_at: string | null
          last_rate_limit_at: string | null
          last_success_at: string | null
          next_probe_at: string
          probe_count: number
          provider: Database["public"]["Enums"]["imobi_provider"]
          rate_limited_until: string | null
        }
        ComputedFields: never
        Insert: {
          auth_error_count?: number
          blocked_until?: string | null
          last_auth_error_at?: string | null
          last_auth_status?: number | null
          last_probe_at?: string | null
          last_rate_limit_at?: string | null
          last_success_at?: string | null
          next_probe_at?: string
          probe_count?: number
          provider: Database["public"]["Enums"]["imobi_provider"]
          rate_limited_until?: string | null
        }
        Update: {
          auth_error_count?: number
          blocked_until?: string | null
          last_auth_error_at?: string | null
          last_auth_status?: number | null
          last_probe_at?: string | null
          last_rate_limit_at?: string | null
          last_success_at?: string | null
          next_probe_at?: string
          probe_count?: number
          provider?: Database["public"]["Enums"]["imobi_provider"]
          rate_limited_until?: string | null
        }
        Relationships: []
      }
      property_registration_ads: {
        Row: {
          approval: Json | null
          approved_content: Json | null
          approved_imobi: Json | null
          approved_revision: number | null
          draft: Json | null
          draft_property_revision: number | null
          property_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          approval?: Json | null
          approved_content?: Json | null
          approved_imobi?: Json | null
          approved_revision?: number | null
          draft?: Json | null
          draft_property_revision?: number | null
          property_id: string
          version?: number
        }
        Update: {
          approval?: Json | null
          approved_content?: Json | null
          approved_imobi?: Json | null
          approved_revision?: number | null
          draft?: Json | null
          draft_property_revision?: number | null
          property_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "property_registration_ads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_registration_ads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_registration_ads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_registration_ads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_registration_ads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_registration_ads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_registration_ads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_sync_attempts: {
        Row: {
          attempt_number: number
          correlation_id: string | null
          created_at: string
          duration_ms: number | null
          error_category: string | null
          error_message: string | null
          http_status: number | null
          id: string
          job_id: string
          ok: boolean
          outcome: string | null
          request_path: string | null
          response_excerpt: string | null
          step: string | null
        }
        ComputedFields: never
        Insert: {
          attempt_number: number
          correlation_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error_category?: string | null
          error_message?: string | null
          http_status?: number | null
          id?: string
          job_id: string
          ok?: boolean
          outcome?: string | null
          request_path?: string | null
          response_excerpt?: string | null
          step?: string | null
        }
        Update: {
          attempt_number?: number
          correlation_id?: string | null
          created_at?: string
          duration_ms?: number | null
          error_category?: string | null
          error_message?: string | null
          http_status?: number | null
          id?: string
          job_id?: string
          ok?: boolean
          outcome?: string | null
          request_path?: string | null
          response_excerpt?: string | null
          step?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_sync_attempts_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "property_sync_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      property_sync_jobs: {
        Row: {
          action: Database["public"]["Enums"]["property_sync_action"]
          attempts: number
          changed_fields: string[] | null
          checkpoint: Json | null
          correlation_id: string
          created_at: string
          finished_at: string | null
          id: string
          last_error_category: string | null
          last_error_message: string | null
          last_http_status: number | null
          lease_token: string | null
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          next_recovery_at: string | null
          next_run_at: string
          property_id: string
          provider: Database["public"]["Enums"]["imobi_provider"]
          publication_intent_revision: number | null
          recovery_attempts: number
          requested_by: string | null
          requested_revision: number
          status: Database["public"]["Enums"]["property_sync_job_status"]
          superseded_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: Database["public"]["Enums"]["property_sync_action"]
          attempts?: number
          changed_fields?: string[] | null
          checkpoint?: Json | null
          correlation_id?: string
          created_at?: string
          finished_at?: string | null
          id?: string
          last_error_category?: string | null
          last_error_message?: string | null
          last_http_status?: number | null
          lease_token?: string | null
          lock_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          next_recovery_at?: string | null
          next_run_at?: string
          property_id: string
          provider: Database["public"]["Enums"]["imobi_provider"]
          publication_intent_revision?: number | null
          recovery_attempts?: number
          requested_by?: string | null
          requested_revision?: number
          status?: Database["public"]["Enums"]["property_sync_job_status"]
          superseded_by?: string | null
          updated_at?: string
        }
        Update: {
          action?: Database["public"]["Enums"]["property_sync_action"]
          attempts?: number
          changed_fields?: string[] | null
          checkpoint?: Json | null
          correlation_id?: string
          created_at?: string
          finished_at?: string | null
          id?: string
          last_error_category?: string | null
          last_error_message?: string | null
          last_http_status?: number | null
          lease_token?: string | null
          lock_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          next_recovery_at?: string | null
          next_run_at?: string
          property_id?: string
          provider?: Database["public"]["Enums"]["imobi_provider"]
          publication_intent_revision?: number | null
          recovery_attempts?: number
          requested_by?: string | null
          requested_revision?: number
          status?: Database["public"]["Enums"]["property_sync_job_status"]
          superseded_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_sync_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_sync_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_sync_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_sync_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_sync_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_sync_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_sync_jobs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      property_videos: {
        Row: {
          checksum: string | null
          created_at: string
          file_name: string
          id: string
          mime_type: string | null
          position: number
          property_id: string
          size_bytes: number | null
          storage_path: string
          updated_at: string
          upload_status: string
          uploaded_by: string | null
          cordial_site_video_signature: string | null
        }
        ComputedFields: "cordial_site_video_signature"
        Insert: {
          checksum?: string | null
          created_at?: string
          file_name: string
          id?: string
          mime_type?: string | null
          position?: number
          property_id: string
          size_bytes?: number | null
          storage_path: string
          updated_at?: string
          upload_status?: string
          uploaded_by?: string | null
        }
        Update: {
          checksum?: string | null
          created_at?: string
          file_name?: string
          id?: string
          mime_type?: string | null
          position?: number
          property_id?: string
          size_bytes?: number | null
          storage_path?: string
          updated_at?: string
          upload_status?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_videos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_videos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_videos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_videos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_videos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_videos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_videos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_catalog_items: {
        Row: {
          external_code: string
          group_name: string | null
          id: string
          kind: string
          label: string
          normalized_label: string
          payload: NonNullable<Json>
          provider: Database["public"]["Enums"]["imobi_provider"]
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          external_code: string
          group_name?: string | null
          id?: string
          kind: string
          label: string
          normalized_label: string
          payload?: NonNullable<Json>
          provider: Database["public"]["Enums"]["imobi_provider"]
          synced_at?: string
        }
        Update: {
          external_code?: string
          group_name?: string | null
          id?: string
          kind?: string
          label?: string
          normalized_label?: string
          payload?: NonNullable<Json>
          provider?: Database["public"]["Enums"]["imobi_provider"]
          synced_at?: string
        }
        Relationships: []
      }
      provider_code_reservations: {
        Row: {
          code: string
          committed_at: string | null
          created_at: string
          expires_at: string
          id: string
          property_id: string | null
          provider: Database["public"]["Enums"]["imobi_provider"]
          reserved_at: string
          reserved_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          committed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          property_id?: string | null
          provider: Database["public"]["Enums"]["imobi_provider"]
          reserved_at?: string
          reserved_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          committed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          property_id?: string | null
          provider?: Database["public"]["Enums"]["imobi_provider"]
          reserved_at?: string
          reserved_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_code_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "provider_code_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "provider_code_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_code_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "provider_code_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "provider_code_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_code_reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_rate_events: {
        Row: {
          created_at: string
          id: number
          provider: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          provider: string
        }
        Update: {
          created_at?: string
          id?: number
          provider?: string
        }
        Relationships: []
      }
      provider_value_maps: {
        Row: {
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          domain: string
          external_code: string
          id: string
          local_key: string
          provider: Database["public"]["Enums"]["imobi_provider"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          domain: string
          external_code: string
          id?: string
          local_key: string
          provider: Database["public"]["Enums"]["imobi_provider"]
          updated_at?: string
        }
        Update: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          domain?: string
          external_code?: string
          id?: string
          local_key?: string
          provider?: Database["public"]["Enums"]["imobi_provider"]
          updated_at?: string
        }
        Relationships: []
      }
      public_site_derivatives: {
        Row: {
          checksum: string | null
          key: string
          lease: string | null
          lease_until: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checksum?: string | null
          key: string
          lease?: string | null
          lease_until?: string | null
          state?: string
          updated_at?: string
        }
        Update: {
          checksum?: string | null
          key?: string
          lease?: string | null
          lease_until?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: []
      }
      public_site_media_worker_health: {
        Row: {
          id: boolean
          last_config_error: string | null
          last_dispatched_at: string | null
          last_request_id: number | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          last_config_error?: string | null
          last_dispatched_at?: string | null
          last_request_id?: number | null
        }
        Update: {
          id?: boolean
          last_config_error?: string | null
          last_dispatched_at?: string | null
          last_request_id?: number | null
        }
        Relationships: []
      }
      push_outbox: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          dedup_key: string | null
          event_at: string | null
          id: string
          last_error: string | null
          last_error_at: string | null
          next_attempt_at: string | null
          notification_id: string
          processed_at: string | null
          queued_at: string | null
          sent_at: string | null
          sent_tokens: string[]
          status: string
          summary_id: string | null
          tipo: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          dedup_key?: string | null
          event_at?: string | null
          id?: string
          last_error?: string | null
          last_error_at?: string | null
          next_attempt_at?: string | null
          notification_id: string
          processed_at?: string | null
          queued_at?: string | null
          sent_at?: string | null
          sent_tokens?: string[]
          status?: string
          summary_id?: string | null
          tipo?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          dedup_key?: string | null
          event_at?: string | null
          id?: string
          last_error?: string | null
          last_error_at?: string | null
          next_attempt_at?: string | null
          notification_id?: string
          processed_at?: string | null
          queued_at?: string | null
          sent_at?: string | null
          sent_tokens?: string[]
          status?: string
          summary_id?: string | null
          tipo?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_outbox_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: true
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      real_estate_sales: {
        Row: {
          area_m2: number | null
          attendance_id: string | null
          bathrooms: number | null
          bedrooms: number | null
          buyer_address: string | null
          buyer_document: string | null
          buyer_email: string | null
          buyer_name: string
          buyer_observations: string | null
          buyer_phone: string | null
          commission_percentage: number | null
          commission_value: number | null
          contract_file_name: string | null
          contract_file_path: string | null
          created_at: string
          document_status: string
          id: string
          imobiliaria: string
          notes: string | null
          payment_details: string | null
          payment_method: string | null
          previous_asking_price: number | null
          property_address: string
          property_city_state: string | null
          property_id: string | null
          property_name: string
          property_neighborhood: string | null
          property_type: string
          responsible_agent: string | null
          sale_date: string
          sale_status: string
          sale_value: number
          supporting_document_file_name: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area_m2?: number | null
          attendance_id?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          buyer_address?: string | null
          buyer_document?: string | null
          buyer_email?: string | null
          buyer_name: string
          buyer_observations?: string | null
          buyer_phone?: string | null
          commission_percentage?: number | null
          commission_value?: number | null
          contract_file_name?: string | null
          contract_file_path?: string | null
          created_at?: string
          document_status?: string
          id?: string
          imobiliaria?: string
          notes?: string | null
          payment_details?: string | null
          payment_method?: string | null
          previous_asking_price?: number | null
          property_address: string
          property_city_state?: string | null
          property_id?: string | null
          property_name: string
          property_neighborhood?: string | null
          property_type?: string
          responsible_agent?: string | null
          sale_date: string
          sale_status?: string
          sale_value: number
          supporting_document_file_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          area_m2?: number | null
          attendance_id?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          buyer_address?: string | null
          buyer_document?: string | null
          buyer_email?: string | null
          buyer_name?: string
          buyer_observations?: string | null
          buyer_phone?: string | null
          commission_percentage?: number | null
          commission_value?: number | null
          contract_file_name?: string | null
          contract_file_path?: string | null
          created_at?: string
          document_status?: string
          id?: string
          imobiliaria?: string
          notes?: string | null
          payment_details?: string | null
          payment_method?: string | null
          previous_asking_price?: number | null
          property_address?: string
          property_city_state?: string | null
          property_id?: string | null
          property_name?: string
          property_neighborhood?: string | null
          property_type?: string
          responsible_agent?: string | null
          sale_date?: string
          sale_status?: string
          sale_value?: number
          supporting_document_file_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      realce_item_events: {
        Row: {
          created_at: string
          detail: string | null
          id: number
          item_id: string
          status: string
          test_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          id?: never
          item_id: string
          status: string
          test_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          id?: never
          item_id?: string
          status?: string
          test_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "realce_item_events_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "realce_items"
            referencedColumns: ["id"]
          },
        ]
      }
      realce_items: {
        Row: {
          attempts: number
          created_at: string
          decision: string | null
          duration_ms: number | null
          error_message: string | null
          finished_at: string | null
          id: string
          lease_until: string | null
          model: string | null
          next_attempt_at: string | null
          original_bytes: number
          original_mime: string
          original_name: string
          original_path: string
          position: number
          provider: string | null
          queued_at: string | null
          result_height: number | null
          result_note: string | null
          result_path: string | null
          result_width: number | null
          selected: boolean
          started_at: string | null
          status: string
          technique: string | null
          test_id: string
          updated_at: string
          user_id: string
          work_height: number
          work_path: string
          work_width: number
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          decision?: string | null
          duration_ms?: number | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          lease_until?: string | null
          model?: string | null
          next_attempt_at?: string | null
          original_bytes?: number
          original_mime: string
          original_name: string
          original_path: string
          position?: number
          provider?: string | null
          queued_at?: string | null
          result_height?: number | null
          result_note?: string | null
          result_path?: string | null
          result_width?: number | null
          selected?: boolean
          started_at?: string | null
          status?: string
          technique?: string | null
          test_id: string
          updated_at?: string
          user_id?: string
          work_height: number
          work_path: string
          work_width: number
        }
        Update: {
          attempts?: number
          created_at?: string
          decision?: string | null
          duration_ms?: number | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          lease_until?: string | null
          model?: string | null
          next_attempt_at?: string | null
          original_bytes?: number
          original_mime?: string
          original_name?: string
          original_path?: string
          position?: number
          provider?: string | null
          queued_at?: string | null
          result_height?: number | null
          result_note?: string | null
          result_path?: string | null
          result_width?: number | null
          selected?: boolean
          started_at?: string | null
          status?: string
          technique?: string | null
          test_id?: string
          updated_at?: string
          user_id?: string
          work_height?: number
          work_path?: string
          work_width?: number
        }
        Relationships: [
          {
            foreignKeyName: "realce_items_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "realce_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      realce_tests: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rental_boleto_events: {
        Row: {
          actor: string | null
          boleto_id: string
          created_at: string
          de: string | null
          detalhe: NonNullable<Json>
          http_status: number | null
          id: string
          mensagem: string | null
          para: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          boleto_id: string
          created_at?: string
          de?: string | null
          detalhe?: NonNullable<Json>
          http_status?: number | null
          id?: string
          mensagem?: string | null
          para: string
        }
        Update: {
          actor?: string | null
          boleto_id?: string
          created_at?: string
          de?: string | null
          detalhe?: NonNullable<Json>
          http_status?: number | null
          id?: string
          mensagem?: string | null
          para?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_boleto_events_boleto_id_fkey"
            columns: ["boleto_id"]
            isOneToOne: false
            referencedRelation: "rental_boletos"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_boletos: {
        Row: {
          account_id: string
          ambiente: string
          brand: string
          codigo_barras: string | null
          competencia: string
          contract_id: string
          created_at: string
          created_by: string
          emission_id: string | null
          estado: string
          id: string
          id_titulo_empresa: string
          linha_digitavel: string | null
          linha_validada: boolean | null
          liquidacao_evidencia: Json | null
          nosso_numero: string | null
          ocorrencia: number
          pdf_estado: string
          pdf_path: string | null
          seu_numero: string
          situacao_banco: string | null
          snapshot: NonNullable<Json>
          total_centavos: number
          ultimo_erro: string | null
          updated_at: string
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          ambiente: string
          brand: string
          codigo_barras?: string | null
          competencia: string
          contract_id: string
          created_at?: string
          created_by: string
          emission_id?: string | null
          estado?: string
          id?: string
          id_titulo_empresa: string
          linha_digitavel?: string | null
          linha_validada?: boolean | null
          liquidacao_evidencia?: Json | null
          nosso_numero?: string | null
          ocorrencia: number
          pdf_estado?: string
          pdf_path?: string | null
          seu_numero: string
          situacao_banco?: string | null
          snapshot: NonNullable<Json>
          total_centavos: number
          ultimo_erro?: string | null
          updated_at?: string
          vencimento: string
        }
        Update: {
          account_id?: string
          ambiente?: string
          brand?: string
          codigo_barras?: string | null
          competencia?: string
          contract_id?: string
          created_at?: string
          created_by?: string
          emission_id?: string | null
          estado?: string
          id?: string
          id_titulo_empresa?: string
          linha_digitavel?: string | null
          linha_validada?: boolean | null
          liquidacao_evidencia?: Json | null
          nosso_numero?: string | null
          ocorrencia?: number
          pdf_estado?: string
          pdf_path?: string | null
          seu_numero?: string
          situacao_banco?: string | null
          snapshot?: NonNullable<Json>
          total_centavos?: number
          ultimo_erro?: string | null
          updated_at?: string
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_boletos_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "billing_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_boletos_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_boletos_emission_id_fkey"
            columns: ["emission_id"]
            isOneToOne: false
            referencedRelation: "rental_emissions"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_contract_adjustments: {
        Row: {
          ativo: boolean
          contract_id: string
          created_at: string
          created_by: string
          descricao: string
          fim_competencia: string | null
          id: string
          inicio_competencia: string
          repassar_proprietario: boolean
          tipo: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          contract_id: string
          created_at?: string
          created_by?: string
          descricao: string
          fim_competencia?: string | null
          id?: string
          inicio_competencia: string
          repassar_proprietario?: boolean
          tipo?: string
          updated_at?: string
          valor: number
        }
        Update: {
          ativo?: boolean
          contract_id?: string
          created_at?: string
          created_by?: string
          descricao?: string
          fim_competencia?: string | null
          id?: string
          inicio_competencia?: string
          repassar_proprietario?: boolean
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "rental_contract_adjustments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_contract_documents: {
        Row: {
          category: string
          contract_id: string
          created_at: string
          drive_file_id: string | null
          drive_last_error: string | null
          drive_last_synced_at: string | null
          drive_mime_type: string | null
          drive_sync_status: string
          drive_web_view_url: string | null
          file_name: string
          file_path: string
          id: string
          mime_type: string | null
          origin: string
          review_revision: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          signed_at: string | null
          size_bytes: number | null
          source_revision: string | null
          updated_by: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          contract_id: string
          created_at?: string
          drive_file_id?: string | null
          drive_last_error?: string | null
          drive_last_synced_at?: string | null
          drive_mime_type?: string | null
          drive_sync_status?: string
          drive_web_view_url?: string | null
          file_name: string
          file_path: string
          id?: string
          mime_type?: string | null
          origin?: string
          review_revision?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          signed_at?: string | null
          size_bytes?: number | null
          source_revision?: string | null
          updated_by?: string | null
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          contract_id?: string
          created_at?: string
          drive_file_id?: string | null
          drive_last_error?: string | null
          drive_last_synced_at?: string | null
          drive_mime_type?: string | null
          drive_sync_status?: string
          drive_web_view_url?: string | null
          file_name?: string
          file_path?: string
          id?: string
          mime_type?: string | null
          origin?: string
          review_revision?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          signed_at?: string | null
          size_bytes?: number | null
          source_revision?: string | null
          updated_by?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_contract_documents_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_contract_guarantors: {
        Row: {
          conjuge: Json | null
          contract_id: string
          created_at: string
          guarantor_id: string | null
          id: string
          is_primary: boolean
          position: number
          seguro_apolice: string | null
          seguro_seguradora: string | null
          seguro_valor_mensal: number | null
          tipo: Database["public"]["Enums"]["rental_guarantee_type"]
          updated_at: string
          valor_caucao: number | null
        }
        ComputedFields: never
        Insert: {
          conjuge?: Json | null
          contract_id: string
          created_at?: string
          guarantor_id?: string | null
          id?: string
          is_primary?: boolean
          position?: number
          seguro_apolice?: string | null
          seguro_seguradora?: string | null
          seguro_valor_mensal?: number | null
          tipo: Database["public"]["Enums"]["rental_guarantee_type"]
          updated_at?: string
          valor_caucao?: number | null
        }
        Update: {
          conjuge?: Json | null
          contract_id?: string
          created_at?: string
          guarantor_id?: string | null
          id?: string
          is_primary?: boolean
          position?: number
          seguro_apolice?: string | null
          seguro_seguradora?: string | null
          seguro_valor_mensal?: number | null
          tipo?: Database["public"]["Enums"]["rental_guarantee_type"]
          updated_at?: string
          valor_caucao?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_contract_guarantors_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_contract_guarantors_guarantor_id_fkey"
            columns: ["guarantor_id"]
            isOneToOne: false
            referencedRelation: "rental_guarantors"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_contract_tenants: {
        Row: {
          contract_id: string
          created_at: string
          id: string
          is_primary: boolean
          position: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          id?: string
          is_primary?: boolean
          position?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          id?: string
          is_primary?: boolean
          position?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_contract_tenants_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_contract_tenants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "rental_tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_contracts: {
        Row: {
          brand: Database["public"]["Enums"]["rental_brand"]
          comissao_mensal: number | null
          created_at: string
          created_by: string
          data_encerramento: string | null
          data_fim: string
          data_inicio: string
          dia_vencimento: number
          garantia_tipo: Database["public"]["Enums"]["rental_guarantee_type"]
          guarantor_id: string | null
          id: string
          last_payment_reference_id: string | null
          observacoes: string | null
          payment_status: Database["public"]["Enums"]["rental_payment_status"]
          property_id: string
          proximo_vencimento: string | null
          seguro_apolice: string | null
          seguro_seguradora: string | null
          seguro_valor_mensal: number | null
          status: Database["public"]["Enums"]["rental_contract_status"]
          template_options: NonNullable<Json>
          tenant_id: string
          updated_at: string
          valor_caucao: number | null
          valor_mensal: number
        }
        ComputedFields: never
        Insert: {
          brand?: Database["public"]["Enums"]["rental_brand"]
          comissao_mensal?: number | null
          created_at?: string
          created_by?: string
          data_encerramento?: string | null
          data_fim: string
          data_inicio: string
          dia_vencimento?: number
          garantia_tipo?: Database["public"]["Enums"]["rental_guarantee_type"]
          guarantor_id?: string | null
          id?: string
          last_payment_reference_id?: string | null
          observacoes?: string | null
          payment_status?: Database["public"]["Enums"]["rental_payment_status"]
          property_id: string
          proximo_vencimento?: string | null
          seguro_apolice?: string | null
          seguro_seguradora?: string | null
          seguro_valor_mensal?: number | null
          status?: Database["public"]["Enums"]["rental_contract_status"]
          template_options?: NonNullable<Json>
          tenant_id: string
          updated_at?: string
          valor_caucao?: number | null
          valor_mensal: number
        }
        Update: {
          brand?: Database["public"]["Enums"]["rental_brand"]
          comissao_mensal?: number | null
          created_at?: string
          created_by?: string
          data_encerramento?: string | null
          data_fim?: string
          data_inicio?: string
          dia_vencimento?: number
          garantia_tipo?: Database["public"]["Enums"]["rental_guarantee_type"]
          guarantor_id?: string | null
          id?: string
          last_payment_reference_id?: string | null
          observacoes?: string | null
          payment_status?: Database["public"]["Enums"]["rental_payment_status"]
          property_id?: string
          proximo_vencimento?: string | null
          seguro_apolice?: string | null
          seguro_seguradora?: string | null
          seguro_valor_mensal?: number | null
          status?: Database["public"]["Enums"]["rental_contract_status"]
          template_options?: NonNullable<Json>
          tenant_id?: string
          updated_at?: string
          valor_caucao?: number | null
          valor_mensal?: number
        }
        Relationships: [
          {
            foreignKeyName: "rental_contracts_guarantor_id_fkey"
            columns: ["guarantor_id"]
            isOneToOne: false
            referencedRelation: "rental_guarantors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_contracts_last_payment_reference_id_fkey"
            columns: ["last_payment_reference_id"]
            isOneToOne: false
            referencedRelation: "rental_nfse_service_references"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_contracts_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "rental_properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_contracts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "rental_tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_drive_audit_log: {
        Row: {
          action: string
          contract_id: string | null
          created_at: string
          destination: string | null
          document_id: string | null
          error: string | null
          id: string
          result: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          contract_id?: string | null
          created_at?: string
          destination?: string | null
          document_id?: string | null
          error?: string | null
          id?: string
          result: string
          user_id?: string | null
        }
        Update: {
          action?: string
          contract_id?: string | null
          created_at?: string
          destination?: string | null
          document_id?: string | null
          error?: string | null
          id?: string
          result?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_drive_audit_log_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_drive_audit_log_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "rental_contract_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_drive_folders: {
        Row: {
          contract_id: string
          created_at: string
          folder_id: string
          folder_name: string
          folder_url: string
          google_email: string | null
          last_error: string | null
          last_synced_at: string | null
          owner_user_id: string | null
          sync_enabled: boolean
          sync_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          folder_id: string
          folder_name: string
          folder_url: string
          google_email?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          owner_user_id?: string | null
          sync_enabled?: boolean
          sync_status?: string
          updated_at?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          folder_id?: string
          folder_name?: string
          folder_url?: string
          google_email?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          owner_user_id?: string | null
          sync_enabled?: boolean
          sync_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_drive_folders_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_emissions: {
        Row: {
          competencia: string
          contract_id: string
          copy_value: string | null
          created_at: string
          created_by: string
          external_url: string | null
          file_name: string | null
          file_path: string | null
          id: string
          nfse_emission_id: string | null
          numero: string | null
          provider: string | null
          status: string
          tipo: Database["public"]["Enums"]["rental_emission_type"]
          valores: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          competencia: string
          contract_id: string
          copy_value?: string | null
          created_at?: string
          created_by?: string
          external_url?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          nfse_emission_id?: string | null
          numero?: string | null
          provider?: string | null
          status?: string
          tipo: Database["public"]["Enums"]["rental_emission_type"]
          valores?: NonNullable<Json>
        }
        Update: {
          competencia?: string
          contract_id?: string
          copy_value?: string | null
          created_at?: string
          created_by?: string
          external_url?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          nfse_emission_id?: string | null
          numero?: string | null
          provider?: string | null
          status?: string
          tipo?: Database["public"]["Enums"]["rental_emission_type"]
          valores?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "rental_emissions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_emissions_nfse_emission_id_fkey"
            columns: ["nfse_emission_id"]
            isOneToOne: false
            referencedRelation: "rental_nfse_emissions"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_guarantors: {
        Row: {
          cpf_cnpj: string | null
          created_at: string
          created_by: string
          email: string | null
          endereco: string | null
          id: string
          nome: string
          observacoes: string | null
          profissao: string | null
          telefone: string | null
          updated_at: string
          vinculo: string | null
        }
        ComputedFields: never
        Insert: {
          cpf_cnpj?: string | null
          created_at?: string
          created_by?: string
          email?: string | null
          endereco?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          profissao?: string | null
          telefone?: string | null
          updated_at?: string
          vinculo?: string | null
        }
        Update: {
          cpf_cnpj?: string | null
          created_at?: string
          created_by?: string
          email?: string | null
          endereco?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          profissao?: string | null
          telefone?: string | null
          updated_at?: string
          vinculo?: string | null
        }
        Relationships: []
      }
      rental_insurers: {
        Row: {
          active: boolean
          brands: Database["public"]["Enums"]["rental_brand"][]
          clause_template: string
          cnpj: string | null
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          brands?: Database["public"]["Enums"]["rental_brand"][]
          clause_template: string
          cnpj?: string | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          brands?: Database["public"]["Enums"]["rental_brand"][]
          clause_template?: string
          cnpj?: string | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      rental_nfse_emission_events: {
        Row: {
          actor: string | null
          actor_kind: string
          attempt_id: string | null
          created_at: string
          details: Json | null
          emission_id: string | null
          evidence_kind: string
          from_status: string | null
          id: string
          reason: string | null
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          actor_kind: string
          attempt_id?: string | null
          created_at?: string
          details?: Json | null
          emission_id?: string | null
          evidence_kind?: string
          from_status?: string | null
          id?: string
          reason?: string | null
          to_status?: string | null
        }
        Update: {
          actor?: string | null
          actor_kind?: string
          attempt_id?: string | null
          created_at?: string
          details?: Json | null
          emission_id?: string | null
          evidence_kind?: string
          from_status?: string | null
          id?: string
          reason?: string | null
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_nfse_emission_events_emission_id_fkey"
            columns: ["emission_id"]
            isOneToOne: false
            referencedRelation: "rental_nfse_emissions"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_nfse_emissions: {
        Row: {
          attempt_id: string | null
          attempts: number
          brand: string
          codigo_verificador: string | null
          competencia: string
          config_version: number | null
          confirmacao_real_por: string | null
          contract_id: string
          created_at: string
          created_by: string | null
          data_emissao_nfse: string | null
          duration_ms: number | null
          error_codes: string[] | null
          error_message: string | null
          finished_at: string | null
          http_status: number | null
          id: string
          identificador: string | null
          issuer_identity: string | null
          link_pdf: string | null
          modo_teste: boolean
          numero_nfse: string | null
          parser_version: string | null
          pdf_attempts: number
          pdf_document_id: string | null
          pdf_last_error: string | null
          pdf_status: string
          request_xml: string | null
          resolution_reason: string | null
          resolved_at: string | null
          resolved_by: string | null
          response_complete: boolean
          response_raw: string | null
          serie_nfse: string | null
          service_reference_id: string | null
          situacao_nfse: string | null
          snapshot: Json | null
          snapshot_hash: string | null
          status: string
          transition_actor: string | null
          transition_details: Json | null
          transition_reason: string | null
          transport: string | null
          updated_at: string | null
          valor: number
        }
        ComputedFields: never
        Insert: {
          attempt_id?: string | null
          attempts?: number
          brand: string
          codigo_verificador?: string | null
          competencia: string
          config_version?: number | null
          confirmacao_real_por?: string | null
          contract_id: string
          created_at?: string
          created_by?: string | null
          data_emissao_nfse?: string | null
          duration_ms?: number | null
          error_codes?: string[] | null
          error_message?: string | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          identificador?: string | null
          issuer_identity?: string | null
          link_pdf?: string | null
          modo_teste?: boolean
          numero_nfse?: string | null
          parser_version?: string | null
          pdf_attempts?: number
          pdf_document_id?: string | null
          pdf_last_error?: string | null
          pdf_status?: string
          request_xml?: string | null
          resolution_reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          response_complete?: boolean
          response_raw?: string | null
          serie_nfse?: string | null
          service_reference_id?: string | null
          situacao_nfse?: string | null
          snapshot?: Json | null
          snapshot_hash?: string | null
          status?: string
          transition_actor?: string | null
          transition_details?: Json | null
          transition_reason?: string | null
          transport?: string | null
          updated_at?: string | null
          valor: number
        }
        Update: {
          attempt_id?: string | null
          attempts?: number
          brand?: string
          codigo_verificador?: string | null
          competencia?: string
          config_version?: number | null
          confirmacao_real_por?: string | null
          contract_id?: string
          created_at?: string
          created_by?: string | null
          data_emissao_nfse?: string | null
          duration_ms?: number | null
          error_codes?: string[] | null
          error_message?: string | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          identificador?: string | null
          issuer_identity?: string | null
          link_pdf?: string | null
          modo_teste?: boolean
          numero_nfse?: string | null
          parser_version?: string | null
          pdf_attempts?: number
          pdf_document_id?: string | null
          pdf_last_error?: string | null
          pdf_status?: string
          request_xml?: string | null
          resolution_reason?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          response_complete?: boolean
          response_raw?: string | null
          serie_nfse?: string | null
          service_reference_id?: string | null
          situacao_nfse?: string | null
          snapshot?: Json | null
          snapshot_hash?: string | null
          status?: string
          transition_actor?: string | null
          transition_details?: Json | null
          transition_reason?: string | null
          transport?: string | null
          updated_at?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "rental_nfse_emissions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_nfse_emissions_pdf_document_id_fkey"
            columns: ["pdf_document_id"]
            isOneToOne: false
            referencedRelation: "rental_contract_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_nfse_emissions_service_reference_id_fkey"
            columns: ["service_reference_id"]
            isOneToOne: false
            referencedRelation: "rental_nfse_service_references"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_nfse_service_references: {
        Row: {
          competencia: string | null
          contract_id: string
          contract_snapshot: NonNullable<Json>
          created_at: string
          created_by: string | null
          decision: NonNullable<Json>
          fato_gerador: string | null
          id: string
          source: string
          source_key: string
          valor_servico: number | null
          vencimento_original: string | null
        }
        ComputedFields: never
        Insert: {
          competencia?: string | null
          contract_id: string
          contract_snapshot: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          decision?: NonNullable<Json>
          fato_gerador?: string | null
          id?: string
          source: string
          source_key: string
          valor_servico?: number | null
          vencimento_original?: string | null
        }
        Update: {
          competencia?: string | null
          contract_id?: string
          contract_snapshot?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          decision?: NonNullable<Json>
          fato_gerador?: string | null
          id?: string
          source?: string
          source_key?: string
          valor_servico?: number | null
          vencimento_original?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_nfse_service_references_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_payout_events: {
        Row: {
          actor: string | null
          created_at: string
          dados: NonNullable<Json>
          de: string | null
          id: string
          motivo: string | null
          para: string
          payout_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string
          dados?: NonNullable<Json>
          de?: string | null
          id?: string
          motivo?: string | null
          para: string
          payout_id: string
        }
        Update: {
          actor?: string | null
          created_at?: string
          dados?: NonNullable<Json>
          de?: string | null
          id?: string
          motivo?: string | null
          para?: string
          payout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_payout_events_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "rental_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_payout_lines: {
        Row: {
          created_at: string
          descricao: string
          destinatario: string
          id: string
          origem: string
          payout_id: string
          regra: string
          revision: number
          sinal: number
          valor_centavos: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao: string
          destinatario: string
          id?: string
          origem: string
          payout_id: string
          regra: string
          revision: number
          sinal: number
          valor_centavos: number
        }
        Update: {
          created_at?: string
          descricao?: string
          destinatario?: string
          id?: string
          origem?: string
          payout_id?: string
          regra?: string
          revision?: number
          sinal?: number
          valor_centavos?: number
        }
        Relationships: [
          {
            foreignKeyName: "rental_payout_lines_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "rental_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_payouts: {
        Row: {
          aprovado_centavos: number | null
          brand: string
          cobrado_centavos: number
          competencia: string
          comprovante_path: string | null
          contract_id: string
          created_at: string
          destino_versao: number | null
          id: string
          ocorrencia: number
          previsto_centavos: number
          recebido_centavos: number | null
          referencia_externa: string | null
          regras_validadas: boolean
          revision: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aprovado_centavos?: number | null
          brand: string
          cobrado_centavos?: number
          competencia: string
          comprovante_path?: string | null
          contract_id: string
          created_at?: string
          destino_versao?: number | null
          id?: string
          ocorrencia?: number
          previsto_centavos?: number
          recebido_centavos?: number | null
          referencia_externa?: string | null
          regras_validadas?: boolean
          revision?: number
          status?: string
          updated_at?: string
        }
        Update: {
          aprovado_centavos?: number | null
          brand?: string
          cobrado_centavos?: number
          competencia?: string
          comprovante_path?: string | null
          contract_id?: string
          created_at?: string
          destino_versao?: number | null
          id?: string
          ocorrencia?: number
          previsto_centavos?: number
          recebido_centavos?: number | null
          referencia_externa?: string | null
          regras_validadas?: boolean
          revision?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_payouts_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "rental_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_properties: {
        Row: {
          apelido: string
          area_m2: number | null
          bairro: string | null
          banheiros: number | null
          brand: Database["public"]["Enums"]["rental_brand"]
          cep: string | null
          cidade: string | null
          complemento: string | null
          created_at: string
          created_by: string
          id: string
          logradouro: string
          numero: string | null
          observacoes: string | null
          proprietario_cpf: string | null
          proprietario_email: string | null
          proprietario_nome: string | null
          proprietario_telefone: string | null
          quartos: number | null
          status: Database["public"]["Enums"]["rental_property_status"]
          tipo: Database["public"]["Enums"]["rental_property_type"]
          uf: string | null
          updated_at: string
          vagas: number | null
          valor_sugerido: number | null
        }
        ComputedFields: never
        Insert: {
          apelido: string
          area_m2?: number | null
          bairro?: string | null
          banheiros?: number | null
          brand?: Database["public"]["Enums"]["rental_brand"]
          cep?: string | null
          cidade?: string | null
          complemento?: string | null
          created_at?: string
          created_by?: string
          id?: string
          logradouro?: string
          numero?: string | null
          observacoes?: string | null
          proprietario_cpf?: string | null
          proprietario_email?: string | null
          proprietario_nome?: string | null
          proprietario_telefone?: string | null
          quartos?: number | null
          status?: Database["public"]["Enums"]["rental_property_status"]
          tipo?: Database["public"]["Enums"]["rental_property_type"]
          uf?: string | null
          updated_at?: string
          vagas?: number | null
          valor_sugerido?: number | null
        }
        Update: {
          apelido?: string
          area_m2?: number | null
          bairro?: string | null
          banheiros?: number | null
          brand?: Database["public"]["Enums"]["rental_brand"]
          cep?: string | null
          cidade?: string | null
          complemento?: string | null
          created_at?: string
          created_by?: string
          id?: string
          logradouro?: string
          numero?: string | null
          observacoes?: string | null
          proprietario_cpf?: string | null
          proprietario_email?: string | null
          proprietario_nome?: string | null
          proprietario_telefone?: string | null
          quartos?: number | null
          status?: Database["public"]["Enums"]["rental_property_status"]
          tipo?: Database["public"]["Enums"]["rental_property_type"]
          uf?: string | null
          updated_at?: string
          vagas?: number | null
          valor_sugerido?: number | null
        }
        Relationships: []
      }
      rental_tenants: {
        Row: {
          cpf_cnpj: string | null
          created_at: string
          created_by: string
          data_nascimento: string | null
          email: string | null
          endereco: string | null
          id: string
          nome: string
          observacoes: string | null
          profissao: string | null
          renda_aproximada: number | null
          telefone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cpf_cnpj?: string | null
          created_at?: string
          created_by?: string
          data_nascimento?: string | null
          email?: string | null
          endereco?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          profissao?: string | null
          renda_aproximada?: number | null
          telefone?: string
          updated_at?: string
        }
        Update: {
          cpf_cnpj?: string | null
          created_at?: string
          created_by?: string
          data_nascimento?: string | null
          email?: string | null
          endereco?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          profissao?: string | null
          renda_aproximada?: number | null
          telefone?: string
          updated_at?: string
        }
        Relationships: []
      }
      rental_workspace_drafts: {
        Row: {
          brand: Database["public"]["Enums"]["rental_brand"]
          created_by: string
          id: string
          input: NonNullable<Json>
          revision: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand: Database["public"]["Enums"]["rental_brand"]
          created_by: string
          id: string
          input: NonNullable<Json>
          revision?: number
          updated_at?: string
        }
        Update: {
          brand?: Database["public"]["Enums"]["rental_brand"]
          created_by?: string
          id?: string
          input?: NonNullable<Json>
          revision?: number
          updated_at?: string
        }
        Relationships: []
      }
      rental_workspace_files: {
        Row: {
          category: string
          created_at: string
          draft_id: string
          draft_revision: number
          file_name: string
          file_path: string
          id: string
          mime_type: string
          origin: string
          size_bytes: number
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          draft_id: string
          draft_revision: number
          file_name: string
          file_path: string
          id?: string
          mime_type: string
          origin: string
          size_bytes: number
        }
        Update: {
          category?: string
          created_at?: string
          draft_id?: string
          draft_revision?: number
          file_name?: string
          file_path?: string
          id?: string
          mime_type?: string
          origin?: string
          size_bytes?: number
        }
        Relationships: [
          {
            foreignKeyName: "rental_workspace_files_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "rental_workspace_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_commission_installments: {
        Row: {
          amount: number
          created_at: string
          due_date: string
          id: string
          notified_at: string | null
          paid: boolean
          paid_at: string | null
          sale_id: string
          sequence: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          due_date: string
          id?: string
          notified_at?: string | null
          paid?: boolean
          paid_at?: string | null
          sale_id: string
          sequence?: number
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          due_date?: string
          id?: string
          notified_at?: string | null
          paid?: boolean
          paid_at?: string | null
          sale_id?: string
          sequence?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_commission_installments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "real_estate_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_commission_plan: {
        Row: {
          created_at: string
          data_pagamento: string | null
          metodo: string
          observacoes: string | null
          parcelado: boolean
          sale_id: string
          timing: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_pagamento?: string | null
          metodo?: string
          observacoes?: string | null
          parcelado?: boolean
          sale_id: string
          timing?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data_pagamento?: string | null
          metodo?: string
          observacoes?: string | null
          parcelado?: boolean
          sale_id?: string
          timing?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_commission_plan_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: true
            referencedRelation: "real_estate_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_documents: {
        Row: {
          category: string
          created_at: string
          file_name: string
          file_path: string
          id: string
          mime_type: string | null
          sale_id: string
          size_bytes: number | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          file_name: string
          file_path: string
          id?: string
          mime_type?: string | null
          sale_id: string
          size_bytes?: number | null
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          file_name?: string
          file_path?: string
          id?: string
          mime_type?: string | null
          sale_id?: string
          size_bytes?: number | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sale_documents_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "real_estate_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_payments: {
        Row: {
          amount: number
          created_at: string
          due_date: string
          id: string
          kind: string
          notified_at: string | null
          paid: boolean
          paid_at: string | null
          sale_id: string
          sequence: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          due_date: string
          id?: string
          kind: string
          notified_at?: string | null
          paid?: boolean
          paid_at?: string | null
          sale_id: string
          sequence?: number
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          due_date?: string
          id?: string
          kind?: string
          notified_at?: string | null
          paid?: boolean
          paid_at?: string | null
          sale_id?: string
          sequence?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "real_estate_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      satisfaction_responses: {
        Row: {
          comentario: string | null
          created_at: string
          id: string
          rating: number
          survey_id: string
        }
        ComputedFields: never
        Insert: {
          comentario?: string | null
          created_at?: string
          id?: string
          rating: number
          survey_id: string
        }
        Update: {
          comentario?: string | null
          created_at?: string
          id?: string
          rating?: number
          survey_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "satisfaction_responses_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: true
            referencedRelation: "satisfaction_surveys"
            referencedColumns: ["id"]
          },
        ]
      }
      satisfaction_surveys: {
        Row: {
          client_contato: string | null
          client_id: string | null
          client_nome: string
          contexto: string | null
          corretor_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          responded_at: string | null
          status: Database["public"]["Enums"]["satisfaction_survey_status"]
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_contato?: string | null
          client_id?: string | null
          client_nome: string
          contexto?: string | null
          corretor_id: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["satisfaction_survey_status"]
          token: string
          updated_at?: string
        }
        Update: {
          client_contato?: string | null
          client_id?: string | null
          client_nome?: string
          contexto?: string | null
          corretor_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          responded_at?: string | null
          status?: Database["public"]["Enums"]["satisfaction_survey_status"]
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "satisfaction_surveys_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "satisfaction_surveys_corretor_id_fkey"
            columns: ["corretor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_selection_items: {
        Row: {
          position: number
          property_id: string
          selection_id: string
        }
        ComputedFields: never
        Insert: {
          position: number
          property_id: string
          selection_id: string
        }
        Update: {
          position?: number
          property_id?: string
          selection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_selection_items_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "shared_selections"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_selection_rate_limits: {
        Row: {
          bucket: string
          expires_at: string
          hits: number
        }
        ComputedFields: never
        Insert: {
          bucket: string
          expires_at: string
          hits?: number
        }
        Update: {
          bucket?: string
          expires_at?: string
          hits?: number
        }
        Relationships: []
      }
      shared_selection_visitors: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          public_ids: string[]
          request_hash: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          public_ids: string[]
          request_hash: string
          token_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          public_ids?: string[]
          request_hash?: string
          token_hash?: string
        }
        Relationships: []
      }
      shared_selections: {
        Row: {
          agency: string
          client_request_id: string | null
          corretor_id: string
          created_at: string
          expires_at: string | null
          id: string
          internal_client_name: string
          owner_id: string
          public_message: string
          revision: number
          status: string
          title: string
          token: string
          updated_at: string
          whatsapp: string
          shared_selection_can_manage: boolean | null
        }
        ComputedFields: "shared_selection_can_manage"
        Insert: {
          agency?: string
          client_request_id?: string | null
          corretor_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          internal_client_name?: string
          owner_id: string
          public_message?: string
          revision?: number
          status?: string
          title: string
          token: string
          updated_at?: string
          whatsapp?: string
        }
        Update: {
          agency?: string
          client_request_id?: string | null
          corretor_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          internal_client_name?: string
          owner_id?: string
          public_message?: string
          revision?: number
          status?: string
          title?: string
          token?: string
          updated_at?: string
          whatsapp?: string
        }
        Relationships: []
      }
      studio_assets: {
        Row: {
          created_at: string
          height: number | null
          id: string
          kind: string
          photo_integrity: string
          project_id: string
          source_photo_hash: string | null
          storage_path: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height?: number | null
          id?: string
          kind: string
          photo_integrity?: string
          project_id: string
          source_photo_hash?: string | null
          storage_path: string
          width?: number | null
        }
        Update: {
          created_at?: string
          height?: number | null
          id?: string
          kind?: string
          photo_integrity?: string
          project_id?: string
          source_photo_hash?: string | null
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "studio_assets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "studio_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_audit: {
        Row: {
          action: string
          actor: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          project_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          project_id?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          project_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "studio_audit_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "studio_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_projects: {
        Row: {
          aprovado_em: string | null
          aprovado_por: string | null
          created_at: string
          formato: string
          id: string
          marca: string
          owner_id: string
          property_id: string
          status: string
          textos: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          formato: string
          id?: string
          marca: string
          owner_id: string
          property_id: string
          status?: string
          textos?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          formato?: string
          id?: string
          marca?: string
          owner_id?: string
          property_id?: string
          status?: string
          textos?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "studio_projects_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "studio_projects_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "studio_projects_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "studio_projects_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "studio_projects_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "studio_projects_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "studio_projects_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      user_agencies: {
        Row: {
          agency: string
          created_at: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agency: string
          created_at?: string
          source?: string
          user_id: string
        }
        Update: {
          agency?: string
          created_at?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      user_push_tokens: {
        Row: {
          created_at: string
          id: string
          token: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          token: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          token?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      cordial_site_authorized_media: {
        Row: {
          focal_x: number | null
          focal_y: number | null
          height: number | null
          id: string | null
          position: number | null
          property_id: string | null
          public_id: string | null
          storage_path: string | null
          version: string | null
          width: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      cordial_site_authorized_tours: {
        Row: {
          height: number | null
          id: string | null
          position: number | null
          public_id: string | null
          version: string | null
          width: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      cordial_site_authorized_videos: {
        Row: {
          duration: number | null
          height: number | null
          id: string | null
          public_id: string | null
          size_bytes: number | null
          storage_path: string | null
          version: string | null
          width: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      cordial_site_documents: {
        Row: {
          aceita_financiamento: boolean | null
          area_construida: number | null
          area_terreno: number | null
          area_total: number | null
          area_util: number | null
          bairro: string | null
          banheiros: number | null
          caracteristicas: string[] | null
          cidade: string | null
          descricao_imovel: string | null
          destaque_inicial: boolean | null
          document: Json | null
          dormitorios: number | null
          endereco: string | null
          estagio_empreendimento: string | null
          mobiliado: boolean | null
          operacao: string | null
          permuta: boolean | null
          photo_count: number | null
          pontos_fortes: string | null
          property_id: string | null
          public_id: string | null
          public_reference: string | null
          published_at: string | null
          suites: number | null
          tipo: string | null
          uf: string | null
          vagas: number | null
          valor: number | null
          valor_modo: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      cordial_site_eligible: {
        Row: {
          aceita_financiamento: boolean | null
          area_construida: number | null
          area_terreno: number | null
          area_total: number | null
          area_util: number | null
          bairro: string | null
          banheiros: number | null
          caracteristicas: string[] | null
          cidade: string | null
          descricao_imovel: string | null
          destaque_inicial: boolean | null
          dormitorios: number | null
          endereco: string | null
          estagio_empreendimento: string | null
          mobiliado: boolean | null
          operacao: string | null
          permuta: boolean | null
          pontos_fortes: string | null
          property_id: string | null
          public_id: string | null
          public_reference: string | null
          published_at: string | null
          suites: number | null
          tipo: string | null
          uf: string | null
          vagas: number | null
          valor: number | null
          valor_modo: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      cordial_site_featured_authorized_photos: {
        Row: {
          checksum: string | null
          height: number | null
          media_id: string | null
          media_version: string | null
          ordinal: number | null
          photo_id: string | null
          public_id: string | null
          slot: number | null
          source_position: number | null
          storage_prefix: string | null
          variants: Json | null
          week_id: string | null
          width: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "cordial_site_featured_items_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_featured_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      cordial_site_legacy_photo_media: {
        Row: {
          height: number | null
          id: string | null
          position: number | null
          property_id: string | null
          public_id: string | null
          storage_path: string | null
          version: string | null
          width: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      morar_site_admin_catalog: {
        Row: {
          archived_at: string | null
          autorizacao: boolean | null
          bairro: string | null
          carteira: string | null
          cidade: string | null
          codigo_morar: string | null
          disponibilidade: string | null
          exibir_imovel: boolean | null
          id: string | null
          is_draft: boolean | null
          operacao: string | null
          registration_completed_at: string | null
          removal_state: string | null
          source: string | null
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          autorizacao?: boolean | null
          bairro?: string | null
          carteira?: string | null
          cidade?: string | null
          codigo_morar?: string | null
          disponibilidade?: string | null
          exibir_imovel?: boolean | null
          id?: string | null
          is_draft?: boolean | null
          operacao?: string | null
          registration_completed_at?: string | null
          removal_state?: string | null
          source?: string | null
          tipo?: string | null
        }
        Update: {
          archived_at?: string | null
          autorizacao?: boolean | null
          bairro?: string | null
          carteira?: string | null
          cidade?: string | null
          codigo_morar?: string | null
          disponibilidade?: string | null
          exibir_imovel?: boolean | null
          id?: string | null
          is_draft?: boolean | null
          operacao?: string | null
          registration_completed_at?: string | null
          removal_state?: string | null
          source?: string | null
          tipo?: string | null
        }
        Relationships: []
      }
      morar_site_admin_public_catalog: {
        Row: {
          bairro: string | null
          cidade: string | null
          public_id: string | null
          public_reference: string | null
          tipo: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      morar_site_authorized_media: {
        Row: {
          focal_x: number | null
          focal_y: number | null
          height: number | null
          id: string | null
          position: number | null
          property_id: string | null
          public_id: string | null
          storage_path: string | null
          version: string | null
          width: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      morar_site_documents: {
        Row: {
          aceita_financiamento: boolean | null
          area_construida: number | null
          area_terreno: number | null
          area_total: number | null
          area_util: number | null
          bairro: string | null
          banheiros: number | null
          caracteristicas: string[] | null
          cidade: string | null
          descricao_imovel: string | null
          destaque_inicial: boolean | null
          document: Json | null
          dormitorios: number | null
          endereco: string | null
          estagio_empreendimento: string | null
          mobiliado: boolean | null
          operacao: string | null
          permuta: boolean | null
          photo_count: number | null
          pontos_fortes: string | null
          property_id: string | null
          public_id: string | null
          public_reference: string | null
          published_at: string | null
          suites: number | null
          tipo: string | null
          uf: string | null
          vagas: number | null
          valor: number | null
          valor_modo: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      morar_site_eligible: {
        Row: {
          aceita_financiamento: boolean | null
          area_construida: number | null
          area_terreno: number | null
          area_total: number | null
          area_util: number | null
          bairro: string | null
          banheiros: number | null
          caracteristicas: string[] | null
          cidade: string | null
          descricao_imovel: string | null
          destaque_inicial: boolean | null
          dormitorios: number | null
          endereco: string | null
          estagio_empreendimento: string | null
          mobiliado: boolean | null
          operacao: string | null
          permuta: boolean | null
          pontos_fortes: string | null
          property_id: string | null
          public_id: string | null
          public_reference: string | null
          published_at: string | null
          suites: number | null
          tipo: string | null
          uf: string | null
          vagas: number | null
          valor: number | null
          valor_modo: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      morar_site_featured_authorized_photos: {
        Row: {
          checksum: string | null
          height: number | null
          media_id: string | null
          media_version: string | null
          ordinal: number | null
          photo_id: string | null
          public_id: string | null
          slot: number | null
          source_position: number | null
          storage_prefix: string | null
          variants: Json | null
          week_id: string | null
          width: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "morar_site_featured_items_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "morar_site_featured_weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      morar_site_legacy_photo_media: {
        Row: {
          height: number | null
          id: string | null
          position: number | null
          property_id: string | null
          public_id: string | null
          storage_path: string | null
          version: string | null
          width: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "cordial_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_admin_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_documents"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "morar_site_eligible"
            referencedColumns: ["property_id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      properties_catalog: {
        Row: {
          aceita_financiamento: boolean | null
          acomodacoes: number | null
          ano_construcao: string | null
          archive_reason: string | null
          archived_at: string | null
          area_construida: number | null
          area_construida_unidade: string | null
          area_principal: number | null
          area_principal_unidade: string | null
          area_privativa: number | null
          area_privativa_unidade: string | null
          area_terreno: number | null
          area_terreno_unidade: string | null
          area_tipo: string | null
          area_total: number | null
          area_total_unidade: string | null
          area_util: number | null
          area_util_unidade: string | null
          autorizacao: boolean | null
          averbada: boolean | null
          bairro: string | null
          banheiros: number | null
          caracteristicas: string[] | null
          carteira: string | null
          cep: string | null
          cidade: string | null
          codigo: string | null
          codigo_cordial: string | null
          codigo_morar: string | null
          com_placa: boolean | null
          complemento: string | null
          cordial_publication_state: string | null
          corretor_id: string | null
          corretor_nome: string | null
          created_at: string | null
          created_by: string | null
          descricao_empreendimento: string | null
          descricao_imovel: string | null
          destaque_inicial: boolean | null
          disparar_periodico: boolean | null
          disponibilidade: string | null
          disponibilizar_exportacao: boolean | null
          dormitorios: number | null
          em_condominio: boolean | null
          entrega_previsao_empreendimento: string | null
          escriturada: boolean | null
          estagio_empreendimento: string | null
          exclusividade: boolean | null
          exibir_corretor: boolean | null
          exibir_endereco_portal_personalizado: string[] | null
          exibir_endereco_site: string | null
          exibir_endereco_site_personalizado: string[] | null
          exibir_imovel: boolean | null
          finalidade: Database["public"]["Enums"]["property_finalidade"] | null
          id: string | null
          inicio_previsao_empreendimento: string | null
          is_draft: boolean | null
          local_chave: string | null
          localizacao_exibida: string | null
          logradouro: string | null
          mapa: string | null
          mobiliado: string | null
          morar_publication_state: string | null
          nome_condominio: string | null
          nome_empreendimento: string | null
          numero: string | null
          numero_andar: string | null
          numero_torre: string | null
          observacao_imovel: string | null
          operacao: string | null
          origem_captacao: string | null
          outras_informacoes: string | null
          pavimento: string | null
          permuta: boolean | null
          ponto_referencia: string | null
          pontos_fortes: string | null
          portais_convencional: boolean | null
          portais_destaque: boolean | null
          portais_super_destaque: boolean | null
          portais_super_destaque2: boolean | null
          proprietario_email: string | null
          proprietario_nome: string | null
          proprietario_telefone: string | null
          providers: string[] | null
          publication_statuses: string[] | null
          recent_sort_at: string | null
          referencia: string | null
          regiao: string | null
          removal_state: string | null
          revision: number | null
          salas: number | null
          seo_descricao: string | null
          seo_titulo: string | null
          seo_url: string | null
          situacao_rank: number | null
          source: string | null
          source_catalog_page: number | null
          source_catalog_url: string | null
          source_import_batch: string | null
          source_property_id: string | null
          source_property_url: string | null
          suites: number | null
          super_destaque_inicial: boolean | null
          tarja_imagem: string | null
          terreno_direita: number | null
          terreno_direita_unidade: string | null
          terreno_esquerda: number | null
          terreno_esquerda_unidade: string | null
          terreno_frente: number | null
          terreno_frente_unidade: string | null
          terreno_fundo: number | null
          terreno_fundo_unidade: string | null
          tipo: string | null
          torre_unica: boolean | null
          tour_virtual: string | null
          tratar_empreendimento: boolean | null
          uf: string | null
          unidade: string | null
          updated_at: string | null
          vagas: number | null
          valor: number | null
          valor_condominio: number | null
          valor_exibido: string | null
          valor_iptu: number | null
          valor_modo: string | null
          valor_observacao: string | null
          valor_taxas: number | null
          video: string | null
          zona: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      property_integration_health: {
        Row: {
          ambiguous_jobs: number | null
          blocked_until: string | null
          divergent_publications: number | null
          expired_leases: number | null
          last_auth_error_at: string | null
          last_auth_status: number | null
          last_success_at: string | null
          media_behind: number | null
          oldest_open_minutes: number | null
          open_jobs: number | null
          provider: Database["public"]["Enums"]["imobi_provider"] | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_site_derivative_candidates: {
        Row: {
          brand: string | null
          id: string | null
          priority: number | null
          size: string | null
          version: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      _try_uuid: { Args: { _txt: string }; Returns: string }
      ad_connections_public: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_label: string
          app_id: string
          capabilities: Json
          credential_mode: string
          expires_at: string
          external_account_id: string
          id: string
          imobiliaria: string
          last_diagnosed_at: string
          last_error: string
          page_id: string
          platform: string
          scopes: string
          status: string
          updated_at: string
          user_id: string
        }[]
      }
      ad_google_bind_account: {
        Args: {
          p_connection_id: string
          p_currency: string
          p_encrypted_access_hash: string
          p_external_account_id: string
          p_imobiliaria: string
          p_name: string
          p_plain_access_hash: string
          p_timezone: string
        }
        Returns: string
      }
      ad_google_metrics_contract_version: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ad_oauth_consume: {
        Args: { p_nonce_hash: string; p_user_id: string }
        Returns: boolean
      }
      ad_sync_claim: {
        Args: { p_limit?: number; p_worker_id: string }
        Returns: {
          ad_account_id: string | null
          attempts: number
          campaign_id: string
          checkpoint: Json | null
          error: string | null
          finished_at: string | null
          id: string
          lease_until: string | null
          next_attempt_at: string
          range_end: string | null
          range_start: string | null
          requested_by: string | null
          started_at: string
          status: string
          worker_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "ad_sync_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      ad_sync_commit: {
        Args: {
          p_campaign: Json
          p_job_id: string
          p_metrics: Json
          p_worker_id: string
        }
        Returns: undefined
      }
      ad_sync_enqueue: {
        Args: {
          p_campaign_id: string
          p_range_end: string
          p_range_start: string
          p_requested_by: string
        }
        Returns: string
      }
      ad_sync_fail: {
        Args: {
          p_error: string
          p_job_id: string
          p_next_attempt_at: string
          p_status: string
          p_worker_id: string
        }
        Returns: undefined
      }
      ads_backfill_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ads_period_coverage: {
        Args: { p_campaign: string; p_since: string; p_until: string }
        Returns: string
      }
      agenciamento_bonus_countable: {
        Args: {
          _a: Omit<
            Database["public"]["Tables"]["agenciamentos"]["Row"],
            Database["public"]["Tables"]["agenciamentos"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      agenciamento_bonus_details: {
        Args: { _bonus_id?: string }
        Returns: Json
      }
      agenciamento_bonus_fill: {
        Args: { _bonus_id: string; _origem: string }
        Returns: undefined
      }
      agenciamento_bonus_free_counts: {
        Args: { _categoria: string; _corretor_id: string; _periodo: string }
        Returns: Record<string, unknown>
      }
      agenciamento_bonus_item_issues: {
        Args: {
          _a: Omit<
            Database["public"]["Tables"]["agenciamentos"]["Row"],
            Database["public"]["Tables"]["agenciamentos"]["ComputedFields"]
          >
          _b: Omit<
            Database["public"]["Tables"]["agenciamento_bonuses"]["Row"],
            Database["public"]["Tables"]["agenciamento_bonuses"]["ComputedFields"]
          >
          _origem: string
        }
        Returns: string[]
      }
      agenciamento_bonus_label: {
        Args: { _cordial: string; _endereco: string; _morar: string }
        Returns: string
      }
      agenciamento_bonus_notify: {
        Args: {
          _bonus: Omit<
            Database["public"]["Tables"]["agenciamento_bonuses"]["Row"],
            Database["public"]["Tables"]["agenciamento_bonuses"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      agenciamento_bonus_recalc: {
        Args: { _corretor_id: string }
        Returns: undefined
      }
      agenciamento_bonus_short_address: {
        Args: {
          _a: Omit<
            Database["public"]["Tables"]["agenciamentos"]["Row"],
            Database["public"]["Tables"]["agenciamentos"]["ComputedFields"]
          >
        }
        Returns: string
      }
      agenciamento_bonus_swap_candidates: {
        Args: { _bonus_id: string }
        Returns: Json
      }
      agenciamento_bonus_swap_item: {
        Args: {
          _agenciamento_incluido_id: string
          _agenciamento_removido_id: string
          _bonus_id: string
          _motivo: string
        }
        Returns: Json
      }
      agenciamento_bonus_valid_counts: {
        Args: { _bonus_id: string }
        Returns: Record<string, unknown>
      }
      agenciamento_can_edit: { Args: { _id: string }; Returns: boolean }
      agenda_can_access: { Args: { _event_id: string }; Returns: boolean }
      agenda_can_edit: { Args: { _event_id: string }; Returns: boolean }
      agenda_create_assistant_event: {
        Args: { _operation_id: string; _payload: Json }
        Returns: string
      }
      agenda_is_participant: { Args: { _event_id: string }; Returns: boolean }
      allocate_provider_code_for_property: {
        Args: {
          _property_id: string
          _provider: Database["public"]["Enums"]["imobi_provider"]
        }
        Returns: string
      }
      assistant_action_authorize: {
        Args: {
          _id: string
          _nonce: string
          _revision: number
          _scope_key: string
          _user_id: string
        }
        Returns: string
      }
      assistant_action_begin: {
        Args: { _id: string; _proof: string; _revision: number }
        Returns: Json
      }
      assistant_action_execute: {
        Args: { _id: string; _proof: string; _revision: number }
        Returns: Json
      }
      assistant_action_finish: {
        Args: {
          _error: string
          _id: string
          _proof: string
          _result: Json
          _revision: number
        }
        Returns: Json
      }
      assistant_action_mutate: {
        Args: {
          _expected_state: Json
          _id: string
          _operation: string
          _payload: Json
          _proof: string
          _revision: number
        }
        Returns: Json
      }
      assistant_action_mutate_metadata: {
        Args: {
          _expected_state: Json
          _id: string
          _operation: string
          _payload: Json
          _proof: string
          _revision: number
        }
        Returns: Json
      }
      assistant_action_target_access: {
        Args: { _payload: Json; _type: string }
        Returns: boolean
      }
      assistant_bot_available: { Args: { _bot_id: string }; Returns: boolean }
      assistant_bot_config_save: {
        Args: {
          _bot_id: string
          _confirmed: boolean
          _enabled: boolean
          _instructions: string
          _revision: number
          _suggestions: Json
        }
        Returns: number
      }
      assistant_configuration_lock: {
        Args: {
          _bot_id: string
          _client_id?: string
          _client_revision?: number
        }
        Returns: undefined
      }
      assistant_current_scope: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      assistant_delegation_acquire: {
        Args: { p_lease: string; p_user: string }
        Returns: {
          client_id: string
          refresh_token: string
        }[]
      }
      assistant_delegation_put: {
        Args: { p_client: string; p_refresh: string; p_user: string }
        Returns: undefined
      }
      assistant_delegation_revoke: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      assistant_delegation_rotate: {
        Args: { p_lease: string; p_refresh: string; p_user: string }
        Returns: boolean
      }
      assistant_external_action_prepare: {
        Args: {
          _action: Json
          _client_id: string
          _client_revision: number
          _request_hash: string
          _request_id: string
          _user_id: string
        }
        Returns: string
      }
      assistant_fact_put: {
        Args: {
          p_expires_at?: string
          p_ref_id: string
          p_texto: string
          p_tipo: string
        }
        Returns: string
      }
      assistant_facts_purge_expired: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      assistant_mcp_client_permission: {
        Args: Record<PropertyKey, never>
        Returns: {
          approved: boolean
          client_id: string
          revision: number
        }[]
      }
      assistant_mcp_client_set: {
        Args: {
          _approved: boolean
          _client_id: string
          _confirmed: boolean
          _name: string
          _revision: number
        }
        Returns: number
      }
      assistant_memory_valid: { Args: { v: Json }; Returns: boolean }
      assistant_oauth_client_secret: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      assistant_oauth_consume: {
        Args: { p_state_hash: string }
        Returns: {
          user_id: string
          verifier: string
        }[]
      }
      assistant_oauth_start: {
        Args: { p_state_hash: string; p_user: string; p_verifier: string }
        Returns: undefined
      }
      assistant_routine_bot: { Args: { _template: string }; Returns: string }
      assistant_routine_claim: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          bot_generation: number
          finished_at: string | null
          id: string
          lease_id: string | null
          lease_until: string | null
          local_day: string
          next_attempt_at: string
          result_refs: NonNullable<Json>
          routine_id: string
          routine_revision: number
          scheduled_at: string
          scope_key: string | null
          status: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "assistant_routine_runs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      assistant_routine_direct_allowed: {
        Args: { _generation: number; _status: string; _template: string }
        Returns: boolean
      }
      assistant_routine_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      assistant_routine_finish: {
        Args: {
          p_cursor?: string
          p_lease: string
          p_next: string
          p_refs: Json
          p_run: string
          p_scope: string
          p_seen?: Json
        }
        Returns: boolean
      }
      assistant_routine_save_configured: {
        Args: { _confirmed: boolean; _create: boolean; _id: string; _row: Json }
        Returns: string
      }
      assistant_routine_scheduler_set: {
        Args: { p_enabled: boolean }
        Returns: undefined
      }
      assistant_routine_scheduler_status: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      assistant_routine_state_configured: {
        Args: {
          _confirmed: boolean
          _id: string
          _next: string
          _status: string
        }
        Returns: undefined
      }
      assistant_take_daily_quota: {
        Args: { p_limit?: number; p_user_id: string }
        Returns: boolean
      }
      attendance_add_note: {
        Args: { _attendance_id: string; _texto: string }
        Returns: string
      }
      attendance_can_access: {
        Args: { _attendance_id: string }
        Returns: boolean
      }
      attendance_card_activity: {
        Args: { p_ids: string[] }
        Returns: {
          actor_name: string
          attendance_id: string
          contacts: number
          created_at: string
          description: string
          event_type: string
          last_contact: string
          stage_actor: string
          stage_actor_name: string
          stage_at: string
          stage_from: string
          stage_source: string
          stage_to: string
        }[]
      }
      attendance_check_linked_properties: {
        Args: {
          p_agency: string
          p_attendance: string
          p_order: Json
          p_purpose: string
        }
        Returns: Json[]
      }
      attendance_contact_email_allowed: {
        Args: { p_email: string; p_event: string }
        Returns: boolean
      }
      attendance_linked_properties: {
        Args: { p_attendance: string }
        Returns: Json[]
      }
      attendance_property_links: {
        Args: { p_attendance: string }
        Returns: Json[]
      }
      attendance_property_search: {
        Args: {
          p_agency: string
          p_id?: string
          p_purpose: string
          p_term?: string
        }
        Returns: Json[]
      }
      attendance_property_search_page: {
        Args: {
          p_agency: string
          p_offset: number
          p_purpose: string
          p_term: string
        }
        Returns: Json[]
      }
      attendance_property_similar:
        | {
            Args: { p_agency: string; p_id: string; p_purpose: string }
            Returns: Json[]
          }
        | {
            Args: {
              p_agency: string
              p_exclude: string[]
              p_id: string
              p_purpose: string
            }
            Returns: Json[]
          }
      attendance_record_contact: {
        Args: { p_fields: Json; p_interests: string[]; p_submission: Json }
        Returns: Json
      }
      attendance_resolve_contact: { Args: { p_identity: Json }; Returns: Json }
      attendance_save_with_linked_properties: {
        Args: {
          p_expected: string[]
          p_fields: Json
          p_id: string
          p_order: Json
          p_version: string
        }
        Returns: Json
      }
      attendance_save_with_properties: {
        Args: {
          p_add: string[]
          p_expected: string[]
          p_fields: Json
          p_id: string
          p_keep: string[]
          p_version: string
        }
        Returns: Json
      }
      attendance_schedule_visit: {
        Args: {
          p_duration?: number
          p_existing_id?: string
          p_id: string
          p_location?: string
          p_notes?: string
          p_request_id?: string
          p_start?: string
          p_version: string
        }
        Returns: {
          created: boolean
          event_id: string
          imobiliaria: Database["public"]["Enums"]["agenda_imobiliaria"]
          inicio: string
          local: string
          updated_at: string
        }[]
      }
      attendance_upcoming_visits: {
        Args: { p_ids: string[] }
        Returns: {
          attendance_id: string
          event_id: string
          imobiliaria: Database["public"]["Enums"]["agenda_imobiliaria"]
          inicio: string
          local: string
        }[]
      }
      can_edit_rental_insurer: {
        Args: { _brands: Database["public"]["Enums"]["rental_brand"][] }
        Returns: boolean
      }
      cordial_ads_import_inventory: {
        Args: {
          p_account: string
          p_campaigns: Json
          p_connection: string
          p_platform: string
          p_today: string
        }
        Returns: number
      }
      cordial_ads_request_period: {
        Args: {
          p_account: string
          p_platform: string
          p_since: string
          p_until: string
        }
        Returns: number
      }
      cordial_site_can_publish: { Args: { _actor: string }; Returns: boolean }
      cordial_site_claim_video: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      cordial_site_content_hash: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: string
      }
      cordial_site_count: { Args: { f?: Json }; Returns: number }
      cordial_site_decode_public_text: {
        Args: { _text: string }
        Returns: string
      }
      cordial_site_facets: { Args: Record<PropertyKey, never>; Returns: Json }
      cordial_site_featured_activate: {
        Args: { _week: string }
        Returns: boolean
      }
      cordial_site_featured_active: {
        Args: Record<PropertyKey, never>
        Returns: {
          checksum: string
          media_id: string
          media_version: string
          ordinal: number
          public_id: string
          slot: number
        }[]
      }
      cordial_site_featured_claim: {
        Args: { _lease: string; _week: string }
        Returns: {
          attempts: number
          checksum: string | null
          error: string | null
          height: number | null
          id: string
          item_id: string
          lease: string | null
          lease_until: string | null
          media_id: string
          media_version: string
          model: string | null
          ordinal: number
          parameters: Json | null
          prepared_at: string | null
          publication_reused: boolean
          source_position: number
          state: string
          storage_prefix: string | null
          treatment_version: string | null
          variants: NonNullable<Json>
          width: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "cordial_site_featured_photos"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      cordial_site_featured_plan: {
        Args: { _items: Json; _week: string }
        Returns: string
      }
      cordial_site_filtered: {
        Args: { f?: Json }
        Returns: {
          aceita_financiamento: boolean | null
          area_construida: number | null
          area_terreno: number | null
          area_total: number | null
          area_util: number | null
          bairro: string | null
          banheiros: number | null
          caracteristicas: string[] | null
          cidade: string | null
          descricao_imovel: string | null
          destaque_inicial: boolean | null
          dormitorios: number | null
          endereco: string | null
          estagio_empreendimento: string | null
          mobiliado: boolean | null
          operacao: string | null
          permuta: boolean | null
          pontos_fortes: string | null
          property_id: string | null
          public_id: string | null
          public_reference: string | null
          published_at: string | null
          suites: number | null
          tipo: string | null
          uf: string | null
          vagas: number | null
          valor: number | null
          valor_modo: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "cordial_site_eligible"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      cordial_site_filtered_facets: { Args: { f?: Json }; Returns: Json }
      cordial_site_finish_video: {
        Args: { _id: string; _report: Json; _token: string }
        Returns: boolean
      }
      cordial_site_has_hidden_address: {
        Args: {
          _text: string
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      cordial_site_image_signature: {
        Args: {
          i: Omit<
            Database["public"]["Tables"]["property_images"]["Row"],
            Database["public"]["Tables"]["property_images"]["ComputedFields"]
          >
        }
        Returns: string
      }
      cordial_site_normalize_public_text: {
        Args: { _text: string }
        Returns: string
      }
      cordial_site_prepare_video: {
        Args: { _video_id: string }
        Returns: string
      }
      cordial_site_public_features: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      cordial_site_public_responsible: {
        Args: { _property_id: string }
        Returns: Json
      }
      cordial_site_request_publication: {
        Args: {
          _expected_revision?: number
          _property_id: string
          _publish: boolean
          _requested_by: string
        }
        Returns: Json
      }
      cordial_site_resolve_legacy: {
        Args: { _imobi_id: string }
        Returns: {
          public_id: string
          state: string
        }[]
      }
      cordial_site_review: {
        Args: {
          _areas_m2?: boolean
          _authorize?: boolean
          _available?: boolean
          _property_id: string
          _publish: boolean
          _review_content?: boolean
          _review_media?: boolean
        }
        Returns: string
      }
      cordial_site_review_video: {
        Args: { _approve: boolean; _id: string }
        Returns: boolean
      }
      cordial_site_save_content: {
        Args: { _content: Json; _key: string; _kind: string }
        Returns: boolean
      }
      cordial_site_save_responsible: {
        Args: {
          _active: boolean
          _name: string
          _photo: string
          _profile_id: string
          _role: string
          _whatsapp: string
        }
        Returns: boolean
      }
      cordial_site_save_tour: {
        Args: {
          _approve: boolean
          _declared_equirectangular: boolean
          _height: number
          _media_id: string
          _signature: string
          _width: number
        }
        Returns: boolean
      }
      cordial_site_search: { Args: { f?: Json }; Returns: Json }
      cordial_site_showcase_activate: {
        Args: { _original: boolean; _week: string }
        Returns: boolean
      }
      cordial_site_showcase_active: {
        Args: Record<PropertyKey, never>
        Returns: {
          checksum: string
          edited: boolean
          focal_x: number
          focal_y: number
          height: number
          media_id: string
          media_version: string
          public_id: string
          storage_path: string
          week_id: string
          width: number
        }[]
      }
      cordial_site_showcase_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cordial_site_showcase_release_lock: {
        Args: { _lease: string }
        Returns: undefined
      }
      cordial_site_showcase_take_lock: {
        Args: { _lease: string; _seconds: number }
        Returns: boolean
      }
      cordial_site_strip_hidden_address: {
        Args: {
          _text: string
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: string
      }
      cordial_site_submit_lead: {
        Args: { _fingerprint: string; _lead: Json }
        Returns: string
      }
      cordial_site_sync_property: {
        Args: { _property_id: string }
        Returns: undefined
      }
      cordial_site_take_rate: {
        Args: { _bucket: string; _limit: number; _seconds: number }
        Returns: boolean
      }
      cordial_site_triage: {
        Args: { _lead_id: string; _operation: string; _type: string }
        Returns: string
      }
      cordial_site_video_signature: {
        Args: {
          v: Omit<
            Database["public"]["Tables"]["property_videos"]["Row"],
            Database["public"]["Tables"]["property_videos"]["ComputedFields"]
          >
        }
        Returns: string
      }
      cron_history_prune: { Args: { p_batch?: number }; Returns: number }
      current_user_has_notification_agency_access: {
        Args: { _agency: string }
        Returns: boolean
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      find_attendance_contact_matches: {
        Args: { _document: string; _email: string; _phone: string }
        Returns: {
          cliente_nome: string
          corretor_id: string
          corretor_nome: string
          created_at: string
          email: string
          id: string
          imobiliaria: string
          pipeline_stage: string
          source: string
          status: string
          telefone: string
          updated_at: string
        }[]
      }
      get_corretores_response_metrics: {
        Args: { _end?: string; _imobiliaria?: string; _start?: string }
        Returns: {
          avg_seconds: number
          broker_id: string
          broker_nome: string
          completed_count: number
          fastest_seconds: number
          late_count: number
          median_seconds: number
          pending_count: number
          slowest_seconds: number
        }[]
      }
      get_my_notification_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_notification_attendance_statuses: {
        Args: { _notification_ids: string[] }
        Returns: {
          assigned_at: string
          broker_nome: string
          first_opened_at: string
          notification_id: string
          response_time_seconds: number
          status: string
        }[]
      }
      get_notification_management_summary: {
        Args: { _end: string; _imobiliaria?: string; _start: string }
        Returns: {
          assigned_count: number
          avg_first_open_seconds: number
          median_first_open_seconds: number
          opened_count: number
          pending_open_count: number
        }[]
      }
      get_property_portfolio_analytics: {
        Args: { _operation_filter?: string; _provider_filter?: string }
        Returns: Json
      }
      get_push_delivery_health: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_satisfaction_survey_by_token: {
        Args: { _token: string }
        Returns: {
          contexto: string
          corretor_iniciais: string
          corretor_nome: string
          expired: boolean
          status: Database["public"]["Enums"]["satisfaction_survey_status"]
          survey_id: string
        }[]
      }
      google_ad_begin_creation: {
        Args: {
          p_actor: string
          p_command: string
          p_id: string
          p_revision: number
        }
        Returns: string
      }
      google_ad_save_draft: {
        Args: {
          p_account: string
          p_actor: string
          p_agency: string
          p_connection: string
          p_id: string
          p_payload: Json
          p_revision: number
        }
        Returns: {
          account_id: string
          connection_id: string
          created_by: string
          id: string
          imobiliaria: string
          payload: NonNullable<Json>
          revision: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "google_ad_drafts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      google_marketing_overview: {
        Args: {
          p_account_id: string
          p_agency: string
          p_page: number
          p_page_size: number
          p_search: string
          p_since: string
          p_sort: string
          p_status: string
          p_until: string
        }
        Returns: Json
      }
      has_notification_agency_access: {
        Args: { _agency: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      imobi_integration_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      inspection_can_access: { Args: { p_id: string }; Returns: boolean }
      inspection_can_edit: { Args: { p_id: string }; Returns: boolean }
      inspection_create: {
        Args: { p_inspection: Json; p_rooms: Json }
        Returns: Json
      }
      inspection_finalize: {
        Args: {
          p_byte_size: number
          p_expected_revision: number
          p_id: string
          p_sha256: string
          p_snapshot: Json
          p_storage_path: string
        }
        Returns: Json
      }
      inspection_finalize_server: {
        Args: {
          p_actor: string
          p_byte_size: number
          p_expected_revision: number
          p_id: string
          p_sha256: string
          p_snapshot: Json
          p_storage_path: string
        }
        Returns: Json
      }
      inspection_list: {
        Args: {
          p_agency: string
          p_date_field: string
          p_from: string
          p_kind: string
          p_page: number
          p_q: string
          p_responsible: string
          p_status: string
          p_to: string
        }
        Returns: Json
      }
      inspection_note_transcription_claim: {
        Args: { p_mode?: string; p_note: string; p_segments?: number }
        Returns: {
          claimed: boolean
          lease_token: string
          note: Json
        }[]
      }
      inspection_note_transcription_finish: {
        Args: {
          p_error: string
          p_note: string
          p_retryable?: boolean
          p_suggestion: Json
          p_token: string
          p_transcript: string
        }
        Returns: Json
      }
      inspection_note_transcription_renew: {
        Args: { p_note: string; p_token: string }
        Returns: boolean
      }
      inspection_pdf_photo_manifest: {
        Args: { p_inspection: string }
        Returns: Json
      }
      inspection_reopen: {
        Args: { p_expected_revision: number; p_id: string; p_reason: string }
        Returns: undefined
      }
      inspection_reorder_media: {
        Args: {
          p_id: string
          p_order: string[]
          p_revision: number
          p_room: string
        }
        Returns: undefined
      }
      inspection_reorder_rooms: {
        Args: { p_id: string; p_order: string[] }
        Returns: undefined
      }
      inspection_review_issues: { Args: { p_id: string }; Returns: Json }
      inspection_snapshot: { Args: { p_id: string }; Returns: Json }
      internal_worker_headers: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      internal_worker_token_matches: {
        Args: { _token: string }
        Returns: boolean
      }
      is_atendimentos_viewer: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_meta_reviewer: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_assignable_brokers: {
        Args: { _agency?: string }
        Returns: {
          agencies: string[]
          id: string
          nome: string
        }[]
      }
      list_corretores: {
        Args: Record<PropertyKey, never>
        Returns: {
          cargo: string
          email: string
          id: string
          iniciais: string
          nome: string
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
      list_incomplete_registrations: {
        Args: Record<PropertyKey, never>
        Returns: {
          bairro: string
          cidade: string
          codigo_cordial: string
          codigo_morar: string
          corretor_id: string
          corretor_nome: string
          created_at: string
          created_by: string
          criador_nome: string
          has_agenciamento: boolean
          has_publication: boolean
          id: string
          is_draft: boolean
          tipo: string
        }[]
      }
      list_my_notifications: {
        Args: {
          _before_created_at?: string
          _before_id?: string
          _category?: string
          _limit?: number
        }
        Returns: {
          actor_id: string
          category: string
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          imobiliaria: string
          lida: boolean
          link: string
          mensagem: string
          read_at: string
          tipo: string
          titulo: string
        }[]
      }
      mark_all_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      mark_attendance_first_opened: {
        Args: { _attendance_id: string }
        Returns: Json
      }
      mark_notification_read: { Args: { _id: string }; Returns: Json }
      marketing_action_permissions: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      marketing_actor_can_act: {
        Args: { p_action: string; p_actor: string; p_agency?: string }
        Returns: boolean
      }
      marketing_campaigns_safe: {
        Args: {
          p_account_id?: string
          p_campaign_id?: string
          p_current_since?: string
          p_imobiliaria?: string
          p_owned_only?: boolean
          p_page?: number
          p_page_size?: number
          p_platform?: string
          p_previous_until?: string
          p_search?: string
          p_since?: string
          p_status?: string
          p_until?: string
        }
        Returns: Json
      }
      marketing_can_act: {
        Args: { p_action: string; p_agency?: string }
        Returns: boolean
      }
      marketing_can_operate: { Args: { p_agency: string }; Returns: boolean }
      marketing_can_read: { Args: { p_agency: string }; Returns: boolean }
      marketing_report_check_lease: {
        Args: { p_fence: number; p_id: string; p_worker: string }
        Returns: boolean
      }
      marketing_report_claim: {
        Args: { p_id?: string; p_worker: string }
        Returns: {
          attempts: number
          author_id: string
          completed_at: string | null
          created_at: string
          error_code: string | null
          fence: number
          financial: boolean
          id: string
          imobiliaria: string
          kind: string
          lease_until: string | null
          next_attempt_at: string
          row_count: number
          scope: NonNullable<Json>
          snapshot: NonNullable<Json>
          snapshot_hash: string
          status: string
          storage_path: string | null
          version: number
          worker_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "marketing_reports"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      marketing_report_commit: {
        Args: {
          p_fence: number
          p_id: string
          p_path: string
          p_worker: string
        }
        Returns: boolean
      }
      marketing_report_enqueue: {
        Args: {
          p_actor: string
          p_hash: string
          p_id: string
          p_snapshot: Json
        }
        Returns: string
      }
      marketing_report_fail: {
        Args: {
          p_error: string
          p_fence: number
          p_id: string
          p_retryable?: boolean
          p_worker: string
        }
        Returns: boolean
      }
      marketing_report_job_allowed: {
        Args: { p_actor: string; p_agency: string; p_financial: boolean }
        Returns: boolean
      }
      marketing_report_snapshot: {
        Args: {
          p_account?: string
          p_agency: string
          p_platform?: string
          p_search?: string
          p_since: string
          p_status?: string
          p_until: string
        }
        Returns: Json
      }
      marketing_summary_for_period: {
        Args: {
          p_financial: boolean
          p_ids: string[]
          p_owned_only?: boolean
          p_since: string
          p_until: string
        }
        Returns: Json
      }
      meta_ad_command_begin: {
        Args: {
          p_actor: string
          p_draft: string
          p_intent: string
          p_kind: string
          p_payload: Json
          p_revision: number
        }
        Returns: {
          actor_id: string
          connection_id: string
          created_at: string
          draft_id: string
          draft_revision: number
          fence: number
          id: string
          imobiliaria: string
          intent_key: string
          kind: string
          last_error: string | null
          lease_until: string | null
          payload: NonNullable<Json>
          state: string
          steps: NonNullable<Json>
          updated_at: string
          worker_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "meta_ad_commands"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      meta_ad_command_claim: {
        Args: { p_actor: string; p_id: string; p_worker: string }
        Returns: {
          actor_id: string
          connection_id: string
          created_at: string
          draft_id: string
          draft_revision: number
          fence: number
          id: string
          imobiliaria: string
          intent_key: string
          kind: string
          last_error: string | null
          lease_until: string | null
          payload: NonNullable<Json>
          state: string
          steps: NonNullable<Json>
          updated_at: string
          worker_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "meta_ad_commands"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      meta_ad_command_finish: {
        Args: {
          p_actor: string
          p_error: string
          p_fence: number
          p_id: string
          p_state: string
          p_worker: string
        }
        Returns: {
          actor_id: string
          connection_id: string
          created_at: string
          draft_id: string
          draft_revision: number
          fence: number
          id: string
          imobiliaria: string
          intent_key: string
          kind: string
          last_error: string | null
          lease_until: string | null
          payload: NonNullable<Json>
          state: string
          steps: NonNullable<Json>
          updated_at: string
          worker_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "meta_ad_commands"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      meta_ad_command_reconcile: {
        Args: { p_actor: string; p_id: string; p_result: Json; p_step: string }
        Returns: undefined
      }
      meta_ad_command_step: {
        Args: {
          p_actor: string
          p_fence: number
          p_id: string
          p_result: Json
          p_step: string
          p_worker: string
        }
        Returns: {
          actor_id: string
          connection_id: string
          created_at: string
          draft_id: string
          draft_revision: number
          fence: number
          id: string
          imobiliaria: string
          intent_key: string
          kind: string
          last_error: string | null
          lease_until: string | null
          payload: NonNullable<Json>
          state: string
          steps: NonNullable<Json>
          updated_at: string
          worker_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "meta_ad_commands"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      meta_ad_draft_save: {
        Args: {
          p_actor: string
          p_agency: string
          p_connection: string
          p_id: string
          p_payload: Json
          p_revision: number
        }
        Returns: {
          account_id: string
          connection_id: string
          created_at: string
          created_by: string
          id: string
          imobiliaria: string
          page_id: string
          payload: NonNullable<Json>
          revision: number
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "meta_ad_drafts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      meta_ads_assert_action: {
        Args: { p_action: string; p_actor: string; p_agency: string }
        Returns: undefined
      }
      meta_ads_assert_actor: {
        Args: { p_actor: string; p_agency: string }
        Returns: undefined
      }
      meta_ads_sync_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      meta_ads_worker_active: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      meta_ads_worker_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      meta_insight_append: {
        Args: {
          p_expected_after: string
          p_id: string
          p_next_after: string
          p_rows: Json
          p_worker: string
        }
        Returns: undefined
      }
      meta_insight_cancel: {
        Args: { p_actor: string; p_id: string }
        Returns: undefined
      }
      meta_insight_checkpoint: {
        Args: {
          p_currency?: string
          p_diagnostics?: Json
          p_error?: string
          p_id: string
          p_progress?: number
          p_report_id?: string
          p_status: string
          p_timezone?: string
          p_worker: string
        }
        Returns: undefined
      }
      meta_insight_claim: {
        Args: { p_worker: string }
        Returns: {
          account_id: string
          after_cursor: string | null
          api_version: string
          attempts: number
          attribution_requested: NonNullable<Json>
          breakdown: string
          campaign_id: string
          completed_at: string | null
          connection_id: string
          coverage: string
          created_at: string
          currency: string | null
          cursors: string[]
          diagnostics: Json | null
          error_code: string | null
          external_campaign_id: string
          grain: string
          id: string
          imobiliaria: string
          lease_until: string | null
          level: string
          next_attempt_at: string
          pages: number
          progress: number
          report_run_id: string | null
          requested_by: string
          since: string
          status: string
          timezone: string | null
          until: string
          updated_at: string
          worker_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "meta_insight_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      meta_insight_enqueue: {
        Args: {
          p_actor: string
          p_api_version: string
          p_breakdown: string
          p_campaign: string
          p_grain: string
          p_level: string
          p_since: string
          p_until: string
        }
        Returns: string
      }
      meta_insight_export_snapshot: { Args: { p_job: string }; Returns: Json }
      meta_insight_reconcile: {
        Args: {
          p_actor: string
          p_currency: string
          p_id: string
          p_report_id: string
          p_timezone: string
        }
        Returns: undefined
      }
      meta_insight_snapshot: {
        Args: {
          p_breakdown: string
          p_campaign: string
          p_grain: string
          p_level: string
          p_page?: number
          p_page_size?: number
          p_since: string
          p_until: string
        }
        Returns: Json
      }
      meta_lead_assign: {
        Args: { p_actor_id: string; p_broker_id: string; p_id: string }
        Returns: undefined
      }
      meta_lead_claim: {
        Args: { p_limit?: number; p_worker_id: string }
        Returns: {
          ad_id: string | null
          adset_id: string | null
          app_id: string
          attempts: number
          attendance_id: string | null
          broker_id: string | null
          campaign_id: string | null
          client_id: string | null
          completed_at: string | null
          connection_id: string | null
          email: string | null
          external_campaign_id: string | null
          field_data: Json | null
          form_id: string | null
          full_name: string | null
          id: string
          imobiliaria: string | null
          is_synthetic: boolean
          last_error: string | null
          leadgen_id: string
          lease_until: string | null
          meta_created_at: string | null
          next_attempt_at: string
          page_id: string
          phone: string | null
          privacy_deleted_at: string | null
          received_at: string
          status: string
          updated_at: string
          worker_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "meta_lead_submissions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      meta_lead_complete: {
        Args: { p_fields: Json; p_id: string; p_worker_id: string }
        Returns: string
      }
      meta_lead_connection_for_event: {
        Args: {
          p_app_id: string
          p_form_id: string
          p_leadgen_id: string
          p_page_id: string
        }
        Returns: string
      }
      meta_lead_effective_mapping: {
        Args: {
          p_app_id: string
          p_connection_id: string
          p_form_id: string
          p_leadgen_id: string
          p_page_id: string
        }
        Returns: {
          app_id: string
          broker_id: string | null
          connection_id: string
          created_by: string
          enabled: boolean
          field_mapping: NonNullable<Json>
          finalidade: string | null
          form_id: string
          id: string
          imobiliaria: string
          page_id: string
          property_id: string | null
          tipo_imovel: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "meta_lead_form_mappings"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      meta_lead_ingest: {
        Args: { p_app_id: string; p_events: Json }
        Returns: number
      }
      meta_lead_mapping_for_submission: {
        Args: { p_form_id: string; p_id: string; p_worker_id: string }
        Returns: Json
      }
      meta_lead_recovery_claim: {
        Args: { p_worker: string }
        Returns: {
          attempts: number
          created_at: string
          cursor_after: string | null
          cursor_history: string[]
          error_code: string | null
          id: string
          lease_until: string | null
          mapping_id: string
          next_attempt_at: string
          pages: number
          processed: number
          range_end: string
          range_start: string
          requested_by: string
          status: string
          updated_at: string
          worker_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "meta_lead_recovery_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      meta_lead_recovery_commit: {
        Args: {
          p_after: string
          p_events: Json
          p_job: string
          p_worker: string
        }
        Returns: undefined
      }
      meta_lead_recovery_request: {
        Args: { p_mapping_id: string; p_since: string; p_until: string }
        Returns: string
      }
      meta_lead_resolve: {
        Args: { p_actor_id: string; p_attendance_id: string; p_id: string }
        Returns: undefined
      }
      meta_lead_retry: { Args: { p_id: string }; Returns: undefined }
      meta_lead_test_authorize: {
        Args: {
          p_actor: string
          p_broker_id: string
          p_connection_id: string
          p_expires_at: string
          p_field_mapping: Json
          p_finalidade: string
          p_form_id: string
          p_leadgen_id: string
          p_tipo_imovel: string
          p_verified_at: string
        }
        Returns: string
      }
      meta_lead_test_broker_allowed: {
        Args: { p_actor: string; p_agency: string; p_broker: string }
        Returns: boolean
      }
      meta_phone_identity: { Args: { p_phone: string }; Returns: string }
      morar_meta_import_campaigns: {
        Args: {
          p_account: string
          p_campaigns: Json
          p_connection: string
          p_today: string
        }
        Returns: number
      }
      morar_site_admin_public_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          bairro: string
          cidade: string
          public_id: string
          public_reference: string
          tipo: string
        }[]
      }
      morar_site_area_m2: {
        Args: { _confirmed: boolean; _unit: string; _value: number }
        Returns: number
      }
      morar_site_can_publish: { Args: { _actor: string }; Returns: boolean }
      morar_site_content_hash: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: string
      }
      morar_site_count: { Args: { f?: Json }; Returns: number }
      morar_site_decode_public_text: {
        Args: { _text: string }
        Returns: string
      }
      morar_site_facets: { Args: Record<PropertyKey, never>; Returns: Json }
      morar_site_featured_activate: {
        Args: { _week: string }
        Returns: boolean
      }
      morar_site_featured_active: {
        Args: Record<PropertyKey, never>
        Returns: {
          checksum: string
          media_id: string
          media_version: string
          ordinal: number
          public_id: string
          slot: number
        }[]
      }
      morar_site_featured_claim: {
        Args: { _lease: string; _week: string }
        Returns: {
          attempts: number
          checksum: string | null
          error: string | null
          height: number | null
          id: string
          item_id: string
          lease: string | null
          lease_until: string | null
          media_id: string
          media_version: string
          model: string | null
          ordinal: number
          parameters: Json | null
          prepared_at: string | null
          publication_reused: boolean
          source_position: number
          state: string
          storage_prefix: string | null
          treatment_version: string | null
          variants: NonNullable<Json>
          width: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "morar_site_featured_photos"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      morar_site_featured_plan: {
        Args: { _items: Json; _week: string }
        Returns: string
      }
      morar_site_filtered: {
        Args: { f?: Json }
        Returns: {
          aceita_financiamento: boolean | null
          area_construida: number | null
          area_terreno: number | null
          area_total: number | null
          area_util: number | null
          bairro: string | null
          banheiros: number | null
          caracteristicas: string[] | null
          cidade: string | null
          descricao_imovel: string | null
          destaque_inicial: boolean | null
          dormitorios: number | null
          endereco: string | null
          estagio_empreendimento: string | null
          mobiliado: boolean | null
          operacao: string | null
          permuta: boolean | null
          pontos_fortes: string | null
          property_id: string | null
          public_id: string | null
          public_reference: string | null
          published_at: string | null
          suites: number | null
          tipo: string | null
          uf: string | null
          vagas: number | null
          valor: number | null
          valor_modo: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "morar_site_eligible"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      morar_site_filtered_facets: { Args: { f?: Json }; Returns: Json }
      morar_site_has_hidden_address: {
        Args: {
          _text: string
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      morar_site_image_signature: {
        Args: {
          i: Omit<
            Database["public"]["Tables"]["property_images"]["Row"],
            Database["public"]["Tables"]["property_images"]["ComputedFields"]
          >
        }
        Returns: string
      }
      morar_site_inventory: {
        Args: { _cursor?: string; _limit?: number }
        Returns: Json
      }
      morar_site_normalize_public_text: {
        Args: { _text: string }
        Returns: string
      }
      morar_site_public_features: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      morar_site_refresh_watermark_intent: {
        Args: { _property_id: string }
        Returns: undefined
      }
      morar_site_request_publication: {
        Args: {
          _areas_m2?: boolean
          _expected_revision?: number
          _property_id: string
          _publish: boolean
          _requested_by: string
          _review_media?: boolean
        }
        Returns: Json
      }
      morar_site_resolve_legacy: {
        Args: { _imobi_id: string }
        Returns: {
          public_id: string
          state: string
        }[]
      }
      morar_site_review: {
        Args: {
          _areas_m2?: boolean
          _authorize?: boolean
          _available?: boolean
          _property_id: string
          _publish: boolean
          _review_content?: boolean
          _review_media?: boolean
        }
        Returns: string
      }
      morar_site_review_batch: {
        Args: {
          _areas_m2?: boolean
          _batch_id: string
          _confirm_authorization?: boolean
          _confirm_availability?: boolean
          _dry_run?: boolean
          _items: Json
          _review_media?: boolean
        }
        Returns: Json
      }
      morar_site_save_content: {
        Args: { _content: Json; _key: string; _kind: string }
        Returns: boolean
      }
      morar_site_search: { Args: { f?: Json }; Returns: Json }
      morar_site_showcase_activate: {
        Args: { _original: boolean; _week: string }
        Returns: boolean
      }
      morar_site_showcase_active: {
        Args: Record<PropertyKey, never>
        Returns: {
          checksum: string
          edited: boolean
          focal_x: number
          focal_y: number
          height: number
          media_id: string
          media_version: string
          public_id: string
          storage_path: string
          week_id: string
          width: number
        }[]
      }
      morar_site_showcase_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      morar_site_showcase_release_lock: {
        Args: { _lease: string }
        Returns: undefined
      }
      morar_site_showcase_take_lock: {
        Args: { _lease: string; _seconds: number }
        Returns: boolean
      }
      morar_site_snapshot_hash: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: string
      }
      morar_site_strip_hidden_address: {
        Args: {
          _text: string
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: string
      }
      morar_site_submit_lead: {
        Args: { _fingerprint: string; _lead: Json }
        Returns: string
      }
      morar_site_sync_property: {
        Args: { _property_id: string }
        Returns: undefined
      }
      morar_site_take_rate: {
        Args: { _bucket: string; _limit: number; _seconds: number }
        Returns: boolean
      }
      morar_site_triage: {
        Args: { _lead_id: string; _operation: string; _type: string }
        Returns: string
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      owned_admin_release_apply: {
        Args: { _by: string; _ids: string[]; _reason: string }
        Returns: Json
      }
      owned_channel_take_inventory: {
        Args: { _snapshot: string }
        Returns: number
      }
      owned_gallery_ready: {
        Args: { _brand: string; _property_id: string }
        Returns: boolean
      }
      owned_photo_begin_analysis: {
        Args: { _id: string; _lease: string }
        Returns: boolean
      }
      owned_photo_capture: {
        Args: { _brand: string; _new_destination?: boolean; _property: string }
        Returns: undefined
      }
      owned_photo_claim: { Args: { _lease: string }; Returns: Json }
      owned_photo_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      owned_photo_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      owned_photo_finish_analysis: {
        Args: {
          _delay?: number
          _error?: string
          _id: string
          _lease: string
          _plan?: Json
          _state: string
          _supplier_rejected?: boolean
        }
        Returns: boolean
      }
      owned_photo_finish_asset: {
        Args: {
          _delay?: number
          _error?: string
          _id: string
          _lease: string
          _state: string
          _variants?: Json
        }
        Returns: boolean
      }
      owned_photo_inputs: {
        Args: { _brand: string; _property: string }
        Returns: {
          image_id: string
          position: number
          retained: Json
          slot: string
          source_checksum: string
          source_path: string
          source_version: string
        }[]
      }
      owned_photo_progress: { Args: { _property: string }; Returns: Json }
      owned_photo_read_gallery: {
        Args: { _brand: string; _public_id: string }
        Returns: Json
      }
      owned_photo_reconcile: { Args: { _property: string }; Returns: undefined }
      owned_photo_retry: {
        Args: { _brand: string; _image: string; _property: string }
        Returns: boolean
      }
      owned_photo_source_version: {
        Args: {
          i: Omit<
            Database["public"]["Tables"]["property_images"]["Row"],
            Database["public"]["Tables"]["property_images"]["ComputedFields"]
          >
        }
        Returns: string
      }
      owned_photo_unreferenced_paths: {
        Args: { _paths: string[]; _property: string }
        Returns: string[]
      }
      phone_key: { Args: { _v: string }; Returns: string }
      property_ad_ai_claim: { Args: { _actor: string }; Returns: boolean }
      property_ad_description: {
        Args: {
          _brand: string
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: string
      }
      property_archive_finalize: {
        Args: { _expected_revision?: number; _property_id: string }
        Returns: Json
      }
      property_can_archive: { Args: { _user: string }; Returns: boolean }
      property_create_stuck_alerts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      property_drive_claim_jobs: {
        Args: { _lease_seconds?: number; _limit?: number; _worker: string }
        Returns: {
          attempts: number
          correlation_id: string | null
          created_at: string
          cursor: Json | null
          id: string
          last_error_code: string | null
          last_error_message: string | null
          lease_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          property_id: string
          run_after: string
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "property_drive_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      property_effective_watermark_targets: {
        Args: { _property_id: string }
        Returns: string[]
      }
      property_expected_watermark_hash: {
        Args: { _targets: string[] }
        Returns: string
      }
      property_gallery_save_order: {
        Args: {
          _expected_gallery_revision: number
          _ids: string[]
          _keys: string[]
          _property_id: string
        }
        Returns: number
      }
      property_gallery_upload_key: { Args: { _path: string }; Returns: string }
      property_history_fields: {
        Args: Record<PropertyKey, never>
        Returns: {
          col: string
          ord: number
          s: string
          sensitive: boolean
        }[]
      }
      property_history_list: {
        Args: {
          _before?: string
          _before_id?: string
          _category?: string
          _limit?: number
          _property_id: string
        }
        Returns: {
          actor_kind: string
          actor_name: string
          category: string
          changes: Json
          created_at: string
          id: string
          private_hidden: boolean
          summary: string
          title: string
        }[]
      }
      property_history_photo_kind: { Args: { _title: string }; Returns: string }
      property_history_record: {
        Args: {
          _category: string
          _changes: Json
          _property_id: string
          _summary?: string
          _title: string
        }
        Returns: undefined
      }
      property_image_batch_bump: {
        Args: { _batch_id: string; _column: string }
        Returns: {
          created_at: string
          created_by: string | null
          duplicated_count: number
          expected_count: number
          failed_count: number
          id: string
          property_id: string
          registered_count: number
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "property_image_batches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      property_image_claim_jobs: {
        Args: { _lease_seconds?: number; _limit?: number; _worker: string }
        Returns: {
          attempts: number
          correlation_id: string | null
          created_at: string
          destination_hash: string
          id: string
          image_id: string
          last_error_code: string | null
          last_error_message: string | null
          lease_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          property_id: string
          run_after: string
          status: string
          updated_at: string
          watermark_variant: string
          watermark_version: string
        }[]
        SetofOptions: {
          from: "*"
          to: "property_image_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      property_image_complete_job: {
        Args: { _job_id: string; _result: Json; _worker: string }
        Returns: boolean
      }
      property_image_delete_atomic: {
        Args: {
          _expected_gallery_revision?: number
          _image_id: string
          _property_id: string
        }
        Returns: Json
      }
      property_image_fail_job: {
        Args: { _failure: Json; _job_id: string; _worker: string }
        Returns: boolean
      }
      property_image_reclaim_stale: { Args: { _max?: number }; Returns: number }
      property_image_recovery_candidates: {
        Args: { _limit?: number }
        Returns: {
          id: string
          property_id: string
        }[]
      }
      property_image_register: {
        Args: { _payload: Json; _property_id: string }
        Returns: string
      }
      property_image_renew_lease: {
        Args: { _job_id: string; _lease_seconds?: number; _worker: string }
        Returns: boolean
      }
      property_image_replace_atomic: {
        Args: {
          _expected_gallery_revision?: number
          _new_image_id: string
          _old_image_id: string
          _property_id: string
        }
        Returns: Json
      }
      property_image_stage_replacement: {
        Args: { _old_image_id: string; _payload: Json; _property_id: string }
        Returns: string
      }
      property_image_upload_finalize: {
        Args: { _reservation_id: string }
        Returns: Json
      }
      property_image_upload_issues: {
        Args: { _property_id: string }
        Returns: Json
      }
      property_image_upload_mark_missing: {
        Args: { _reservation_id: string }
        Returns: boolean
      }
      property_image_upload_prune: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      property_image_upload_reserve: {
        Args: {
          _batch_id?: string
          _content_hash: string
          _file_name: string
          _mime_type: string
          _property_id: string
          _replacement_for?: string
          _size_bytes: number
          _storage_path: string
        }
        Returns: string
      }
      property_images_normalize: {
        Args: { _property_id: string }
        Returns: Json
      }
      property_import_bump_run: {
        Args: { _deltas: Json; _run_id: string }
        Returns: boolean
      }
      property_import_claim_jobs: {
        Args: { _lease_seconds?: number; _limit?: number; _worker: string }
        Returns: {
          attempts: number
          correlation_id: string
          created_at: string
          external_property_id: string | null
          finished_at: string | null
          id: string
          idempotency_key: string
          job_type: string
          last_error_category: string | null
          last_error_message: string | null
          lease_token: string | null
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          next_run_at: string
          page: number | null
          payload: NonNullable<Json>
          provider: Database["public"]["Enums"]["imobi_provider"]
          recovery_attempts: number
          run_id: string
          status: Database["public"]["Enums"]["property_sync_job_status"]
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "property_import_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      property_import_finalize_if_owned: {
        Args: { _job_id: string; _lease_token: string }
        Returns: Json
      }
      property_import_finish_job: {
        Args: {
          _attempts?: number
          _error_category?: string
          _error_message?: string
          _job_id: string
          _lease_token: string
          _next_run_at?: string
          _status: string
        }
        Returns: boolean
      }
      property_import_recover_jobs: {
        Args: { _limit?: number }
        Returns: number
      }
      property_import_renew_lease: {
        Args: { _job_id: string; _lease_token: string; _seconds?: number }
        Returns: boolean
      }
      property_import_seed_incremental: {
        Args: { _provider: Database["public"]["Enums"]["imobi_provider"] }
        Returns: Json
      }
      property_media_finish: {
        Args: {
          _processed_revision: number
          _property_id: string
          _provider: Database["public"]["Enums"]["imobi_provider"]
        }
        Returns: Json
      }
      property_media_finish_job: {
        Args: {
          _fields: Json
          _job_id: string
          _lease_token: string
          _processed_revision: number
          _property_id: string
          _provider: Database["public"]["Enums"]["imobi_provider"]
        }
        Returns: Json
      }
      property_media_link_write_if_owned: {
        Args: {
          _fields: Json
          _image_id: string
          _job_id: string
          _lease_token: string
          _publication_id: string
        }
        Returns: boolean
      }
      property_media_record_read_outcome: {
        Args: {
          _property_id: string
          _provider: Database["public"]["Enums"]["imobi_provider"]
          _unreliable: boolean
        }
        Returns: number
      }
      property_provider_auth_failure: {
        Args: { _provider: string; _status: number }
        Returns: undefined
      }
      property_provider_rate_limited: {
        Args: { _provider: string; _retry_after_seconds: number }
        Returns: string
      }
      property_publication_acquire_create_lock: {
        Args: {
          _lease_seconds?: number
          _publication_id: string
          _worker: string
        }
        Returns: Json
      }
      property_publication_finish_availability_if_owned: {
        Args: {
          _action: string
          _job_id: string
          _lease_token: string
          _publication_id: string
        }
        Returns: boolean
      }
      property_publication_prepare_create: {
        Args: {
          _job_id: string
          _lease_token: string
          _publication_id: string
          _worker: string
        }
        Returns: boolean
      }
      property_publication_release_create_lock: {
        Args: { _publication_id: string; _worker: string }
        Returns: undefined
      }
      property_publication_request: {
        Args: {
          _action: string
          _expected_revision?: number
          _external_reference: string
          _property_id: string
          _providers: string[]
          _requested_by: string
        }
        Returns: Json
      }
      property_publication_revert_prepare_create: {
        Args: { _job_id: string; _lease_token: string; _publication_id: string }
        Returns: boolean
      }
      property_publication_update_if_owned: {
        Args: {
          _fields: Json
          _job_id: string
          _lease_token: string
          _publication_id: string
        }
        Returns: boolean
      }
      property_registration_ad_can_edit: {
        Args: {
          _actor: string
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      property_registration_ad_complete: {
        Args: {
          _actor: string
          _approval_id: string
          _property_id: string
          _version: number
        }
        Returns: boolean
      }
      property_registration_ad_content: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      property_registration_ad_current: {
        Args: {
          _actor: string
          _approval_id: string
          _version: number
          a: Omit<
            Database["public"]["Tables"]["property_registration_ads"]["Row"],
            Database["public"]["Tables"]["property_registration_ads"]["ComputedFields"]
          >
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      property_registration_ad_imobi_retry: {
        Args: {
          _actor: string
          _brand: string
          _property_id: string
          _revision: number
        }
        Returns: boolean
      }
      property_registration_ad_imobi_text: {
        Args: { _brand: string; _property_id: string; _revision: number }
        Returns: Json
      }
      property_registration_ad_preview: {
        Args: { _input: Json }
        Returns: Json
      }
      property_registration_ad_request: {
        Args: {
          _actor: string
          _approval_id: string
          _external_reference?: string
          _property_id: string
          _version: number
        }
        Returns: Json
      }
      property_registration_ad_save: {
        Args: {
          _actor: string
          _approval: Json
          _draft: Json
          _expected_revision: number
          _imobi: Json
          _payload: Json
          _property_id: string
          _version: number
        }
        Returns: Json
      }
      property_remote_merge: {
        Args: {
          _conflicts: Json
          _expected_revision: number
          _patch: Json
          _property_id: string
          _publication_fields: Json
          _publication_id: string
        }
        Returns: number
      }
      property_retire_request: {
        Args: {
          _action: string
          _expected_revision: number
          _property_id: string
          _requested_by: string
        }
        Returns: Json
      }
      property_save_revision_enqueue: {
        Args: {
          _action?: string
          _expected_revision: number
          _payload: Json
          _property_id: string
          _requested_by: string
          _targets: string[]
        }
        Returns: Json
      }
      property_save_revision_enqueue_v2: {
        Args: {
          _action?: string
          _changed_fields?: string[]
          _expected_revision: number
          _payload: Json
          _property_id: string
          _requested_by: string
          _targets: string[]
        }
        Returns: Json
      }
      property_sync_claim_jobs: {
        Args: {
          _actions?: string[]
          _lease_seconds?: number
          _limit?: number
          _worker: string
        }
        Returns: {
          action: Database["public"]["Enums"]["property_sync_action"]
          attempts: number
          changed_fields: string[] | null
          checkpoint: Json | null
          correlation_id: string
          created_at: string
          finished_at: string | null
          id: string
          last_error_category: string | null
          last_error_message: string | null
          last_http_status: number | null
          lease_token: string | null
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          next_recovery_at: string | null
          next_run_at: string
          property_id: string
          provider: Database["public"]["Enums"]["imobi_provider"]
          publication_intent_revision: number | null
          recovery_attempts: number
          requested_by: string | null
          requested_revision: number
          status: Database["public"]["Enums"]["property_sync_job_status"]
          superseded_by: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "property_sync_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      property_sync_coalesce_resume: {
        Args: Record<PropertyKey, never>
        Returns: {
          dropped: number
          kept: string
        }[]
      }
      property_sync_finish_job: {
        Args: { _fields: Json; _job_id: string; _lease_token: string }
        Returns: boolean
      }
      property_sync_reclaim_stale: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      property_sync_recover_intents: {
        Args: { _limit?: number }
        Returns: Json
      }
      property_sync_renew_lease: {
        Args: { _job_id: string; _lease_token: string; _seconds?: number }
        Returns: boolean
      }
      property_sync_request_repair: {
        Args: {
          _fields: string[]
          _property_id: string
          _provider: Database["public"]["Enums"]["imobi_provider"]
        }
        Returns: Json
      }
      property_unarchive: {
        Args: {
          _expected_revision: number
          _property_id: string
          _requested_by: string
        }
        Returns: Json
      }
      property_worker_dispatch: {
        Args: { _body?: Json; _hook: string }
        Returns: number
      }
      provider_rate_acquire: {
        Args: { _limit?: number; _provider: string; _window_seconds?: number }
        Returns: Json
      }
      provider_rate_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          provider: Database["public"]["Enums"]["imobi_provider"]
          rate_limited_until: string
        }[]
      }
      provision_atendimentos_viewer: {
        Args: { _agencies: string[]; _user_id: string }
        Returns: undefined
      }
      public_bot_conversation: {
        Args: { b: string; id: string }
        Returns: Json
      }
      public_bot_conversations: {
        Args: { b: string; days?: number; page?: number; page_size?: number }
        Returns: Json
      }
      public_bot_gateway: { Args: { op: string; payload: Json }; Returns: Json }
      public_bot_insights: { Args: { days?: number }; Returns: Json }
      public_site_claim_derivative: { Args: { _key: string }; Returns: string }
      public_site_finish_derivative: {
        Args: { _checksum: string; _key: string; _lease: string }
        Returns: boolean
      }
      push_outbox_claim: {
        Args: { _limit?: number }
        Returns: {
          attempts: number
          id: string
          notification_id: string
          user_id: string
        }[]
      }
      push_outbox_claim_due: {
        Args: { _limit?: number }
        Returns: {
          attempts: number
          event_at: string
          id: string
          notification_id: string
          sent_tokens: string[]
          tipo: string
          user_id: string
        }[]
      }
      push_outbox_claim_one: {
        Args: { _notification_id: string }
        Returns: {
          attempts: number
          event_at: string
          id: string
          notification_id: string
          sent_tokens: string[]
          tipo: string
          user_id: string
        }[]
      }
      push_outbox_stuck_alert: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      push_outbox_take_expired: {
        Args: Record<PropertyKey, never>
        Returns: {
          summary_id: string
          tipos: Json
          total: number
          user_id: string
        }[]
      }
      queue_attendance_contact_emails: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      queue_media_sync_coalesced: {
        Args: {
          _property_id: string
          _provider: Database["public"]["Enums"]["imobi_provider"]
          _requested_by?: string
          _revision: number
        }
        Returns: Json
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      realce_can_use: { Args: Record<PropertyKey, never>; Returns: boolean }
      realce_claim: {
        Args: { p_item?: string; p_limit: number; p_user?: string }
        Returns: {
          attempts: number
          created_at: string
          decision: string | null
          duration_ms: number | null
          error_message: string | null
          finished_at: string | null
          id: string
          lease_until: string | null
          model: string | null
          next_attempt_at: string | null
          original_bytes: number
          original_mime: string
          original_name: string
          original_path: string
          position: number
          provider: string | null
          queued_at: string | null
          result_height: number | null
          result_note: string | null
          result_path: string | null
          result_width: number | null
          selected: boolean
          started_at: string | null
          status: string
          technique: string | null
          test_id: string
          updated_at: string
          user_id: string
          work_height: number
          work_path: string
          work_width: number
        }[]
        SetofOptions: {
          from: "*"
          to: "realce_items"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      realce_enqueue: {
        Args: { p_item_ids: string[]; p_technique: string }
        Returns: {
          id: string
          status: string
        }[]
      }
      realce_fail_preset: {
        Args: { p_item: string; p_message: string }
        Returns: undefined
      }
      realce_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      realce_redo: { Args: { p_item: string }; Returns: undefined }
      realce_save_preset: {
        Args: {
          p_duration_ms: number
          p_height: number
          p_item: string
          p_path: string
          p_width: number
        }
        Returns: undefined
      }
      realce_worker_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      region_display_label: { Args: { _raw: string }; Returns: string }
      region_normalized_key: { Args: { _raw: string }; Returns: string }
      release_expired_provider_codes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      rental_boleto_prepare: {
        Args: {
          _account_id: string
          _actor: string
          _competencia: string
          _contract_id: string
          _snapshot: Json
          _total_centavos: number
          _vencimento: string
        }
        Returns: {
          out_created: boolean
          out_estado: string
          out_id: string
        }[]
      }
      rental_boleto_seu_numero: {
        Args: { _competencia: string; _contract: string; _ocorrencia: number }
        Returns: string
      }
      rental_boleto_transition: {
        Args: {
          _actor: string
          _detalhe?: Json
          _from: string[]
          _http?: number
          _id: string
          _mensagem?: string
          _patch: Json
          _to: string
        }
        Returns: {
          account_id: string
          ambiente: string
          brand: string
          codigo_barras: string | null
          competencia: string
          contract_id: string
          created_at: string
          created_by: string
          emission_id: string | null
          estado: string
          id: string
          id_titulo_empresa: string
          linha_digitavel: string | null
          linha_validada: boolean | null
          liquidacao_evidencia: Json | null
          nosso_numero: string | null
          ocorrencia: number
          pdf_estado: string
          pdf_path: string | null
          seu_numero: string
          situacao_banco: string | null
          snapshot: NonNullable<Json>
          total_centavos: number
          ultimo_erro: string | null
          updated_at: string
          vencimento: string
        }[]
        SetofOptions: {
          from: "*"
          to: "rental_boletos"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      rental_confirm_external_inspection: {
        Args: {
          p_actor: string
          p_agency: string
          p_contract: string
          p_contract_revision: string
          p_expected_id: string
          p_expected_revision: number
          p_inspected_on: string
          p_kind: string
          p_name: string
          p_path: string
          p_sha: string
          p_size: number
          p_source: string
        }
        Returns: Json
      }
      rental_confirm_workflow_file: {
        Args: {
          p_actor: string
          p_document: string
          p_id: string
          p_materialize?: Json
          p_reviewed: boolean
          p_revision: string
        }
        Returns: Json
      }
      rental_contract_data_revision: { Args: { p_id: string }; Returns: string }
      rental_contract_delete_cascade: {
        Args: {
          p_actor: string
          p_allow_signed_inspection?: boolean
          p_contract: string
        }
        Returns: Json
      }
      rental_contract_deletion_impact: {
        Args: { p_actor: string; p_contract: string }
        Returns: Json
      }
      rental_contract_has_reviewed_pdf: {
        Args: { p_contract: string }
        Returns: boolean
      }
      rental_external_term_object_protected: {
        Args: { p_path: string }
        Returns: boolean
      }
      rental_external_term_object_visible: {
        Args: { p_path: string }
        Returns: boolean
      }
      rental_external_term_visible: {
        Args: { p_inspection: string }
        Returns: boolean
      }
      rental_inspection_term_is_current: {
        Args: { p_inspection: string }
        Returns: boolean
      }
      rental_register_checked_receipt: {
        Args: {
          p_actor: string
          p_competencia: string
          p_contract: string
          p_name: string
          p_path: string
          p_values: Json
        }
        Returns: Json
      }
      rental_register_workflow_file: {
        Args: {
          p_actor: string
          p_draft: boolean
          p_file: Json
          p_id: string
          p_revision: string
        }
        Returns: Json
      }
      rental_save_template_options: {
        Args: {
          p_actor: string
          p_id: string
          p_options: Json
          p_revision: string
        }
        Returns: string
      }
      rental_save_workspace_draft: {
        Args: {
          p_actor: string
          p_id: string
          p_input: Json
          p_revision: number
        }
        Returns: number
      }
      rental_workflow_actor_allowed: {
        Args: { p_actor: string; p_brand: string; p_owner: string }
        Returns: boolean
      }
      rental_workflow_can_operate: {
        Args: { p_draft?: boolean; p_id: string }
        Returns: boolean
      }
      reorder_property_images: {
        Args: {
          _expected_gallery_revision?: number
          _ids: string[]
          _property_id: string
        }
        Returns: Json
      }
      reserve_provider_code: {
        Args: {
          _property_id?: string
          _provider: Database["public"]["Enums"]["imobi_provider"]
          _ttl_minutes?: number
        }
        Returns: {
          code: string
          expires_at: string
          reservation_id: string
        }[]
      }
      shared_selection_can_choose_responsible: {
        Args: { _uid: string }
        Returns: boolean
      }
      shared_selection_can_manage: {
        Args: {
          s: Omit<
            Database["public"]["Tables"]["shared_selections"]["Row"],
            Database["public"]["Tables"]["shared_selections"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      shared_selection_check: {
        Args: { p_ids: string[] }
        Returns: {
          eligible: boolean
          property_id: string
        }[]
      }
      shared_selection_close: { Args: { p_id: string }; Returns: undefined }
      shared_selection_property_eligible: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      shared_selection_public: { Args: { p_token: string }; Returns: Json }
      shared_selection_responsibles: {
        Args: Record<PropertyKey, never>
        Returns: {
          can_choose: boolean
          id: string
          last_whatsapp: string
          nome: string
        }[]
      }
      shared_selection_save:
        | {
            Args: {
              p_agency: string
              p_client: string
              p_expires_at: string
              p_id: string
              p_message: string
              p_property_ids: string[]
              p_request_id: string
              p_title: string
              p_whatsapp: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_agency: string
              p_client: string
              p_corretor_id: string
              p_expires_at: string
              p_id: string
              p_message: string
              p_property_ids: string[]
              p_request_id: string
              p_title: string
              p_whatsapp: string
            }
            Returns: Json
          }
      shared_selection_take_rate: {
        Args: { _bucket: string; _limit: number; _seconds: number }
        Returns: boolean
      }
      shared_selection_visitor_create: {
        Args: {
          p_public_ids: string[]
          p_request_hash: string
          p_token_hash: string
        }
        Returns: Json
      }
      shared_selection_visitor_public: {
        Args: { p_token_hash: string }
        Returns: Json
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      site_area_slot: { Args: { _tipo: string }; Returns: string }
      site_area_unit: {
        Args: {
          _slot: string
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: string
      }
      site_area_value: {
        Args: {
          _slot: string
          p: Omit<
            Database["public"]["Tables"]["properties"]["Row"],
            Database["public"]["Tables"]["properties"]["ComputedFields"]
          >
        }
        Returns: number
      }
      site_audience_allowed_brands: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      site_audience_collection_status: {
        Args: {
          p_brand: string
          p_environment: string
          p_policy_version: string
        }
        Returns: boolean
      }
      site_audience_configure: {
        Args: {
          p_brand: string
          p_enabled: boolean
          p_environment: string
          p_policy_version: string
        }
        Returns: undefined
      }
      site_audience_ingest: {
        Args: {
          p_brand: string
          p_bucket: string
          p_campaign: string
          p_channel: string
          p_environment: string
          p_events: Json
          p_medium: string
          p_policy_version: string
          p_session_id: string
          p_source: string
          p_visitor_id: string
        }
        Returns: string
      }
      site_audience_production_configure: {
        Args: {
          p_brand: string
          p_campaigns?: string[]
          p_enabled: boolean
          p_ingress_verified?: boolean
          p_notice?: string
          p_policy_version?: string
          p_referrers?: string[]
          p_utm_pairs?: Json
        }
        Returns: undefined
      }
      site_audience_production_settings: {
        Args: { p_brand: string }
        Returns: Json
      }
      site_audience_report: {
        Args: {
          p_brand: string
          p_environment: string
          p_offset: number
          p_period: string
          p_policy_version: string
          p_view: string
        }
        Returns: Json
      }
      site_audience_report_for_user: {
        Args: {
          p_brand: string
          p_environment: string
          p_offset: number
          p_period: string
          p_policy_version: string
          p_user_id: string
          p_view: string
        }
        Returns: Json
      }
      site_media_worker_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      site_panel_find_properties: {
        Args: { _brand: string; _ids?: string[]; _query: string }
        Returns: Json[]
      }
      site_panel_publish: {
        Args: { _brand: string; _changes: Json; _expected: string }
        Returns: Json
      }
      site_recommendation_candidates: {
        Args: {
          _brand: string
          excluded: string[]
          f: Json
          pref: Json
          viewed: string[]
        }
        Returns: {
          id: string
          score: number
        }[]
      }
      site_reference_sort_key: { Args: { _reference: string }; Returns: string }
      site_strip_street_from_text: {
        Args: { _street: string; _text: string }
        Returns: string
      }
      studio_daily_limit_ok: { Args: { _user_id: string }; Returns: boolean }
      studio_project_approve: { Args: { p_project_id: string }; Returns: Json }
      submit_satisfaction_response: {
        Args: { _comentario: string; _rating: number; _token: string }
        Returns: Json
      }
    }
    Enums: {
      agenda_imobiliaria: "cordial" | "morar" | "ambas"
      agenda_participant_papel: "responsavel" | "participante" | "acompanhante"
      agenda_prioridade: "baixa" | "media" | "alta" | "urgente"
      agenda_reminder_tipo: "interno" | "email" | "whatsapp" | "google_calendar"
      agenda_status:
        | "agendado"
        | "confirmado"
        | "em_andamento"
        | "concluido"
        | "cancelado"
        | "reagendado"
      agenda_tipo:
        | "visita"
        | "fotos"
        | "video"
        | "assinatura"
        | "reuniao"
        | "retorno"
        | "vistoria"
        | "captacao"
        | "interno"
        | "outro"
      app_role:
        | "admin"
        | "secretaria"
        | "corretor"
        | "financeiro"
        | "meta_reviewer"
        | "atendimentos_viewer"
      attendance_assignment_status:
        | "pending_open"
        | "opened"
        | "superseded"
        | "cancelled"
      imobi_provider: "cordial" | "morar"
      pipeline_stage:
        | "primeiro_contato"
        | "apresentando_solucao"
        | "visita"
        | "proposta"
        | "fechamento"
        | "perdido"
        | "arquivado"
        | "em_espera"
      property_finalidade: "venda" | "locacao" | "temporada"
      property_publication_status:
        | "draft"
        | "pending"
        | "syncing"
        | "published"
        | "partial"
        | "error"
        | "out_of_sync"
        | "unpublished"
        | "conflict"
      property_sync_action:
        | "publish"
        | "update"
        | "unpublish"
        | "delete"
        | "reconcile"
        | "media_sync"
      property_sync_job_status:
        | "pending"
        | "processing"
        | "retry"
        | "succeeded"
        | "failed"
        | "cancelled"
      rental_brand: "cordial" | "morar" | "ambas"
      rental_contract_status:
        | "ativo"
        | "pendente_assinatura"
        | "vencido"
        | "encerrado"
        | "cancelado"
      rental_emission_type: "nfse" | "recibo" | "boleto"
      rental_guarantee_type:
        | "sem_garantia"
        | "fiador"
        | "caucao"
        | "seguro_fianca"
      rental_payment_status:
        | "em_dia"
        | "vence_hoje"
        | "atrasado"
        | "pago"
        | "pendente"
      rental_property_status:
        | "disponivel"
        | "alugado"
        | "manutencao"
        | "reservado"
        | "inativo"
      rental_property_type:
        | "casa"
        | "apartamento"
        | "sala_comercial"
        | "terreno"
        | "kitnet"
        | "outro"
      satisfaction_survey_status: "pendente" | "respondida" | "expirada"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      agenda_imobiliaria: ["cordial", "morar", "ambas"],
      agenda_participant_papel: ["responsavel", "participante", "acompanhante"],
      agenda_prioridade: ["baixa", "media", "alta", "urgente"],
      agenda_reminder_tipo: ["interno", "email", "whatsapp", "google_calendar"],
      agenda_status: [
        "agendado",
        "confirmado",
        "em_andamento",
        "concluido",
        "cancelado",
        "reagendado",
      ],
      agenda_tipo: [
        "visita",
        "fotos",
        "video",
        "assinatura",
        "reuniao",
        "retorno",
        "vistoria",
        "captacao",
        "interno",
        "outro",
      ],
      app_role: [
        "admin",
        "secretaria",
        "corretor",
        "financeiro",
        "meta_reviewer",
        "atendimentos_viewer",
      ],
      attendance_assignment_status: [
        "pending_open",
        "opened",
        "superseded",
        "cancelled",
      ],
      imobi_provider: ["cordial", "morar"],
      pipeline_stage: [
        "primeiro_contato",
        "apresentando_solucao",
        "visita",
        "proposta",
        "fechamento",
        "perdido",
        "arquivado",
        "em_espera",
      ],
      property_finalidade: ["venda", "locacao", "temporada"],
      property_publication_status: [
        "draft",
        "pending",
        "syncing",
        "published",
        "partial",
        "error",
        "out_of_sync",
        "unpublished",
        "conflict",
      ],
      property_sync_action: [
        "publish",
        "update",
        "unpublish",
        "delete",
        "reconcile",
        "media_sync",
      ],
      property_sync_job_status: [
        "pending",
        "processing",
        "retry",
        "succeeded",
        "failed",
        "cancelled",
      ],
      rental_brand: ["cordial", "morar", "ambas"],
      rental_contract_status: [
        "ativo",
        "pendente_assinatura",
        "vencido",
        "encerrado",
        "cancelado",
      ],
      rental_emission_type: ["nfse", "recibo", "boleto"],
      rental_guarantee_type: [
        "sem_garantia",
        "fiador",
        "caucao",
        "seguro_fianca",
      ],
      rental_payment_status: [
        "em_dia",
        "vence_hoje",
        "atrasado",
        "pago",
        "pendente",
      ],
      rental_property_status: [
        "disponivel",
        "alugado",
        "manutencao",
        "reservado",
        "inativo",
      ],
      rental_property_type: [
        "casa",
        "apartamento",
        "sala_comercial",
        "terreno",
        "kitnet",
        "outro",
      ],
      satisfaction_survey_status: ["pendente", "respondida", "expirada"],
    },
  },
} as const
