'use server';

import { getSupabaseServerClient } from './server'; // ✅ Correct import
import { redirect } from 'next/navigation';
import { toSerializableAuthUser, type AuthUser } from '@/types/user/authUser';

export interface OrgAuthResult {
  user: AuthUser;
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  memberRole: string;
  membership: {
    id: string;
    role: string;
    department: string | null;
    position: string | null;
    joined_at: string;
  };
}

export async function requireOrgAuth(organizationSlug: string): Promise<OrgAuthResult> {
  const supabase = getSupabaseServerClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    console.log('❌ No authenticated user for org access');
    redirect(`/login?redirect=/org/${organizationSlug}`);
  }

  const { data: org, error: orgError } = await supabase
    .from('organizations')
    .select('id, name, slug')
    .eq('slug', organizationSlug)
    .single();

  if (orgError || !org) {
    console.error('❌ Organization not found:', organizationSlug);
    redirect('/dashboard?error=org-not-found');
  }

  const { data: membership, error: memberError } = await supabase
    .from('organization_members')
    .select('*')
    .eq('organization_id', org.id)
    .eq('user_id', user.id)
    .eq('is_active', true)
    .maybeSingle();

  if (memberError) {
    console.error('❌ Membership lookup error:', memberError);
    redirect('/dashboard?error=membership-error');
  }

  if (!membership) {
    console.warn(`❌ User ${user.email} not a member of ${organizationSlug}`);
    redirect('/dashboard?error=not-a-member');
  }

  console.log('✅ Org auth verified:', {
    user: user.email,
    org: org.name,
    role: membership.role,
  });

  return {
    user: toSerializableAuthUser(user),
    organizationId: org.id,
    organizationSlug: org.slug,
    organizationName: org.name,
    memberRole: membership.role,
    membership: {
      id: membership.id,
      role: membership.role,
      department: membership.department,
      position: membership.position,
      joined_at: membership.joined_at ?? '',
    },
  };
}

export async function requireOrgRole(
  organizationSlug: string,
  allowedRoles: string[]
): Promise<OrgAuthResult> {
  const orgAuth = await requireOrgAuth(organizationSlug);

  if (!allowedRoles.includes(orgAuth.memberRole)) {
    console.warn(`❌ User role ${orgAuth.memberRole} not in allowed roles:`, allowedRoles);
    redirect(`/org/${organizationSlug}?error=insufficient-permissions`);
  }

  return orgAuth;
}

export async function requireOrgAdmin(organizationSlug: string): Promise<OrgAuthResult> {
  return requireOrgRole(organizationSlug, ['admin', 'owner']);
}

export async function validateOrgMembership(
  organizationSlug: string,
  userId?: string
): Promise<OrgAuthResult | null> {
  try {
    const supabase = getSupabaseServerClient();
    let targetUserId = userId;

    if (!targetUserId) {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) return null;
      targetUserId = user.id;
    }

    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .select('id, name, slug')
      .eq('slug', organizationSlug)
      .single();

    if (orgError || !org) return null;

    const { data: membership, error: memberError } = await supabase
      .from('organization_members')
      .select(`
        id, organization_id, user_id, role, department, position, joined_at,
        invited_by, invitation_accepted, invitation_token, invitation_expires_at,
        permissions, is_active,
        users(id, email, full_name, avatar_url, created_at),
        organizations(id, name, slug)
      `)
      .eq('organization_id', org.id)
      .eq('user_id', targetUserId)
      .eq('is_active', true)
      .maybeSingle();

    if (memberError || !membership) return null;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    return {
      user: toSerializableAuthUser(user),
      organizationId: org.id,
      organizationSlug: org.slug,
      organizationName: org.name,
      memberRole: membership.role,
      membership: {
        id: membership.id,
        role: membership.role,
        department: membership.department,
        position: membership.position,
        joined_at: membership.joined_at ?? '',
      },
    };
  } catch (error) {
    console.error('Org membership validation error:', error);
    return null;
  }
}