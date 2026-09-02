// ============================================================
// DB 타입.
//
// 2026-08-11 에 실제 DB(information_schema)와 기계적으로 대조해서
// 9개 테이블의 컬럼명·개수·nullable 이 전부 일치함을 확인했습니다.
// 마이그레이션을 고치면 여기도 같이 고쳐 주세요.
//
// 2026-08-18 회원 탈퇴(20260818071220_delete_account.sql)로 네 컬럼이 nullable 이
// 됐습니다 — groups.created_by · decision_plans.created_by · options.created_by ·
// events.owner_id. 사람이 탈퇴해도 모임의 기록은 남기려고 on delete set null 로
// 바꾼 것입니다. Row 만 `| null` 이고 Insert/Update 는 필수로 두었습니다.
// 앱이 일부러 주인 없는 행을 만들 일은 없기 때문입니다.
//
// 다시 생성하려면:
//   supabase gen types typescript --linked > src/types/database.ts
//
// 단, 생성 결과를 그대로 쓰지 말고 아래 두 가지는 되살려야 합니다.
// 일부러 다르게 둔 부분입니다.
//
//  (1) option_vote_counts · plan_vote_progress 의 컬럼을 non-null 로 둡니다.
//      Postgres 는 뷰 컬럼의 non-null 을 증명하지 못해 전부 nullable 로 보고하지만,
//      실제 뷰는 count(*) / coalesce(sum(...), 0) / exists / NOT NULL 컬럼만 내보내므로
//      런타임에 null 이 될 수 없습니다.
//
//  (2) 서버 전용 함수(resolve_plan, confirm_plan_option, resolve_due_plans,
//      enqueue_* 등)는 Functions 에 넣지 않습니다.
//      authenticated 에서 EXECUTE 를 회수했으므로 앱에서 부르면 403 입니다.
//      타입에 없어야 실수로 호출하는 코드가 컴파일 단계에서 걸립니다.
//
// 그리고 kind/status/role 같은 CHECK 제약 컬럼은 생성기가 string 으로 뱉지만
// 여기서는 파일 하단의 리터럴 유니온으로 좁혀 둡니다 (오타를 잡기 위해).
// ============================================================

