// client/src/app/org/[slug]/owner/dashboard/page.tsx
import React from 'react';
import { redirect } from 'next/navigation';
import { requireOrgAuth } from '@/lib/supabase/auth-org';
import { getOrgRole } from '@/services/organization/getOrgRole';
// FIX: Update this import path based on where OwnerDashboardClient actually is
import OwnerDashboardClient from '@/components/org/OwnerDashboardClient';
// OR if it's in the same directory:
// import OwnerDashboardClient from './OwnerDashboardClient';
import { getSupabaseServerClient } from '@/lib/supabase/server'; // ✅ correct
type User = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
};

type OrganizationMember = {
  id: string;
  organization_id: string;
  user_id: string;
  role: 'owner' | 'admin' | 'manager' | 'member' | 'viewer' | 'recruiter';
  position: string | null;
  invitation_accepted: boolean;
  is_active: boolean;
  joined_at: string | null;
  invited_at: string;
  invited_by: string | null;
  created_at: string;
  updated_at: string;
  users: User;
};

type Organization = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  website: string | null;
  industry: string | null;
  size: '1-10' | '11-50' | '51-200' | '201-500' | '500+' | null;
  created_at: string;
  updated_at: string;
  is_active: boolean;
  settings: Record<string, unknown>;
  metadata: Record<string, unknown>;
};

type Stats = {
  total_members: number;
  total_jobs: number;
  total_applications: number;
  total_resumes: number;
};

type Subscription = {
  id: string;
  organization_id: string;
  plan_id: string | null;
  status: 'active' | 'canceled' | 'past_due' | 'trialing' | 'paused';
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
  stripe_subscription_id: string | null;
  stripe_customer_id: string | null;
  seats_included: number;
  seats_used: number;
  created_at: string;
  updated_at: string;
};

type AuditLog = {
  id: string;
  organization_id: string;
  user_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
};

type Usage = {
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
};

type DashboardData = {
  organization: Organization;
  members: OrganizationMember[];
  stats: Stats;
  subscription: Subscription | null;
  auditLogs: AuditLog[];
  usage: Usage[];
  currentUser: User;
};

function sanitizeOrganization(org: any): Organization {
  const validSizes = ["1-10", "11-50", "51-200", "201-500", "500+"];
  return {
    ...org,
    size: validSizes.includes(org.size) ? org.size : null,
  };
}

function sanitizeSubscription(sub: any): Subscription {
  const validStatuses = ["active", "canceled", "past_due", "trialing", "paused"];
  return {
    ...sub,
    status: validStatuses.includes(sub.status) ? sub.status : "active",
  };
}

function sanitizeUser(user: any): User {
  return {
    id: user?.id ?? '',
    email: user?.email ?? '',
    full_name: user?.full_name ?? null,
    avatar_url: user?.avatar_url ?? null,
    created_at: user?.created_at ?? '',
  };
}

function sanitizeAuditLog(log: any): AuditLog {
  return {
    ...log,
    old_values: typeof log.old_values === 'object' && log.old_values !== null
      ? log.old_values
      : null,
    new_values: typeof log.new_values === 'object' && log.new_values !== null
      ? log.new_values
      : null,
  };
}

function sanitizeUsage(u: any): Usage {
  return {
    ...u,
    jobs_scraped: u.jobs_scraped ?? 0,
    applications_sent: u.applications_sent ?? 0,
    resumes_processed: u.resumes_processed ?? 0,
    api_calls: u.api_calls ?? 0,
    storage_used_mb: u.storage_used_mb ?? 0,
  };
}

function sanitizeMember(member: any): OrganizationMember {
  return {
    id: member.id,
    organization_id: member.organization_id,
    user_id: member.user_id,
    role: member.role,
    position: member.position ?? null,
    invitation_accepted: member.invitation_accepted ?? false,
    is_active: member.is_active ?? false,
    joined_at: member.joined_at ?? null,
    invited_at: member.invited_at ?? '',
    invited_by: member.invited_by ?? null,
    created_at: member.created_at ?? '',
    updated_at: member.updated_at ?? '',
    users: sanitizeUser(member.users),
  };
}

