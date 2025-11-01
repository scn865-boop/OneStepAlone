// utils/roleMapping.ts
import type { OrgRole, UserRole } from "@/types/org/organization";

/**
 * Maps database organization roles to route segments
 * Database: org_admin, org_manager, org_user, recruiter
 * Routes: /org/admin, /org/manager, /org/member, /org/recruiter
 */
export const dbRoleToRouteRole: Record<OrgRole | 'recruiter', string> = {
  org_admin: 'admin',
  org_manager: 'manager',
  org_user: 'member',
  recruiter: 'recruiter',
};

/**
 * Maps route segments to database organization roles
 * Routes: /org/admin, /org/manager, /org/member, /org/recruiter
 * Database: org_admin, org_manager, org_user, recruiter
 */
export const routeRoleToDbRole: Record<string, OrgRole | 'recruiter'> = {
  admin: 'org_admin',
  manager: 'org_manager',
  member: 'org_user',
  recruiter: 'recruiter',
};

/**
 * Convert database role to route segment
 */
export function getRouteRoleFromDbRole(dbRole: OrgRole | 'recruiter' | string): string {
  return dbRoleToRouteRole[dbRole as OrgRole] || 'member';
}

/**
 * Convert route segment to database role
 */
export function getDbRoleFromRouteRole(routeRole: string): OrgRole | 'recruiter' {
  return routeRoleToDbRole[routeRole] || 'org_user';
}

/**
 * Generate organization dashboard path from database role
 */
export function getOrgDashboardPath(dbRole: OrgRole | 'recruiter' | string, orgSlug: string): string {
  const routeRole = getRouteRoleFromDbRole(dbRole);
  return `/org/${routeRole}/${orgSlug}/dashboard`;
}

/**
 * Get user's primary dashboard path based on their roles
 */
export function getPrimaryDashboardPath(
  isAdmin: boolean,
  isTenantOwner: boolean,
  orgMembership?: { role: OrgRole | string; organizations?: { slug: string } }
): string {
  // Priority: Admin > Tenant Owner > Org Member
  if (isAdmin) {
    return '/admin/dashboard';
  }
  
  if (isTenantOwner) {
    return '/tenant/dashboard';
  }
  
  if (orgMembership?.organizations?.slug) {
    return getOrgDashboardPath(orgMembership.role, orgMembership.organizations.slug);
  }
  
  return '/dashboard';
}

/**
 * Check if user can access a specific org route
 */
export function canAccessOrgRoute(
  userDbRole: OrgRole | 'recruiter' | string,
  routeRole: string
): boolean {
  const userRouteRole = getRouteRoleFromDbRole(userDbRole);
  return userRouteRole === routeRole;
}

/**
 * Get all valid org route roles
 */
export function getValidOrgRouteRoles(): string[] {
  return Object.values(dbRoleToRouteRole);
}

/**
 * Check if a path segment is a valid org route role
 */
export function isValidOrgRouteRole(routeRole: string): boolean {
  return routeRole in routeRoleToDbRole;
}