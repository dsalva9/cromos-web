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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      affiliate_events: {
        Row: {
          affiliate_id: string
          created_at: string
          event_type: string
          id: number
          platform: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          affiliate_id: string
          created_at?: string
          event_type: string
          id?: never
          platform: string
          user_id?: string | null
        }
        Update: {
          affiliate_id?: string
          created_at?: string
          event_type?: string
          id?: never
          platform?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_events_affiliate_id_fkey"
            columns: ["affiliate_id"]
            isOneToOne: false
            referencedRelation: "affiliate_links"
            referencedColumns: ["id"]
          },
        ]
      }
      affiliate_links: {
        Row: {
          created_at: string
          cta_text: string | null
          destination_url: string
          id: string
          image_config: NonNullable<Json>
          image_url: string
          is_active: boolean
          placement: string
          rating: number | null
          subtitle: string
          title: string
          updated_at: string
          world: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cta_text?: string | null
          destination_url: string
          id?: string
          image_config?: NonNullable<Json>
          image_url: string
          is_active?: boolean
          placement: string
          rating?: number | null
          subtitle: string
          title: string
          updated_at?: string
          world?: string
        }
        Update: {
          created_at?: string
          cta_text?: string | null
          destination_url?: string
          id?: string
          image_config?: NonNullable<Json>
          image_url?: string
          is_active?: boolean
          placement?: string
          rating?: number | null
          subtitle?: string
          title?: string
          updated_at?: string
          world?: string
        }
        Relationships: []
      }
      analytics_events: {
        Row: {
          created_at: string
          event_name: string
          id: string
          metadata: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_name: string
          id?: string
          metadata?: Json | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_name?: string
          id?: string
          metadata?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          admin_id: string | null
          admin_nickname: string | null
          after_json: Json | null
          before_json: Json | null
          created_at: string | null
          entity: string
          entity_id: number | null
          entity_type: string | null
          id: number
          moderated_entity_id: number | null
          moderated_entity_type: string | null
          moderation_action_type: string | null
          moderation_reason: string | null
          new_values: Json | null
          occurred_at: string
          old_values: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id?: string | null
          admin_nickname?: string | null
          after_json?: Json | null
          before_json?: Json | null
          created_at?: string | null
          entity: string
          entity_id?: number | null
          entity_type?: string | null
          id?: number
          moderated_entity_id?: number | null
          moderated_entity_type?: string | null
          moderation_action_type?: string | null
          moderation_reason?: string | null
          new_values?: Json | null
          occurred_at?: string
          old_values?: Json | null
          user_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          admin_nickname?: string | null
          after_json?: Json | null
          before_json?: Json | null
          created_at?: string | null
          entity?: string
          entity_id?: number | null
          entity_type?: string | null
          id?: number
          moderated_entity_id?: number | null
          moderated_entity_type?: string | null
          moderation_action_type?: string | null
          moderation_reason?: string | null
          new_values?: Json | null
          occurred_at?: string
          old_values?: Json | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "audit_log_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "audit_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      badge_definitions: {
        Row: {
          category: string
          created_at: string
          description_es: string
          display_name_es: string
          icon_name: string
          id: string
          sort_order: number
          threshold: number
          tier: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description_es: string
          display_name_es: string
          icon_name: string
          id: string
          sort_order: number
          threshold: number
          tier: string
        }
        Update: {
          category?: string
          created_at?: string
          description_es?: string
          display_name_es?: string
          icon_name?: string
          id?: string
          sort_order?: number
          threshold?: number
          tier?: string
        }
        Relationships: []
      }
      broadcast_log: {
        Row: {
          body: string
          created_at: string | null
          error_details: string | null
          id: string
          recipient_count: number | null
          resend_broadcast_id: string
          sent_by: string | null
          status: string | null
          subject: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string | null
          error_details?: string | null
          id?: string
          recipient_count?: number | null
          resend_broadcast_id: string
          sent_by?: string | null
          status?: string | null
          subject: string
        }
        Update: {
          body?: string
          created_at?: string | null
          error_details?: string | null
          id?: string
          recipient_count?: number | null
          resend_broadcast_id?: string
          sent_by?: string | null
          status?: string | null
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "broadcast_log_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "broadcast_log_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "broadcast_log_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_templates: {
        Row: {
          author_id: string
          category: string
          copies_count: number | null
          country_code: string
          created_at: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_type: string | null
          description: string | null
          featured_at: string | null
          featured_priority: number | null
          id: number
          image_url: string | null
          is_featured: boolean
          is_public: boolean | null
          item_schema: Json | null
          rating_avg: number | null
          rating_count: number | null
          slug: string | null
          status: string | null
          suspended_at: string | null
          suspension_reason: string | null
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          category?: string
          copies_count?: number | null
          country_code?: string
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_type?: string | null
          description?: string | null
          featured_at?: string | null
          featured_priority?: number | null
          id?: number
          image_url?: string | null
          is_featured?: boolean
          is_public?: boolean | null
          item_schema?: Json | null
          rating_avg?: number | null
          rating_count?: number | null
          slug?: string | null
          status?: string | null
          suspended_at?: string | null
          suspension_reason?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          author_id?: string
          category?: string
          copies_count?: number | null
          country_code?: string
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_type?: string | null
          description?: string | null
          featured_at?: string | null
          featured_priority?: number | null
          id?: number
          image_url?: string | null
          is_featured?: boolean
          is_public?: boolean | null
          item_schema?: Json | null
          rating_avg?: number | null
          rating_count?: number | null
          slug?: string | null
          status?: string | null
          suspended_at?: string | null
          suspension_reason?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "collection_templates_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "collection_templates_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_templates_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_templates_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "collection_templates_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_templates_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_stats_snapshot: {
        Row: {
          active_listings: number
          archived_listings: number
          created_at: string
          dau: number
          mau: number
          new_listings: number
          new_messages: number
          new_users: number
          retention_30d: number | null
          retention_90d: number | null
          snapshot_date: string
          total_exchanges: number
          total_listings_ever: number
          total_matches: number
          total_messages: number
          total_users: number
          wau: number
        }
        ComputedFields: never
        Insert: {
          active_listings?: number
          archived_listings?: number
          created_at?: string
          dau?: number
          mau?: number
          new_listings?: number
          new_messages?: number
          new_users?: number
          retention_30d?: number | null
          retention_90d?: number | null
          snapshot_date: string
          total_exchanges?: number
          total_listings_ever?: number
          total_matches?: number
          total_messages?: number
          total_users?: number
          wau?: number
        }
        Update: {
          active_listings?: number
          archived_listings?: number
          created_at?: string
          dau?: number
          mau?: number
          new_listings?: number
          new_messages?: number
          new_users?: number
          retention_30d?: number | null
          retention_90d?: number | null
          snapshot_date?: string
          total_exchanges?: number
          total_listings_ever?: number
          total_matches?: number
          total_messages?: number
          total_users?: number
          wau?: number
        }
        Relationships: []
      }
      delayed_notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          deliver_after: string
          id: number
          kind: string
          payload: Json | null
          processed_at: string | null
          rating_id: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          deliver_after: string
          id?: number
          kind: string
          payload?: Json | null
          processed_at?: string | null
          rating_id?: number | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          deliver_after?: string
          id?: number
          kind?: string
          payload?: Json | null
          processed_at?: string | null
          rating_id?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "delayed_notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "delayed_notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delayed_notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delayed_notifications_rating_id_fkey"
            columns: ["rating_id"]
            isOneToOne: false
            referencedRelation: "user_ratings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delayed_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "delayed_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delayed_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      deleted_marketplace_conversations: {
        Row: {
          counterparty_id: string
          deleted_at: string
          id: number
          listing_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          counterparty_id: string
          deleted_at?: string
          id?: number
          listing_id: number
          user_id: string
        }
        Update: {
          counterparty_id?: string
          deleted_at?: string
          id?: number
          listing_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deleted_marketplace_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "deleted_marketplace_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deleted_marketplace_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      device_fingerprints: {
        Row: {
          fingerprint_hash: string
          first_seen_at: string
          id: number
          last_seen_at: string
          platform: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          fingerprint_hash: string
          first_seen_at?: string
          id?: never
          last_seen_at?: string
          platform?: string
          profile_id: string
        }
        Update: {
          fingerprint_hash?: string
          first_seen_at?: string
          id?: never
          last_seen_at?: string
          platform?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_fingerprints_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "device_fingerprints_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_fingerprints_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_bounces: {
        Row: {
          bounce_count: number
          created_at: string
          email: string
          id: number
          last_bounced_at: string
          suppressed: boolean
        }
        ComputedFields: never
        Insert: {
          bounce_count?: number
          created_at?: string
          email: string
          id?: never
          last_bounced_at?: string
          suppressed?: boolean
        }
        Update: {
          bounce_count?: number
          created_at?: string
          email?: string
          id?: never
          last_bounced_at?: string
          suppressed?: boolean
        }
        Relationships: []
      }
      email_forwarding_addresses: {
        Row: {
          added_at: string
          added_by: string | null
          email: string
          id: number
          is_active: boolean
          last_used_at: string | null
          summary_email_frequency: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          email: string
          id?: number
          is_active?: boolean
          last_used_at?: string | null
          summary_email_frequency?: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          email?: string
          id?: number
          is_active?: boolean
          last_used_at?: string | null
          summary_email_frequency?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_forwarding_addresses_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "email_forwarding_addresses_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_forwarding_addresses_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          id: number
          notification_kind: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          notification_kind: string
          sent_at?: string
          user_id: string
        }
        Update: {
          id?: never
          notification_kind?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      favourites: {
        Row: {
          created_at: string | null
          id: number
          target_id: string
          target_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          target_id: string
          target_type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: number
          target_id?: string
          target_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favourites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "favourites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favourites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_flags: {
        Row: {
          created_at: string | null
          description: string | null
          enabled: boolean
          id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          enabled?: boolean
          id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          enabled?: boolean
          id?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      hidden_conversations: {
        Row: {
          counterparty_id: string | null
          hidden_at: string
          id: number
          listing_id: number | null
          match_conversation_id: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          counterparty_id?: string | null
          hidden_at?: string
          id?: number
          listing_id?: number | null
          match_conversation_id?: number | null
          user_id: string
        }
        Update: {
          counterparty_id?: string | null
          hidden_at?: string
          id?: number
          listing_id?: number | null
          match_conversation_id?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hidden_conversations_counterparty_id_fkey"
            columns: ["counterparty_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "hidden_conversations_counterparty_id_fkey"
            columns: ["counterparty_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_conversations_counterparty_id_fkey"
            columns: ["counterparty_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_conversations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_conversations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "trade_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_conversations_match_conversation_id_fkey"
            columns: ["match_conversation_id"]
            isOneToOne: false
            referencedRelation: "match_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "hidden_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      highlight_credit_balances: {
        Row: {
          balance: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      highlight_credit_transactions: {
        Row: {
          amount: number
          balance_after: number
          created_at: string
          credit_source: string
          description: string | null
          id: number
          listing_id: number | null
          ls_order_id: string | null
          ssv_transaction_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          created_at?: string
          credit_source: string
          description?: string | null
          id?: never
          listing_id?: number | null
          ls_order_id?: string | null
          ssv_transaction_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          created_at?: string
          credit_source?: string
          description?: string | null
          id?: never
          listing_id?: number | null
          ls_order_id?: string | null
          ssv_transaction_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "highlight_credit_transactions_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "highlight_credit_transactions_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "trade_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      ignored_listings: {
        Row: {
          created_at: string
          id: number
          listing_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          listing_id: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: number
          listing_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ignored_listings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ignored_listings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "trade_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ignored_listings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "ignored_listings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ignored_listings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ignored_users: {
        Row: {
          created_at: string
          id: number
          ignored_user_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          ignored_user_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: number
          ignored_user_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ignored_users_ignored_user_id_fkey"
            columns: ["ignored_user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "ignored_users_ignored_user_id_fkey"
            columns: ["ignored_user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ignored_users_ignored_user_id_fkey"
            columns: ["ignored_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ignored_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "ignored_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ignored_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inbound_email_log: {
        Row: {
          error_details: Json | null
          forwarded_to: string[] | null
          forwarding_status: string
          from_address: string
          id: number
          received_at: string
          resend_email_id: string | null
          subject: string | null
          to_addresses: string[]
        }
        ComputedFields: never
        Insert: {
          error_details?: Json | null
          forwarded_to?: string[] | null
          forwarding_status: string
          from_address: string
          id?: number
          received_at?: string
          resend_email_id?: string | null
          subject?: string | null
          to_addresses: string[]
        }
        Update: {
          error_details?: Json | null
          forwarded_to?: string[] | null
          forwarding_status?: string
          from_address?: string
          id?: number
          received_at?: string
          resend_email_id?: string | null
          subject?: string | null
          to_addresses?: string[]
        }
        Relationships: []
      }
      interstitial_settings: {
        Row: {
          active_mode: string
          id: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active_mode?: string
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active_mode?: string
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      listing_ad_unlock_progress: {
        Row: {
          ads_watched: number
          created_at: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ads_watched?: number
          created_at?: string | null
          id?: string
          user_id: string
        }
        Update: {
          ads_watched?: number
          created_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      listing_highlights: {
        Row: {
          created_at: string
          credits_spent: number
          duration: string
          expires_at: string
          id: number
          listing_id: number
          ls_order_id: string | null
          starts_at: string
          user_id: string
          views_at_start: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits_spent: number
          duration: string
          expires_at: string
          id?: never
          listing_id: number
          ls_order_id?: string | null
          starts_at?: string
          user_id: string
          views_at_start?: number
        }
        Update: {
          created_at?: string
          credits_spent?: number
          duration?: string
          expires_at?: string
          id?: never
          listing_id?: number
          ls_order_id?: string | null
          starts_at?: string
          user_id?: string
          views_at_start?: number
        }
        Relationships: [
          {
            foreignKeyName: "listing_highlights_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_highlights_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "trade_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_images: {
        Row: {
          created_at: string
          id: number
          image_url: string
          listing_id: number
          role: string
          sort_order: number
          thumbnail_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          image_url: string
          listing_id: number
          role?: string
          sort_order?: number
          thumbnail_url?: string | null
        }
        Update: {
          created_at?: string
          id?: number
          image_url?: string
          listing_id?: number
          role?: string
          sort_order?: number
          thumbnail_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_images_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_images_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "trade_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_pack_items: {
        Row: {
          created_at: string | null
          id: number
          label: string | null
          listing_id: number
          page_title: string | null
          slot_number: number | null
          slot_variant: string | null
          template_id: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          label?: string | null
          listing_id: number
          page_title?: string | null
          slot_number?: number | null
          slot_variant?: string | null
          template_id?: number | null
        }
        Update: {
          created_at?: string | null
          id?: number
          label?: string | null
          listing_id?: number
          page_title?: string | null
          slot_number?: number | null
          slot_variant?: string | null
          template_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_pack_items_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_pack_items_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "trade_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_pack_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_transactions: {
        Row: {
          buyer_id: string
          cancellation_reason: string | null
          cancelled_at: string | null
          completed_at: string | null
          created_at: string
          id: number
          listing_id: number
          reserved_at: string
          seller_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          id?: number
          listing_id: number
          reserved_at?: string
          seller_id: string
          status: string
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          id?: number
          listing_id?: number
          reserved_at?: string
          seller_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_transactions_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "listing_transactions_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_transactions_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_transactions_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_transactions_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "trade_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_transactions_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "listing_transactions_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_transactions_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_unlock_transactions: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          payment_id: string | null
          unlock_source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string | null
          id?: string
          payment_id?: string | null
          unlock_source: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          payment_id?: string | null
          unlock_source?: string
          user_id?: string
        }
        Relationships: []
      }
      marketplace_alert_matches: {
        Row: {
          alert_id: number
          listing_id: number
          matched_at: string
          notified_at: string | null
        }
        ComputedFields: never
        Insert: {
          alert_id: number
          listing_id: number
          matched_at?: string
          notified_at?: string | null
        }
        Update: {
          alert_id?: number
          listing_id?: number
          matched_at?: string
          notified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_alert_matches_alert_id_fkey"
            columns: ["alert_id"]
            isOneToOne: false
            referencedRelation: "marketplace_alerts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_alert_matches_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_alert_matches_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "trade_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_alerts: {
        Row: {
          channel_email: boolean
          channel_in_app: boolean
          channel_push: boolean
          collection_id: number | null
          created_at: string
          frequency: string
          id: number
          is_active: boolean
          last_digest_at: string | null
          last_triggered_at: string | null
          search_query: string | null
          slot_number: number | null
          slot_variant: string | null
          template_id: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel_email?: boolean
          channel_in_app?: boolean
          channel_push?: boolean
          collection_id?: number | null
          created_at?: string
          frequency?: string
          id?: number
          is_active?: boolean
          last_digest_at?: string | null
          last_triggered_at?: string | null
          search_query?: string | null
          slot_number?: number | null
          slot_variant?: string | null
          template_id?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          channel_email?: boolean
          channel_in_app?: boolean
          channel_push?: boolean
          collection_id?: number | null
          created_at?: string
          frequency?: string
          id?: number
          is_active?: boolean
          last_digest_at?: string | null
          last_triggered_at?: string | null
          search_query?: string | null
          slot_number?: number | null
          slot_variant?: string | null
          template_id?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_alerts_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_alerts_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      match_boosts: {
        Row: {
          created_at: string
          credits_spent: number
          expires_at: string
          id: number
          starts_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits_spent: number
          expires_at: string
          id?: never
          starts_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          credits_spent?: number
          expires_at?: string
          id?: never
          starts_at?: string
          user_id?: string
        }
        Relationships: []
      }
      match_conversations: {
        Row: {
          created_at: string
          id: number
          last_message: string | null
          last_message_at: string | null
          last_message_sender_id: string | null
          template_id: number | null
          user_a_deleted_at: string | null
          user_a_id: string
          user_b_deleted_at: string | null
          user_b_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          last_message?: string | null
          last_message_at?: string | null
          last_message_sender_id?: string | null
          template_id?: number | null
          user_a_deleted_at?: string | null
          user_a_id: string
          user_b_deleted_at?: string | null
          user_b_id: string
        }
        Update: {
          created_at?: string
          id?: number
          last_message?: string | null
          last_message_at?: string | null
          last_message_sender_id?: string | null
          template_id?: number | null
          user_a_deleted_at?: string | null
          user_a_id?: string
          user_b_deleted_at?: string | null
          user_b_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_conversations_last_message_sender_id_fkey"
            columns: ["last_message_sender_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "match_conversations_last_message_sender_id_fkey"
            columns: ["last_message_sender_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_conversations_last_message_sender_id_fkey"
            columns: ["last_message_sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_conversations_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_conversations_user_a_id_fkey"
            columns: ["user_a_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "match_conversations_user_a_id_fkey"
            columns: ["user_a_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_conversations_user_a_id_fkey"
            columns: ["user_a_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_conversations_user_b_id_fkey"
            columns: ["user_b_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "match_conversations_user_b_id_fkey"
            columns: ["user_b_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_conversations_user_b_id_fkey"
            columns: ["user_b_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_cohort_retention: {
        Row: {
          cohort_month: string
          cohort_size: number
          computed_at: string
          months_after: number
          retained_count: number
          retention_pct: number | null
        }
        ComputedFields: never
        Insert: {
          cohort_month: string
          cohort_size: number
          computed_at?: string
          months_after: number
          retained_count: number
          retention_pct?: number | null
        }
        Update: {
          cohort_month?: string
          cohort_size?: number
          computed_at?: string
          months_after?: number
          retained_count?: number
          retention_pct?: number | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          id: number
          kind: string
          listing_id: number | null
          match_conversation_id: number | null
          payload: NonNullable<Json>
          rating_id: number | null
          read_at: string | null
          template_id: number | null
          trade_id: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: number
          kind: string
          listing_id?: number | null
          match_conversation_id?: number | null
          payload?: NonNullable<Json>
          rating_id?: number | null
          read_at?: string | null
          template_id?: number | null
          trade_id?: number | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: number
          kind?: string
          listing_id?: number | null
          match_conversation_id?: number | null
          payload?: NonNullable<Json>
          rating_id?: number | null
          read_at?: string | null
          template_id?: number | null
          trade_id?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "trade_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_match_conversation_id_fkey"
            columns: ["match_conversation_id"]
            isOneToOne: false
            referencedRelation: "match_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trade_proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          event_type: string
          id: number
          ls_event_id: string | null
          payload: NonNullable<Json>
          processed_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          event_type: string
          id?: never
          ls_event_id?: string | null
          payload: NonNullable<Json>
          processed_at?: string
          user_id?: string | null
        }
        Update: {
          event_type?: string
          id?: never
          ls_event_id?: string | null
          payload?: NonNullable<Json>
          processed_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      pending_emails: {
        Row: {
          attempts: number | null
          created_at: string | null
          failed_at: string | null
          failure_reason: string | null
          id: number
          recipient_email: string
          scheduled_for: string | null
          sent_at: string | null
          template_data: NonNullable<Json>
          template_name: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          created_at?: string | null
          failed_at?: string | null
          failure_reason?: string | null
          id?: number
          recipient_email: string
          scheduled_for?: string | null
          sent_at?: string | null
          template_data?: NonNullable<Json>
          template_name: string
        }
        Update: {
          attempts?: number | null
          created_at?: string | null
          failed_at?: string | null
          failure_reason?: string | null
          id?: number
          recipient_email?: string
          scheduled_for?: string | null
          sent_at?: string | null
          template_data?: NonNullable<Json>
          template_name?: string
        }
        Relationships: []
      }
      postal_codes: {
        Row: {
          country: string
          lat: number
          lon: number
          municipio: string | null
          postcode: string
          provincia: string | null
        }
        ComputedFields: never
        Insert: {
          country: string
          lat: number
          lon: number
          municipio?: string | null
          postcode: string
          provincia?: string | null
        }
        Update: {
          country?: string
          lat?: number
          lon?: number
          municipio?: string | null
          postcode?: string
          provincia?: string | null
        }
        Relationships: []
      }
      pro_config: {
        Row: {
          key: string
          updated_at: string | null
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string | null
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string | null
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      pro_subscriptions: {
        Row: {
          created_at: string | null
          device_id: string | null
          expires_at: string
          google_purchase_token: string | null
          grant_reason: string | null
          granted_by: string | null
          id: string
          ls_subscription_id: string | null
          payment_id: string | null
          payment_provider: string | null
          plan: string
          started_at: string
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          device_id?: string | null
          expires_at: string
          google_purchase_token?: string | null
          grant_reason?: string | null
          granted_by?: string | null
          id?: string
          ls_subscription_id?: string | null
          payment_id?: string | null
          payment_provider?: string | null
          plan: string
          started_at?: string
          status: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          device_id?: string | null
          expires_at?: string
          google_purchase_token?: string | null
          grant_reason?: string | null
          granted_by?: string | null
          id?: string
          ls_subscription_id?: string | null
          payment_id?: string | null
          payment_provider?: string | null
          plan?: string
          started_at?: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      pro_trial_claims: {
        Row: {
          claimed_at: string | null
          device_id: string
          id: string
          ip_hash: string | null
          platform: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          device_id: string
          id?: string
          ip_hash?: string | null
          platform?: string | null
          user_id: string
        }
        Update: {
          claimed_at?: string | null
          device_id?: string
          id?: string
          ip_hash?: string | null
          platform?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          completed_trades: number
          country_code: string
          created_at: string | null
          deleted_at: string | null
          deletion_reason: string | null
          flagged_at: string | null
          flagged_reason: string | null
          flagged_source_profile_id: string | null
          id: string
          is_admin: boolean | null
          is_flagged: boolean
          is_patron: boolean
          is_pro: boolean | null
          is_suspended: boolean | null
          last_activity_at: string | null
          last_login_date: string | null
          level: number | null
          locale: string
          login_streak_days: number | null
          longest_login_streak: number | null
          marketing_consent: boolean
          marketing_consent_at: string | null
          marketing_consent_source: string | null
          match_boost_expires_at: string | null
          nickname: string | null
          notification_preferences: Json | null
          onesignal_player_id: string[] | null
          patron_since: string | null
          postcode: string | null
          preferred_world: string | null
          pro_expires_at: string | null
          rating_avg: number | null
          rating_cooldown_until: string | null
          rating_count: number | null
          referral_code: string | null
          referred_by: string | null
          suspended_at: string | null
          suspended_by: string | null
          suspension_reason: string | null
          trade_reputation_tier: string
          updated_at: string | null
          welcome_bonus_claimed_at: string | null
          xp_current: number | null
          xp_total: number | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          completed_trades?: number
          country_code?: string
          created_at?: string | null
          deleted_at?: string | null
          deletion_reason?: string | null
          flagged_at?: string | null
          flagged_reason?: string | null
          flagged_source_profile_id?: string | null
          id: string
          is_admin?: boolean | null
          is_flagged?: boolean
          is_patron?: boolean
          is_pro?: boolean | null
          is_suspended?: boolean | null
          last_activity_at?: string | null
          last_login_date?: string | null
          level?: number | null
          locale?: string
          login_streak_days?: number | null
          longest_login_streak?: number | null
          marketing_consent?: boolean
          marketing_consent_at?: string | null
          marketing_consent_source?: string | null
          match_boost_expires_at?: string | null
          nickname?: string | null
          notification_preferences?: Json | null
          onesignal_player_id?: string[] | null
          patron_since?: string | null
          postcode?: string | null
          preferred_world?: string | null
          pro_expires_at?: string | null
          rating_avg?: number | null
          rating_cooldown_until?: string | null
          rating_count?: number | null
          referral_code?: string | null
          referred_by?: string | null
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_reason?: string | null
          trade_reputation_tier?: string
          updated_at?: string | null
          welcome_bonus_claimed_at?: string | null
          xp_current?: number | null
          xp_total?: number | null
        }
        Update: {
          avatar_url?: string | null
          completed_trades?: number
          country_code?: string
          created_at?: string | null
          deleted_at?: string | null
          deletion_reason?: string | null
          flagged_at?: string | null
          flagged_reason?: string | null
          flagged_source_profile_id?: string | null
          id?: string
          is_admin?: boolean | null
          is_flagged?: boolean
          is_patron?: boolean
          is_pro?: boolean | null
          is_suspended?: boolean | null
          last_activity_at?: string | null
          last_login_date?: string | null
          level?: number | null
          locale?: string
          login_streak_days?: number | null
          longest_login_streak?: number | null
          marketing_consent?: boolean
          marketing_consent_at?: string | null
          marketing_consent_source?: string | null
          match_boost_expires_at?: string | null
          nickname?: string | null
          notification_preferences?: Json | null
          onesignal_player_id?: string[] | null
          patron_since?: string | null
          postcode?: string | null
          preferred_world?: string | null
          pro_expires_at?: string | null
          rating_avg?: number | null
          rating_cooldown_until?: string | null
          rating_count?: number | null
          referral_code?: string | null
          referred_by?: string | null
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_reason?: string | null
          trade_reputation_tier?: string
          updated_at?: string | null
          welcome_bonus_claimed_at?: string | null
          xp_current?: number | null
          xp_total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_flagged_source_profile_id_fkey"
            columns: ["flagged_source_profile_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "profiles_flagged_source_profile_id_fkey"
            columns: ["flagged_source_profile_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_flagged_source_profile_id_fkey"
            columns: ["flagged_source_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_suspended_by_fkey"
            columns: ["suspended_by"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "profiles_suspended_by_fkey"
            columns: ["suspended_by"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_suspended_by_fkey"
            columns: ["suspended_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          created_at: string
          device_id: string | null
          id: number
          referral_code: string
          referred_id: string
          referrer_id: string
          rejection_reason: string | null
          rewarded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id?: string | null
          id?: never
          referral_code: string
          referred_id: string
          referrer_id: string
          rejection_reason?: string | null
          rewarded_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          device_id?: string | null
          id?: never
          referral_code?: string
          referred_id?: string
          referrer_id?: string
          rejection_reason?: string | null
          rewarded_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referred_id_fkey"
            columns: ["referred_id"]
            isOneToOne: true
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "referrals_referred_id_fkey"
            columns: ["referred_id"]
            isOneToOne: true
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referred_id_fkey"
            columns: ["referred_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          admin_id: string | null
          admin_notes: string | null
          created_at: string | null
          description: string | null
          id: number
          reason: string
          reporter_id: string
          resolved_at: string | null
          status: string | null
          target_id: string
          target_type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          admin_id?: string | null
          admin_notes?: string | null
          created_at?: string | null
          description?: string | null
          id?: number
          reason: string
          reporter_id: string
          resolved_at?: string | null
          status?: string | null
          target_id: string
          target_type: string
          updated_at?: string | null
        }
        Update: {
          admin_id?: string | null
          admin_notes?: string | null
          created_at?: string | null
          description?: string | null
          id?: number
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
          status?: string | null
          target_id?: string
          target_type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "reports_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      retention_schedule: {
        Row: {
          action: string
          created_at: string | null
          entity_id: string
          entity_type: string
          id: number
          initiated_by: string | null
          initiated_by_type: string | null
          legal_hold_until: string | null
          processed_at: string | null
          reason: string
          scheduled_for: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string | null
          entity_id: string
          entity_type: string
          id?: number
          initiated_by?: string | null
          initiated_by_type?: string | null
          legal_hold_until?: string | null
          processed_at?: string | null
          reason: string
          scheduled_for: string
        }
        Update: {
          action?: string
          created_at?: string | null
          entity_id?: string
          entity_type?: string
          id?: number
          initiated_by?: string | null
          initiated_by_type?: string | null
          legal_hold_until?: string | null
          processed_at?: string | null
          reason?: string
          scheduled_for?: string
        }
        Relationships: [
          {
            foreignKeyName: "retention_schedule_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "retention_schedule_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retention_schedule_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      self_promo_campaigns: {
        Row: {
          campaign_version: number
          countdown_seconds: number
          created_at: string
          id: string
          is_active: boolean
          max_views_per_device: number
          name: string
          show_to_pro: boolean
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_version?: number
          countdown_seconds?: number
          created_at?: string
          id?: string
          is_active?: boolean
          max_views_per_device?: number
          name: string
          show_to_pro?: boolean
          slug: string
          updated_at?: string
        }
        Update: {
          campaign_version?: number
          countdown_seconds?: number
          created_at?: string
          id?: string
          is_active?: boolean
          max_views_per_device?: number
          name?: string
          show_to_pro?: boolean
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      self_promo_events: {
        Row: {
          campaign_id: string
          created_at: string
          event_type: string
          id: number
          platform: string
          slide_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          event_type: string
          id?: never
          platform: string
          slide_id?: string | null
          user_id?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          event_type?: string
          id?: never
          platform?: string
          slide_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "self_promo_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "self_promo_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "self_promo_events_slide_id_fkey"
            columns: ["slide_id"]
            isOneToOne: false
            referencedRelation: "self_promo_slides"
            referencedColumns: ["id"]
          },
        ]
      }
      self_promo_slides: {
        Row: {
          badge_text: string | null
          campaign_id: string
          created_at: string
          cta_action: string
          cta_text: string | null
          cta_url: string | null
          highlights: NonNullable<Json>
          id: string
          image_url: string | null
          meta_pill: string | null
          secondary_cta_text: string | null
          secondary_cta_url: string | null
          secondary_images: NonNullable<Json>
          slide_type: string
          sort_order: number
          subtitle: string | null
          template_id: number | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          badge_text?: string | null
          campaign_id: string
          created_at?: string
          cta_action?: string
          cta_text?: string | null
          cta_url?: string | null
          highlights?: NonNullable<Json>
          id?: string
          image_url?: string | null
          meta_pill?: string | null
          secondary_cta_text?: string | null
          secondary_cta_url?: string | null
          secondary_images?: NonNullable<Json>
          slide_type?: string
          sort_order?: number
          subtitle?: string | null
          template_id?: number | null
          title: string
          updated_at?: string
        }
        Update: {
          badge_text?: string | null
          campaign_id?: string
          created_at?: string
          cta_action?: string
          cta_text?: string | null
          cta_url?: string | null
          highlights?: NonNullable<Json>
          id?: string
          image_url?: string | null
          meta_pill?: string | null
          secondary_cta_text?: string | null
          secondary_cta_url?: string | null
          secondary_images?: NonNullable<Json>
          slide_type?: string
          sort_order?: number
          subtitle?: string | null
          template_id?: number | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "self_promo_slides_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "self_promo_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "self_promo_slides_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      template_catalog_stats: {
        Row: {
          active_collectors_count: number
          marketplace_ads_count: number
          match_duplicates_count: number
          template_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_collectors_count?: number
          marketplace_ads_count?: number
          match_duplicates_count?: number
          template_id: number
          updated_at?: string
        }
        Update: {
          active_collectors_count?: number
          marketplace_ads_count?: number
          match_duplicates_count?: number
          template_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_catalog_stats_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: true
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      template_pages: {
        Row: {
          created_at: string | null
          id: number
          page_number: number
          slots_count: number
          template_id: number | null
          title: string
          type: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          page_number: number
          slots_count: number
          template_id?: number | null
          title: string
          type?: string | null
        }
        Update: {
          created_at?: string | null
          id?: number
          page_number?: number
          slots_count?: number
          template_id?: number | null
          title?: string
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "template_pages_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      template_ratings: {
        Row: {
          comment: string | null
          created_at: string | null
          id: number
          rating: number
          template_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string | null
          id?: number
          rating: number
          template_id: number
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string | null
          id?: number
          rating?: number
          template_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_ratings_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "template_ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "template_ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "template_ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      template_slots: {
        Row: {
          created_at: string | null
          data: Json | null
          global_number: number | null
          id: number
          is_special: boolean | null
          label: string | null
          page_id: number
          slot_number: number
          slot_variant: string | null
          template_id: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          data?: Json | null
          global_number?: number | null
          id?: number
          is_special?: boolean | null
          label?: string | null
          page_id: number
          slot_number: number
          slot_variant?: string | null
          template_id?: number | null
        }
        Update: {
          created_at?: string | null
          data?: Json | null
          global_number?: number | null
          id?: number
          is_special?: boolean | null
          label?: string | null
          page_id?: number
          slot_number?: number
          slot_variant?: string | null
          template_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_template_slots_template"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "template_slots_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "template_pages"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_chats: {
        Row: {
          created_at: string
          id: number
          image_url: string | null
          is_read: boolean
          is_system: boolean
          listing_id: number | null
          match_conversation_id: number | null
          message: string
          receiver_id: string | null
          sender_id: string | null
          thumbnail_url: string | null
          trade_id: number | null
          visible_to_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          image_url?: string | null
          is_read?: boolean
          is_system?: boolean
          listing_id?: number | null
          match_conversation_id?: number | null
          message: string
          receiver_id?: string | null
          sender_id?: string | null
          thumbnail_url?: string | null
          trade_id?: number | null
          visible_to_user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: number
          image_url?: string | null
          is_read?: boolean
          is_system?: boolean
          listing_id?: number | null
          match_conversation_id?: number | null
          message?: string
          receiver_id?: string | null
          sender_id?: string | null
          thumbnail_url?: string | null
          trade_id?: number | null
          visible_to_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trade_chats_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_chats_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "trade_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_chats_match_conversation_id_fkey"
            columns: ["match_conversation_id"]
            isOneToOne: false
            referencedRelation: "match_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_chats_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_chats_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_chats_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_chats_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_chats_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_chats_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_chats_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trade_proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_chats_visible_to_user_id_fkey"
            columns: ["visible_to_user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_chats_visible_to_user_id_fkey"
            columns: ["visible_to_user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_chats_visible_to_user_id_fkey"
            columns: ["visible_to_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_confirmations: {
        Row: {
          confirmed_at: string | null
          confirmer_id: string
          created_at: string
          expired_at: string | null
          id: number
          listing_id: number | null
          match_conversation_id: number | null
          note: string | null
          requested_at: string
          requester_id: string
          status: string
          sticker_count: number | null
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          confirmer_id: string
          created_at?: string
          expired_at?: string | null
          id?: never
          listing_id?: number | null
          match_conversation_id?: number | null
          note?: string | null
          requested_at?: string
          requester_id: string
          status?: string
          sticker_count?: number | null
        }
        Update: {
          confirmed_at?: string | null
          confirmer_id?: string
          created_at?: string
          expired_at?: string | null
          id?: never
          listing_id?: number | null
          match_conversation_id?: number | null
          note?: string | null
          requested_at?: string
          requester_id?: string
          status?: string
          sticker_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "trade_confirmations_confirmer_id_fkey"
            columns: ["confirmer_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_confirmations_confirmer_id_fkey"
            columns: ["confirmer_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_confirmations_confirmer_id_fkey"
            columns: ["confirmer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_confirmations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_confirmations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "trade_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_confirmations_match_conversation_id_fkey"
            columns: ["match_conversation_id"]
            isOneToOne: false
            referencedRelation: "match_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_confirmations_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_confirmations_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_confirmations_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_finalizations: {
        Row: {
          finalized_at: string
          rejected_at: string | null
          status: string
          trade_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          finalized_at?: string
          rejected_at?: string | null
          status?: string
          trade_id: number
          user_id: string
        }
        Update: {
          finalized_at?: string
          rejected_at?: string | null
          status?: string
          trade_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_finalizations_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trade_proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_finalizations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_finalizations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_finalizations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_listings: {
        Row: {
          archived_at: string | null
          card_attributes: NonNullable<Json>
          collection_name: string | null
          condition: string | null
          copy_id: number | null
          country_code: string
          created_at: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_type: string | null
          description: string | null
          expiry_scheduled_at: string | null
          expiry_warning_sent_at: string | null
          global_number: number | null
          group_count: number | null
          id: number
          image_url: string | null
          is_group: boolean | null
          last_owner_interaction_at: string | null
          listing_type: string
          page_number: number | null
          page_title: string | null
          price: number | null
          reactivated_at: string | null
          reactivation_count: number
          slot_id: number | null
          slot_variant: string | null
          status: string | null
          sticker_number: string | null
          suspended_at: string | null
          suspension_reason: string | null
          template_id: number | null
          thumbnail_url: string | null
          title: string
          updated_at: string | null
          user_id: string
          views_count: number | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          card_attributes?: NonNullable<Json>
          collection_name?: string | null
          condition?: string | null
          copy_id?: number | null
          country_code?: string
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_type?: string | null
          description?: string | null
          expiry_scheduled_at?: string | null
          expiry_warning_sent_at?: string | null
          global_number?: number | null
          group_count?: number | null
          id?: number
          image_url?: string | null
          is_group?: boolean | null
          last_owner_interaction_at?: string | null
          listing_type?: string
          page_number?: number | null
          page_title?: string | null
          price?: number | null
          reactivated_at?: string | null
          reactivation_count?: number
          slot_id?: number | null
          slot_variant?: string | null
          status?: string | null
          sticker_number?: string | null
          suspended_at?: string | null
          suspension_reason?: string | null
          template_id?: number | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string | null
          user_id: string
          views_count?: number | null
        }
        Update: {
          archived_at?: string | null
          card_attributes?: NonNullable<Json>
          collection_name?: string | null
          condition?: string | null
          copy_id?: number | null
          country_code?: string
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_type?: string | null
          description?: string | null
          expiry_scheduled_at?: string | null
          expiry_warning_sent_at?: string | null
          global_number?: number | null
          group_count?: number | null
          id?: number
          image_url?: string | null
          is_group?: boolean | null
          last_owner_interaction_at?: string | null
          listing_type?: string
          page_number?: number | null
          page_title?: string | null
          price?: number | null
          reactivated_at?: string | null
          reactivation_count?: number
          slot_id?: number | null
          slot_variant?: string | null
          status?: string | null
          sticker_number?: string | null
          suspended_at?: string | null
          suspension_reason?: string | null
          template_id?: number | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string | null
          user_id?: string
          views_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "trade_listings_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["copy_id"]
          },
          {
            foreignKeyName: "trade_listings_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: false
            referencedRelation: "user_template_copies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_listings_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_listings_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_listings_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_listings_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "template_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_listings_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_listings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_listings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_listings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_proposal_items: {
        Row: {
          direction: string
          id: number
          proposal_id: number
          quantity: number
          sticker_id: number
        }
        ComputedFields: never
        Insert: {
          direction: string
          id?: number
          proposal_id: number
          quantity: number
          sticker_id: number
        }
        Update: {
          direction?: string
          id?: number
          proposal_id?: number
          quantity?: number
          sticker_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "trade_proposal_items_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "trade_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_proposals: {
        Row: {
          collection_id: number
          created_at: string
          from_user: string
          id: number
          message: string | null
          status: string
          to_user: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          collection_id: number
          created_at?: string
          from_user: string
          id?: number
          message?: string | null
          status?: string
          to_user: string
          updated_at?: string
        }
        Update: {
          collection_id?: number
          created_at?: string
          from_user?: string
          id?: number
          message?: string | null
          status?: string
          to_user?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_proposals_from_user_fkey"
            columns: ["from_user"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_proposals_from_user_fkey"
            columns: ["from_user"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_proposals_from_user_fkey"
            columns: ["from_user"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_proposals_to_user_fkey"
            columns: ["to_user"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_proposals_to_user_fkey"
            columns: ["to_user"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_proposals_to_user_fkey"
            columns: ["to_user"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_reads: {
        Row: {
          last_read_at: string
          trade_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_read_at?: string
          trade_id: number
          user_id: string
        }
        Update: {
          last_read_at?: string
          trade_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_reads_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trade_proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trades_history: {
        Row: {
          cancelled_at: string | null
          completed_at: string | null
          metadata: NonNullable<Json>
          status: string
          trade_id: number
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          completed_at?: string | null
          metadata?: NonNullable<Json>
          status: string
          trade_id: number
        }
        Update: {
          cancelled_at?: string | null
          completed_at?: string | null
          metadata?: NonNullable<Json>
          status?: string
          trade_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "trades_history_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: true
            referencedRelation: "trade_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badge_progress: {
        Row: {
          badge_category: string
          current_count: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_category: string
          current_count?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          badge_category?: string
          current_count?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badge_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_badge_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_badge_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          awarded_at: string
          badge_code: string | null
          badge_id: string | null
          earned_at: string
          id: number
          progress: number | null
          progress_snapshot: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_at?: string
          badge_code?: string | null
          badge_id?: string | null
          earned_at?: string
          id?: number
          progress?: number | null
          progress_snapshot?: number | null
          user_id: string
        }
        Update: {
          awarded_at?: string
          badge_code?: string | null
          badge_id?: string | null
          earned_at?: string
          id?: number
          progress?: number | null
          progress_snapshot?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badge_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_feature_overrides: {
        Row: {
          enabled: boolean
          flag_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enabled: boolean
          flag_id: string
          user_id: string
        }
        Update: {
          enabled?: boolean
          flag_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_feature_overrides_flag_id_fkey"
            columns: ["flag_id"]
            isOneToOne: false
            referencedRelation: "feature_flags"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_feature_overrides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_feature_overrides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_feature_overrides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_login_history: {
        Row: {
          id: number
          logged_in_at: string
          login_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          logged_in_at?: string
          login_date?: string
          user_id: string
        }
        Update: {
          id?: never
          logged_in_at?: string
          login_date?: string
          user_id?: string
        }
        Relationships: []
      }
      user_ratings: {
        Row: {
          comment: string | null
          context_id: number | null
          context_type: string | null
          created_at: string | null
          id: number
          rated_id: string
          rater_id: string
          rating: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          context_id?: number | null
          context_type?: string | null
          created_at?: string | null
          id?: number
          rated_id: string
          rater_id: string
          rating: number
          updated_at?: string | null
        }
        Update: {
          comment?: string | null
          context_id?: number | null
          context_type?: string | null
          created_at?: string | null
          id?: number
          rated_id?: string
          rater_id?: string
          rating?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_ratings_rated_id_fkey"
            columns: ["rated_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_ratings_rated_id_fkey"
            columns: ["rated_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_ratings_rated_id_fkey"
            columns: ["rated_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_ratings_rater_id_fkey"
            columns: ["rater_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_ratings_rater_id_fkey"
            columns: ["rater_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_ratings_rater_id_fkey"
            columns: ["rater_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_template_copies: {
        Row: {
          copied_at: string | null
          id: number
          is_active: boolean | null
          is_orphaned: boolean | null
          original_template_id: number | null
          template_id: number | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          copied_at?: string | null
          id?: number
          is_active?: boolean | null
          is_orphaned?: never
          original_template_id?: number | null
          template_id?: number | null
          title: string
          user_id: string
        }
        Update: {
          copied_at?: string | null
          id?: number
          is_active?: boolean | null
          is_orphaned?: never
          original_template_id?: number | null
          template_id?: number | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_template_copies_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "collection_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_template_copies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_template_copies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_template_copies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_template_progress: {
        Row: {
          copy_id: number
          count: number | null
          data: Json | null
          slot_id: number
          status: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          copy_id: number
          count?: number | null
          data?: Json | null
          slot_id: number
          status?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          copy_id?: number
          count?: number | null
          data?: Json | null
          slot_id?: number
          status?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_template_progress_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: false
            referencedRelation: "listings_with_template_info"
            referencedColumns: ["copy_id"]
          },
          {
            foreignKeyName: "user_template_progress_copy_id_fkey"
            columns: ["copy_id"]
            isOneToOne: false
            referencedRelation: "user_template_copies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_template_progress_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "template_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_template_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_template_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_template_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      xp_history: {
        Row: {
          action_type: string
          created_at: string | null
          description: string | null
          id: string
          user_id: string
          xp_earned: number
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string | null
          description?: string | null
          id?: string
          user_id: string
          xp_earned: number
        }
        Update: {
          action_type?: string
          created_at?: string | null
          description?: string | null
          id?: string
          user_id?: string
          xp_earned?: number
        }
        Relationships: [
          {
            foreignKeyName: "xp_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "xp_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "xp_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      leaderboard_cache: {
        Row: {
          avatar_url: string | null
          badge_count: number | null
          last_updated: string | null
          level: number | null
          nickname: string | null
          rank: number | null
          transaction_count: number | null
          user_id: string | null
          xp_total: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      listings_with_template_info: {
        Row: {
          collection_name: string | null
          copy_id: number | null
          copy_title: string | null
          created_at: string | null
          description: string | null
          id: number | null
          image_url: string | null
          page_id: number | null
          page_number: number | null
          slot_count: number | null
          slot_label: string | null
          slot_number: number | null
          slot_status: string | null
          status: string | null
          sticker_number: string | null
          template_author_id: string | null
          template_author_nickname: string | null
          template_title: string | null
          title: string | null
          updated_at: string | null
          user_id: string | null
          views_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "collection_templates_author_id_fkey"
            columns: ["template_author_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "collection_templates_author_id_fkey"
            columns: ["template_author_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_templates_author_id_fkey"
            columns: ["template_author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "template_slots_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "template_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_listings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trade_listings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_listings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_audit_logs: {
        Row: {
          action: string | null
          admin_id: string | null
          admin_nickname: string | null
          created_at: string | null
          entity_id: number | null
          entity_type: string | null
          id: number | null
          moderated_entity_id: number | null
          moderated_entity_type: string | null
          moderation_action_type: string | null
          moderation_reason: string | null
          new_values: Json | null
          old_values: Json | null
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          admin_id?: string | null
          admin_nickname?: string | null
          created_at?: string | null
          entity_id?: number | null
          entity_type?: string | null
          id?: number | null
          moderated_entity_id?: number | null
          moderated_entity_type?: string | null
          moderation_action_type?: string | null
          moderation_reason?: string | null
          new_values?: Json | null
          old_values?: Json | null
        }
        Update: {
          action?: string | null
          admin_id?: string | null
          admin_nickname?: string | null
          created_at?: string | null
          entity_id?: number | null
          entity_type?: string | null
          id?: number | null
          moderated_entity_id?: number | null
          moderated_entity_type?: string | null
          moderation_action_type?: string | null
          moderation_reason?: string | null
          new_values?: Json | null
          old_values?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "leaderboard_cache"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "audit_log_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "newsletter_eligible_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_eligible_profiles: {
        Row: {
          email: string | null
          email_confirmed_at: string | null
          id: string | null
          is_admin: boolean | null
          nickname: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      _sync_listing_images: {
        Args: { p_images: Json; p_listing_id: number }
        Returns: undefined
      }
      activate_highlight: {
        Args: { p_duration: string; p_listing_id: number }
        Returns: Json
      }
      activate_highlight_for_user: {
        Args: {
          p_duration: string
          p_listing_id: number
          p_ls_order_id?: string
          p_user_id: string
        }
        Returns: Json
      }
      activate_match_boost: { Args: Record<PropertyKey, never>; Returns: Json }
      activate_pro_trial: { Args: { p_device_id: string }; Returns: Json }
      add_listing_status_messages: {
        Args: {
          p_listing_id: number
          p_message_type?: string
          p_reserved_buyer_id?: string
        }
        Returns: undefined
      }
      add_system_message_to_listing_chat: {
        Args: {
          p_listing_id: number
          p_message: string
          p_visible_to_user_id?: string
        }
        Returns: number
      }
      add_template_page: {
        Args: {
          p_slots: Json
          p_template_id: number
          p_title: string
          p_type: string
        }
        Returns: number
      }
      add_template_page_v2: {
        Args: {
          p_slots: Json
          p_template_id: number
          p_title: string
          p_type: string
        }
        Returns: number
      }
      admin_add_forwarding_address: {
        Args: { p_email: string }
        Returns: number
      }
      admin_adjust_user_credits: {
        Args: { p_amount: number; p_description: string; p_user_id: string }
        Returns: number
      }
      admin_approve_flagged_profile: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      admin_archive_expired_listing: {
        Args: { p_listing_id: number }
        Returns: Json
      }
      admin_delete_affiliate_link: {
        Args: { p_id: string }
        Returns: undefined
      }
      admin_delete_collection: {
        Args: { p_collection_id: number }
        Returns: undefined
      }
      admin_delete_content_v2: {
        Args: {
          p_content_id: number
          p_content_type: string
          p_reason?: string
        }
        Returns: undefined
      }
      admin_delete_listing: {
        Args: { p_listing_id: number; p_reason: string }
        Returns: Json
      }
      admin_delete_page: { Args: { p_page_id: number }; Returns: undefined }
      admin_delete_self_promo_campaign: {
        Args: { p_campaign_id: string }
        Returns: undefined
      }
      admin_delete_sticker: {
        Args: { p_sticker_id: number }
        Returns: undefined
      }
      admin_delete_team: { Args: { p_team_id: number }; Returns: undefined }
      admin_delete_template: {
        Args: { p_reason: string; p_template_id: number }
        Returns: Json
      }
      admin_delete_user: { Args: { p_user_id: string }; Returns: Json }
      admin_delete_user_rating: {
        Args: { p_rating_id: number; p_reason?: string }
        Returns: boolean
      }
      admin_delete_user_v2: {
        Args: { p_reason?: string; p_user_id: string }
        Returns: undefined
      }
      admin_expire_highlight: {
        Args: { p_highlight_id: number }
        Returns: boolean
      }
      admin_extend_pro: {
        Args: { p_extra_days: number; p_user_id: string }
        Returns: Json
      }
      admin_flag_profile: {
        Args: { p_reason: string; p_user_id: string }
        Returns: undefined
      }
      admin_get_affiliate_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          affiliate_link_id: string
          clicks_30d: number
          clicks_total: number
          dismissals_30d: number
          dismissals_total: number
          impressions_30d: number
          impressions_total: number
        }[]
      }
      admin_get_all_highlights: {
        Args: { p_status?: string }
        Returns: {
          credit_source: string
          credits_spent: number
          duration: string
          expires_at: string
          extra_views: number
          highlight_id: number
          is_active: boolean
          listing_id: number
          listing_status: string
          listing_title: string
          ls_order_id: string
          nickname: string
          price_eur: number
          starts_at: string
          user_id: string
        }[]
      }
      admin_get_credit_ranking: {
        Args: { p_limit?: number }
        Returns: {
          admin_credits: number
          email: string
          nickname: string
          purchase_credits: number
          reward_credits: number
          total_credits: number
          user_id: string
        }[]
      }
      admin_get_global_credit_transactions: {
        Args: { p_limit?: number; p_source?: string }
        Returns: {
          amount: number
          balance_after: number
          created_at: string
          credit_source: string
          description: string
          email: string
          id: number
          listing_id: number
          listing_title: string
          ls_order_id: string
          nickname: string
          user_id: string
        }[]
      }
      admin_get_inbound_email_logs: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          error_details: Json
          forwarded_to: string[]
          forwarding_status: string
          from_address: string
          id: number
          received_at: string
          resend_email_id: string
          subject: string
          to_addresses: string[]
        }[]
      }
      admin_get_interstitial_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_get_interstitial_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          clicks: number
          dismissals: number
          impressions: number
        }[]
      }
      admin_get_listing_status_stats: {
        Args: { p_days?: number; p_since?: string }
        Returns: {
          status: string
          total: number
        }[]
      }
      admin_get_messaging_activity_by_country: {
        Args: { p_days?: number; p_since?: string }
        Returns: {
          country_code: string
          total_messages: number
          unique_conversations: number
          unique_senders: number
        }[]
      }
      admin_get_messaging_activity_summary: {
        Args: { p_days?: number; p_since?: string }
        Returns: {
          busiest_hour: number
          match_active_users: number
          match_conversations_opened: number
          match_messages_sent: number
          messages_per_day: number
          top_senders: Json
          total_messages: number
          unique_conversations: number
          unique_receivers: number
          unique_senders: number
        }[]
      }
      admin_get_new_listings_by_country: {
        Args: { p_days?: number; p_since?: string }
        Returns: {
          country_code: string
          total_listings: number
          users: Json
        }[]
      }
      admin_get_new_users_counts: {
        Args: { p_days?: number; p_since?: string }
        Returns: {
          country_code: string
          total_users: number
          with_listings: number
          with_messages: number
        }[]
      }
      admin_get_new_users_summary: {
        Args: { p_days?: number; p_since?: string }
        Returns: {
          albums_count: number
          chat_messages_count: number
          country_code: string
          created_at: string
          email: string
          listings_count: number
          nickname: string
          user_id: string
        }[]
      }
      admin_get_pending_deletion_expired_listings: {
        Args: Record<PropertyKey, never>
        Returns: {
          collection_name: string
          days_remaining: number
          deleted_at: string
          deletion_reason: string
          deletion_type: string
          legal_hold_until: string
          listing_id: number
          retention_schedule_id: number
          scheduled_for: string
          seller_id: string
          seller_nickname: string
          title: string
        }[]
      }
      admin_get_pending_deletion_listings: {
        Args: Record<PropertyKey, never>
        Returns: {
          collection_name: string
          days_remaining: number
          deleted_at: string
          deletion_reason: string
          deletion_type: string
          legal_hold_until: string
          listing_id: number
          retention_schedule_id: number
          scheduled_for: string
          seller_id: string
          seller_nickname: string
          title: string
        }[]
      }
      admin_get_pending_deletion_templates: {
        Args: Record<PropertyKey, never>
        Returns: {
          author_id: string
          author_nickname: string
          days_remaining: number
          deleted_at: string
          deletion_reason: string
          deletion_type: string
          legal_hold_until: string
          rating_avg: number
          rating_count: number
          retention_schedule_id: number
          scheduled_for: string
          template_id: number
          title: string
        }[]
      }
      admin_get_pending_deletion_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          days_remaining: number
          deleted_at: string
          deletion_reason: string
          email: string
          initiated_by_type: string
          legal_hold_until: string
          nickname: string
          retention_schedule_id: number
          scheduled_for: string
          user_id: string
        }[]
      }
      admin_get_pending_reports_summary: {
        Args: { p_days?: number }
        Returns: {
          created_at: string
          description: string
          reason: string
          report_id: number
          reporter_nickname: string
          status: string
          target_label: string
          target_type: string
        }[]
      }
      admin_get_pro_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_get_pro_subscribers: {
        Args: { p_limit?: number; p_page?: number; p_status?: string }
        Returns: Json
      }
      admin_get_ratings_stats: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_get_recent_ratings: {
        Args: { p_filter?: string; p_limit?: number; p_offset?: number }
        Returns: {
          comment: string
          context_id: number
          context_type: string
          created_at: string
          rated_avatar_url: string
          rated_email: string
          rated_id: string
          rated_nickname: string
          rater_avatar_url: string
          rater_email: string
          rater_id: string
          rater_nickname: string
          rating: number
          rating_id: number
          updated_at: string
        }[]
      }
      admin_get_retention_stats: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_get_rewarded_ad_credits_summary: {
        Args: { p_days: number }
        Returns: {
          ads_watched: number
          amount: number
          created_at: string
          email: string
          nickname: string
          reward_type: string
          user_id: string
        }[]
      }
      admin_get_summary_recipients: {
        Args: { p_frequency: string }
        Returns: {
          email: string
          id: number
        }[]
      }
      admin_get_suspended_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          days_until_deletion: number
          email: string
          is_pending_deletion: boolean
          nickname: string
          scheduled_deletion_date: string
          suspended_at: string
          suspended_by: string
          suspended_by_nickname: string
          suspension_reason: string
          user_id: string
        }[]
      }
      admin_get_user_distribution_by_postcode: {
        Args: { p_country_code?: string; p_days?: number; p_since?: string }
        Returns: {
          province_code: string
          user_count: number
        }[]
      }
      admin_get_user_full_info: { Args: { p_user_id: string }; Returns: Json }
      admin_get_user_highlights: {
        Args: { p_user_id: string }
        Returns: {
          credit_source: string
          credits_spent: number
          duration: string
          expires_at: string
          extra_views: number
          highlight_id: number
          is_active: boolean
          listing_id: number
          listing_title: string
          ls_order_id: string
          price_eur: number
          starts_at: string
        }[]
      }
      admin_get_user_ratings_detailed: {
        Args: {
          p_direction?: string
          p_limit?: number
          p_offset?: number
          p_target_user_id: string
        }
        Returns: {
          comment: string
          context_id: number
          context_type: string
          created_at: string
          other_avatar_url: string
          other_email: string
          other_nickname: string
          other_user_id: string
          rating: number
          rating_id: number
          updated_at: string
        }[]
      }
      admin_get_user_reports: {
        Args: { p_user_id: string }
        Returns: {
          created_at: string
          description: string
          reason: string
          report_id: number
          reporter_id: string
          reporter_nickname: string
          status: string
        }[]
      }
      admin_get_user_transactions: {
        Args: { p_user_id: string }
        Returns: {
          amount: number
          balance_after: number
          created_at: string
          credit_source: string
          description: string
          id: number
          listing_id: number
          listing_title: string
          ls_order_id: string
        }[]
      }
      admin_get_users_by_rating: {
        Args: {
          p_filter?: string
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_sort_by?: string
        }
        Returns: {
          avatar_url: string
          country_code: string
          created_at: string
          email: string
          flagged_reason: string
          is_admin: boolean
          is_flagged: boolean
          is_patron: boolean
          is_suspended: boolean
          latest_rating_at: string
          nickname: string
          rating_avg: number
          rating_count: number
          ratings_given_count: number
          reports_received_count: number
          total_filtered_count: number
          user_id: string
        }[]
      }
      admin_grant_pro: {
        Args: { p_duration_days: number; p_reason: string; p_user_id: string }
        Returns: Json
      }
      admin_list_affiliate_links: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          cta_text: string | null
          destination_url: string
          id: string
          image_config: NonNullable<Json>
          image_url: string
          is_active: boolean
          placement: string
          rating: number | null
          subtitle: string
          title: string
          updated_at: string
          world: string
        }[]
        SetofOptions: {
          from: "*"
          to: "affiliate_links"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_list_forwarding_addresses: {
        Args: Record<PropertyKey, never>
        Returns: {
          added_at: string
          added_by: string
          added_by_username: string
          email: string
          id: number
          is_active: boolean
          last_used_at: string
          summary_email_frequency: string
        }[]
      }
      admin_list_marketplace_listings: {
        Args: {
          p_country_code?: string
          p_page?: number
          p_page_size?: number
          p_query?: string
          p_status?: string
        }
        Returns: {
          collection_name: string
          created_at: string
          deleted_at: string
          id: number
          seller_id: string
          seller_nickname: string
          status: string
          title: string
          transaction_count: number
          views_count: number
        }[]
      }
      admin_list_templates: {
        Args: {
          p_country_code?: string
          p_is_featured?: boolean
          p_page?: number
          p_page_size?: number
          p_query?: string
          p_status?: string
        }
        Returns: {
          author_id: string
          author_nickname: string
          copies_count: number
          created_at: string
          deleted_at: string
          featured_priority: number
          id: number
          is_featured: boolean
          is_public: boolean
          rating_avg: number
          rating_count: number
          status: string
          title: string
        }[]
      }
      admin_list_users:
        | {
            Args: {
              p_filter?: string
              p_limit?: number
              p_offset?: number
              p_search?: string
            }
            Returns: {
              country_code: string
              created_at: string
              email: string
              is_admin: boolean
              is_suspended: boolean
              last_sign_in_at: string
              nickname: string
              sticker_count: number
              trade_count: number
              user_id: string
            }[]
          }
        | {
            Args: {
              p_filter?: string
              p_limit?: number
              p_offset?: number
              p_search?: string
            }
            Returns: {
              created_at: string
              email: string
              is_admin: boolean
              is_suspended: boolean
              last_sign_in_at: string
              nickname: string
              sticker_count: number
              trade_count: number
              user_id: string
            }[]
          }
      admin_move_to_deletion: { Args: { p_user_id: string }; Returns: Json }
      admin_permanently_delete_listing: {
        Args: { p_listing_id: number }
        Returns: Json
      }
      admin_permanently_delete_template: {
        Args: { p_template_id: number }
        Returns: Json
      }
      admin_permanently_delete_user: {
        Args: { p_user_id: string }
        Returns: Json
      }
      admin_purge_user:
        | { Args: { p_user_id: string }; Returns: undefined }
        | {
            Args: { p_admin_id?: string; p_user_id: string }
            Returns: undefined
          }
      admin_remove_forwarding_address: {
        Args: { p_id: number }
        Returns: boolean
      }
      admin_remove_sticker_image: {
        Args: { p_sticker_id: number; p_type: string }
        Returns: undefined
      }
      admin_reorder_featured_templates: {
        Args: { p_template_ids: number[] }
        Returns: undefined
      }
      admin_reset_self_promo_seen: {
        Args: { p_campaign_id: string }
        Returns: number
      }
      admin_reset_user_for_testing: {
        Args: { p_user_id: string }
        Returns: Json
      }
      admin_revoke_pro: {
        Args: { p_reason: string; p_user_id: string }
        Returns: undefined
      }
      admin_save_self_promo_slides: {
        Args: { p_campaign_id: string; p_slides: Json }
        Returns: Json
      }
      admin_set_interstitial_mode: {
        Args: { p_campaign_id?: string; p_mode: string }
        Returns: Json
      }
      admin_stats_activation_funnel: {
        Args: { p_country_code?: string }
        Returns: {
          reactivated_users: number
          reg_to_exchange_pct: number
          reg_to_listing_pct: number
          reg_to_match_pct: number
          reg_to_message_pct: number
          total_registered: number
          users_with_exchange: number
          users_with_listing: number
          users_with_match: number
          users_with_message: number
        }[]
      }
      admin_stats_cohort_retention: {
        Args: Record<PropertyKey, never>
        Returns: {
          cohort_month: string
          cohort_size: number
          computed_at: string
          months_after: number
          retained_count: number
          retention_pct: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "monthly_cohort_retention"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_stats_credits_obtained: {
        Args: { p_days?: number; p_since?: string }
        Returns: {
          admin_grant_credits: number
          admin_grant_users: number
          purchase_credits: number
          purchase_users: number
          reward_credits: number
          reward_users: number
        }[]
      }
      admin_stats_daily_listings: {
        Args: { p_country_code?: string; p_days?: number; p_since?: string }
        Returns: {
          day: string
          listing_count: number
        }[]
      }
      admin_stats_daily_messages: {
        Args: { p_country_code?: string; p_days?: number; p_since?: string }
        Returns: {
          day: string
          marketplace_messages: number
          match_messages: number
          total_messages: number
        }[]
      }
      admin_stats_engagement: {
        Args: { p_country_code?: string; p_days?: number; p_since?: string }
        Returns: {
          active_chats: number
          active_users_in_period: number
          conversations_started: number
          exchanges_in_period: number
          messages_in_period: number
          messages_per_active_user: number
        }[]
      }
      admin_stats_google_play_clicks: {
        Args: { p_days?: number; p_since?: string }
        Returns: {
          click_count: number
          source: string
        }[]
      }
      admin_stats_hourly_activity: {
        Args: { p_days?: number }
        Returns: {
          active_users: number
          activity_hour: number
          exchanges_confirmed: number
          messages_sent: number
          new_chats: number
          new_listings: number
          new_registers: number
        }[]
      }
      admin_stats_marketplace_health: {
        Args: { p_country_code?: string }
        Returns: {
          active_listings: number
          archived_listings: number
          completed_exchanges: number
          historical_listings: number
          listing_exchange_rate: number
          listings_with_conversations: number
          reactivated_listings: number
          total_listings_ever: number
        }[]
      }
      admin_stats_new_users_daily: {
        Args: { p_country_code?: string; p_days?: number; p_since?: string }
        Returns: {
          day: string
          user_count: number
        }[]
      }
      admin_stats_new_users_weekly: {
        Args: { p_country_code?: string; p_days?: number; p_since?: string }
        Returns: {
          user_count: number
          week_start: string
        }[]
      }
      admin_stats_overview: {
        Args: { p_country_code?: string }
        Returns: {
          active_listings: number
          dau: number
          mau: number
          retention_30d: number
          retention_90d: number
          total_registered: number
          wau: number
        }[]
      }
      admin_stats_period_totals: {
        Args: { p_country_code?: string; p_days?: number; p_since?: string }
        Returns: {
          exchanges_completed: number
          matches_generated: number
          new_listings: number
          new_users: number
          total_messages: number
        }[]
      }
      admin_stats_snapshots: {
        Args: { p_days?: number }
        Returns: {
          active_listings: number
          archived_listings: number
          created_at: string
          dau: number
          mau: number
          new_listings: number
          new_messages: number
          new_users: number
          retention_30d: number | null
          retention_90d: number | null
          snapshot_date: string
          total_exchanges: number
          total_listings_ever: number
          total_matches: number
          total_messages: number
          total_users: number
          wau: number
        }[]
        SetofOptions: {
          from: "*"
          to: "daily_stats_snapshot"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_stats_spain_ccaa: {
        Args: Record<PropertyKey, never>
        Returns: {
          province_code: string
          user_count: number
        }[]
      }
      admin_suspend_account: {
        Args: { p_reason: string; p_user_id: string }
        Returns: Json
      }
      admin_suspend_user: {
        Args: { p_is_suspended: boolean; p_user_id: string }
        Returns: Json
      }
      admin_suspend_user_v2: {
        Args: { p_is_suspended: boolean; p_reason?: string; p_user_id: string }
        Returns: undefined
      }
      admin_toggle_featured_template: {
        Args: { p_featured: boolean; p_template_id: number }
        Returns: undefined
      }
      admin_toggle_forwarding_address: {
        Args: { p_id: number; p_is_active: boolean }
        Returns: boolean
      }
      admin_unsuspend_account: { Args: { p_user_id: string }; Returns: Json }
      admin_update_featured_priority: {
        Args: { p_priority: number; p_template_id: number }
        Returns: undefined
      }
      admin_update_listing_status: {
        Args: { p_listing_id: number; p_reason?: string; p_status: string }
        Returns: undefined
      }
      admin_update_patron_status: {
        Args: { p_is_patron: boolean; p_user_id: string }
        Returns: undefined
      }
      admin_update_pro_config: {
        Args: { p_key: string; p_value: Json }
        Returns: undefined
      }
      admin_update_summary_frequency: {
        Args: { p_frequency: string; p_id: number }
        Returns: boolean
      }
      admin_update_template_status: {
        Args: { p_reason?: string; p_status: string; p_template_id: number }
        Returns: undefined
      }
      admin_update_user_role: {
        Args: { p_is_admin: boolean; p_user_id: string }
        Returns: Json
      }
      admin_update_user_role_v2: {
        Args: { p_is_admin: boolean; p_reason?: string; p_user_id: string }
        Returns: undefined
      }
      admin_upsert_affiliate_link: {
        Args: {
          p_cta_text?: string
          p_destination_url?: string
          p_id?: string
          p_image_config?: Json
          p_image_url?: string
          p_is_active?: boolean
          p_placement?: string
          p_rating?: number
          p_subtitle?: string
          p_title?: string
          p_world?: string
        }
        Returns: string
      }
      admin_upsert_collection: { Args: { p_collection: Json }; Returns: Json }
      admin_upsert_page: { Args: { p_page: Json }; Returns: Json }
      admin_upsert_self_promo_campaign: {
        Args: {
          p_countdown_seconds?: number
          p_id?: string
          p_is_active?: boolean
          p_max_views_per_device?: number
          p_name?: string
          p_show_to_pro?: boolean
          p_slug?: string
        }
        Returns: string
      }
      admin_upsert_sticker: { Args: { p_sticker: Json }; Returns: number }
      admin_upsert_team: { Args: { p_team: Json }; Returns: number }
      award_xp: {
        Args: {
          p_action_type: string
          p_description?: string
          p_user_id: string
          p_xp_amount: number
        }
        Returns: undefined
      }
      bulk_delete_content: {
        Args: {
          p_content_ids: number[]
          p_content_type: string
          p_reason?: string
        }
        Returns: {
          content_id: number
          error_message: string
          success: boolean
        }[]
      }
      bulk_suspend_users: {
        Args: {
          p_is_suspended: boolean
          p_reason?: string
          p_user_ids: string[]
        }
        Returns: {
          error_message: string
          success: boolean
          user_id: string
        }[]
      }
      bulk_update_report_status: {
        Args: {
          p_admin_notes?: string
          p_report_ids: number[]
          p_status: string
        }
        Returns: {
          error_message: string
          report_id: number
          success: boolean
        }[]
      }
      calculate_level_from_xp: { Args: { total_xp: number }; Returns: number }
      can_rate_user: {
        Args: { p_target_id: string }
        Returns: {
          can_rate: boolean
          reason: string
        }[]
      }
      cancel_account_deletion: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      cancel_listing_transaction: {
        Args: { p_reason: string; p_transaction_id: number }
        Returns: boolean
      }
      cancel_trade: { Args: { p_trade_id: number }; Returns: undefined }
      capture_daily_stats_snapshot: {
        Args: { p_target_date?: string }
        Returns: undefined
      }
      check_and_award_badge: {
        Args: { p_category: string; p_user_id: string }
        Returns: undefined
      }
      check_and_grant_onboarding_rewards: {
        Args: { p_user_id: string }
        Returns: Json
      }
      check_daily_listing_quota: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      check_entity_reported: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: boolean
      }
      check_feature_flag: { Args: { p_flag_id: string }; Returns: boolean }
      check_listing_anti_spam: {
        Args: {
          p_is_group?: boolean
          p_slot_id?: number
          p_template_id?: number
          p_user_id: string
        }
        Returns: undefined
      }
      check_user_visibility: { Args: { p_user_id: string }; Returns: boolean }
      complete_listing_transaction: {
        Args: { p_transaction_id: number }
        Returns: boolean
      }
      complete_trade: { Args: { p_trade_id: number }; Returns: undefined }
      compute_cohort_retention: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      confirm_trade: { Args: { p_confirmation_id: number }; Returns: boolean }
      copy_template: {
        Args: { p_custom_title?: string; p_template_id: number }
        Returns: number
      }
      create_marketplace_alert: {
        Args: {
          p_channel_email?: boolean
          p_channel_in_app?: boolean
          p_channel_push?: boolean
          p_collection_id?: number
          p_frequency?: string
          p_search_query?: string
          p_slot_number?: number
          p_slot_variant?: string
          p_template_id?: number
        }
        Returns: number
      }
      create_report: {
        Args: {
          p_description?: string
          p_reason: string
          p_target_id: string
          p_target_type: string
        }
        Returns: number
      }
      create_template: {
        Args: {
          p_category?: string
          p_description?: string
          p_image_url?: string
          p_is_public?: boolean
          p_title: string
        }
        Returns: number
      }
      create_template_rating: {
        Args: { p_comment?: string; p_rating: number; p_template_id: number }
        Returns: number
      }
      create_trade_listing: {
        Args: {
          p_card_attributes?: Json
          p_collection_name: string
          p_condition?: string
          p_copy_id: number
          p_description: string
          p_global_number?: number
          p_group_count?: number
          p_image_url: string
          p_images?: Json
          p_is_group?: boolean
          p_listing_type?: string
          p_page_number?: number
          p_page_title?: string
          p_price?: number
          p_slot_id: number
          p_slot_variant?: string
          p_sticker_number: string
          p_template_id?: number
          p_thumbnail_url?: string
          p_title: string
        }
        Returns: number
      }
      create_trade_proposal: {
        Args: {
          p_collection_id: number
          p_message?: string
          p_offer_items: Database["public"]["CompositeTypes"]["proposal_item"][]
          p_request_items: Database["public"]["CompositeTypes"]["proposal_item"][]
          p_to_user: string
        }
        Returns: number
      }
      create_user_rating: {
        Args: {
          p_comment?: string
          p_context_id?: number
          p_context_type?: string
          p_rated_id: string
          p_rating: number
        }
        Returns: number
      }
      delete_account: { Args: Record<PropertyKey, never>; Returns: Json }
      delete_listing: { Args: { p_listing_id: number }; Returns: Json }
      delete_marketplace_alert: {
        Args: { p_alert_id: number }
        Returns: undefined
      }
      delete_marketplace_conversation: {
        Args: { p_counterparty_id: string; p_listing_id: number }
        Returns: undefined
      }
      delete_match_conversation: {
        Args: { p_conversation_id: number }
        Returns: undefined
      }
      delete_template: {
        Args: { p_reason?: string; p_template_id: number }
        Returns: undefined
      }
      delete_template_copy: { Args: { p_copy_id: number }; Returns: undefined }
      delete_template_page: { Args: { p_page_id: number }; Returns: undefined }
      delete_template_rating: {
        Args: { p_rating_id: number }
        Returns: undefined
      }
      delete_template_slot: { Args: { p_slot_id: number }; Returns: undefined }
      delete_user_rating: { Args: { p_rating_id: number }; Returns: undefined }
      dismiss_trade_confirmation: {
        Args: { p_confirmation_id: number }
        Returns: boolean
      }
      dispatch_delayed_notifications: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      earn_rewarded_ad_credits: {
        Args: { p_transaction_id?: string; p_user_id?: string }
        Returns: Json
      }
      escalate_report: {
        Args: {
          p_priority_level?: number
          p_reason?: string
          p_report_id: number
        }
        Returns: undefined
      }
      find_missing_slot_by_search: {
        Args: { p_search: string }
        Returns: {
          copy_id: number
          label: string
          slot_id: number
          template_id: number
        }[]
      }
      find_mutual_traders: {
        Args: {
          p_collection_id: number
          p_lat?: number
          p_limit?: number
          p_lon?: number
          p_min_overlap?: number
          p_offset?: number
          p_query?: string
          p_radius_km?: number
          p_rarity?: string
          p_sort?: string
          p_team?: string
          p_user_id: string
        }
        Returns: {
          avatar_url: string
          distance_km: number
          is_match_boosted: boolean
          match_user_id: string
          nickname: string
          overlap_from_me_to_them: number
          overlap_from_them_to_me: number
          postcode: string
          score: number
          total_mutual_overlap: number
        }[]
      }
      find_users_with_duplicate_slot: {
        Args: { p_copy_id: number; p_slot_id: number }
        Returns: {
          avatar_url: string
          distance_km: number
          is_match_boosted: boolean
          match_user_id: string
          nickname: string
          overlap_from_me_to_them: number
          overlap_from_them_to_me: number
          postcode: string
          total_mutual_overlap: number
        }[]
      }
      generate_referral_code: { Args: { p_user_id: string }; Returns: string }
      generate_template_slug: {
        Args: { p_id: number; p_title: string }
        Returns: string
      }
      get_active_interstitial_affiliate: {
        Args: { p_world?: string }
        Returns: {
          created_at: string
          cta_text: string | null
          destination_url: string
          id: string
          image_config: NonNullable<Json>
          image_url: string
          is_active: boolean
          placement: string
          rating: number | null
          subtitle: string
          title: string
          updated_at: string
          world: string
        }[]
        SetofOptions: {
          from: "*"
          to: "affiliate_links"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_admin_dashboard_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_listings: number
          pending_reports: number
          public_templates: number
          suspended_users: number
          total_listings: number
          total_reports: number
          total_templates: number
          total_users: number
        }[]
      }
      get_admin_performance_metrics: {
        Args: { p_days_back?: number }
        Returns: {
          actions_taken: number
          admin_id: string
          admin_nickname: string
          avg_resolution_hours: number
          content_deleted: number
          reports_resolved: number
          users_suspended: number
        }[]
      }
      get_all_feature_flags: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          description: string
          enabled: boolean
          id: string
          override_count: number
          updated_at: string
        }[]
      }
      get_audit_log: {
        Args: {
          p_action?: string
          p_entity?: string
          p_limit?: number
          p_offset?: number
        }
        Returns: {
          action: string
          admin_nickname: string
          after_json: Json
          before_json: Json
          entity: string
          entity_id: number
          id: number
          occurred_at: string
          user_id: string
        }[]
      }
      get_badge_progress: {
        Args: { p_user_id: string }
        Returns: {
          badge_id: string
          category: string
          current_progress: number
          description_es: string
          display_name_es: string
          earned_at: string
          icon_name: string
          is_earned: boolean
          sort_order: number
          threshold: number
          tier: string
        }[]
      }
      get_chat_between_users: {
        Args: { p_user_a: string; p_user_b: string }
        Returns: {
          chat_type: string
          created_at: string
          id: number
          image_url: string
          is_system: boolean
          message: string
          sender_id: string
          sender_nickname: string
        }[]
      }
      get_default_notification_preferences: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_digest_alert_matches: {
        Args: { p_frequency: string }
        Returns: {
          alert_collection_name: string
          alert_id: number
          alert_search_query: string
          alert_slot_info: string
          alert_user_id: string
          channel_email: boolean
          channel_in_app: boolean
          channel_push: boolean
          listing_author_nickname: string
          listing_collection_name: string
          listing_created_at: string
          listing_id: number
          listing_image_url: string
          listing_sticker_number: string
          listing_title: string
        }[]
      }
      get_entity_moderation_history: {
        Args: { p_entity_id: number; p_entity_type: string }
        Returns: {
          admin_id: string
          admin_nickname: string
          created_at: string
          id: number
          moderation_action_type: string
          moderation_reason: string
          new_values: Json
          old_values: Json
        }[]
      }
      get_favourite_count: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: number
      }
      get_hidden_conversations: {
        Args: Record<PropertyKey, never>
        Returns: {
          counterparty_avatar_url: string
          counterparty_id: string
          counterparty_nickname: string
          hidden_at: string
          listing_id: number
          listing_image_url: string
          listing_title: string
        }[]
      }
      get_hidden_match_conversations: {
        Args: Record<PropertyKey, never>
        Returns: {
          hidden_at: string
          match_conversation_id: number
          other_avatar_url: string
          other_nickname: string
          other_user_id: string
          template_id: number
          template_title: string
        }[]
      }
      get_highlight_info: { Args: { p_listing_id: number }; Returns: Json }
      get_ignored_listings: {
        Args: Record<PropertyKey, never>
        Returns: {
          author_nickname: string
          collection_name: string
          ignored_at: string
          listing_description: string
          listing_id: number
          listing_image_url: string
          listing_status: string
          listing_title: string
        }[]
      }
      get_ignored_users: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          avatar_url: string
          created_at: string
          ignored_user_id: string
          nickname: string
        }[]
      }
      get_ignored_users_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_interstitial_runtime_config: {
        Args: { p_world?: string }
        Returns: Json
      }
      get_listing_chat_participants: {
        Args: { p_listing_id: number }
        Returns: {
          avatar_url: string
          is_deleted: boolean
          is_owner: boolean
          is_suspended: boolean
          last_message: string
          last_message_at: string
          nickname: string
          unread_count: number
          user_id: string
        }[]
      }
      get_listing_chats: {
        Args: { p_listing_id: number; p_participant_id?: string }
        Returns: {
          created_at: string
          id: number
          image_url: string
          is_read: boolean
          is_system: boolean
          message: string
          receiver_id: string
          sender_id: string
          sender_nickname: string
          thumbnail_url: string
        }[]
      }
      get_listing_transaction: {
        Args: { p_listing_id: number }
        Returns: {
          buyer_id: string
          buyer_nickname: string
          cancelled_at: string
          completed_at: string
          id: number
          listing_id: number
          reserved_at: string
          seller_id: string
          seller_nickname: string
          status: string
        }[]
      }
      get_marketplace_availability: {
        Args: { p_copy_id?: number }
        Returns: Json
      }
      get_match_chat_messages: {
        Args: { p_conversation_id: number; p_cursor?: string; p_limit?: number }
        Returns: {
          created_at: string
          id: number
          image_url: string
          is_read: boolean
          is_system: boolean
          message: string
          receiver_id: string
          sender_id: string
          sender_nickname: string
          thumbnail_url: string
        }[]
      }
      get_match_conversations: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: number
          last_message: string
          last_message_at: string
          other_avatar_url: string
          other_is_patron: boolean
          other_is_pro: boolean
          other_nickname: string
          other_user_id: string
          other_user_is_deleted: boolean
          other_user_is_suspended: boolean
          template_id: number
          template_title: string
          unread_count: number
        }[]
      }
      get_match_count: { Args: { p_user_id: string }; Returns: number }
      get_match_unread_total: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_moderation_activity: {
        Args: { p_limit?: number }
        Returns: {
          admin_id: string
          admin_nickname: string
          created_at: string
          entity_title: string
          entity_user_nickname: string
          id: number
          moderated_entity_id: number
          moderated_entity_type: string
          moderation_action_type: string
          moderation_reason: string
        }[]
      }
      get_moderation_audit_logs: {
        Args: {
          p_admin_id?: string
          p_limit?: number
          p_moderated_entity_type?: string
          p_moderation_action_type?: string
          p_offset?: number
        }
        Returns: {
          admin_id: string
          admin_nickname: string
          created_at: string
          id: number
          moderated_entity_id: number
          moderated_entity_type: string
          moderation_action_type: string
          moderation_reason: string
          new_values: Json
          old_values: Json
        }[]
      }
      get_multiple_user_collection_stats: {
        Args: { p_collection_ids: number[]; p_user_id: string }
        Returns: {
          collection_id: number
          completion_percentage: number
          duplicates: number
          missing: number
          owned_stickers: number
          total_stickers: number
        }[]
      }
      get_mutual_trade_detail: {
        Args: {
          p_collection_id: number
          p_other_user_id: string
          p_user_id: string
        }
        Returns: {
          count: number
          direction: string
          global_number: number
          player_name: string
          rarity: string
          slot_id: number
          slot_number: number
          sticker_code: string
          team_name: string
        }[]
      }
      get_my_credit_wallet: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_daily_listing_quota: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_highlight_credits: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_listing_limits: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_listings_with_progress: {
        Args: { p_status?: string }
        Returns: {
          collection_name: string
          copy_id: number
          copy_title: string
          created_at: string
          current_count: number
          current_status: string
          deleted_at: string
          description: string
          expiry_scheduled_at: string
          expiry_warning_sent_at: string
          global_number: number
          highlight_expires_at: string
          id: number
          image_url: string
          is_highlighted: boolean
          page_number: number
          page_title: string
          scheduled_for: string
          slot_label: string
          slot_number: number
          slot_variant: string
          status: string
          sticker_number: string
          sync_status: string
          template_title: string
          title: string
          views_count: number
        }[]
      }
      get_my_rating_for_user: {
        Args: { p_rated_id: string }
        Returns: {
          comment: string
          rating: number
          updated_at: string
        }[]
      }
      get_my_template_copies: {
        Args: Record<PropertyKey, never>
        Returns: {
          completed_slots: number
          completion_percentage: number
          copied_at: string
          copy_id: number
          image_url: string
          is_active: boolean
          original_author_id: string
          original_author_nickname: string
          template_id: number
          title: string
          total_slots: number
        }[]
      }
      get_my_template_copies_basic: {
        Args: Record<PropertyKey, never>
        Returns: {
          copied_at: string
          copy_id: number
          is_active: boolean
          original_author_id: string
          original_author_nickname: string
          template_id: number
          title: string
        }[]
      }
      get_notification_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_notification_preferences: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_notifications: {
        Args: Record<PropertyKey, never>
        Returns: {
          actor_avatar_url: string
          actor_id: string
          actor_nickname: string
          created_at: string
          from_user_nickname: string
          id: number
          kind: string
          listing_id: number
          listing_status: string
          listing_title: string
          payload: Json
          proposal_from_user: string
          proposal_status: string
          proposal_to_user: string
          rating_id: number
          read_at: string
          template_id: number
          template_name: string
          template_status: string
          to_user_nickname: string
          trade_id: number
          user_id: string
        }[]
      }
      get_or_create_match_conversation: {
        Args: { p_other_user_id: string; p_template_id?: number }
        Returns: Json
      }
      get_public_template_counts: {
        Args: {
          p_category?: string
          p_country_code?: string
          p_search?: string
        }
        Returns: {
          community_count: number
          official_count: number
          total_count: number
        }[]
      }
      get_random_email_affiliate: {
        Args: { p_world?: string }
        Returns: {
          created_at: string
          cta_text: string | null
          destination_url: string
          id: string
          image_config: NonNullable<Json>
          image_url: string
          is_active: boolean
          placement: string
          rating: number | null
          subtitle: string
          title: string
          updated_at: string
          world: string
        }[]
        SetofOptions: {
          from: "*"
          to: "affiliate_links"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_recent_reports: {
        Args: { p_limit?: number }
        Returns: {
          created_at: string
          description: string
          id: number
          reason: string
          reporter_id: string
          reporter_nickname: string
          status: string
          target_id: string
          target_title: string
          target_type: string
          target_user_avatar_url: string
          target_user_nickname: string
        }[]
      }
      get_report_details_with_context: {
        Args: { p_report_id: number }
        Returns: {
          report: Json
          reported_content: Json
          reported_user_history: Json
        }[]
      }
      get_report_statistics: {
        Args: Record<PropertyKey, never>
        Returns: {
          count: number
          reason: string
          status: string
          target_type: string
        }[]
      }
      get_reports: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_status?: string
          p_target_type?: string
        }
        Returns: {
          admin_id: string
          admin_nickname: string
          admin_notes: string
          created_at: string
          description: string
          id: number
          reason: string
          reporter_id: string
          reporter_nickname: string
          status: string
          target_id: string
          target_type: string
          updated_at: string
        }[]
      }
      get_subscriber_emails: {
        Args: { p_end_date?: string; p_start_date?: string }
        Returns: {
          email: string
        }[]
      }
      get_template_copy_slots: {
        Args: { p_copy_id: number }
        Returns: {
          count: number
          data: Json
          global_number: number
          is_special: boolean
          label: string
          page_id: number
          page_number: number
          page_title: string
          page_type: string
          slot_id: number
          slot_number: number
          slot_variant: string
          status: string
        }[]
      }
      get_template_details: { Args: { p_template_id: number }; Returns: Json }
      get_template_progress: {
        Args: { p_copy_id: number }
        Returns: {
          count: number
          data: Json
          global_number: number
          is_special: boolean
          label: string
          page_id: number
          page_number: number
          page_title: string
          slot_id: number
          slot_number: number
          slot_variant: string
          status: string
        }[]
      }
      get_template_rating_summary: {
        Args: { p_template_id: number }
        Returns: {
          average_rating: number
          template_id: number
          total_ratings: number
        }[]
      }
      get_template_ratings: {
        Args: { p_limit?: number; p_offset?: number; p_template_id: number }
        Returns: {
          comment: string
          created_at: string
          id: number
          rating: number
          user_avatar_url: string
          user_id: string
          user_nickname: string
        }[]
      }
      get_trade_proposal_detail: {
        Args: { p_proposal_id: number }
        Returns: Json
      }
      get_unread_counts: {
        Args: { p_box: string; p_trade_ids?: number[] }
        Returns: {
          trade_id: number
          unread_count: number
        }[]
      }
      get_user_alerts: {
        Args: Record<PropertyKey, never>
        Returns: {
          channel_email: boolean
          channel_in_app: boolean
          channel_push: boolean
          collection_id: number
          collection_name: string
          created_at: string
          frequency: string
          id: number
          is_active: boolean
          last_digest_at: string
          last_triggered_at: string
          search_query: string
          slot_number: number
          slot_variant: string
          template_id: number
          template_name: string
          total_matches: number
        }[]
      }
      get_user_badges_with_details: {
        Args: { p_user_id: string }
        Returns: {
          badge_id: string
          category: string
          description_es: string
          display_name_es: string
          earned_at: string
          icon_name: string
          progress_snapshot: number
          sort_order: number
          threshold: number
          tier: string
        }[]
      }
      get_user_collections: {
        Args: { p_user_id?: string }
        Returns: {
          copied_at: string
          copy_id: number
          is_active: boolean
          template_id: number
          title: string
        }[]
      }
      get_user_conversations: {
        Args: Record<PropertyKey, never>
        Returns: {
          counterparty_avatar_url: string
          counterparty_id: string
          counterparty_is_deleted: boolean
          counterparty_is_pro: boolean
          counterparty_is_suspended: boolean
          counterparty_nickname: string
          is_seller: boolean
          last_message: string
          last_message_at: string
          listing_id: number
          listing_image_url: string
          listing_is_unavailable: boolean
          listing_status: string
          listing_title: string
          unread_count: number
        }[]
      }
      get_user_favourites: {
        Args: { p_limit?: number; p_offset?: number; p_target_type?: string }
        Returns: {
          created_at: string
          id: number
          listing_image_url: string
          listing_title: string
          target_id: number
          target_type: string
          template_image_url: string
          template_title: string
          user_avatar_url: string
          user_nickname: string
        }[]
      }
      get_user_listings: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          author_avatar_url: string
          author_nickname: string
          collection_name: string
          created_at: string
          description: string
          id: number
          image_url: string
          status: string
          sticker_number: string
          title: string
          user_id: string
          views_count: number
        }[]
      }
      get_user_notification_settings: {
        Args: { p_user_id: string }
        Returns: {
          email: string
          onesignal_player_ids: string[]
          preferences: Json
          user_id: string
        }[]
      }
      get_user_rating_summary: {
        Args: { p_user_id: string }
        Returns: {
          rating_avg: number
          rating_count: number
          rating_distribution: Json
        }[]
      }
      get_user_ratings: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          comment: string
          context_id: number
          context_type: string
          created_at: string
          id: number
          rater_avatar_url: string
          rater_id: string
          rater_nickname: string
          rating: number
        }[]
      }
      get_user_ratings_anonymous: {
        Args: { p_limit?: number; p_offset?: number; p_user_id: string }
        Returns: {
          comment: string
          created_at: string
          rating: number
        }[]
      }
      get_user_report_summary: {
        Args: { p_user_id: string }
        Returns: {
          dismissed_reports: number
          pending_reports: number
          resolved_reports: number
          total_reports: number
        }[]
      }
      get_user_reports: {
        Args: { p_limit?: number; p_offset?: number; p_status?: string }
        Returns: {
          admin_notes: string
          created_at: string
          description: string
          id: number
          reason: string
          status: string
          target_id: string
          target_type: string
          updated_at: string
        }[]
      }
      get_user_trade_overlap: {
        Args: { p_my_user_id: string; p_their_user_id: string }
        Returns: {
          collection_name: string
          template_id: number
          they_have_for_you: number
          total_overlap: number
          you_have_for_them: number
        }[]
      }
      get_world_catalog_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_ads_count: number
          category: string
          collections_count: number
          cover_urls: string[]
          match_duplicates_count: number
        }[]
      }
      hard_delete_listing: {
        Args: { p_listing_id: number }
        Returns: {
          deleted_chat_count: number
          deleted_transaction_count: number
          media_files_deleted: number
          message: string
          success: boolean
        }[]
      }
      haversine_distance: {
        Args: { lat1: number; lat2: number; lon1: number; lon2: number }
        Returns: number
      }
      hide_conversation: {
        Args: { p_counterparty_id: string; p_listing_id: number }
        Returns: undefined
      }
      hide_match_conversation: {
        Args: { p_conversation_id: number }
        Returns: undefined
      }
      ignore_listing: { Args: { p_listing_id: number }; Returns: undefined }
      ignore_user: { Args: { p_ignored_user_id: string }; Returns: boolean }
      increment_badge_progress: {
        Args: { p_category: string; p_user_id: string }
        Returns: undefined
      }
      increment_listing_views: {
        Args: { p_listing_id: number }
        Returns: undefined
      }
      is_admin:
        | { Args: Record<PropertyKey, never>; Returns: boolean }
        | { Args: { user_uuid: string }; Returns: boolean }
      is_admin_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_chat_counterparty: {
        Args: { p_target_user_id: string; p_viewer_user_id: string }
        Returns: boolean
      }
      is_chat_participant_for_listing: {
        Args: { p_listing_id: number; p_user_id: string }
        Returns: boolean
      }
      is_favourited: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: boolean
      }
      is_user_ignored: {
        Args: { p_target_user_id: string; p_user_id: string }
        Returns: boolean
      }
      is_user_pro: { Args: { p_user_id: string }; Returns: boolean }
      is_user_suspended: { Args: { user_uuid: string }; Returns: boolean }
      list_all_reports: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_reporter_user_id?: string
          p_status?: string
          p_target_user_id?: string
        }
        Returns: {
          admin_nickname: string
          admin_notes: string
          created_at: string
          description: string
          entity_id: string
          entity_title: string
          entity_type: string
          reason: string
          report_id: number
          reporter_id: string
          reporter_nickname: string
          resolved_at: string
          status: string
        }[]
      }
      list_my_favorite_listings: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          author_avatar_url: string
          author_id: string
          author_nickname: string
          collection_name: string
          created_at: string
          favorited_at: string
          image_url: string
          is_group: boolean
          listing_id: string
          status: string
          title: string
        }[]
      }
      list_my_favourites: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          active_listings_count: number
          avatar_url: string
          created_at: string
          favorite_user_id: string
          nickname: string
          rating_avg: number
        }[]
      }
      list_pending_reports: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          created_at: string
          description: string
          entity_id: string
          entity_title: string
          entity_type: string
          reason: string
          report_id: number
          reporter_nickname: string
        }[]
      }
      list_public_templates: {
        Args: {
          p_category?: string
          p_country_code?: string
          p_is_featured?: boolean
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_sort_by?: string
        }
        Returns: {
          active_collectors_count: number
          author_id: string
          author_nickname: string
          category: string
          copies_count: number
          country_code: string
          created_at: string
          deleted_at: string
          description: string
          id: number
          image_url: string
          is_featured: boolean
          marketplace_ads_count: number
          match_duplicates_count: number
          pages_count: number
          rating_avg: number
          rating_count: number
          slug: string
          title: string
          total_slots: number
          user_completion_pct: number
          user_copy_id: number
        }[]
      }
      list_trade_listings_filtered: {
        Args: {
          p_country_code?: string
          p_limit?: number
          p_offset?: number
          p_search?: string
        }
        Returns: {
          author_avatar_url: string
          author_nickname: string
          author_postcode: string
          collection_name: string
          copy_id: number
          created_at: string
          description: string
          id: number
          image_url: string
          slot_id: number
          status: string
          sticker_number: string
          title: string
          updated_at: string
          user_id: string
          views_count: number
        }[]
      }
      list_trade_listings_filtered_with_distance: {
        Args: {
          p_country_code?: string
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_sort_by_distance?: boolean
          p_viewer_postcode?: string
        }
        Returns: {
          author_avatar_url: string
          author_nickname: string
          author_postcode: string
          collection_name: string
          copy_id: number
          created_at: string
          description: string
          distance_km: number
          group_count: number
          id: number
          image_url: string
          is_group: boolean
          slot_id: number
          status: string
          sticker_number: string
          title: string
          user_id: string
          views_count: number
        }[]
      }
      list_trade_listings_with_collection_filter: {
        Args: {
          p_collection_ids?: number[]
          p_country_code?: string
          p_is_group?: boolean
          p_limit?: number
          p_max_age_days?: number
          p_offset?: number
          p_search?: string
          p_slot_id?: number
          p_sort_by_distance?: boolean
          p_template_ids?: number[]
          p_viewer_postcode?: string
        }
        Returns: {
          author_avatar_url: string
          author_completed_trades: number
          author_is_patron: boolean
          author_is_pro: boolean
          author_nickname: string
          author_postcode: string
          card_attributes: Json
          collection_name: string
          condition: string
          copy_id: number
          created_at: string
          description: string
          distance_km: number
          group_count: number
          id: number
          image_url: string
          images_count: number
          is_group: boolean
          is_highlighted: boolean
          listing_type: string
          match_score: number
          price: number
          slot_id: number
          status: string
          sticker_number: string
          template_id: number
          thumbnail_url: string
          title: string
          user_id: string
          views_count: number
        }[]
      }
      list_trade_proposals: {
        Args: {
          p_box: string
          p_limit: number
          p_offset: number
          p_user_id: string
        }
        Returns: {
          collection_id: number
          created_at: string
          from_user_id: string
          from_user_nickname: string
          id: number
          message: string
          offer_item_count: number
          request_item_count: number
          status: string
          to_user_id: string
          to_user_nickname: string
          updated_at: string
        }[]
      }
      log_inbound_email: {
        Args: {
          p_error_details?: Json
          p_forwarded_to: string[]
          p_forwarding_status: string
          p_from_address: string
          p_resend_email_id: string
          p_subject: string
          p_to_addresses: string[]
        }
        Returns: number
      }
      log_moderation_action: {
        Args: {
          p_moderated_entity_id?: number
          p_moderated_entity_type: string
          p_moderation_action_type: string
          p_moderation_reason?: string
          p_new_values?: Json
          p_old_values?: Json
        }
        Returns: number
      }
      mark_all_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      mark_listing_chat_notifications_read: {
        Args: { p_listing_id: number; p_participant_id: string }
        Returns: undefined
      }
      mark_listing_messages_read: {
        Args: { p_listing_id: number; p_sender_id: string }
        Returns: number
      }
      mark_listing_sold_and_decrement: {
        Args: { p_listing_id: number }
        Returns: undefined
      }
      mark_match_messages_read: {
        Args: { p_conversation_id: number }
        Returns: number
      }
      mark_notification_read: {
        Args: { p_notification_id: number }
        Returns: undefined
      }
      mark_trade_read: { Args: { p_trade_id: number }; Returns: undefined }
      match_listing_against_instant_alerts: {
        Args: { p_listing_id: number }
        Returns: {
          alert_collection_name: string
          alert_id: number
          alert_search_query: string
          alert_slot_info: string
          alert_user_id: string
          channel_email: boolean
          channel_in_app: boolean
          channel_push: boolean
        }[]
      }
      notify_listing_event: {
        Args: {
          p_actor_id: string
          p_kind: string
          p_listing_id: number
          p_payload?: Json
          p_recipient_id: string
        }
        Returns: undefined
      }
      process_retention_schedule: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      publish_duplicate_to_marketplace: {
        Args: {
          p_card_attributes?: Json
          p_condition?: string
          p_copy_id: number
          p_description?: string
          p_image_url?: string
          p_images?: Json
          p_listing_type?: string
          p_price?: number
          p_slot_id: number
          p_thumbnail_url?: string
          p_title: string
        }
        Returns: number
      }
      publish_template: {
        Args: { p_is_public: boolean; p_template_id: number }
        Returns: undefined
      }
      purchase_highlight_credits: {
        Args: {
          p_amount: number
          p_ls_order_id?: string
          p_source: string
          p_user_id: string
        }
        Returns: number
      }
      reactivate_listing: { Args: { p_listing_id: number }; Returns: undefined }
      record_affiliate_event: {
        Args: {
          p_affiliate_id: string
          p_event_type: string
          p_platform: string
        }
        Returns: undefined
      }
      record_listing_ad_view: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      record_listing_purchase_unlock: {
        Args: { p_payment_id: string }
        Returns: undefined
      }
      record_self_promo_event: {
        Args: {
          p_campaign_id: string
          p_event_type?: string
          p_platform?: string
          p_slide_id?: string
        }
        Returns: undefined
      }
      record_user_login: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refresh_leaderboard: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refresh_template_catalog_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      register_device_fingerprint: {
        Args: { p_fingerprint_hash: string }
        Returns: Json
      }
      register_referral: {
        Args: { p_device_id?: string; p_referral_code: string }
        Returns: Json
      }
      reject_trade_finalization: { Args: { p_trade_id: number }; Returns: Json }
      request_account_deletion: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      request_match_trade_confirmation: {
        Args: {
          p_confirmer_id: string
          p_match_conversation_id: number
          p_note?: string
          p_sticker_count?: number
        }
        Returns: number
      }
      request_trade_confirmation: {
        Args: {
          p_confirmer_id: string
          p_listing_id: number
          p_note?: string
          p_sticker_count?: number
        }
        Returns: number
      }
      request_trade_finalization: {
        Args: { p_trade_id: number }
        Returns: Json
      }
      require_admin: { Args: Record<PropertyKey, never>; Returns: undefined }
      reserve_listing: {
        Args: { p_buyer_id: string; p_listing_id: number; p_note?: string }
        Returns: number
      }
      resolve_report: {
        Args: { p_action: string; p_admin_notes?: string; p_report_id: number }
        Returns: undefined
      }
      resolve_template_id: {
        Args: { p_id: number }
        Returns: {
          template_slug: string
        }[]
      }
      resolve_template_slug: {
        Args: { p_slug: string }
        Returns: {
          template_id: number
          template_slug: string
        }[]
      }
      respond_to_trade_proposal: {
        Args: { p_action: string; p_proposal_id: number }
        Returns: string
      }
      restore_listing: {
        Args: { p_listing_id: number }
        Returns: {
          message: string
          new_status: string
          previous_status: string
          success: boolean
        }[]
      }
      restore_template: {
        Args: { p_template_id: number }
        Returns: {
          message: string
          new_status: string
          previous_status: string
          success: boolean
        }[]
      }
      save_template_structure: {
        Args: {
          p_category?: string
          p_description?: string
          p_image_url?: string
          p_is_public?: boolean
          p_item_schema?: Json
          p_pages?: Json
          p_template_id: number
          p_title: string
        }
        Returns: Json
      }
      schedule_email: {
        Args: {
          p_recipient_email: string
          p_send_at?: string
          p_template_data: Json
          p_template_name: string
        }
        Returns: number
      }
      search_users_admin: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_query?: string
          p_status?: string
        }
        Returns: {
          active_listings_count: number
          albums_count: number
          avatar_url: string
          country_code: string
          created_at: string
          deletion_scheduled_for: string
          email: string
          flagged_at: string
          flagged_reason: string
          flagged_source_profile_id: string
          is_admin: boolean
          is_flagged: boolean
          is_patron: boolean
          is_pending_deletion: boolean
          is_suspended: boolean
          messages_received: number
          messages_sent: number
          nickname: string
          rating_avg: number
          rating_count: number
          reports_received_count: number
          user_id: string
        }[]
      }
      send_deletion_warnings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      send_listing_message: {
        Args: {
          p_image_url?: string
          p_listing_id: number
          p_message: string
          p_receiver_id: string
          p_thumbnail_url?: string
        }
        Returns: number
      }
      send_match_message: {
        Args: {
          p_conversation_id: number
          p_image_url?: string
          p_message: string
          p_thumbnail_url?: string
        }
        Returns: number
      }
      set_preferred_world: { Args: { p_world: string }; Returns: undefined }
      should_send_notification: {
        Args: { p_channel: string; p_kind: string; p_user_id: string }
        Returns: boolean
      }
      soft_delete_listing: {
        Args: { p_listing_id: number }
        Returns: {
          message: string
          new_status: string
          previous_status: string
          success: boolean
        }[]
      }
      spend_credits_for_extra_listing: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      test_get_my_template_copies: {
        Args: Record<PropertyKey, never>
        Returns: {
          copied_at: string
          copy_id: number
          is_active: boolean
          original_author_nickname: string
          template_id: number
          title: string
        }[]
      }
      toggle_favourite: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: boolean
      }
      toggle_marketplace_alert: {
        Args: { p_alert_id: number }
        Returns: boolean
      }
      trigger_top_rated_badge_check: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      unhide_conversation: {
        Args: { p_counterparty_id: string; p_listing_id: number }
        Returns: undefined
      }
      unhide_match_conversation: {
        Args: { p_conversation_id: number }
        Returns: undefined
      }
      unignore_listing: { Args: { p_listing_id: number }; Returns: undefined }
      unignore_user: { Args: { p_ignored_user_id: string }; Returns: boolean }
      unreserve_listing: { Args: { p_listing_id: number }; Returns: boolean }
      unsuspend_user: {
        Args: { p_reason?: string; p_user_id: string }
        Returns: undefined
      }
      update_listing_status: {
        Args: { p_listing_id: number; p_new_status: string }
        Returns: undefined
      }
      update_login_streak: { Args: { p_user_id: string }; Returns: undefined }
      update_marketing_consent: {
        Args: { p_consent: boolean; p_source?: string }
        Returns: {
          marketing_consent: boolean
          marketing_consent_at: string
        }[]
      }
      update_marketplace_alert: {
        Args: {
          p_alert_id: number
          p_channel_email?: boolean
          p_channel_in_app?: boolean
          p_channel_push?: boolean
          p_collection_id?: number
          p_frequency?: string
          p_search_query?: string
          p_slot_number?: number
          p_slot_variant?: string
          p_template_id?: number
        }
        Returns: undefined
      }
      update_notification_preferences: {
        Args: { p_preferences: Json }
        Returns: undefined
      }
      update_onesignal_player_id: {
        Args: { p_player_id: string }
        Returns: undefined
      }
      update_report_status: {
        Args: { p_admin_notes?: string; p_report_id: number; p_status: string }
        Returns: undefined
      }
      update_report_status_v2: {
        Args: { p_admin_notes?: string; p_report_id: number; p_status: string }
        Returns: undefined
      }
      update_template_metadata: {
        Args: {
          p_description?: string
          p_image_url?: string
          p_is_public?: boolean
          p_template_id: number
          p_title?: string
        }
        Returns: undefined
      }
      update_template_page: {
        Args: {
          p_page_id: number
          p_page_number?: number
          p_title?: string
          p_type?: string
        }
        Returns: undefined
      }
      update_template_progress: {
        Args: {
          p_copy_id: number
          p_count?: number
          p_slot_id: number
          p_status: string
        }
        Returns: undefined
      }
      update_template_rating: {
        Args: { p_comment?: string; p_rating: number; p_rating_id: number }
        Returns: undefined
      }
      update_template_slot: {
        Args: { p_is_special?: boolean; p_label?: string; p_slot_id: number }
        Returns: undefined
      }
      update_trade_listing: {
        Args: {
          p_card_attributes?: Json
          p_collection_name?: string
          p_condition?: string
          p_description?: string
          p_image_url?: string
          p_images?: Json
          p_listing_id: number
          p_listing_type?: string
          p_price?: number
          p_sticker_number?: string
          p_thumbnail_url?: string
          p_title: string
        }
        Returns: undefined
      }
      update_user_rating: {
        Args: { p_comment?: string; p_rating: number; p_rating_id: number }
        Returns: undefined
      }
      upsert_user_rating: {
        Args: { p_comment?: string; p_rated_id: string; p_rating: number }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      proposal_item: {
        sticker_id: number | null
        quantity: number | null
      }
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
    Enums: {},
  },
} as const
