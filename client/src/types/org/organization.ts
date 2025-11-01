// types/organization.ts
import { OrgPermissions } from "@/constants/rolePermissions";
import { UserMetadata } from "../shared";
export type OrgSize = "1-10" | "11-50" | "51-200" | "201-500" | "500+";

export type SubscriptionStatus =
  | "active"
  | "canceled"
  | "past_due"
  | "trialing"
  | "paused";
export type OrgRole = "org_admin" | "org_manager" | "org_user";
export type UserRole =
  | "admin"
  | "tenant_owner"
  | "org_admin"
  | "org_manager"
  | "org_user"
  | "recruiter"
  | "unassigned_user"
  | "user";

export interface Organization {
  id: string;
  tenant_id: string;
  name: string;
  slug: string;
  description?: string;
  logo_url?: string;
  website?: string;
  industry?: string;
  size?: OrgSize;
  settings?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  owner_user_id: string;
  settings?: Record<string, unknown>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  organizations?: Organization[];
}

export interface OrganizationMember {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrgRole;
  department?: string;
  position?: string;
  joined_at: string;
  invited_by?: string;
  invitation_accepted: boolean;
  invitation_token?: string;
  invitation_expires_at?: string;
  permissions?: Record<string, unknown>;
  is_active: boolean;
  
  users?: {
    id: string;
    email: string;
    full_name?: string;
    avatar_url?: string;
    created_at: string;
  };
  organizations?: Organization;
}

export interface OrganizationInvitation {
  id: string;
  organization_id: string;
  email: string;
  role: OrgRole;
  invited_by: string;
  token: string;
  expires_at: string;
  accepted_at?: string;
  created_at: string;
  metadata?: Record<string, unknown>;
  organizations?: Organization;
}

export interface OrganizationSubscription {
  id: string;
  organization_id: string;
  plan_id?: string;
  status: SubscriptionStatus;
  current_period_start?: string;
  current_period_end?: string;
  cancel_at_period_end: boolean;
  canceled_at?: string;
  stripe_subscription_id?: string;
  stripe_customer_id?: string;
  seats_included: number;
  seats_used: number;
  created_at: string;
  updated_at: string;
}

export interface OrganizationUsage {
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

export interface OrganizationAuditLog {
  id: string;
  organization_id: string;
  user_id?: string;
  action: string;
  entity_type?: string;
  entity_id?: string;
  old_values?: Record<string, unknown>;
  new_values?: Record<string, unknown>;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

export interface UserOrgRole {
  id: string;
  user_id: string;
  organization_id?: string;
  tenant_id?: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserWithOrgRole {
  id: string;
  email: string;
  role: UserRole;
  organization?: Organization;
  tenant?: Tenant;
  is_active: boolean;
}

export interface UserWithOrganization {
  id: string;
  email: string;
  role: UserRole;
  current_organization_id?: string;
  is_admin?: boolean; // ADDED
  is_org_owner?: boolean;
  is_tenant_owner?: boolean;
  current_organization?: Organization;
  organization_members?: OrganizationMember[];
  owned_tenants?: Tenant[];
}
export interface OrganizationContext {
  organization: Organization;
  membership: OrganizationMember;
  permissions: OrgPermissions;
}

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole; // or string if dynamic
  aud: string;
  created_at: string;
  last_sign_in_at?: string;
  full_name?: string;
  resume_url?: string;
  subscription_type?: string;
  displayName?: string;
  is_admin?: boolean;
  is_org_owner?: boolean;
  is_tenant_owner?: boolean;
  app_metadata: Record<string, unknown>;
  user_metadata: UserMetadata;
  joined_date?: string;
  last_login?: string | null;
  status?: string;
  applications_sent?: number;
  resumes_uploaded?: number;
  jobs_saved?: number;
  current_organization_id?: string;
  organizations?: OrganizationMember[];
  title?: string | null;
  accessToken?: string;
}



export function canAccessOrganization(
  userRole: UserRole,
  userOrgId?: string,
  targetOrgId?: string,
  userTenantId?: string,
  targetTenantId?: string,
  isAdmin?: boolean,
  isTenantOwner?: boolean
): boolean {
  if (isAdmin) {
    return true;
  }
  if (isTenantOwner || userRole === "tenant_owner") {
    return userTenantId === targetTenantId;
  }
  if (["org_admin", "org_manager", "org_user"].includes(userRole)) {
    return userOrgId === targetOrgId;
  }
  if (userRole === "recruiter") {
    return userOrgId === targetOrgId;
  }
  return false;
}

export function canManageOrganization(
  userRole: UserRole,
  isAdmin?: boolean,
  isTenantOwner?: boolean,
  isOrgOwner?: boolean
): boolean {
  if (isAdmin || isTenantOwner) return true;
  if (isOrgOwner || userRole === "org_admin") return true;
  return false;
}
export function canViewOrganizationData(
  userRole: UserRole,
  isAdmin?: boolean,
  isTenantOwner?: boolean
): boolean {
  if (isAdmin) return true;
  if (isTenantOwner) return true;
  if (["org_admin", "org_manager"].includes(userRole)) return true;
  return false;
}
