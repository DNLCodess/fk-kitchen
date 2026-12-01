// Generated from the Supabase project schema (supabase gen types). Do not edit by hand.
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
      admins: {
        Row: {
          active: boolean
          created_at: string
          name: string
          role: Database["public"]["Enums"]["admin_role"]
          user_id: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          name: string
          role?: Database["public"]["Enums"]["admin_role"]
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          name?: string
          role?: Database["public"]["Enums"]["admin_role"]
          user_id?: string
        }
        Relationships: []
      }
      deliveries: {
        Row: {
          actual_cost_kobo: number | null
          booked_fee_kobo: number | null
          booking_lease_until: string | null
          cancellation_fee_kobo: number | null
          created_at: string
          eta: string | null
          external_ref: string
          id: string
          last_polled_at: string | null
          last_status_at: string | null
          order_id: string
          pending_fee_kobo: number | null
          pending_quote_id: string | null
          pickup_at: string | null
          price_difference_kobo: number | null
          provider: string
          provider_ref: string | null
          quoted_fee_kobo: number
          raw: Json | null
          rebooked: boolean
          rider_name: string | null
          rider_phone: string | null
          status: Database["public"]["Enums"]["delivery_status"]
          status_rank: number
          tracking_url: string | null
          updated_at: string
        }
        Insert: {
          actual_cost_kobo?: number | null
          booked_fee_kobo?: number | null
          booking_lease_until?: string | null
          cancellation_fee_kobo?: number | null
          created_at?: string
          eta?: string | null
          external_ref: string
          id?: string
          last_polled_at?: string | null
          last_status_at?: string | null
          order_id: string
          pending_fee_kobo?: number | null
          pending_quote_id?: string | null
          pickup_at?: string | null
          price_difference_kobo?: number | null
          provider: string
          provider_ref?: string | null
          quoted_fee_kobo: number
          raw?: Json | null
          rebooked?: boolean
          rider_name?: string | null
          rider_phone?: string | null
          status?: Database["public"]["Enums"]["delivery_status"]
          status_rank?: number
          tracking_url?: string | null
          updated_at?: string
        }
        Update: {
          actual_cost_kobo?: number | null
          booked_fee_kobo?: number | null
          booking_lease_until?: string | null
          cancellation_fee_kobo?: number | null
          created_at?: string
          eta?: string | null
          external_ref?: string
          id?: string
          last_polled_at?: string | null
          last_status_at?: string | null
          order_id?: string
          pending_fee_kobo?: number | null
          pending_quote_id?: string | null
          pickup_at?: string | null
          price_difference_kobo?: number | null
          provider?: string
          provider_ref?: string | null
          quoted_fee_kobo?: number
          raw?: Json | null
          rebooked?: boolean
          rider_name?: string | null
          rider_phone?: string | null
          status?: Database["public"]["Enums"]["delivery_status"]
          status_rank?: number
          tracking_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deliveries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_pending_quote_id_fkey"
            columns: ["pending_quote_id"]
            isOneToOne: false
            referencedRelation: "delivery_quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_quotes: {
        Row: {
          created_at: string
          dropoff_address: string
          dropoff_lat: number
          dropoff_lng: number
          eta_min: number | null
          expires_at: string
          fee_kobo: number
          id: string
          provider: string
          provider_quote_id: string | null
          raw: Json | null
        }
        Insert: {
          created_at?: string
          dropoff_address: string
          dropoff_lat: number
          dropoff_lng: number
          eta_min?: number | null
          expires_at: string
          fee_kobo: number
          id?: string
          provider: string
          provider_quote_id?: string | null
          raw?: Json | null
        }
        Update: {
          created_at?: string
          dropoff_address?: string
          dropoff_lat?: number
          dropoff_lng?: number
          eta_min?: number | null
          expires_at?: string
          fee_kobo?: number
          id?: string
          provider?: string
          provider_quote_id?: string | null
          raw?: Json | null
        }
        Relationships: []
      }
      jobs: {
        Row: {
          env: string
          attempts: number
          created_at: string
          dedupe_key: string | null
          id: number
          last_error: string | null
          locked_until: string | null
          max_attempts: number
          payload: Json
          run_at: string
          status: Database["public"]["Enums"]["job_status"]
          type: string
          updated_at: string
        }
        Insert: {
          env?: string
          attempts?: number
          created_at?: string
          dedupe_key?: string | null
          id?: never
          last_error?: string | null
          locked_until?: string | null
          max_attempts?: number
          payload?: Json
          run_at?: string
          status?: Database["public"]["Enums"]["job_status"]
          type: string
          updated_at?: string
        }
        Update: {
          env?: string
          attempts?: number
          created_at?: string
          dedupe_key?: string | null
          id?: never
          last_error?: string | null
          locked_until?: string | null
          max_attempts?: number
          payload?: Json
          run_at?: string
          status?: Database["public"]["Enums"]["job_status"]
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      menu_items: {
        Row: {
          badge: string | null
          created_at: string
          description: string | null
          id: string
          image_alt: string | null
          image_path: string | null
          is_available: boolean
          is_featured: boolean
          name: string
          price_kobo: number
          seo_description: string | null
          seo_title: string | null
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          badge?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_alt?: string | null
          image_path?: string | null
          is_available?: boolean
          is_featured?: boolean
          name: string
          price_kobo: number
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          badge?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_alt?: string | null
          image_path?: string | null
          is_available?: boolean
          is_featured?: boolean
          name?: string
          price_kobo?: number
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      order_access_tokens: {
        Row: { created_at: string; expires_at: string; order_id: string; token_hash: string }
        Insert: { created_at?: string; expires_at?: string; order_id: string; token_hash: string }
        Update: { created_at?: string; expires_at?: string; order_id?: string; token_hash?: string }
        Relationships: [
          {
            foreignKeyName: "order_access_tokens_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          actor: string
          created_at: string
          data: Json
          from_status: Database["public"]["Enums"]["order_status"] | null
          id: number
          order_id: string
          reason: string | null
          to_status: Database["public"]["Enums"]["order_status"]
        }
        Insert: {
          actor: string
          created_at?: string
          data?: Json
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          order_id: string
          reason?: string | null
          to_status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          actor?: string
          created_at?: string
          data?: Json
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          order_id?: string
          reason?: string | null
          to_status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          line_total_kobo: number
          menu_item_id: string | null
          name_snapshot: string
          order_id: string
          quantity: number
          unit_price_kobo: number
        }
        Insert: {
          id?: string
          line_total_kobo: number
          menu_item_id?: string | null
          name_snapshot: string
          order_id: string
          quantity: number
          unit_price_kobo: number
        }
        Update: {
          id?: string
          line_total_kobo?: number
          menu_item_id?: string | null
          name_snapshot?: string
          order_id?: string
          quantity?: number
          unit_price_kobo?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          env: string
          attention: Database["public"]["Enums"]["attention_reason"] | null
          attention_note: string | null
          created_at: string
          customer_email: string | null
          customer_name: string
          customer_phone: string
          delivery_address: string | null
          delivery_fee_kobo: number
          delivery_lat: number | null
          delivery_lng: number | null
          delivery_notes: string | null
          expires_at: string
          fulfillment: Database["public"]["Enums"]["fulfillment_type"]
          id: string
          idempotency_key: string
          paid_at: string | null
          processing_fee_kobo: number
          public_ref: string
          quote_id: string | null
          status: Database["public"]["Enums"]["order_status"]
          subtotal_kobo: number
          total_kobo: number
          tracking_token_hash: string
          updated_at: string
          version: number
        }
        Insert: {
          env?: string
          attention?: Database["public"]["Enums"]["attention_reason"] | null
          attention_note?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name: string
          customer_phone: string
          delivery_address?: string | null
          delivery_fee_kobo?: number
          delivery_lat?: number | null
          delivery_lng?: number | null
          delivery_notes?: string | null
          expires_at: string
          fulfillment: Database["public"]["Enums"]["fulfillment_type"]
          id?: string
          idempotency_key: string
          paid_at?: string | null
          processing_fee_kobo?: number
          public_ref: string
          quote_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal_kobo: number
          total_kobo: number
          tracking_token_hash: string
          updated_at?: string
          version?: number
        }
        Update: {
          env?: string
          attention?: Database["public"]["Enums"]["attention_reason"] | null
          attention_note?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string
          customer_phone?: string
          delivery_address?: string | null
          delivery_fee_kobo?: number
          delivery_lat?: number | null
          delivery_lng?: number | null
          delivery_notes?: string | null
          expires_at?: string
          fulfillment?: Database["public"]["Enums"]["fulfillment_type"]
          id?: string
          idempotency_key?: string
          paid_at?: string | null
          processing_fee_kobo?: number
          public_ref?: string
          quote_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal_kobo?: number
          total_kobo?: number
          tracking_token_hash?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "orders_quote_fk"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "delivery_quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          init_started_at: string | null
          access_code: string | null
          amount_kobo: number
          authorization_url: string | null
          last_verified_at: string | null
          verify_count: number
          channel: string | null
          created_at: string
          fee_kobo: number | null
          id: string
          kind: Database["public"]["Enums"]["payment_kind"]
          order_id: string
          paid_at: string | null
          raw: Json | null
          reference: string
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
          verified_via: string | null
        }
        Insert: {
          init_started_at?: string | null
          access_code?: string | null
          amount_kobo: number
          authorization_url?: string | null
          last_verified_at?: string | null
          verify_count?: number
          channel?: string | null
          created_at?: string
          fee_kobo?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["payment_kind"]
          order_id: string
          paid_at?: string | null
          raw?: Json | null
          reference: string
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          verified_via?: string | null
        }
        Update: {
          init_started_at?: string | null
          access_code?: string | null
          amount_kobo?: number
          authorization_url?: string | null
          last_verified_at?: string | null
          verify_count?: number
          channel?: string | null
          created_at?: string
          fee_kobo?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["payment_kind"]
          order_id?: string
          paid_at?: string | null
          raw?: Json | null
          reference?: string
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          verified_via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          count: number
          key: string
          window_start: string
        }
        Insert: {
          count?: number
          key: string
          window_start: string
        }
        Update: {
          count?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      refunds: {
        Row: {
          amount_kobo: number
          created_at: string
          fault: Database["public"]["Enums"]["refund_fault"]
          id: string
          payment_id: string
          provider_ref: string | null
          reason: string
          requested_by: string | null
          status: Database["public"]["Enums"]["refund_status"]
          updated_at: string
        }
        Insert: {
          amount_kobo: number
          created_at?: string
          fault: Database["public"]["Enums"]["refund_fault"]
          id?: string
          payment_id: string
          provider_ref?: string | null
          reason: string
          requested_by?: string | null
          status?: Database["public"]["Enums"]["refund_status"]
          updated_at?: string
        }
        Update: {
          amount_kobo?: number
          created_at?: string
          fault?: Database["public"]["Enums"]["refund_fault"]
          id?: string
          payment_id?: string
          provider_ref?: string | null
          reason?: string
          requested_by?: string | null
          status?: Database["public"]["Enums"]["refund_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "refunds_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      store_settings: {
        Row: {
          closed_message: string | null
          accepting_orders: boolean
          close_time: string
          delivery_enabled: boolean
          delivery_mode: string
          delivery_radius_km: number
          delivery_reconfirm_threshold_kobo: number
          id: boolean
          kitchen_address: string
          kitchen_lat: number | null
          kitchen_lng: number | null
          kitchen_phone: string
          manual_delivery_bands: Json
          max_items_per_order: number
          max_qty_per_item: number
          open_time: string
          pickup_enabled: boolean
          prep_buffer_min: number
          timezone: string
          updated_at: string
        }
        Insert: {
          closed_message?: string | null
          accepting_orders?: boolean
          close_time?: string
          delivery_enabled?: boolean
          delivery_mode?: string
          delivery_radius_km?: number
          delivery_reconfirm_threshold_kobo?: number
          id?: boolean
          kitchen_address: string
          kitchen_lat?: number | null
          kitchen_lng?: number | null
          kitchen_phone: string
          manual_delivery_bands?: Json
          max_items_per_order?: number
          max_qty_per_item?: number
          open_time?: string
          pickup_enabled?: boolean
          prep_buffer_min?: number
          timezone?: string
          updated_at?: string
        }
        Update: {
          closed_message?: string | null
          accepting_orders?: boolean
          close_time?: string
          delivery_enabled?: boolean
          delivery_mode?: string
          delivery_radius_km?: number
          delivery_reconfirm_threshold_kobo?: number
          id?: boolean
          kitchen_address?: string
          kitchen_lat?: number | null
          kitchen_lng?: number | null
          kitchen_phone?: string
          manual_delivery_bands?: Json
          max_items_per_order?: number
          max_qty_per_item?: number
          open_time?: string
          pickup_enabled?: boolean
          prep_buffer_min?: number
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      webhook_events: {
        Row: {
          error: string | null
          event_key: string
          id: number
          payload: Json
          processed_at: string | null
          received_at: string
          signature_ok: boolean
          source: string
        }
        Insert: {
          error?: string | null
          event_key: string
          id?: never
          payload: Json
          processed_at?: string | null
          received_at?: string
          signature_ok: boolean
          source: string
        }
        Update: {
          error?: string | null
          event_key?: string
          id?: never
          payload?: Json
          processed_at?: string | null
          received_at?: string
          signature_ok?: boolean
          source?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_owner: { Args: never; Returns: boolean }
      claim_jobs_env: {
        Args: { p_env: string; p_limit: number; p_lock_sec: number; p_types: string[] | null }
        Returns: Database["public"]["Tables"]["jobs"]["Row"][]
      }
      claim_payment_start: { Args: { p_payment_id: string; p_stale_sec: number }; Returns: boolean }
      claim_jobs: {
        Args: { p_limit: number; p_lock_sec: number; p_types?: string[] }
        Returns: Database["public"]["Tables"]["jobs"]["Row"][]
      }
      complete_job: { Args: { p_id: number }; Returns: undefined }
      fail_job: { Args: { p_error: string; p_id: number; p_retry_at: string | null }; Returns: undefined }
      schedule_job_runner: { Args: { p_secret: string; p_url: string }; Returns: undefined }
      create_order: {
        Args: { p_items: Json; p_order: Json; p_payment: Json }
        Returns: { authorization_url: string | null; created: boolean; order_id: string; public_ref: string }[]
      }
      hit_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_sec: number }
        Returns: { allowed: boolean; retry_after_sec: number }[]
      }
      transition_order: {
        Args: {
          p_actor: string
          p_data?: Json
          p_expected_version: number
          p_from: Database["public"]["Enums"]["order_status"]
          p_order_id: string
          p_reason?: string
          p_to: Database["public"]["Enums"]["order_status"]
        }
        Returns: number
      }
    }
    Enums: {
      admin_role: "owner" | "tester"
      attention_reason:
        | "late_payment"
        | "amount_mismatch"
        | "possible_duplicate"
        | "delivery_booking_failed"
        | "delivery_price_changed"
        | "delivery_failed"
        | "rider_cancelled"
        | "dispute"
        | "refund_failed"
        | "delivery_stale"
      delivery_status:
        | "requested"
        | "booked"
        | "rider_assigned"
        | "picked_up"
        | "delivered"
        | "failed"
        | "cancelled"
      fulfillment_type: "delivery" | "pickup"
      job_status: "queued" | "running" | "done" | "dead"
      order_status:
        | "pending_payment"
        | "paid"
        | "preparing"
        | "ready"
        | "out_for_delivery"
        | "delivered"
        | "picked_up"
        | "cancelled"
        | "expired"
      payment_kind: "order" | "top_up"
      payment_status:
        | "initialized"
        | "pending"
        | "success"
        | "failed"
        | "abandoned"
      refund_fault: "customer" | "kitchen" | "provider"
      refund_status: "pending" | "processed" | "failed"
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
      admin_role: ["owner", "tester"],
      attention_reason: [
        "late_payment",
        "amount_mismatch",
        "possible_duplicate",
        "delivery_booking_failed",
        "delivery_price_changed",
        "delivery_failed",
        "rider_cancelled",
        "dispute",
        "refund_failed",
        "delivery_stale",
      ],
      delivery_status: [
        "requested",
        "booked",
        "rider_assigned",
        "picked_up",
        "delivered",
        "failed",
        "cancelled",
      ],
      fulfillment_type: ["delivery", "pickup"],
      job_status: ["queued", "running", "done", "dead"],
      order_status: [
        "pending_payment",
        "paid",
        "preparing",
        "ready",
        "out_for_delivery",
        "delivered",
        "picked_up",
        "cancelled",
        "expired",
      ],
      payment_kind: ["order", "top_up"],
      payment_status: [
        "initialized",
        "pending",
        "success",
        "failed",
        "abandoned",
      ],
      refund_fault: ["customer", "kitchen", "provider"],
      refund_status: ["pending", "processed", "failed"],
    },
  },
} as const
