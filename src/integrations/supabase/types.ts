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
      chat_conversations: {
        Row: {
          created_at: string
          id: string
          is_pinned: boolean
          last_message_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          is_pinned?: boolean
          last_message_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_pinned?: boolean
          last_message_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_custom_names: {
        Row: {
          custom_name: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          custom_name: string
          thread_id: string
          user_id: string
        }
        Update: {
          custom_name?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_custom_names_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_drafts: {
        Row: {
          body: string
          thread_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          thread_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          thread_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_drafts_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_drafts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_likes: {
        Row: {
          created_at: string
          from_user_id: string
          to_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          from_user_id: string
          to_user_id: string
        }
        Update: {
          created_at?: string
          from_user_id?: string
          to_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_likes_from_user_id_fkey"
            columns: ["from_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_likes_to_user_id_fkey"
            columns: ["to_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_matches: {
        Row: {
          matched_at: string
          thread_id: string
          user_one: string
          user_two: string
        }
        ComputedFields: never
        Insert: {
          matched_at?: string
          thread_id: string
          user_one: string
          user_two: string
        }
        Update: {
          matched_at?: string
          thread_id?: string
          user_one?: string
          user_two?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_matches_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: true
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_matches_user_one_fkey"
            columns: ["user_one"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_matches_user_two_fkey"
            columns: ["user_two"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_size: number
          id: string
          media_type: string
          message_id: string
          storage_path: string
          uploaded: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_size: number
          id?: string
          media_type: string
          message_id: string
          storage_path: string
          uploaded?: boolean
        }
        Update: {
          created_at?: string
          file_name?: string
          file_size?: number
          id?: string
          media_type?: string
          message_id?: string
          storage_path?: string
          uploaded?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_reactions: {
        Row: {
          created_at: string
          emoji: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_shared_pins: {
        Row: {
          created_at: string
          message_id: string
          pinned_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          message_id: string
          pinned_by: string
        }
        Update: {
          created_at?: string
          message_id?: string
          pinned_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_shared_pins_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_message_shared_pins_pinned_by_fkey"
            columns: ["pinned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_user_pins: {
        Row: {
          created_at: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_user_pins_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_message_user_pins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_message_user_state: {
        Row: {
          created_at: string
          message_id: string
          undo_until: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          message_id: string
          undo_until: string
          user_id: string
        }
        Update: {
          created_at?: string
          message_id?: string
          undo_until?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_user_state_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_message_user_state_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          delete_undo_until: string | null
          deleted_by: string | null
          deleted_for_everyone_at: string | null
          delivered_at: string | null
          delivery_status: string
          edited_at: string | null
          forwarded_from_name: string | null
          forwarded_from_sent_at: string | null
          id: string
          message_type: string
          read_at: string | null
          reply_to_message_id: string | null
          thread_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          delete_undo_until?: string | null
          deleted_by?: string | null
          deleted_for_everyone_at?: string | null
          delivered_at?: string | null
          delivery_status?: string
          edited_at?: string | null
          forwarded_from_name?: string | null
          forwarded_from_sent_at?: string | null
          id?: string
          message_type?: string
          read_at?: string | null
          reply_to_message_id?: string | null
          thread_id?: string | null
          user_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          delete_undo_until?: string | null
          deleted_by?: string | null
          deleted_for_everyone_at?: string | null
          delivered_at?: string | null
          delivery_status?: string
          edited_at?: string | null
          forwarded_from_name?: string | null
          forwarded_from_sent_at?: string | null
          id?: string
          message_type?: string
          read_at?: string | null
          reply_to_message_id?: string | null
          thread_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_owner_fkey"
            columns: ["user_id", "conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "chat_messages_reply_to_message_id_fkey"
            columns: ["reply_to_message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_name_senders: {
        Row: {
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          thread_id: string
          user_id: string
        }
        Update: {
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_name_senders_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_preferences: {
        Row: {
          sort_order: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          sort_order?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          sort_order?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_thread_members: {
        Row: {
          joined_at: string
          last_read_at: string | null
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          last_read_at?: string | null
          thread_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          last_read_at?: string | null
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_thread_members_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_thread_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_threads: {
        Row: {
          created_at: string
          created_by: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_threads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      identity_recovery_codes: {
        Row: {
          claim_id: string | null
          claimed_at: string | null
          code_hash: string
          created_at: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claim_id?: string | null
          claimed_at?: string | null
          code_hash: string
          created_at?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          claim_id?: string | null
          claimed_at?: string | null
          code_hash?: string
          created_at?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "identity_recovery_codes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      identity_request_limits: {
        Row: {
          request_count: number
          request_key: string
          updated_at: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          request_count?: number
          request_key: string
          updated_at?: string
          window_started_at?: string
        }
        Update: {
          request_count?: number
          request_key?: string
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      profile_details: {
        Row: {
          answer_one: string
          answer_three: string
          answer_two: string
          children: string
          city: string
          date_of_birth: string | null
          drinking: string
          education: string
          exercise: string
          family_plans: string
          gender: string
          height_cm: number | null
          interests: string[]
          occupation: string
          pets: string
          prompt_one: string
          prompt_three: string
          prompt_two: string
          pronouns: string
          relationship_goal: string
          religion: string
          smoking: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer_one?: string
          answer_three?: string
          answer_two?: string
          children?: string
          city?: string
          date_of_birth?: string | null
          drinking?: string
          education?: string
          exercise?: string
          family_plans?: string
          gender?: string
          height_cm?: number | null
          interests?: string[]
          occupation?: string
          pets?: string
          prompt_one?: string
          prompt_three?: string
          prompt_two?: string
          pronouns?: string
          relationship_goal?: string
          religion?: string
          smoking?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answer_one?: string
          answer_three?: string
          answer_two?: string
          children?: string
          city?: string
          date_of_birth?: string | null
          drinking?: string
          education?: string
          exercise?: string
          family_plans?: string
          gender?: string
          height_cm?: number | null
          interests?: string[]
          occupation?: string
          pets?: string
          prompt_one?: string
          prompt_three?: string
          prompt_two?: string
          pronouns?: string
          relationship_goal?: string
          religion?: string
          smoking?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_details_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_gallery: {
        Row: {
          created_at: string
          file_name: string
          file_size: number
          id: string
          media_type: string
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_size: number
          id?: string
          media_type: string
          storage_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_size?: number
          id?: string
          media_type?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_gallery_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_visit_preferences: {
        Row: {
          anonymous_browsing: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anonymous_browsing?: boolean
          user_id: string
        }
        Update: {
          anonymous_browsing?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_visit_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_visits: {
        Row: {
          id: string
          is_anonymous: boolean
          owner_id: string
          visited_at: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          is_anonymous: boolean
          owner_id: string
          visited_at?: string
          visitor_id: string
        }
        Update: {
          id?: string
          is_anonymous?: boolean
          owner_id?: string
          visited_at?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_visits_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_visits_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          bio: string
          chatiamu_id: string
          created_at: string
          display_name: string
          id: string
          is_discoverable: boolean
          updated_at: string
          username: string
          username_changed_at: string | null
          username_search_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          bio?: string
          chatiamu_id?: string
          created_at?: string
          display_name: string
          id: string
          is_discoverable?: boolean
          updated_at?: string
          username: string
          username_changed_at?: string | null
          username_search_enabled?: boolean
        }
        Update: {
          avatar_path?: string | null
          bio?: string
          chatiamu_id?: string
          created_at?: string
          display_name?: string
          id?: string
          is_discoverable?: boolean
          updated_at?: string
          username?: string
          username_changed_at?: string | null
          username_search_enabled?: boolean
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      chat_add_attachment: {
        Args: {
          _file_name: string
          _file_size: number
          _media_type: string
          _message_id: string
          _storage_path: string
        }
        Returns: string
      }
      chat_add_attachment_for_actor: {
        Args: {
          _actor_id: string
          _file_name: string
          _file_size: number
          _media_type: string
          _message_id: string
          _storage_path: string
        }
        Returns: string
      }
      chat_can_select_message: {
        Args: { _message_id: string }
        Returns: boolean
      }
      chat_create_message: {
        Args: {
          _body: string
          _forwarded_from_name?: string
          _forwarded_from_sent_at?: string
          _message_id: string
          _message_type?: string
          _reply_to_message_id?: string
          _thread_id: string
        }
        Returns: string
      }
      chat_create_message_for_actor: {
        Args: {
          _actor_id: string
          _body: string
          _forwarded_from_name?: string
          _forwarded_from_sent_at?: string
          _message_id: string
          _message_type?: string
          _reply_to_message_id?: string
          _thread_id: string
        }
        Returns: string
      }
      chat_delete_message: {
        Args: { _message_id: string; _scope: string }
        Returns: string
      }
      chat_delete_message_for_actor: {
        Args: { _actor_id: string; _message_id: string; _scope: string }
        Returns: string
      }
      chat_edit_message: {
        Args: { _body: string; _message_id: string }
        Returns: undefined
      }
      chat_edit_message_for_actor: {
        Args: { _actor_id: string; _body: string; _message_id: string }
        Returns: undefined
      }
      chat_emit_thread_change: {
        Args: { _thread_id: string }
        Returns: undefined
      }
      chat_emit_user_change: { Args: { _user_id: string }; Returns: undefined }
      chat_finalize_attachment: {
        Args: { _attachment_id: string }
        Returns: undefined
      }
      chat_finalize_attachment_for_actor: {
        Args: { _actor_id: string; _attachment_id: string }
        Returns: undefined
      }
      chat_get_pending_deletions: {
        Args: Record<PropertyKey, never>
        Returns: {
          delete_scope: string
          message_id: string
          thread_id: string
          undo_until: string
        }[]
      }
      chat_get_pending_deletions_for_actor: {
        Args: { _actor_id: string }
        Returns: {
          delete_scope: string
          message_id: string
          thread_id: string
          undo_until: string
        }[]
      }
      chat_is_sender_message: {
        Args: { _message_id: string }
        Returns: boolean
      }
      chat_like_member: {
        Args: { _target_user_id: string }
        Returns: {
          matched: boolean
          thread_id: string
        }[]
      }
      chat_like_member_for_actor: {
        Args: { _actor_id: string; _target_user_id: string }
        Returns: {
          matched: boolean
          thread_id: string
        }[]
      }
      chat_load_names_for_actor: {
        Args: { _actor_id: string }
        Returns: {
          can_customize: boolean
          custom_name: string
          thread_id: string
        }[]
      }
      chat_mark_thread_delivered: {
        Args: { _thread_id: string }
        Returns: undefined
      }
      chat_mark_thread_delivered_for_actor: {
        Args: { _actor_id: string; _thread_id: string }
        Returns: undefined
      }
      chat_mark_thread_read: {
        Args: { _thread_id: string }
        Returns: undefined
      }
      chat_mark_thread_read_for_actor: {
        Args: { _actor_id: string; _thread_id: string }
        Returns: undefined
      }
      chat_remove_attachment: {
        Args: { _attachment_id: string }
        Returns: undefined
      }
      chat_remove_attachment_for_actor: {
        Args: { _actor_id: string; _attachment_id: string }
        Returns: undefined
      }
      chat_save_name_for_actor: {
        Args: { _actor_id: string; _name: string; _thread_id: string }
        Returns: undefined
      }
      chat_set_message_pin: {
        Args: { _message_id: string; _pinned: boolean; _scope: string }
        Returns: undefined
      }
      chat_set_message_pin_for_actor: {
        Args: {
          _actor_id: string
          _message_id: string
          _pinned: boolean
          _scope: string
        }
        Returns: undefined
      }
      chat_toggle_reaction: {
        Args: { _active: boolean; _emoji: string; _message_id: string }
        Returns: undefined
      }
      chat_toggle_reaction_for_actor: {
        Args: {
          _active: boolean
          _actor_id: string
          _emoji: string
          _message_id: string
        }
        Returns: undefined
      }
      chat_undo_message_deletion: {
        Args: { _message_id: string; _scope: string }
        Returns: boolean
      }
      chat_undo_message_deletion_for_actor: {
        Args: { _actor_id: string; _message_id: string; _scope: string }
        Returns: boolean
      }
      identity_claim_recovery_code: {
        Args: { _claim_id: string; _code_hash: string; _username: string }
        Returns: {
          user_id: string
        }[]
      }
      identity_consume_rate_limit: {
        Args: {
          _maximum: number
          _request_key: string
          _window_seconds: number
        }
        Returns: boolean
      }
      identity_finish_recovery_code: {
        Args: { _claim_id: string }
        Returns: boolean
      }
      identity_generate_chatiamu_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      identity_get_member_profile: {
        Args: { _chatiamu_id: string; _viewer_id: string }
        Returns: {
          avatar_path: string
          bio: string
          can_like: boolean
          chatiamu_id: string
          display_name: string
          is_liked: boolean
          is_matched: boolean
          is_self: boolean
          match_thread_id: string
          username: string
          username_search_enabled: boolean
        }[]
      }
      identity_is_reserved_username: {
        Args: { _username: string }
        Returns: boolean
      }
      identity_like_member: {
        Args: { _target_chatiamu_id: string }
        Returns: {
          matched: boolean
          thread_id: string
        }[]
      }
      identity_like_member_for_actor: {
        Args: { _actor_id: string; _target_chatiamu_id: string }
        Returns: {
          matched: boolean
          thread_id: string
        }[]
      }
      identity_release_recovery_code: {
        Args: { _claim_id: string }
        Returns: undefined
      }
      identity_search_member: {
        Args: { _query: string; _viewer_id: string }
        Returns: {
          avatar_path: string
          bio: string
          can_like: boolean
          chatiamu_id: string
          display_name: string
          is_liked: boolean
          is_matched: boolean
          is_self: boolean
          match_thread_id: string
          username: string
          username_search_enabled: boolean
        }[]
      }
      identity_store_recovery_code: {
        Args: { _code_hash: string }
        Returns: undefined
      }
      identity_store_recovery_code_for_user: {
        Args: { _code_hash: string; _user_id: string }
        Returns: undefined
      }
      profile_list_visitors_for_actor: {
        Args: { _actor_id: string; _newest_first?: boolean; _offset?: number }
        Returns: {
          avatar_path: string
          chatiamu_id: string
          display_name: string
          is_anonymous: boolean
          visit_id: string
          visited_at: string
        }[]
      }
      profile_record_visit_for_actor: {
        Args: { _actor_id: string; _target_chatiamu_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
