// client/src/types/usage.ts
import { BillingCycle } from "./user";
import { SubscriptionStatus } from "./org/organization";
export interface UserUsage {
  id: string;
  user_id: string;
  month_year: string;
  jobs_scraped: number;
  applications_sent: number;
  resumes_uploaded: number;
  created_at: string;
  updated_at: string;
}

export interface UsagePayload {
  user_id: string;
  total_jobs_scraped?: number;
  total_applications_sent?: number;
  total_resumes_uploaded?: number;
  jobs_scraped?: number;
  applications_sent?: number;
  resumes_uploaded?: number;
}

export interface UserSubscriptionLimits {
  jobs_per_month: number;
  applications_per_day: number;
  resumes: number;
  auto_scrape_enabled: boolean;
  priority_support: boolean;
}

export interface UsageStats {
  current_month: {
    jobs_scraped: number;
    applications_sent: number;
    resumes_uploaded: number;
  };
  limits: UserSubscriptionLimits;
  percentage_used: {
    jobs: number;
    applications: number;
    resumes: number;
  };
}
export interface CurrentSubscription {
  subscription_id: string;
  plan_name: string;
  billing_cycle: BillingCycle;
  status: SubscriptionStatus;
  current_period_end: string;
  max_jobs_per_month?: number | null;
  max_applications_per_day?: number | null;
  max_resumes?: number | null;
  auto_scrape_enabled?: boolean;
  priority_support?: boolean;
  features?: string | string[];  // Can be either string or array
  price_paid?: number;
}

export function isUserUsageSummary(obj: unknown): obj is UsagePayload {
  return Boolean(obj && typeof obj === 'object' && 'user_id' in obj);
}

// Organization Usage Types
export interface OrgUsageRecord {
  id: string;
  organization_id: string;
  month: string;
  jobs_scraped: number;
  resumes_processed: number;
  applications_sent: number;
  api_calls: number;
  storage_used_mb: number;
  created_at: string;
  updated_at: string;
}

export interface MemberActivity {
  user_id: string;
  user_email: string;
  user_name: string;
  role: string;
  jobs_scraped: number;
  applications_sent: number;
  resumes_uploaded: number;
  last_active: string;
}
export interface UsageStats {
  total_members: number;
  total_jobs: number;
  total_applications: number;
  total_resumes: number;
  current_month: {
    jobs_scraped: number;
    applications_sent: number;
    resumes_uploaded: number;
  };
  limits: UserSubscriptionLimits;
  percentage_used: {
    jobs: number;
    applications: number;
    resumes: number;
  };
}
export interface OrgUsageStats {
  current_period: {
    jobs_scraped: number;
    resumes_processed: number;
    applications_sent: number;
    api_calls: number;
    storage_used_mb: number;
  };
  limits: {
    max_jobs: number;
    max_resumes: number;
    max_applications: number;
    max_storage_mb: number;
  };
  usage_by_member: MemberActivity[];
  trending: {
    jobs_trend: number;
    applications_trend: number;
    resumes_trend: number;
  };
}

// Audit Log Types
export type AuditAction =
  | "member_added"
  | "member_removed"
  | "member_role_changed"
  | "job_created"
  | "job_updated"
  | "job_deleted"
  | "job_scraped"
  | "application_sent"
  | "resume_uploaded"
  | "resume_deleted"
  | "settings_updated"
  | "subscription_changed"
  | "billing_updated"
  | "api_key_created"
  | "api_key_revoked"
  | "export_data"
  | "import_data";

export type EntityType =
  | "member"
  | "job"
  | "application"
  | "resume"
  | "settings"
  | "subscription"
  | "billing"
  | "api_key"
  | "data";

export interface AuditLogEntry {
  id?: string;
  organization_id: string;
  user_id: string;
  action: AuditAction;
  entity_type: EntityType;
  entity_id?: string | null;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at?: string;
}

export interface AuditLogFilter {
  user_id?: string;
  action?: AuditAction;
  entity_type?: EntityType;
  start_date?: string;
  end_date?: string;
  limit?: number;
  offset?: number;
}

export interface AuditLogStats {
  total_actions: number;
  actions_by_type: Record<string, number>;
  actions_by_user: Record<string, number>;
  actions_by_entity: Record<string, number>;
  recent_actions: AuditLogEntry[];
  top_users: Array<{ user_id: string; user_email: string; count: number }>;
}

// Admin Audit Types
export interface AdminAuditLog {
  id: string;
  user_id: string;
  user_email: string;
  action: string;
  entity_type: string;
  entity_id: string;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  ip_address?: string | null;
  user_agent?: string | null;
  timestamp: string;
}

export interface AdminActivityStats {
  total_actions: number;
  actions_by_type: Record<string, number>;
  actions_by_user: Record<string, number>;
  actions_by_entity: Record<string, number>;
  recent_actions: AdminAuditLog[];
}

// Role-based usage permissions
export interface RoleUsagePermissions {
  role: 'owner' | 'admin' | 'manager' | 'member' | 'viewer' | 'recruiter';
  can_view_all_usage: boolean;
  can_view_own_usage: boolean;
  can_view_team_usage: boolean;
  can_export_logs: boolean;
  can_manage_limits: boolean;
}

export const ROLE_PERMISSIONS: Record<string, RoleUsagePermissions> = {
  owner: {
    role: 'owner',
    can_view_all_usage: true,
    can_view_own_usage: true,
    can_view_team_usage: true,
    can_export_logs: true,
    can_manage_limits: true,
  },
  admin: {
    role: 'admin',
    can_view_all_usage: true,
    can_view_own_usage: true,
    can_view_team_usage: true,
    can_export_logs: true,
    can_manage_limits: false,
  },
  manager: {
    role: 'manager',
    can_view_all_usage: false,
    can_view_own_usage: true,
    can_view_team_usage: true,
    can_export_logs: true,
    can_manage_limits: false,
  },
  member: {
    role: 'member',
    can_view_all_usage: false,
    can_view_own_usage: true,
    can_view_team_usage: false,
    can_export_logs: false,
    can_manage_limits: false,
  },
  viewer: {
    role: 'viewer',
    can_view_all_usage: false,
    can_view_own_usage: true,
    can_view_team_usage: false,
    can_export_logs: false,
    can_manage_limits: false,
  },
  recruiter: {
    role: 'recruiter',
    can_view_all_usage: false,
    can_view_own_usage: true,
    can_view_team_usage: false,
    can_export_logs: false,
    can_manage_limits: false,
  },
};

// Helper function to check usage permissions
export function canViewUsage(
  userRole: string,
  viewType: 'all' | 'own' | 'team'
): boolean {
  const permissions = ROLE_PERMISSIONS[userRole];
  if (!permissions) return false;

  switch (viewType) {
    case 'all':
      return permissions.can_view_all_usage;
    case 'own':
      return permissions.can_view_own_usage;
    case 'team':
      return permissions.can_view_team_usage;
    default:
      return false;
  }
}

// Helper function to check export permissions
export function canExportLogs(userRole: string): boolean {
  const permissions = ROLE_PERMISSIONS[userRole];
  return permissions?.can_export_logs ?? false;
}

// Helper function to check limit management permissions
export function canManageLimits(userRole: string): boolean {
  const permissions = ROLE_PERMISSIONS[userRole];
  return permissions?.can_manage_limits ?? false;
}