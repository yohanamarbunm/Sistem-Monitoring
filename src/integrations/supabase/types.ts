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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          created_date: string | null
          description: string | null
          id: string
          key: string
          updated_by: string | null
          updated_date: string | null
          value: string | null
        }
        ComputedFields: never
        Insert: {
          created_date?: string | null
          description?: string | null
          id?: string
          key: string
          updated_by?: string | null
          updated_date?: string | null
          value?: string | null
        }
        Update: {
          created_date?: string | null
          description?: string | null
          id?: string
          key?: string
          updated_by?: string | null
          updated_date?: string | null
          value?: string | null
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          aktivitas: string
          created_by_id: string | null
          created_date: string | null
          detail: string | null
          device: string | null
          entity_id: string | null
          entity_type: string | null
          id: string
          ip_address: string | null
          is_sample: boolean
          updated_date: string | null
          user_id: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          aktivitas: string
          created_by_id?: string | null
          created_date?: string | null
          detail?: string | null
          device?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          is_sample?: boolean
          updated_date?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          aktivitas?: string
          created_by_id?: string | null
          created_date?: string | null
          detail?: string | null
          device?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          is_sample?: boolean
          updated_date?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: []
      }
      imported_identities: {
        Row: {
          auth_user_id: string | null
          email: string
          original_user_id: string
          profile_data: NonNullable<Json>
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          email: string
          original_user_id: string
          profile_data?: NonNullable<Json>
          role?: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          auth_user_id?: string | null
          email?: string
          original_user_id?: string
          profile_data?: NonNullable<Json>
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      keyword_templates: {
        Row: {
          created_by: string | null
          created_by_id: string | null
          created_date: string | null
          id: string
          is_sample: boolean
          keywords: Json | null
          nama_template: string
          updated_date: string | null
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_by_id?: string | null
          created_date?: string | null
          id?: string
          is_sample?: boolean
          keywords?: Json | null
          nama_template: string
          updated_date?: string | null
        }
        Update: {
          created_by?: string | null
          created_by_id?: string | null
          created_date?: string | null
          id?: string
          is_sample?: boolean
          keywords?: Json | null
          nama_template?: string
          updated_date?: string | null
        }
        Relationships: []
      }
      keywords: {
        Row: {
          created_by: string | null
          created_by_id: string | null
          created_date: string | null
          id: string
          is_default: boolean | null
          is_sample: boolean
          keyword: string
          status: string | null
          updated_date: string | null
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_by_id?: string | null
          created_date?: string | null
          id?: string
          is_default?: boolean | null
          is_sample?: boolean
          keyword: string
          status?: string | null
          updated_date?: string | null
        }
        Update: {
          created_by?: string | null
          created_by_id?: string | null
          created_date?: string | null
          id?: string
          is_default?: boolean | null
          is_sample?: boolean
          keyword?: string
          status?: string | null
          updated_date?: string | null
        }
        Relationships: []
      }
      media_sources: {
        Row: {
          created_by_id: string | null
          created_date: string | null
          id: string
          identifier: string | null
          is_demo: boolean | null
          is_sample: boolean
          konfigurasi: Json | null
          last_sync_at: string | null
          nama_media: string
          status: string | null
          sync_status: string | null
          tipe_media: string
          updated_date: string | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          created_by_id?: string | null
          created_date?: string | null
          id?: string
          identifier?: string | null
          is_demo?: boolean | null
          is_sample?: boolean
          konfigurasi?: Json | null
          last_sync_at?: string | null
          nama_media: string
          status?: string | null
          sync_status?: string | null
          tipe_media: string
          updated_date?: string | null
          url?: string | null
        }
        Update: {
          created_by_id?: string | null
          created_date?: string | null
          id?: string
          identifier?: string | null
          is_demo?: boolean | null
          is_sample?: boolean
          konfigurasi?: Json | null
          last_sync_at?: string | null
          nama_media?: string
          status?: string | null
          sync_status?: string | null
          tipe_media?: string
          updated_date?: string | null
          url?: string | null
        }
        Relationships: []
      }
      monitoring_reports: {
        Row: {
          created_by_id: string | null
          created_date: string | null
          id: string
          is_sample: boolean
          jenis_monitoring: string
          keywords: Json | null
          media_ids: Json | null
          status: string | null
          tanggal_akhir: string | null
          tanggal_awal: string | null
          total_data: number | null
          updated_date: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_by_id?: string | null
          created_date?: string | null
          id?: string
          is_sample?: boolean
          jenis_monitoring: string
          keywords?: Json | null
          media_ids?: Json | null
          status?: string | null
          tanggal_akhir?: string | null
          tanggal_awal?: string | null
          total_data?: number | null
          updated_date?: string | null
          user_id?: string | null
        }
        Update: {
          created_by_id?: string | null
          created_date?: string | null
          id?: string
          is_sample?: boolean
          jenis_monitoring?: string
          keywords?: Json | null
          media_ids?: Json | null
          status?: string | null
          tanggal_akhir?: string | null
          tanggal_awal?: string | null
          total_data?: number | null
          updated_date?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      news_articles: {
        Row: {
          ai_raw_result: Json | null
          analisis_isi: string | null
          confidence_score: number | null
          created_by_id: string | null
          created_date: string | null
          duplicate_group_id: string | null
          id: string
          is_demo: boolean | null
          is_duplicate: boolean | null
          is_sample: boolean
          isi: string | null
          judul: string
          kata_kunci: Json | null
          media_name: string | null
          media_source_id: string | null
          tanggal: string
          tone: string | null
          tone_final: string | null
          tone_reviewed: boolean | null
          tone_reviewed_at: string | null
          tone_reviewed_by: string | null
          topik: Json | null
          updated_date: string | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          ai_raw_result?: Json | null
          analisis_isi?: string | null
          confidence_score?: number | null
          created_by_id?: string | null
          created_date?: string | null
          duplicate_group_id?: string | null
          id?: string
          is_demo?: boolean | null
          is_duplicate?: boolean | null
          is_sample?: boolean
          isi?: string | null
          judul: string
          kata_kunci?: Json | null
          media_name?: string | null
          media_source_id?: string | null
          tanggal: string
          tone?: string | null
          tone_final?: string | null
          tone_reviewed?: boolean | null
          tone_reviewed_at?: string | null
          tone_reviewed_by?: string | null
          topik?: Json | null
          updated_date?: string | null
          url?: string | null
        }
        Update: {
          ai_raw_result?: Json | null
          analisis_isi?: string | null
          confidence_score?: number | null
          created_by_id?: string | null
          created_date?: string | null
          duplicate_group_id?: string | null
          id?: string
          is_demo?: boolean | null
          is_duplicate?: boolean | null
          is_sample?: boolean
          isi?: string | null
          judul?: string
          kata_kunci?: Json | null
          media_name?: string | null
          media_source_id?: string | null
          tanggal?: string
          tone?: string | null
          tone_final?: string | null
          tone_reviewed?: boolean | null
          tone_reviewed_at?: string | null
          tone_reviewed_by?: string | null
          topik?: Json | null
          updated_date?: string | null
          url?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_date: string | null
          email: string | null
          full_name: string | null
          id: string
          last_login: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_date?: string | null
          email?: string | null
          full_name?: string | null
          id: string
          last_login?: string | null
          status?: string
        }
        Update: {
          created_date?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          last_login?: string | null
          status?: string
        }
        Relationships: []
      }
      report_exports: {
        Row: {
          created_date: string | null
          file_path: string | null
          format: string
          id: string
          report_id: string | null
          status: string | null
          updated_date: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_date?: string | null
          file_path?: string | null
          format: string
          id?: string
          report_id?: string | null
          status?: string | null
          updated_date?: string | null
          user_id?: string | null
        }
        Update: {
          created_date?: string | null
          file_path?: string | null
          format?: string
          id?: string
          report_id?: string | null
          status?: string | null
          updated_date?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      social_contents: {
        Row: {
          caption: string | null
          clicks: number | null
          comments: number | null
          content_type: string | null
          created_by_id: string | null
          created_date: string | null
          engagement: number | null
          engagement_rate: number | null
          engagement_total: number | null
          external_id: string | null
          followers: number | null
          id: string
          impressions: number | null
          interactions: number | null
          is_demo: boolean | null
          is_sample: boolean
          judul: string | null
          likes: number | null
          media_source_id: string | null
          page_views: number | null
          raw_data: Json | null
          reach: number | null
          saves: number | null
          sessions: number | null
          shares: number | null
          tanggal: string | null
          updated_date: string | null
          url: string | null
          users: number | null
          views: number | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          clicks?: number | null
          comments?: number | null
          content_type?: string | null
          created_by_id?: string | null
          created_date?: string | null
          engagement?: number | null
          engagement_rate?: number | null
          engagement_total?: number | null
          external_id?: string | null
          followers?: number | null
          id?: string
          impressions?: number | null
          interactions?: number | null
          is_demo?: boolean | null
          is_sample?: boolean
          judul?: string | null
          likes?: number | null
          media_source_id?: string | null
          page_views?: number | null
          raw_data?: Json | null
          reach?: number | null
          saves?: number | null
          sessions?: number | null
          shares?: number | null
          tanggal?: string | null
          updated_date?: string | null
          url?: string | null
          users?: number | null
          views?: number | null
        }
        Update: {
          caption?: string | null
          clicks?: number | null
          comments?: number | null
          content_type?: string | null
          created_by_id?: string | null
          created_date?: string | null
          engagement?: number | null
          engagement_rate?: number | null
          engagement_total?: number | null
          external_id?: string | null
          followers?: number | null
          id?: string
          impressions?: number | null
          interactions?: number | null
          is_demo?: boolean | null
          is_sample?: boolean
          judul?: string | null
          likes?: number | null
          media_source_id?: string | null
          page_views?: number | null
          raw_data?: Json | null
          reach?: number | null
          saves?: number | null
          sessions?: number | null
          shares?: number | null
          tanggal?: string | null
          updated_date?: string | null
          url?: string | null
          users?: number | null
          views?: number | null
        }
        Relationships: []
      }
      sync_logs: {
        Row: {
          created_by_id: string | null
          created_date: string | null
          detail: Json | null
          error_message: string | null
          finished_at: string | null
          id: string
          is_sample: boolean
          media_name: string | null
          media_source_id: string | null
          message: string | null
          records_created: number | null
          records_failed: number | null
          records_found: number | null
          records_updated: number | null
          started_at: string | null
          status: string | null
          total_failed: number | null
          total_fetched: number | null
          total_saved: number | null
          updated_date: string | null
        }
        ComputedFields: never
        Insert: {
          created_by_id?: string | null
          created_date?: string | null
          detail?: Json | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          is_sample?: boolean
          media_name?: string | null
          media_source_id?: string | null
          message?: string | null
          records_created?: number | null
          records_failed?: number | null
          records_found?: number | null
          records_updated?: number | null
          started_at?: string | null
          status?: string | null
          total_failed?: number | null
          total_fetched?: number | null
          total_saved?: number | null
          updated_date?: string | null
        }
        Update: {
          created_by_id?: string | null
          created_date?: string | null
          detail?: Json | null
          error_message?: string | null
          finished_at?: string | null
          id?: string
          is_sample?: boolean
          media_name?: string | null
          media_source_id?: string | null
          message?: string | null
          records_created?: number | null
          records_failed?: number | null
          records_found?: number | null
          records_updated?: number | null
          started_at?: string | null
          status?: string | null
          total_failed?: number | null
          total_fetched?: number | null
          total_saved?: number | null
          updated_date?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user_kehumasan"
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
      app_role: ["admin", "user_kehumasan"],
    },
  },
} as const