export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          nickname: string;
          avatar_url: string | null;
          /** 무관용 정책에 동의한 시각. 로그인 화면 체크박스가 채운다. */
          terms_agreed_at: string | null;
          /** 동의한 약관 버전 (src/lib/legal.ts 의 TERMS_VERSION). */
          terms_version: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          nickname: string;
          avatar_url?: string | null;
          terms_agreed_at?: string | null;
          terms_version?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          nickname?: string;
          avatar_url?: string | null;
          terms_agreed_at?: string | null;
          terms_version?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };

      groups: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          invite_code: string;
          /** 모임 대표 이미지. 공개 버킷 group-images 의 URL (없으면 이니셜로 그린다) */
          image_url: string | null;
          plan: GroupPlan;
          /** 만든 사람이 탈퇴하면 null (= 「알 수 없음」). Insert 에서는 여전히 필수. */
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          invite_code?: string;
          image_url?: string | null;
          plan?: GroupPlan;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          invite_code?: string;
          image_url?: string | null;
          plan?: GroupPlan;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'groups_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };

      group_members: {
        Row: {
          group_id: string;
          user_id: string;
          role: GroupRole;
          joined_at: string;
        };
        Insert: {
          group_id: string;
          user_id: string;
          role?: GroupRole;
          joined_at?: string;
        };
        Update: {
          group_id?: string;
          user_id?: string;
          role?: GroupRole;
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'group_members_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };

      decision_plans: {
        Row: {
          id: string;
          group_id: string;
          title: string;
          kind: PlanKind;
          resolution_rule: ResolutionRule;
          status: PlanStatus;
          closes_at: string;
          meet_at: string | null;
          duration_minutes: number;
          confirmed_option_id: string | null;
          resolved_at: string | null;
          /** 만든 사람이 탈퇴하면 null. */
          created_by: string | null;
          /**
           * 취소한 사람 · 시각 · 취소 직전 상태. status='cancelled' 일 때만 채워진다.
           * 앱이 쓰는 값이 아니라 트리거가 찍는 값이다
           * (20260823084707_plan_cancel_meta.sql) — 그래서 Insert/Update 에는 없다.
           */
          cancelled_by: string | null;
          cancelled_at: string | null;
          cancelled_from: 'open' | 'tie' | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          title: string;
          kind?: PlanKind;
          resolution_rule?: ResolutionRule;
          status?: PlanStatus;
          closes_at: string;
          meet_at?: string | null;
          duration_minutes?: number;
          confirmed_option_id?: string | null;
          resolved_at?: string | null;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          title?: string;
          kind?: PlanKind;
          resolution_rule?: ResolutionRule;
          status?: PlanStatus;
          closes_at?: string;
          meet_at?: string | null;
          duration_minutes?: number;
          confirmed_option_id?: string | null;
          resolved_at?: string | null;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'decision_plans_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'decision_plans_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'decision_plans_confirmed_option_fkey';
            columns: ['confirmed_option_id'];
            isOneToOne: false;
            referencedRelation: 'options';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'decision_plans_cancelled_by_fkey';
            columns: ['cancelled_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };

      options: {
        Row: {
          id: string;
          plan_id: string;
          title: string;
          memo: string | null;
          kakao_place_id: string | null;
          place_name: string | null;
          address: string | null;
          road_address: string | null;
          category_name: string | null;
          place_url: string | null;
          phone: string | null;
          lat: number | null;
          lng: number | null;
          starts_at: string | null;
          ends_at: string | null;
          /** 올린 사람이 탈퇴하면 null. */
          created_by: string | null;
          created_at: string;
          /**
           * 정하기가 끝난 시점의 집계. 진행 중이면 null.
           * 투표자가 탈퇴하면 votes 가 cascade 로 사라져 뒤늦게 숫자가 줄어들기 때문에
           * 확정·무승부 시점에 박제한다. 읽을 때는 `option_vote_counts` 가 알아서
           * 골라 주므로, 화면에서 이 컬럼을 직접 볼 일은 없다.
           */
          final_likes: number | null;
          final_dislikes: number | null;
        };
        Insert: {
          id?: string;
          plan_id: string;
          title: string;
          memo?: string | null;
          kakao_place_id?: string | null;
          place_name?: string | null;
          address?: string | null;
          road_address?: string | null;
          category_name?: string | null;
          place_url?: string | null;
          phone?: string | null;
          lat?: number | null;
          lng?: number | null;
          starts_at?: string | null;
          ends_at?: string | null;
          created_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          plan_id?: string;
          title?: string;
          memo?: string | null;
          kakao_place_id?: string | null;
          place_name?: string | null;
          address?: string | null;
          road_address?: string | null;
          category_name?: string | null;
          place_url?: string | null;
          phone?: string | null;
          lat?: number | null;
          lng?: number | null;
          starts_at?: string | null;
          ends_at?: string | null;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'options_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'decision_plans';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'options_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };

      votes: {
        Row: {
          id: string;
          option_id: string;
          plan_id: string;
          user_id: string;
          value: VoteValue;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          option_id: string;
          plan_id: string;
          user_id: string;
          value: VoteValue;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          option_id?: string;
          plan_id?: string;
          user_id?: string;
          value?: VoteValue;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'votes_option_id_plan_id_fkey';
            columns: ['option_id', 'plan_id'];
            isOneToOne: false;
            referencedRelation: 'options';
            referencedColumns: ['id', 'plan_id'];
          },
          {
            foreignKeyName: 'votes_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };

      events: {
        Row: {
          id: string;
          group_id: string | null;
          /** 주인이 탈퇴하면 null. 개인 일정은 탈퇴 시 지워지므로 그룹 일정에서만 생긴다. */
          owner_id: string | null;
          title: string;
          memo: string | null;
          location_name: string | null;
          address: string | null;
          lat: number | null;
          lng: number | null;
          starts_at: string;
          ends_at: string;
          all_day: boolean;
          source: EventSource;
          plan_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          group_id?: string | null;
          owner_id: string;
          title: string;
          memo?: string | null;
          location_name?: string | null;
          address?: string | null;
          lat?: number | null;
          lng?: number | null;
          starts_at: string;
          ends_at: string;
          all_day?: boolean;
          source?: EventSource;
          plan_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string | null;
          owner_id?: string;
          title?: string;
          memo?: string | null;
          location_name?: string | null;
          address?: string | null;
          lat?: number | null;
          lng?: number | null;
          starts_at?: string;
          ends_at?: string;
          all_day?: boolean;
          source?: EventSource;
          plan_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'events_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'events_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'events_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: true;
            referencedRelation: 'decision_plans';
            referencedColumns: ['id'];
          },
        ];
      };

      push_tokens: {
        Row: {
          token: string;
          user_id: string;
          platform: PushPlatform;
          updated_at: string;
        };
        Insert: {
          token: string;
          user_id: string;
          platform: PushPlatform;
          updated_at?: string;
        };
        Update: {
          token?: string;
          user_id?: string;
          platform?: PushPlatform;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };

      notification_queue: {
        Row: {
          id: number;
          user_id: string;
          kind: NotificationKind;
          plan_id: string | null;
          title: string;
          body: string;
          data: Json;
          status: NotificationStatus;
          error: string | null;
          created_at: string;
          sent_at: string | null;
          /** 알림함에서 읽은 시각. NULL 이면 안 읽음. 발송 상태(status)와는 별개. */
          read_at: string | null;
        };
        Insert: {
          id?: number;
          user_id: string;
          kind: NotificationKind;
          plan_id?: string | null;
          title: string;
          body: string;
          data?: Json;
          status?: NotificationStatus;
          error?: string | null;
          created_at?: string;
          sent_at?: string | null;
          read_at?: string | null;
        };
        Update: {
          id?: number;
          user_id?: string;
          kind?: NotificationKind;
          plan_id?: string | null;
          title?: string;
          body?: string;
          data?: Json;
          status?: NotificationStatus;
          error?: string | null;
          created_at?: string;
          sent_at?: string | null;
          read_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'notification_queue_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notification_queue_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'decision_plans';
            referencedColumns: ['id'];
          },
        ];
      };

      // ── 신고 · 차단 (20260902060000_moderation.sql) ──────────
      //
      // reports 는 SELECT 정책만 있고 쓰기는 submit_report() 하나뿐이다.
      // 그래서 Insert/Update 를 never 로 둔다 — 직접 insert 하는 코드가
      // 컴파일 단계에서 걸리게 하려는 것이다.
      reports: {
        Row: {
          id: string;
          reporter_id: string;
          target_type: ReportTargetType;
          option_id: string | null;
          plan_id: string | null;
          event_id: string | null;
          group_id: string | null;
          target_user_id: string | null;
          author_id: string | null;
          reason: ReportReason;
          detail: string | null;
          /** 신고 시점의 원문. 대상이 지워져도 남는다. */
          snapshot: Json;
          status: ReportStatus;
          handled_at: string | null;
          handled_note: string | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };

      blocked_users: {
        Row: {
          blocker_id: string;
          blocked_id: string;
          /** 차단 당시의 이름. 그 모임을 나가면 profiles 를 못 읽으므로 필요하다. */
          nickname_snapshot: string | null;
          created_at: string;
        };
        Insert: {
          blocker_id: string;
          blocked_id: string;
          nickname_snapshot?: string | null;
          created_at?: string;
        };
        /** UPDATE 정책이 없다 — 차단은 켜고 끄는 것뿐이라 고칠 값이 없다. */
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'blocked_users_blocker_id_fkey';
            columns: ['blocker_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'blocked_users_blocked_id_fkey';
            columns: ['blocked_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };

    Views: {
      // 집계 뷰. left join 이라 후보가 있으면 행도 반드시 있고, count/sum 은 coalesce 되어 있다.
      option_vote_counts: {
        Row: {
          option_id: string;
          plan_id: string;
          likes: number;
          dislikes: number;
          score: number;
        };
        Relationships: [
          {
            foreignKeyName: 'options_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'decision_plans';
            referencedColumns: ['id'];
          },
        ];
      };

      // 정하기별 진행 상황. decision_plans 를 그대로 훑으므로 플랜마다 행이 반드시 하나 있고,
      // 네 컬럼 모두 count(*) / exists 라 null 이 될 수 없다.
      plan_vote_progress: {
        Row: {
          plan_id: string;
          option_count: number;
          voter_count: number;
          /** 그룹 인원. 참여율의 분모를 앱에서 만들지 않으려고 뷰가 같이 내보낸다. */
          member_count: number;
          i_voted: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'decision_plans_pkey';
            columns: ['plan_id'];
            isOneToOne: true;
            referencedRelation: 'decision_plans';
            referencedColumns: ['id'];
          },
        ];
      };
    };

    Functions: {
      create_group: {
        Args: { p_name: string; p_description?: string | null };
        Returns: Database['public']['Tables']['groups']['Row'];
      };
      join_group_by_code: {
        Args: { p_code: string };
        Returns: Database['public']['Tables']['groups']['Row'];
      };
      /** returns table 이라 한 줄짜리 배열로 온다. */
      my_group_quota: {
        Args: Record<string, never>;
        Returns: { used: number; allowed: number }[];
      };
      rotate_invite_code: {
        Args: { p_group_id: string };
        Returns: string;
      };
      cast_vote: {
        Args: { p_option_id: string; p_value: number };
        Returns: undefined;
      };
      /** 이 기기의 푸시 토큰을 호출자 소유로 가져온다. RLS 로는 주인을 못 바꾼다. */
      claim_push_token: {
        Args: { p_token: string; p_platform: string };
        Returns: undefined;
      };
      find_event_conflicts: {
        Args: {
          p_starts_at: string;
          p_ends_at: string;
          p_exclude_event_id?: string | null;
        };
        Returns: Database['public']['Tables']['events']['Row'][];
      };
      count_conflicting_members: {
        Args: { p_group_id: string; p_starts_at: string; p_ends_at: string };
        Returns: number;
      };
      resolve_tie_manually: {
        Args: { p_plan_id: string; p_option_id: string };
        Returns: Database['public']['Tables']['decision_plans']['Row'];
      };
      transfer_group_ownership: {
        Args: { p_group_id: string; p_to_user_id: string };
        Returns: undefined;
      };
      delete_account: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      /** 신고 접수. reports 에 직접 insert 할 길이 없으므로 이것이 유일한 창구다. */
      submit_report: {
        Args: {
          p_target_type: ReportTargetType;
          p_target_id: string;
          p_reason: ReportReason;
          p_detail?: string | null;
        };
        Returns: string;
      };
    };

    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

// ── CHECK 제약을 그대로 옮긴 리터럴 유니온 ────────────────────
// (DB 에서는 enum 타입이 아니라 text + check 라 gen types 로는 string 이 됩니다.
//  앱에서 오타를 잡으려고 좁혀 둡니다.)
export type GroupPlan = 'free' | 'pro';
export type GroupRole = 'owner' | 'member';
export type PlanKind = 'place' | 'menu' | 'activity' | 'datetime';
export type ResolutionRule = 'plurality' | 'majority' | 'unanimous';
export type PlanStatus = 'open' | 'resolved' | 'tie' | 'no_winner' | 'cancelled';
export type VoteValue = 1 | -1;
export type EventSource = 'manual' | 'decision';
export type PushPlatform = 'ios' | 'android' | 'web';
export type NotificationKind =
  | 'new_plan'
  | 'new_option'
  | 'closing_soon'
  | 'resolved'
  | 'tie';
export type NotificationStatus = 'pending' | 'sent' | 'failed';
export type ReportTargetType = 'option' | 'plan' | 'event' | 'group' | 'user';
export type ReportReason =
  | 'sexual'
  | 'violence'
  | 'hate'
  | 'harassment'
  | 'spam'
  | 'privacy'
  | 'other';
export type ReportStatus = 'pending' | 'actioned' | 'dismissed';

// ── 자주 쓰는 별칭 ────────────────────────────────────────────
type PublicSchema = Database['public'];

export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row'];
export type TablesInsert<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Update'];

export type Profile = Tables<'profiles'>;
export type Group = Tables<'groups'>;
export type GroupMember = Tables<'group_members'>;
export type DecisionPlan = Tables<'decision_plans'>;
export type PlanOption = Tables<'options'>;
export type Vote = Tables<'votes'>;
export type CalendarEvent = Tables<'events'>;
export type OptionVoteCounts = PublicSchema['Views']['option_vote_counts']['Row'];
export type PlanVoteProgress = PublicSchema['Views']['plan_vote_progress']['Row'];
export type Report = Tables<'reports'>;
export type BlockedUser = Tables<'blocked_users'>;
