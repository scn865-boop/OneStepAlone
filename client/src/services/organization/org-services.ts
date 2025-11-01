import { createClient } from '@supabase/supabase-js';
import { getSupabaseServerClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';
import type { Organization, UserOrgRole, OrgRole } from '@/types/org/organization';
import { ROLE_PERMISSIONS } from '@/constants/rolePermissions';
export interface OrganizationUsage { id: string; organization_id: string; month: string; jobs_scraped: number; resumes_processed: number; applications_sent: number; api_calls: number; storage_used_mb: number; created_at: string; updated_at: string; }
// Helper function to sanitize Organization data
function sanitizeOrganization(org: any): Organization {
  return {
    id: org.id,
    tenant_id: org.tenant_id ?? '',
    name: org.name,
    slug: org.slug,
    description: org.description ?? undefined,
    logo_url: org.logo_url ?? undefined,
    website: org.website ?? undefined,
    industry: org.industry ?? undefined,
    size: org.size ?? undefined,
    settings: org.settings ?? undefined,
    metadata: org.metadata ?? undefined,
    is_active: org.is_active,
    created_at: org.created_at,
    updated_at: org.updated_at,
  };
}export interface UsageStats {
  jobs_scraped: number;
  resumes_processed: number;
  applications_sent: number;
  api_calls: number;
  storage_used_mb: number;
}



// Helper function to sanitize UserOrgRole data
function sanitizeUserOrgRole(role: any): UserOrgRole {
  return {
    id: role.id,
    user_id: role.user_id,
    organization_id: role.organization_id ?? undefined,
    tenant_id: role.tenant_id ?? undefined,
    role: role.role,
    is_active: role.is_active ?? true,
    created_at: role.created_at,
    updated_at: role.updated_at,
  };
}

export class OrgService {
  static async getUserOrganizations(userId: string): Promise<Organization[]> {
    const supabase = await getSupabaseServerClient();
    const userRole = await this.getUserOrgRole(userId);
    if (!userRole) return [];

    if (userRole.role === 'tenant_owner') {
      const { data, error } = await supabase
        .from('organizations')
        .select('*')
        .eq('is_active', true);

      if (error) {
        console.error('Error fetching tenant organizations:', error);
        return [];
      }

      return (data ?? []).map(sanitizeOrganization);
    }

    if (userRole.organization_id) {
      const { data, error } = await supabase
        .from('organizations')
        .select('*')
        .eq('id', userRole.organization_id)
        .eq('is_active', true)
        .single();

      if (error) {
        console.error('Error fetching user organization:', error);
        return [];
      }

      return data ? [sanitizeOrganization(data)] : [];
    }

    return [];
  }

  static async canAccessOrganization(
    userId: string,
    organizationId: string
  ): Promise<boolean> {
    const supabase = await getSupabaseServerClient();
    const userRole = await this.getUserOrgRole(userId);
    if (!userRole) return false;

    if (userRole.role === 'tenant_owner') {
      const { data, error } = await supabase
        .from('organizations')
        .select('tenant_id')
        .eq('id', organizationId)
        .single();

      if (error || !data || typeof data.tenant_id !== 'string') {
        return false;
      }

      return data.tenant_id === userRole.tenant_id;
    }

    return userRole.organization_id === organizationId;
  }

  static async getOrganizationUsers(
    organizationId: string,
    requestingUserId: string
  ): Promise<UserOrgRole[]> {
    const supabase = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const canAccess = await this.canAccessOrganization(
      requestingUserId,
      organizationId
    );

    if (!canAccess) {
      throw new Error('Unauthorized: Cannot access this organization');
    }

    const { data, error } = await supabase
      .from('user_org_roles')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('is_active', true);

    if (error) {
      console.error('Error fetching organization users:', error);
      return [];
    }

    return (data ?? []).map(sanitizeUserOrgRole);
  }

  static async assignRole(
    userId: string,
    role: OrgRole,
    organizationId?: string,
    tenantId?: string
  ): Promise<UserOrgRole | null> {
    const supabase = await getSupabaseServerClient();

    const payload: any = {
      user_id: userId,
      role: role,
      organization_id: organizationId ?? null,
      tenant_id: tenantId ?? null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('user_org_roles')
      .insert(payload)
      .select()
      .single();

    if (error) {
      console.error('Error assigning role:', error);
      return null;
    }

    return sanitizeUserOrgRole(data);
  }

  static async removeUserFromOrganization(
    userId: string,
    organizationId: string
  ): Promise<boolean> {
    const supabase = await getSupabaseServerClient();

    const { error } = await supabase
      .from('user_org_roles')
      .update({ is_active: false })
      .eq('user_id', userId)
      .eq('organization_id', organizationId);

    if (error) {
      console.error('Error removing user from organization:', error);
      return false;
    }

    return true;
  }

  static async hasPermission(
    userId: string,
    permission: string
  ): Promise<boolean> {
    const userRole = await this.getUserOrgRole(userId);
    if (!userRole) return false;

    const permissions = ROLE_PERMISSIONS[userRole.role as keyof typeof ROLE_PERMISSIONS];
    return permissions?.[permission as keyof typeof permissions] === true;
  }

  static async getUserOrgRole(userId: string): Promise<UserOrgRole | null> {
    const supabase = await getSupabaseServerClient();

    const { data, error } = await supabase
      .from('user_org_roles')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true)
      .single();

    if (error || !data || typeof data !== 'object') {
      console.error('Error fetching user role:', error);
      return null;
    }

    return sanitizeUserOrgRole(data);
  }
    async getUserUsage(userId: string): Promise<OrganizationUsage[]> {
    const supabase = await getSupabaseServerClient();

    const { data, error } = await supabase
      .from('organization_usage')
      .select('*')
      .eq('user_id', userId)
      .order('month', { ascending: false })
      .limit(6);

    if (error) {
      console.error('Error fetching usage data:', error);
      return [];
    }

return (data ?? []).map((usage): OrganizationUsage => ({
  ...usage,
  jobs_scraped: usage.jobs_scraped ?? 0,
  resumes_processed: usage.resumes_processed ?? 0,
  applications_sent: usage.applications_sent ?? 0,
  api_calls: usage.api_calls ?? 0,
  storage_used_mb: usage.storage_used_mb ?? 0,
  created_at: usage.created_at ?? '',       // ✅ sanitize null to empty string
  updated_at: usage.updated_at ?? '',       // ✅ sanitize null to empty string
}));
    }

  calculateUsageStats(usages: OrganizationUsage[]): UsageStats {
    return usages.reduce<UsageStats>(
      (acc, usage) => ({
        jobs_scraped: acc.jobs_scraped + (usage.jobs_scraped ?? 0),
        resumes_processed: acc.resumes_processed + (usage.resumes_processed ?? 0),
        applications_sent: acc.applications_sent + (usage.applications_sent ?? 0),
        api_calls: acc.api_calls + (usage.api_calls ?? 0),
        storage_used_mb: acc.storage_used_mb + (usage.storage_used_mb ?? 0),
      }),
      {
        jobs_scraped: 0,
        resumes_processed: 0,
        applications_sent: 0,
        api_calls: 0,
        storage_used_mb: 0,
      }
    );
  }
};