export async function getOwnerDashboardData(
  orgId: string,
  userId: string
): Promise<DashboardData | null> {
  const supabase = getSupabaseServerClient();

  const { data: currentUser, error: userError } = await supabase
    .from('users')
    .select('id, email, full_name, avatar_url, created_at')
    .eq('id', userId)
    .single();

  if (userError || !currentUser) {
    console.error('Error fetching current user:', userError);
    return null;
  }

  const { data: org, error: orgError } = await supabase
    .from('organizations')
    .select('*')
    .eq('id', orgId)
    .single();

  if (orgError || !org) {
    console.error('Error fetching organization:', orgError);
    return null;
  }

  const { data: rawMembers, error: membersError } = await supabase
    .from('organization_members')
    .select(`
      *,
      users:user_id (
        id,
        email,
        full_name,
        avatar_url,
        created_at
      )
    `)
    .eq('organization_id', orgId)
    .eq('is_active', true)
    .order('joined_at', { ascending: false });

  if (membersError) {
    console.error('Error fetching members:', membersError);
  }

  const members: OrganizationMember[] = (rawMembers ?? []).map(sanitizeMember);

  const { count: membersCount } = await supabase
    .from('organization_members')
    .select('*', { count: 'exact', head: true })
    .eq('organization_id', orgId)
    .eq('is_active', true);

  const { count: jobsCount } = await supabase
    .from('jobs')
    .select('*', { count: 'exact', head: true })
    .eq('organization_id', orgId);

  const { count: applicationsCount } = await supabase
    .from('job_applications')
    .select('job_applications.*, jobs!inner(organization_id)', {
      count: 'exact',
      head: true,
    })
    .eq('jobs.organization_id', orgId);

  const { count: resumesCount } = await supabase
    .from('resumes')
    .select('resumes.*, users!inner(organization_id)', {
      count: 'exact',
      head: true,
    })
    .eq('users.organization_id', orgId);

  const stats: Stats = {
    total_members: membersCount || 0,
    total_jobs: jobsCount || 0,
    total_applications: applicationsCount || 0,
    total_resumes: resumesCount || 0,
  };

  const { data: subscription, error: subError } = await supabase
    .from('organization_subscriptions')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (subError && subError.code !== 'PGRST116') {
    console.error('Error fetching subscription:', subError);
  }

  const { data: auditLogs, error: auditError } = await supabase
    .from('organization_audit_logs')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(10);

  if (auditError) {
    console.error('Error fetching audit logs:', auditError);
  }

  const { data: usage, error: usageError } = await supabase
    .from('organization_usage')
    .select('*')
    .eq('organization_id', orgId)
    .order('month', { ascending: false })
    .limit(6);

  if (usageError) {
    console.error('Error fetching usage:', usageError);
  }

  return {
    organization: sanitizeOrganization(org),
    members: (members ?? []).map(sanitizeMember),
    stats,
    subscription: subscription ? sanitizeSubscription(subscription) : null,
    auditLogs: (auditLogs ?? []).map(sanitizeAuditLog),
    usage: (usage ?? []).map(sanitizeUsage),
    currentUser: sanitizeUser(currentUser),
  };
}

export default async function OwnerDashboardPage({
  params,
}: {
  params: { slug: string };
}) {
  const orgSlug = params.slug;

  // Authenticate user for organization
  const orgAuth = await requireOrgAuth(orgSlug);
  if (!orgAuth) {
    redirect(`/org/${orgSlug}/login`);
  }

  // Get normalized role
  const role = getOrgRole(orgAuth);

  // Only owners and admins can access this dashboard
  if (!['owner', 'admin'].includes(role)) {
    redirect(`/org/${orgSlug}/dashboard`);
  }

  // Validate required IDs
  const orgId = orgAuth.organizationId;
  const userId = orgAuth.user?.id;

  if (!orgId || !userId) {
    console.error('Missing orgId or userId on orgAuth', { orgAuth });
    redirect('/org/error');
  }

  // Fetch dashboard data
  const data = await getOwnerDashboardData(orgId, userId);
  if (!data) {
    redirect('/org/error');
  }
  
  return (
    <OwnerDashboardClient
      organization={data.organization}
      members={data.members}
      stats={data.stats}
      subscription={data.subscription}
      auditLogs={data.auditLogs}
      usage={data.usage}
      userRole={role}
      currentUser={data.currentUser}
    />
  );
}