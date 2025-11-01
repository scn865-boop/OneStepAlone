import { requireOrgAuth } from '@/lib/supabase/auth-org';
import { getSupabaseServerClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import MemberDashboardClient from './MemberDashboardClient';
import { getOrgRole } from '@/services/organization/getOrgRole';
type Application = {
  id: string;
  job_id: string | null;
  applied_at: string | null;
  status: string;
  resume_id: string | null;
  notes: string | null;
  user_id: string | null;
};
async function getMemberDashboardData(orgId: string, userId: string) {
  const supabase = await getSupabaseServerClient();

  // Get organization details
  const { data: org, error: orgError } = await supabase
    .from('organizations')
    .select('id, name, slug, logo_url')
    .eq('id', orgId)
    .single();

  if (orgError || !org) {
    console.error('Error fetching organization:', orgError);
    return null;
  }

  // Get user's saved jobs
  const { data: savedJobsRaw, error: savedError } = await supabase
    .from('saved_jobs')
    .select('*')
    .eq('user_id', userId)
    .eq('organization_id', orgId);

  const savedJobs = (savedJobsRaw || []).map((job) => ({
    ...job,
    title: job.title ?? '',
  }));

  // Get user's applications
  const { data: applicationsRaw, error: appsError } = await supabase
    .from('job_applications')
    .select('*')
    .eq('user_id', userId)
    .eq('organization_id', orgId)
    .order('applied_at', { ascending: false });

const applications = (applicationsRaw || []).map((app) => ({
  ...app,
  applied_at: app.applied_at ?? undefined,
}));
  return {
    organization: org,
    savedJobs,
    applications,
    userName: userId,
  };
}

export default async function MemberDashboardPage({
  params,
}: {
  params: { slug: string };
}) {
  const orgAuth = await requireOrgAuth(params.slug);

  const role = getOrgRole(orgAuth);
  if (!['member', 'user'].includes(role)) {
    redirect(`/org/${params.slug}/dashboard`);
  }

  const orgId = orgAuth?.organizationId;
  const userId = orgAuth?.user?.id;

  if (!orgId || !userId) {
    console.error('Missing orgId or userId on orgAuth', { orgAuth });
    redirect('/org/error');
  }

  const data = await getMemberDashboardData(orgId, userId);
  if (!data) {
    redirect('/org/error');
  }

  return (
    <MemberDashboardClient
      organization={data.organization}
      savedJobs={data.savedJobs}
      applications={data.applications}
      userName={data.userName}
    />
  );
}