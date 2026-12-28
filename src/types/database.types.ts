
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "age_groups": {
                  Row: {
                    "archived_at": string | null,"code": string,"created_at": string,"description": string | null,"gender_scope": Database["public"]['Enums']["team_gender"],"id": string,"name_el": string,"name_en": string,"organization_id": string,"sort_order": number,"training_profile": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"code": string,"created_at"?: string,"description"?: string | null,"gender_scope": Database["public"]['Enums']["team_gender"],"id"?: string,"name_el": string,"name_en": string,"organization_id": string,"sort_order"?: number,"training_profile"?: string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"code"?: string,"created_at"?: string,"description"?: string | null,"gender_scope"?: Database["public"]['Enums']["team_gender"],"id"?: string,"name_el"?: string,"name_en"?: string,"organization_id"?: string,"sort_order"?: number,"training_profile"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "age_groups_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_conversations": {
                  Row: {
                    "context": string,"created_at": string,"id": string,"organization_id": string,"owner_id": string,"team_season_id": string | null,"title": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "context": string,"created_at"?: string,"id"?: string,"organization_id": string,"owner_id"?: string,"team_season_id"?: string | null,"title"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "context"?: string,"created_at"?: string,"id"?: string,"organization_id"?: string,"owner_id"?: string,"team_season_id"?: string | null,"title"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_conversations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_conversations_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_conversations_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_messages": {
                  Row: {
                    "content": NonNullable<Json>,"conversation_id": string,"created_at": string,"id": number,"meta": Json | null,"model": string | null,"role": string,"usage": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content": NonNullable<Json>,"conversation_id": string,"created_at"?: string,"id"?: never,"meta"?: Json | null,"model"?: string | null,"role": string,"usage"?: Json | null
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"conversation_id"?: string,"created_at"?: string,"id"?: never,"meta"?: Json | null,"model"?: string | null,"role"?: string,"usage"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_tool_calls": {
                  Row: {
                    "actor_id": string,"allowed": boolean,"context": string,"conversation_id": string | null,"created_at": string,"denial_reason": string | null,"duration_ms": number | null,"id": number,"input": Json | null,"organization_id": string,"result_summary": Json | null,"tool": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string,"allowed": boolean,"context": string,"conversation_id"?: string | null,"created_at"?: string,"denial_reason"?: string | null,"duration_ms"?: number | null,"id"?: never,"input"?: Json | null,"organization_id": string,"result_summary"?: Json | null,"tool": string
                  }
                  Update: {
                    "actor_id"?: string,"allowed"?: boolean,"context"?: string,"conversation_id"?: string | null,"created_at"?: string,"denial_reason"?: string | null,"duration_ms"?: number | null,"id"?: never,"input"?: Json | null,"organization_id"?: string,"result_summary"?: Json | null,"tool"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_tool_calls_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_tool_calls_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_tool_calls_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"announcement_targets": {
                  Row: {
                    "announcement_id": string,"team_season_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement_id": string,"team_season_id": string
                  }
                  Update: {
                    "announcement_id"?: string,"team_season_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcement_targets_announcement_id_fkey"
      columns: ["announcement_id"]
isOneToOne: false
      referencedRelation: "announcements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcement_targets_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"announcements": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"expires_at": string | null,"id": string,"organization_id": string,"pinned": boolean,"published_at": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"organization_id": string,"pinned"?: boolean,"published_at"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"organization_id"?: string,"pinned"?: boolean,"published_at"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcements_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcements_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"athlete_team_assignments": {
                  Row: {
                    "athlete_id": string,"cap_number": number | null,"created_at": string,"ends_on": string | null,"id": string,"organization_id": string,"roster_role": Database["public"]['Enums']["roster_role"],"starts_on": string,"team_season_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"cap_number"?: number | null,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"organization_id"?: string,"roster_role"?: Database["public"]['Enums']["roster_role"],"starts_on"?: string,"team_season_id": string,"updated_at"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"cap_number"?: number | null,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"organization_id"?: string,"roster_role"?: Database["public"]['Enums']["roster_role"],"starts_on"?: string,"team_season_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "athlete_team_assignments_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athletes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "athlete_team_assignments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "athlete_team_assignments_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"athletes": {
                  Row: {
                    "archived_at": string | null,"archived_by": string | null,"created_at": string,"created_by": string | null,"date_of_birth": string,"default_cap_number": number | null,"first_name": string,"id": string,"last_name": string,"organization_id": string,"photo_path": string | null,"position": Database["public"]['Enums']["playing_position"],"search_text": string | null,"status": Database["public"]['Enums']["athlete_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"archived_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"date_of_birth": string,"default_cap_number"?: number | null,"first_name": string,"id"?: string,"last_name": string,"organization_id": string,"photo_path"?: string | null,"position": Database["public"]['Enums']["playing_position"],"search_text"?: never,"status"?: Database["public"]['Enums']["athlete_status"],"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"archived_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"date_of_birth"?: string,"default_cap_number"?: number | null,"first_name"?: string,"id"?: string,"last_name"?: string,"organization_id"?: string,"photo_path"?: string | null,"position"?: Database["public"]['Enums']["playing_position"],"search_text"?: never,"status"?: Database["public"]['Enums']["athlete_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "athletes_archived_by_fkey"
      columns: ["archived_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "athletes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "athletes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"changed_fields": (string)[] | null,"id": number,"new_values": Json | null,"occurred_at": string,"old_values": Json | null,"organization_id": string | null,"record_id": string,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"changed_fields"?: (string)[] | null,"id"?: never,"new_values"?: Json | null,"occurred_at"?: string,"old_values"?: Json | null,"organization_id"?: string | null,"record_id": string,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"changed_fields"?: (string)[] | null,"id"?: never,"new_values"?: Json | null,"occurred_at"?: string,"old_values"?: Json | null,"organization_id"?: string | null,"record_id"?: string,"table_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_feeds": {
                  Row: {
                    "created_at": string,"last_used_at": string | null,"token_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"last_used_at"?: string | null,"token_hash": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"last_used_at"?: string | null,"token_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_feeds_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"competitions": {
                  Row: {
                    "archived_at": string | null,"birth_year_from": number | null,"birth_year_to": number | null,"cap_number_max": number,"cap_number_min": number,"created_at": string,"field_players": number,"gender": Database["public"]['Enums']["team_gender"],"goalkeeper_caps": (number)[],"id": string,"level": string,"name": string,"organization_id": string,"overtime_period_seconds": number | null,"overtime_periods": number | null,"overtime_rule": Database["public"]['Enums']["overtime_rule"],"period_seconds": number,"periods": number,"roster_max": number,"roster_min": number,"rules_notes": string | null,"season_id": string,"shootout_shooters": number | null,"timeouts_per_team": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"birth_year_from"?: number | null,"birth_year_to"?: number | null,"cap_number_max": number,"cap_number_min"?: number,"created_at"?: string,"field_players"?: number,"gender": Database["public"]['Enums']["team_gender"],"goalkeeper_caps"?: (number)[],"id"?: string,"level": string,"name": string,"organization_id"?: string,"overtime_period_seconds"?: number | null,"overtime_periods"?: number | null,"overtime_rule": Database["public"]['Enums']["overtime_rule"],"period_seconds": number,"periods": number,"roster_max": number,"roster_min": number,"rules_notes"?: string | null,"season_id": string,"shootout_shooters"?: number | null,"timeouts_per_team"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"birth_year_from"?: number | null,"birth_year_to"?: number | null,"cap_number_max"?: number,"cap_number_min"?: number,"created_at"?: string,"field_players"?: number,"gender"?: Database["public"]['Enums']["team_gender"],"goalkeeper_caps"?: (number)[],"id"?: string,"level"?: string,"name"?: string,"organization_id"?: string,"overtime_period_seconds"?: number | null,"overtime_periods"?: number | null,"overtime_rule"?: Database["public"]['Enums']["overtime_rule"],"period_seconds"?: number,"periods"?: number,"roster_max"?: number,"roster_min"?: number,"rules_notes"?: string | null,"season_id"?: string,"shootout_shooters"?: number | null,"timeouts_per_team"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "competitions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "competitions_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"data_imports": {
                  Row: {
                    "created_at": string,"created_by": string | null,"file_name": string | null,"id": string,"kind": string,"organization_id": string,"rows_imported": number,"rows_skipped": number,"rows_total": number,"team_season_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"file_name"?: string | null,"id"?: string,"kind": string,"organization_id": string,"rows_imported": number,"rows_skipped": number,"rows_total": number,"team_season_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"file_name"?: string | null,"id"?: string,"kind"?: string,"organization_id"?: string,"rows_imported"?: number,"rows_skipped"?: number,"rows_total"?: number,"team_season_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "data_imports_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "data_imports_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "data_imports_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"name_en": string | null,"organization_id": string,"sport": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"name_en"?: string | null,"organization_id": string,"sport"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"name_en"?: string | null,"organization_id"?: string,"sport"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "departments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"drill_categories": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"name_el": string,"name_en": string,"organization_id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"name_el": string,"name_en": string,"organization_id": string,"sort_order"?: number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"name_el"?: string,"name_en"?: string,"organization_id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "drill_categories_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"drill_category_links": {
                  Row: {
                    "category_id": string,"drill_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"drill_id": string
                  }
                  Update: {
                    "category_id"?: string,"drill_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "drill_category_links_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "drill_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "drill_category_links_drill_id_fkey"
      columns: ["drill_id"]
isOneToOne: false
      referencedRelation: "drills"
      referencedColumns: ["id"]
    }
                  ]
                },"drill_favorites": {
                  Row: {
                    "created_at": string,"drill_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"drill_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"drill_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "drill_favorites_drill_id_fkey"
      columns: ["drill_id"]
isOneToOne: false
      referencedRelation: "drills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "drill_favorites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"drills": {
                  Row: {
                    "archived_at": string | null,"coaching_notes": string | null,"created_at": string,"description": string | null,"difficulty": number,"duration_minutes": number | null,"equipment": (string)[],"id": string,"instructions": (string)[],"max_athletes": number | null,"min_athletes": number | null,"name": string,"objective": string | null,"organization_id": string,"owner_id": string | null,"search_text": string | null,"updated_at": string,"video_urls": (string)[],"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"coaching_notes"?: string | null,"created_at"?: string,"description"?: string | null,"difficulty"?: number,"duration_minutes"?: number | null,"equipment"?: (string)[],"id"?: string,"instructions"?: (string)[],"max_athletes"?: number | null,"min_athletes"?: number | null,"name": string,"objective"?: string | null,"organization_id": string,"owner_id"?: string | null,"search_text"?: never,"updated_at"?: string,"video_urls"?: (string)[],"visibility"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"coaching_notes"?: string | null,"created_at"?: string,"description"?: string | null,"difficulty"?: number,"duration_minutes"?: number | null,"equipment"?: (string)[],"id"?: string,"instructions"?: (string)[],"max_athletes"?: number | null,"min_athletes"?: number | null,"name"?: string,"objective"?: string | null,"organization_id"?: string,"owner_id"?: string | null,"search_text"?: never,"updated_at"?: string,"video_urls"?: (string)[],"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "drills_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "drills_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ergo_results": {
                  Row: {
                    "athlete_id": string,"id": string,"note": string | null,"organization_id": string,"recorded_at": string,"recorded_by": string | null,"session_id": string,"team_season_id": string,"test_id": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"id"?: string,"note"?: string | null,"organization_id"?: string,"recorded_at"?: string,"recorded_by"?: string | null,"session_id": string,"team_season_id"?: string,"test_id": string,"value": number
                  }
                  Update: {
                    "athlete_id"?: string,"id"?: string,"note"?: string | null,"organization_id"?: string,"recorded_at"?: string,"recorded_by"?: string | null,"session_id"?: string,"team_season_id"?: string,"test_id"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ergo_results_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athletes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_results_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_results_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_results_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "ergo_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_results_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_results_test_id_fkey"
      columns: ["test_id"]
isOneToOne: false
      referencedRelation: "ergo_tests"
      referencedColumns: ["id"]
    }
                  ]
                },"ergo_session_tests": {
                  Row: {
                    "position": number,"session_id": string,"test_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "position"?: number,"session_id": string,"test_id": string
                  }
                  Update: {
                    "position"?: number,"session_id"?: string,"test_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ergo_session_tests_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "ergo_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_session_tests_test_id_fkey"
      columns: ["test_id"]
isOneToOne: false
      referencedRelation: "ergo_tests"
      referencedColumns: ["id"]
    }
                  ]
                },"ergo_sessions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"notes": string | null,"organization_id": string,"team_season_id": string,"test_date": string,"title": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"notes"?: string | null,"organization_id"?: string,"team_season_id": string,"test_date": string,"title"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"notes"?: string | null,"organization_id"?: string,"team_season_id"?: string,"test_date"?: string,"title"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ergo_sessions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_sessions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_sessions_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"ergo_targets": {
                  Row: {
                    "age_group_id": string,"basic_value": number | null,"id": string,"organization_id": string,"target_value": number,"test_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "age_group_id": string,"basic_value"?: number | null,"id"?: string,"organization_id"?: string,"target_value": number,"test_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "age_group_id"?: string,"basic_value"?: number | null,"id"?: string,"organization_id"?: string,"target_value"?: number,"test_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ergo_targets_age_group_id_fkey"
      columns: ["age_group_id"]
isOneToOne: false
      referencedRelation: "age_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_targets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_targets_test_id_fkey"
      columns: ["test_id"]
isOneToOne: false
      referencedRelation: "ergo_tests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_targets_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ergo_tests": {
                  Row: {
                    "archived_at": string | null,"better": string,"category": string,"code": string,"created_at": string,"created_by": string | null,"decimals": number,"id": string,"name_el": string,"name_en": string,"organization_id": string,"protocol": string | null,"sort_order": number,"unit": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"better": string,"category": string,"code": string,"created_at"?: string,"created_by"?: string | null,"decimals"?: number,"id"?: string,"name_el": string,"name_en": string,"organization_id": string,"protocol"?: string | null,"sort_order"?: number,"unit": string
                  }
                  Update: {
                    "archived_at"?: string | null,"better"?: string,"category"?: string,"code"?: string,"created_at"?: string,"created_by"?: string | null,"decimals"?: number,"id"?: string,"name_el"?: string,"name_en"?: string,"organization_id"?: string,"protocol"?: string | null,"sort_order"?: number,"unit"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ergo_tests_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ergo_tests_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"kb_notes": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"id": string,"organization_id": string,"search": unknown,"tags": (string)[],"title": string,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"body": string,"created_at"?: string,"id"?: string,"organization_id": string,"search"?: never,"tags"?: (string)[],"title": string,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"organization_id"?: string,"search"?: never,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kb_notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kb_notes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"kb_sources": {
                  Row: {
                    "abstract": string | null,"authors": NonNullable<Json>,"created_at": string,"created_by": string,"doi": string | null,"id": string,"is_open_access": boolean | null,"issue": string | null,"journal": string | null,"kind": string,"language": string | null,"note": string | null,"organization_id": string,"pages": string | null,"pmcid": string | null,"pmid": string | null,"search": unknown,"tags": (string)[],"title": string,"updated_at": string,"url": string | null,"verified_at": string | null,"verified_by": string | null,"visibility": string,"volume": string | null,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "abstract"?: string | null,"authors"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string,"doi"?: string | null,"id"?: string,"is_open_access"?: boolean | null,"issue"?: string | null,"journal"?: string | null,"kind"?: string,"language"?: string | null,"note"?: string | null,"organization_id": string,"pages"?: string | null,"pmcid"?: string | null,"pmid"?: string | null,"search"?: never,"tags"?: (string)[],"title": string,"updated_at"?: string,"url"?: string | null,"verified_at"?: string | null,"verified_by"?: string | null,"visibility"?: string,"volume"?: string | null,"year"?: number | null
                  }
                  Update: {
                    "abstract"?: string | null,"authors"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string,"doi"?: string | null,"id"?: string,"is_open_access"?: boolean | null,"issue"?: string | null,"journal"?: string | null,"kind"?: string,"language"?: string | null,"note"?: string | null,"organization_id"?: string,"pages"?: string | null,"pmcid"?: string | null,"pmid"?: string | null,"search"?: never,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"url"?: string | null,"verified_at"?: string | null,"verified_by"?: string | null,"visibility"?: string,"volume"?: string | null,"year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "kb_sources_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kb_sources_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"match_events": {
                  Row: {
                    "actor_athlete_id": string | null,"client_created_at": string | null,"clock_seconds": number | null,"created_at": string,"device_id": string | null,"goalkeeper_athlete_id": string | null,"id": string,"location_x": number | null,"location_y": number | null,"match_id": string,"notes": string | null,"organization_id": string,"period": number,"recorded_by": string | null,"secondary_athlete_id": string | null,"shot_outcome": Database["public"]['Enums']["shot_outcome"] | null,"side": Database["public"]['Enums']["team_side"],"situation": Database["public"]['Enums']["play_situation"] | null,"team_season_id": string,"type": Database["public"]['Enums']["match_event_type"],"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_athlete_id"?: string | null,"client_created_at"?: string | null,"clock_seconds"?: number | null,"created_at"?: string,"device_id"?: string | null,"goalkeeper_athlete_id"?: string | null,"id": string,"location_x"?: number | null,"location_y"?: number | null,"match_id": string,"notes"?: string | null,"organization_id"?: string,"period": number,"recorded_by"?: string | null,"secondary_athlete_id"?: string | null,"shot_outcome"?: Database["public"]['Enums']["shot_outcome"] | null,"side": Database["public"]['Enums']["team_side"],"situation"?: Database["public"]['Enums']["play_situation"] | null,"team_season_id"?: string,"type": Database["public"]['Enums']["match_event_type"],"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "actor_athlete_id"?: string | null,"client_created_at"?: string | null,"clock_seconds"?: number | null,"created_at"?: string,"device_id"?: string | null,"goalkeeper_athlete_id"?: string | null,"id"?: string,"location_x"?: number | null,"location_y"?: number | null,"match_id"?: string,"notes"?: string | null,"organization_id"?: string,"period"?: number,"recorded_by"?: string | null,"secondary_athlete_id"?: string | null,"shot_outcome"?: Database["public"]['Enums']["shot_outcome"] | null,"side"?: Database["public"]['Enums']["team_side"],"situation"?: Database["public"]['Enums']["play_situation"] | null,"team_season_id"?: string,"type"?: Database["public"]['Enums']["match_event_type"],"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_events_actor_athlete_id_fkey"
      columns: ["actor_athlete_id"]
isOneToOne: false
      referencedRelation: "athletes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_events_goalkeeper_athlete_id_fkey"
      columns: ["goalkeeper_athlete_id"]
isOneToOne: false
      referencedRelation: "athletes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_events_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_events_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_events_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_events_secondary_athlete_id_fkey"
      columns: ["secondary_athlete_id"]
isOneToOne: false
      referencedRelation: "athletes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_events_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_events_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"match_plan_players": {
                  Row: {
                    "athlete_id": string,"cap_number": number | null,"is_goalkeeper": boolean,"is_starter": boolean,"match_plan_id": string,"note": string | null,"organization_id": string,"team_season_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"cap_number"?: number | null,"is_goalkeeper"?: boolean,"is_starter"?: boolean,"match_plan_id": string,"note"?: string | null,"organization_id"?: string,"team_season_id"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"cap_number"?: number | null,"is_goalkeeper"?: boolean,"is_starter"?: boolean,"match_plan_id"?: string,"note"?: string | null,"organization_id"?: string,"team_season_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_plan_players_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athletes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_plan_players_match_plan_id_fkey"
      columns: ["match_plan_id"]
isOneToOne: false
      referencedRelation: "match_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_plan_players_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_plan_players_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"match_plans": {
                  Row: {
                    "created_at": string,"created_by": string | null,"finalized_at": string | null,"finalized_by": string | null,"id": string,"match_id": string,"name": string | null,"opponent_notes": string | null,"organization_id": string,"pre_match_notes": string | null,"status": Database["public"]['Enums']["match_plan_status"],"team_season_id": string,"updated_at": string,"version_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"finalized_at"?: string | null,"finalized_by"?: string | null,"id"?: string,"match_id": string,"name"?: string | null,"opponent_notes"?: string | null,"organization_id"?: string,"pre_match_notes"?: string | null,"status"?: Database["public"]['Enums']["match_plan_status"],"team_season_id"?: string,"updated_at"?: string,"version_no"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"finalized_at"?: string | null,"finalized_by"?: string | null,"id"?: string,"match_id"?: string,"name"?: string | null,"opponent_notes"?: string | null,"organization_id"?: string,"pre_match_notes"?: string | null,"status"?: Database["public"]['Enums']["match_plan_status"],"team_season_id"?: string,"updated_at"?: string,"version_no"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_plans_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_plans_finalized_by_fkey"
      columns: ["finalized_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_plans_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_plans_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_plans_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"match_roster": {
                  Row: {
                    "athlete_id": string,"cap_number": number,"id": string,"is_goalkeeper": boolean,"is_starter": boolean,"match_id": string,"organization_id": string,"team_season_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"cap_number": number,"id"?: string,"is_goalkeeper"?: boolean,"is_starter"?: boolean,"match_id": string,"organization_id"?: string,"team_season_id"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"cap_number"?: number,"id"?: string,"is_goalkeeper"?: boolean,"is_starter"?: boolean,"match_id"?: string,"organization_id"?: string,"team_season_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_roster_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athletes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_roster_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_roster_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_roster_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"matches": {
                  Row: {
                    "competition_id": string,"created_at": string,"created_by": string | null,"id": string,"is_home": boolean,"notes": string | null,"opponent_id": string,"opponent_score": number | null,"organization_id": string,"own_score": number | null,"period_scores": Json | null,"round_label": string | null,"starts_at": string,"stats_status": Database["public"]['Enums']["stats_status"],"status": Database["public"]['Enums']["match_status"],"team_season_id": string,"tracking_level": string,"updated_at": string,"venue_id": string | null,"venue_text": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "competition_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_home": boolean,"notes"?: string | null,"opponent_id": string,"opponent_score"?: number | null,"organization_id"?: string,"own_score"?: number | null,"period_scores"?: Json | null,"round_label"?: string | null,"starts_at": string,"stats_status"?: Database["public"]['Enums']["stats_status"],"status"?: Database["public"]['Enums']["match_status"],"team_season_id": string,"tracking_level"?: string,"updated_at"?: string,"venue_id"?: string | null,"venue_text"?: string | null
                  }
                  Update: {
                    "competition_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_home"?: boolean,"notes"?: string | null,"opponent_id"?: string,"opponent_score"?: number | null,"organization_id"?: string,"own_score"?: number | null,"period_scores"?: Json | null,"round_label"?: string | null,"starts_at"?: string,"stats_status"?: Database["public"]['Enums']["stats_status"],"status"?: Database["public"]['Enums']["match_status"],"team_season_id"?: string,"tracking_level"?: string,"updated_at"?: string,"venue_id"?: string | null,"venue_text"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "matches_competition_id_fkey"
      columns: ["competition_id"]
isOneToOne: false
      referencedRelation: "competitions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_opponent_id_fkey"
      columns: ["opponent_id"]
isOneToOne: false
      referencedRelation: "opponents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["id"]
    }
                  ]
                },"opponents": {
                  Row: {
                    "archived_at": string | null,"city": string | null,"club_name": string,"country": string | null,"created_at": string,"id": string,"notes": string | null,"organization_id": string,"short_name": string | null,"team_name": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"city"?: string | null,"club_name": string,"country"?: string | null,"created_at"?: string,"id"?: string,"notes"?: string | null,"organization_id": string,"short_name"?: string | null,"team_name"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"city"?: string | null,"club_name"?: string,"country"?: string | null,"created_at"?: string,"id"?: string,"notes"?: string | null,"organization_id"?: string,"short_name"?: string | null,"team_name"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opponents_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_members": {
                  Row: {
                    "created_at": string,"id": string,"invited_by": string | null,"organization_id": string,"role": Database["public"]['Enums']["org_role"],"status": Database["public"]['Enums']["member_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id": string,"role"?: Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["member_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id"?: string,"role"?: Database["public"]['Enums']["org_role"],"status"?: Database["public"]['Enums']["member_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_members_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organization_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organization_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "created_at": string,"default_locale": string,"id": string,"logo_path": string | null,"name": string,"name_en": string | null,"settings": NonNullable<Json>,"short_name": string,"slug": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_locale"?: string,"id"?: string,"logo_path"?: string | null,"name": string,"name_en"?: string | null,"settings"?: NonNullable<Json>,"short_name": string,"slug": string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"default_locale"?: string,"id"?: string,"logo_path"?: string | null,"name"?: string,"name_en"?: string | null,"settings"?: NonNullable<Json>,"short_name"?: string,"slug"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"plan_blocks": {
                  Row: {
                    "drill_id": string | null,"id": string,"minutes": number,"notes": string | null,"plan_id": string,"position": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "drill_id"?: string | null,"id"?: string,"minutes": number,"notes"?: string | null,"plan_id": string,"position": number,"title": string
                  }
                  Update: {
                    "drill_id"?: string | null,"id"?: string,"minutes"?: number,"notes"?: string | null,"plan_id"?: string,"position"?: number,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_blocks_drill_id_fkey"
      columns: ["drill_id"]
isOneToOne: false
      referencedRelation: "drills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_blocks_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "training_plans"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"created_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_admins_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_admins_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_settings": {
                  Row: {
                    "key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"full_name": string,"id": string,"last_seen_at": string | null,"locale": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"full_name"?: string,"id": string,"last_seen_at"?: string | null,"locale"?: string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"full_name"?: string,"id"?: string,"last_seen_at"?: string | null,"locale"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"season_targets": {
                  Row: {
                    "age_group_id": string | null,"created_at": string,"created_by": string | null,"ends_on": string,"id": string,"kind": string,"notes": string | null,"organization_id": string,"priority": string,"starts_on": string,"team_season_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "age_group_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_on": string,"id"?: string,"kind"?: string,"notes"?: string | null,"organization_id"?: string,"priority"?: string,"starts_on": string,"team_season_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "age_group_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_on"?: string,"id"?: string,"kind"?: string,"notes"?: string | null,"organization_id"?: string,"priority"?: string,"starts_on"?: string,"team_season_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "season_targets_age_group_id_fkey"
      columns: ["age_group_id"]
isOneToOne: false
      referencedRelation: "age_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "season_targets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "season_targets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "season_targets_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"seasons": {
                  Row: {
                    "created_at": string,"ends_on": string,"id": string,"name": string,"organization_id": string,"starts_on": string,"status": Database["public"]['Enums']["season_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_on": string,"id"?: string,"name": string,"organization_id": string,"starts_on": string,"status"?: Database["public"]['Enums']["season_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"ends_on"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"starts_on"?: string,"status"?: Database["public"]['Enums']["season_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seasons_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"session_blocks": {
                  Row: {
                    "drill_id": string | null,"id": string,"minutes": number,"notes": string | null,"organization_id": string,"position": number,"session_id": string,"team_season_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "drill_id"?: string | null,"id"?: string,"minutes": number,"notes"?: string | null,"organization_id"?: string,"position": number,"session_id": string,"team_season_id"?: string,"title": string
                  }
                  Update: {
                    "drill_id"?: string | null,"id"?: string,"minutes"?: number,"notes"?: string | null,"organization_id"?: string,"position"?: number,"session_id"?: string,"team_season_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_blocks_drill_id_fkey"
      columns: ["drill_id"]
isOneToOne: false
      referencedRelation: "drills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_blocks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_blocks_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "training_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_blocks_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"session_notes": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"id": string,"organization_id": string,"session_id": string,"team_season_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"body": string,"created_at"?: string,"id"?: string,"organization_id"?: string,"session_id": string,"team_season_id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"organization_id"?: string,"session_id"?: string,"team_season_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_notes_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_notes_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "training_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_notes_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"session_swim_sets": {
                  Row: {
                    "created_at": string,"distance": number,"id": string,"metres": number,"organization_id": string,"position": number,"reps": number,"rounds": number,"session_id": string,"team_season_id": string,"variant": string,"zone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"distance": number,"id"?: string,"metres"?: never,"organization_id"?: string,"position": number,"reps": number,"rounds"?: number,"session_id": string,"team_season_id"?: string,"variant"?: string,"zone"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"distance"?: number,"id"?: string,"metres"?: never,"organization_id"?: string,"position"?: number,"reps"?: number,"rounds"?: number,"session_id"?: string,"team_season_id"?: string,"variant"?: string,"zone"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_swim_sets_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_swim_sets_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "training_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_swim_sets_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"tactic_folders": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"organization_id": string,"owner_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"organization_id": string,"owner_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"owner_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tactic_folders_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tactic_folders_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tactic_frames": {
                  Row: {
                    "caption": string | null,"data": NonNullable<Json>,"duration_ms": number,"id": string,"position": number,"tactic_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "caption"?: string | null,"data": NonNullable<Json>,"duration_ms"?: number,"id"?: string,"position": number,"tactic_id": string
                  }
                  Update: {
                    "caption"?: string | null,"data"?: NonNullable<Json>,"duration_ms"?: number,"id"?: string,"position"?: number,"tactic_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tactic_frames_tactic_id_fkey"
      columns: ["tactic_id"]
isOneToOne: false
      referencedRelation: "tactics"
      referencedColumns: ["id"]
    }
                  ]
                },"tactic_links": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"match_plan_id": string | null,"note": string | null,"organization_id": string,"tactic_id": string,"team_season_id": string,"training_session_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"match_plan_id"?: string | null,"note"?: string | null,"organization_id"?: string,"tactic_id": string,"team_season_id"?: string,"training_session_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"match_plan_id"?: string | null,"note"?: string | null,"organization_id"?: string,"tactic_id"?: string,"team_season_id"?: string,"training_session_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tactic_links_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tactic_links_match_plan_id_fkey"
      columns: ["match_plan_id"]
isOneToOne: false
      referencedRelation: "match_plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tactic_links_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tactic_links_tactic_id_fkey"
      columns: ["tactic_id"]
isOneToOne: false
      referencedRelation: "tactics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tactic_links_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tactic_links_training_session_id_fkey"
      columns: ["training_session_id"]
isOneToOne: false
      referencedRelation: "training_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"tactics": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"description": string | null,"duplicated_from_id": string | null,"folder_id": string | null,"id": string,"name": string,"organization_id": string,"owner_id": string | null,"pool_length_m": number,"pool_width_m": number,"schema_version": number,"situation": string,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"description"?: string | null,"duplicated_from_id"?: string | null,"folder_id"?: string | null,"id"?: string,"name": string,"organization_id": string,"owner_id"?: string | null,"pool_length_m"?: number,"pool_width_m"?: number,"schema_version"?: number,"situation"?: string,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"description"?: string | null,"duplicated_from_id"?: string | null,"folder_id"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string,"owner_id"?: string | null,"pool_length_m"?: number,"pool_width_m"?: number,"schema_version"?: number,"situation"?: string,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tactics_duplicated_from_id_fkey"
      columns: ["duplicated_from_id"]
isOneToOne: false
      referencedRelation: "tactics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tactics_folder_id_fkey"
      columns: ["folder_id"]
isOneToOne: false
      referencedRelation: "tactic_folders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tactics_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tactics_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"team_seasons": {
                  Row: {
                    "created_at": string,"default_venue_id": string | null,"id": string,"label": string | null,"organization_id": string,"season_id": string,"team_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_venue_id"?: string | null,"id"?: string,"label"?: string | null,"organization_id"?: string,"season_id": string,"team_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"default_venue_id"?: string | null,"id"?: string,"label"?: string | null,"organization_id"?: string,"season_id"?: string,"team_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_seasons_default_venue_id_fkey"
      columns: ["default_venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_seasons_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_seasons_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_seasons_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"team_staff": {
                  Row: {
                    "created_at": string,"ends_on": string | null,"id": string,"organization_id": string,"role": Database["public"]['Enums']["staff_role"],"starts_on": string,"team_season_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_on"?: string | null,"id"?: string,"organization_id"?: string,"role": Database["public"]['Enums']["staff_role"],"starts_on"?: string,"team_season_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"ends_on"?: string | null,"id"?: string,"organization_id"?: string,"role"?: Database["public"]['Enums']["staff_role"],"starts_on"?: string,"team_season_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_staff_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_staff_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_staff_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"teams": {
                  Row: {
                    "age_group_id": string,"archived_at": string | null,"color": string | null,"created_at": string,"department_id": string,"gender": Database["public"]['Enums']["team_gender"],"id": string,"name": string,"name_en": string | null,"organization_id": string,"short_name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "age_group_id": string,"archived_at"?: string | null,"color"?: string | null,"created_at"?: string,"department_id": string,"gender": Database["public"]['Enums']["team_gender"],"id"?: string,"name": string,"name_en"?: string | null,"organization_id": string,"short_name": string,"updated_at"?: string
                  }
                  Update: {
                    "age_group_id"?: string,"archived_at"?: string | null,"color"?: string | null,"created_at"?: string,"department_id"?: string,"gender"?: Database["public"]['Enums']["team_gender"],"id"?: string,"name"?: string,"name_en"?: string | null,"organization_id"?: string,"short_name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "teams_age_group_id_fkey"
      columns: ["age_group_id"]
isOneToOne: false
      referencedRelation: "age_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teams_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "teams_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"training_attendance": {
                  Row: {
                    "athlete_id": string,"minutes_late": number | null,"organization_id": string,"reason": string | null,"recorded_at": string,"recorded_by": string | null,"rpe": number | null,"session_id": string,"status": Database["public"]['Enums']["attendance_status"],"team_season_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"minutes_late"?: number | null,"organization_id"?: string,"reason"?: string | null,"recorded_at"?: string,"recorded_by"?: string | null,"rpe"?: number | null,"session_id": string,"status": Database["public"]['Enums']["attendance_status"],"team_season_id"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"minutes_late"?: number | null,"organization_id"?: string,"reason"?: string | null,"recorded_at"?: string,"recorded_by"?: string | null,"rpe"?: number | null,"session_id"?: string,"status"?: Database["public"]['Enums']["attendance_status"],"team_season_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_attendance_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athletes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_attendance_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_attendance_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_attendance_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "training_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_attendance_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"training_group_members": {
                  Row: {
                    "athlete_id": string,"group_id": string,"team_season_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "athlete_id": string,"group_id": string,"team_season_id"?: string
                  }
                  Update: {
                    "athlete_id"?: string,"group_id"?: string,"team_season_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_group_members_athlete_id_fkey"
      columns: ["athlete_id"]
isOneToOne: false
      referencedRelation: "athletes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_group_members_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "training_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_group_members_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"training_groups": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"name": string,"notes": string | null,"organization_id": string,"sort_order": number,"team_season_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"name": string,"notes"?: string | null,"organization_id"?: string,"sort_order"?: number,"team_season_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"name"?: string,"notes"?: string | null,"organization_id"?: string,"sort_order"?: number,"team_season_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_groups_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_groups_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"training_plans": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"name": string,"organization_id": string,"owner_id": string | null,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name": string,"organization_id": string,"owner_id"?: string | null,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string,"owner_id"?: string | null,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_plans_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_plans_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"training_series": {
                  Row: {
                    "created_at": string,"created_by": string | null,"end_time": string,"id": string,"objectives": string | null,"organization_id": string,"start_time": string,"starts_on": string,"team_season_id": string,"title": string | null,"until": string,"updated_at": string,"venue_id": string | null,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"end_time": string,"id"?: string,"objectives"?: string | null,"organization_id"?: string,"start_time": string,"starts_on": string,"team_season_id": string,"title"?: string | null,"until": string,"updated_at"?: string,"venue_id"?: string | null,"weekdays": (number)[]
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"end_time"?: string,"id"?: string,"objectives"?: string | null,"organization_id"?: string,"start_time"?: string,"starts_on"?: string,"team_season_id"?: string,"title"?: string | null,"until"?: string,"updated_at"?: string,"venue_id"?: string | null,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_series_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_series_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_series_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_series_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["id"]
    }
                  ]
                },"training_session_staff": {
                  Row: {
                    "organization_id": string,"role": Database["public"]['Enums']["staff_role"],"session_id": string,"team_season_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "organization_id"?: string,"role": Database["public"]['Enums']["staff_role"],"session_id": string,"team_season_id"?: string,"user_id": string
                  }
                  Update: {
                    "organization_id"?: string,"role"?: Database["public"]['Enums']["staff_role"],"session_id"?: string,"team_season_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_session_staff_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_session_staff_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "training_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_session_staff_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_session_staff_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"training_sessions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"ends_at": string,"focus": (string)[],"id": string,"intensity": number | null,"is_series_exception": boolean,"objectives": string | null,"organization_id": string,"rating": number | null,"series_id": string | null,"starts_at": string,"status": Database["public"]['Enums']["session_status"],"team_season_id": string,"title": string | null,"updated_at": string,"venue_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at": string,"focus"?: (string)[],"id"?: string,"intensity"?: number | null,"is_series_exception"?: boolean,"objectives"?: string | null,"organization_id"?: string,"rating"?: number | null,"series_id"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["session_status"],"team_season_id": string,"title"?: string | null,"updated_at"?: string,"venue_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string,"focus"?: (string)[],"id"?: string,"intensity"?: number | null,"is_series_exception"?: boolean,"objectives"?: string | null,"organization_id"?: string,"rating"?: number | null,"series_id"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["session_status"],"team_season_id"?: string,"title"?: string | null,"updated_at"?: string,"venue_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_sessions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_sessions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_sessions_series_id_fkey"
      columns: ["series_id"]
isOneToOne: false
      referencedRelation: "training_series"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_sessions_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_sessions_venue_id_fkey"
      columns: ["venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["id"]
    }
                  ]
                },"training_weeks": {
                  Row: {
                    "age_group_id": string | null,"games": number,"id": string,"is_manual": boolean,"load": number,"notes": string | null,"organization_id": string,"phase": string,"swim_long": number,"swim_short": number,"tactics": number,"team_season_id": string,"technique": number,"updated_at": string,"week_start": string,"z1": number,"z2": number,"z3": number,"z4": number,"z5": number
                  }
                  ComputedFields: never
                  Insert: {
                    "age_group_id"?: string | null,"games": number,"id"?: string,"is_manual"?: boolean,"load": number,"notes"?: string | null,"organization_id"?: string,"phase": string,"swim_long": number,"swim_short": number,"tactics": number,"team_season_id": string,"technique": number,"updated_at"?: string,"week_start": string,"z1": number,"z2": number,"z3": number,"z4": number,"z5": number
                  }
                  Update: {
                    "age_group_id"?: string | null,"games"?: number,"id"?: string,"is_manual"?: boolean,"load"?: number,"notes"?: string | null,"organization_id"?: string,"phase"?: string,"swim_long"?: number,"swim_short"?: number,"tactics"?: number,"team_season_id"?: string,"technique"?: number,"updated_at"?: string,"week_start"?: string,"z1"?: number,"z2"?: number,"z3"?: number,"z4"?: number,"z5"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_weeks_age_group_id_fkey"
      columns: ["age_group_id"]
isOneToOne: false
      referencedRelation: "age_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_weeks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_weeks_team_season_id_fkey"
      columns: ["team_season_id"]
isOneToOne: false
      referencedRelation: "team_seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"training_zones": {
                  Row: {
                    "code": string,"content_el": string | null,"content_en": string | null,"hr_text": string | null,"id": string,"lactate_text": string | null,"name_el": string,"name_en": string,"organization_id": string,"pace_ratio_fast": number | null,"pace_ratio_slow": number | null,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"content_el"?: string | null,"content_en"?: string | null,"hr_text"?: string | null,"id"?: string,"lactate_text"?: string | null,"name_el": string,"name_en": string,"organization_id": string,"pace_ratio_fast"?: number | null,"pace_ratio_slow"?: number | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"content_el"?: string | null,"content_en"?: string | null,"hr_text"?: string | null,"id"?: string,"lactate_text"?: string | null,"name_el"?: string,"name_en"?: string,"organization_id"?: string,"pace_ratio_fast"?: number | null,"pace_ratio_slow"?: number | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_zones_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"venues": {
                  Row: {
                    "address": string | null,"archived_at": string | null,"created_at": string,"id": string,"is_home": boolean,"name": string,"organization_id": string,"pool_length_m": number | null,"pool_width_m": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"archived_at"?: string | null,"created_at"?: string,"id"?: string,"is_home"?: boolean,"name": string,"organization_id": string,"pool_length_m"?: number | null,"pool_width_m"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"archived_at"?: string | null,"created_at"?: string,"id"?: string,"is_home"?: boolean,"name"?: string,"organization_id"?: string,"pool_length_m"?: number | null,"pool_width_m"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "venues_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_athletes_to_team_season":
{ Args: { "p_athlete_ids": (string)[],"p_role"?: Database["public"]['Enums']["roster_role"],"p_team_season_id": string }; Returns: number
                           },
"apply_plan_to_session":
{ Args: { "p_plan_id": string,"p_session_id": string }; Returns: number
                           },
"calendar_feed":
{ Args: { "p_token": string }; Returns: {
              "ends_at": string,"id": string,"kind": string,"location": string,"starts_at": string,"status": string,"team": string,"title": string,"updated_at": string
            }[]
                           },
"cancel_series_from":
{ Args: { "p_from": string,"p_series_id": string }; Returns: number
                           },
"copy_training_week":
{ Args: { "p_from_monday": string,"p_team_season_id": string,"p_to_monday": string }; Returns: number
                           },
"create_athlete_with_assignment":
{ Args: { "p_date_of_birth": string,"p_default_cap_number"?: number,"p_first_name": string,"p_last_name": string,"p_position": Database["public"]['Enums']["playing_position"],"p_roster_role"?: Database["public"]['Enums']["roster_role"],"p_status"?: Database["public"]['Enums']["athlete_status"],"p_team_season_id": string }; Returns: string
                           },
"create_calendar_feed":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"create_ergo_session":
{ Args: { "p_notes": string,"p_team_season_id": string,"p_test_date": string,"p_test_ids": (string)[],"p_title": string }; Returns: string
                           },
"create_match_plan_version":
{ Args: { "p_from_plan_id"?: string,"p_match_id": string,"p_name"?: string }; Returns: string
                           },
"create_training_series":
{ Args: { "p_end_time": string,"p_objectives"?: string,"p_start_time": string,"p_starts_on": string,"p_team_season_id": string,"p_title"?: string,"p_until": string,"p_venue_id"?: string,"p_weekdays": (number)[] }; Returns: number
                           },
"finalize_match_plan":
{ Args: { "p_plan_id": string }; Returns: Json
                           },
"import_athletes":
{ Args: { "p_file_name"?: string,"p_rows": Json,"p_team_season_id": string }; Returns: Json
                           },
"move_athletes":
{ Args: { "p_assignment_ids": (string)[],"p_on"?: string,"p_target_team_season_id": string }; Returns: number
                           },
"publish_announcement":
{ Args: { "p_body": string,"p_expires_at"?: string,"p_organization_id": string,"p_pinned"?: boolean,"p_team_season_ids"?: (string)[],"p_title": string }; Returns: string
                           },
"reopen_match_plan":
{ Args: { "p_plan_id": string }; Returns: undefined
                           },
"reopen_match_stats":
{ Args: { "p_match_id": string }; Returns: undefined
                           },
"rollover_team_season":
{ Args: { "p_copy_roster"?: boolean,"p_copy_staff"?: boolean,"p_from_team_season_id": string,"p_to_season_id": string }; Returns: Json
                           },
"save_drill":
{ Args: { "p_category_ids": (string)[],"p_drill": Json,"p_id": string,"p_organization_id": string }; Returns: string
                           },
"save_match_plan":
{ Args: { "p_match_id": string,"p_opponent_notes": string,"p_players": Json,"p_pre_match_notes": string }; Returns: string
                           },
"save_match_plan_version":
{ Args: { "p_name": string,"p_opponent_notes": string,"p_plan_id": string,"p_players": Json,"p_pre_match_notes": string }; Returns: string
                           },
"save_session_blocks":
{ Args: { "p_blocks": Json,"p_session_id": string }; Returns: number
                           },
"save_session_swim_sets":
{ Args: { "p_session_id": string,"p_sets": Json }; Returns: number
                           },
"save_tactic":
{ Args: { "p_frames": Json,"p_id": string,"p_meta": Json,"p_organization_id": string }; Returns: string
                           },
"save_training_plan":
{ Args: { "p_blocks": Json,"p_description": string,"p_id": string,"p_name": string,"p_organization_id": string,"p_visibility": string }; Returns: string
                           },
"search_knowledge":
{ Args: { "p_limit"?: number,"p_org": string,"p_query": string }; Returns: {
              "doi": string,"id": string,"kind": string,"rank": number,"snippet": string,"title": string,"year": number
            }[]
                           },
"start_live_match":
{ Args: { "p_match_id": string }; Returns: number
                           },
"validate_match_plan":
{ Args: { "p_plan_id": string }; Returns: Json
                           },
"verify_match_stats":
{ Args: { "p_match_id": string }; Returns: Json
                           },
"void_match_event":
{ Args: { "p_event_id": string,"p_reason"?: string }; Returns: undefined
                           }
          }
          Enums: {
            "athlete_status": "active"|"injured"|"inactive"|"left_club","attendance_status": "present"|"absent"|"excused"|"late","match_event_type": "shot"|"steal"|"turnover"|"exclusion"|"penalty_foul"|"timeout"|"substitution"|"goalkeeper_change","match_plan_status": "draft"|"final","match_status": "scheduled"|"live"|"finished"|"postponed"|"cancelled","member_status": "invited"|"active"|"suspended","org_role": "club_admin"|"member","overtime_rule": "none"|"extra_periods"|"penalty_shootout"|"extra_periods_then_shootout","play_situation": "even"|"man_up"|"man_down"|"counterattack"|"penalty","playing_position": "goalkeeper"|"centre_forward"|"centre_back"|"driver"|"wing"|"utility","roster_role": "regular"|"guest"|"trial","season_status": "planned"|"active"|"archived","session_status": "scheduled"|"completed"|"cancelled","shot_outcome": "goal"|"saved"|"missed"|"blocked"|"post","staff_role": "head_coach"|"assistant_coach"|"analyst","stats_status": "not_tracked"|"in_progress"|"pending_review"|"verified","team_gender": "female"|"male"|"mixed","team_side": "own"|"opponent"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "athlete_status": ["active", "injured", "inactive", "left_club"],"attendance_status": ["present", "absent", "excused", "late"],"match_event_type": ["shot", "steal", "turnover", "exclusion", "penalty_foul", "timeout", "substitution", "goalkeeper_change"],"match_plan_status": ["draft", "final"],"match_status": ["scheduled", "live", "finished", "postponed", "cancelled"],"member_status": ["invited", "active", "suspended"],"org_role": ["club_admin", "member"],"overtime_rule": ["none", "extra_periods", "penalty_shootout", "extra_periods_then_shootout"],"play_situation": ["even", "man_up", "man_down", "counterattack", "penalty"],"playing_position": ["goalkeeper", "centre_forward", "centre_back", "driver", "wing", "utility"],"roster_role": ["regular", "guest", "trial"],"season_status": ["planned", "active", "archived"],"session_status": ["scheduled", "completed", "cancelled"],"shot_outcome": ["goal", "saved", "missed", "blocked", "post"],"staff_role": ["head_coach", "assistant_coach", "analyst"],"stats_status": ["not_tracked", "in_progress", "pending_review", "verified"],"team_gender": ["female", "male", "mixed"],"team_side": ["own", "opponent"]
          }
        }
} as const
