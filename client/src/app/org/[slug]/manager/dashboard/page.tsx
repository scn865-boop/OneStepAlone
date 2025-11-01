// src/app/org/[slug]/manager/dashboard/page.tsx
import { requireOrgAuth } from '@/lib/supabase/auth-org';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { getOrgRole } from '@/services/organization/getOrgRole';

async function getManagerDashboardData(orgId: string) {
  const supabase = await createClient();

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

  // Get team members the manager oversees
  const { data: teamMembers, count: memberCount } = await supabase
    .from('organization_members')
    .select('*, users(id, email, full_name, avatar_url)', { count: 'exact' })
    .eq('organization_id', orgId)
    .eq('is_active', true)
    .in('role', ['member', 'viewer', 'recruiter']);

  return {
    organization: org,
    teamMembers: teamMembers || [],
    memberCount: memberCount || 0,
  };
}

export default async function ManagerDashboardPage({
  params,
}: {
  params: { slug: string };
}) {
  const orgAuth = await requireOrgAuth(params.slug);

  // Normalize role safely
  const role = getOrgRole(orgAuth);

  // Guard: ensure role is manager
  if (role !== 'manager') {
    // Redirect based on actual role
    if (['owner', 'admin'].includes(role)) {
      redirect(`/org/${params.slug}/owner/dashboard`);
    } else {
      redirect(`/org/${params.slug}/member/dashboard`);
    }
  }

  // Guard: ensure required ids are present
  const orgId = orgAuth?.organizationId;
  if (!orgId) {
    console.error('Missing orgId on orgAuth', { orgAuth });
    redirect('/org/error');
  }

  const data = await getManagerDashboardData(orgId);

  if (!data) {
    redirect('/org/error');
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto p-8">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                Manager Dashboard
              </h1>
              <p className="text-gray-600 mt-2">
                {data.organization.name}
              </p>
            </div>
            {data.organization.logo_url && (
              <img 
                src={data.organization.logo_url} 
                alt="Organization Logo"
                className="h-16 w-16 rounded-lg object-cover"
              />
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Team Size</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">
                  {data.memberCount}
                </p>
              </div>
              <div className="bg-blue-100 p-3 rounded-lg">
                <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Active Projects</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">
                  0
                </p>
              </div>
              <div className="bg-green-100 p-3 rounded-lg">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
          <a href={`/org/${params.slug}/team`} className="bg-white rounded-lg shadow-sm p-6 hover:shadow-md transition">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              Manage Team
            </h3>
            <p className="text-gray-600 text-sm">
              View and manage your team members
            </p>
          </a>

          <a href={`/org/${params.slug}/workflows`} className="bg-white rounded-lg shadow-sm p-6 hover:shadow-md transition">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              Workflows
            </h3>
            <p className="text-gray-600 text-sm">
              Configure team workflows
            </p>
          </a>

          <a href={`/org/${params.slug}/reports`} className="bg-white rounded-lg shadow-sm p-6 hover:shadow-md transition">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              Reports
            </h3>
            <p className="text-gray-600 text-sm">
              View team performance reports
            </p>
          </a>
        </div>

        {/* Team Members List */}
        <div className="bg-white rounded-lg shadow-sm p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Your Team
          </h2>
          {data.teamMembers.length > 0 ? (
            <div className="space-y-4">
              {data.teamMembers.map((member: any) => (
                <div key={member.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg">
                  <div className="flex items-center space-x-4">
                    {member.users?.avatar_url ? (
                      <img 
                        src={member.users.avatar_url} 
                        alt={member.users.full_name}
                        className="w-10 h-10 rounded-full"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center">
                        <span className="text-gray-600 font-medium">
                          {member.users?.email?.[0]?.toUpperCase()}
                        </span>
                      </div>
                    )}
                    <div>
                      <p className="font-medium text-gray-900">
                        {member.users?.full_name || member.users?.email}
                      </p>
                      <p className="text-sm text-gray-500 capitalize">
                        {member.role} {member.position && `• ${member.position}`}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-center py-8">
              No team members found
            </p>
          )}
        </div>

        {/* Debug Info */}
        <div className="mt-6 bg-gray-100 rounded-lg p-4">
          <details>
            <summary className="cursor-pointer font-medium text-gray-700">
              Debug Info (Developer)
            </summary>
            <pre className="mt-4 text-xs text-gray-600 overflow-auto">
              {JSON.stringify({ orgAuth, data }, null, 2)}
            </pre>
          </details>
        </div>
      </div>
    </div>
  );
}// // jona-demo\client\src\app\org\manager\[slug]\dashboard\page.tsx
// import { requireOrgAuth } from '@/lib/supabase/auth-org';
// import { createClient } from '@/lib/supabase/server';
// import { redirect } from 'next/navigation';
// import ManagerDashboardClient from './dashboard/ManagerDashboardClient';

// async function getManagerDashboardData(orgId: string, userId: string) {
//   const supabase = await createClient();

//   const { data: org, error: orgError } = await supabase
//     .from("organizations")
//     .select("*")
//     .eq("id", orgId)
//     .single();

//   if (orgError || !org) {
//     console.error("Error fetching organization:", orgError);
//     return null;
//   }

//   const { data: members, error: membersError } = await supabase
//     .from("organization_members")
//     .select(`
//       *,
//       users:user_id (
//         id,
//         email,
//         full_name,
//         avatar_url,
//         created_at
//       )
//     `)
//     .eq("organization_id", orgId)
//     .eq("is_active", true)
//     .order("joined_at", { ascending: false });

//   if (membersError) {
//     console.error("Error fetching members:", membersError);
//   }

//   // Get basic stats
//   const { data: stats, error: statsError } = await supabase.rpc(
//     "get_organization_stats",
//     { org_uuid: orgId }
//   );

//   if (statsError) {
//     console.error("Error fetching stats:", statsError);
//   }

//   // Get recent applications (for analytics)
//   const { data: recentApps, error: appsError } = await supabase
//     .from("job_applications")
//     .select("*")
//     .eq("organization_id", orgId)
//     .order("applied_at", { ascending: false })
//     .limit(10);

//   if (appsError) {
//     console.error("Error fetching applications:", appsError);
//   }

//   return {
//     organization: org,
//     members: members || [],
//     stats: stats?.[0] || {
//       total_members: 0,
//       total_jobs: 0,
//       total_applications: 0,
//       total_resumes: 0,
//     },
//     recentApplications: recentApps || [],
//   };
// }

// export default async function ManagerDashboardPage({ 
//   params 
// }: { 
//   params: { slug: string } 
// }) {
//   const orgAuth = await requireOrgAuth(params.slug);
  
//   // Verify user is a manager
//   if (orgAuth.role !== 'manager') {
//     redirect(`/org/${params.slug}/dashboard`);
//   }
  
//   const data = await getManagerDashboardData(orgAuth.organizationId, orgAuth.user.id);
  
//   if (!data) {
//     redirect("/org/error");
//   }
  
//   return (
//     <ManagerDashboardClient 
//       organization={data.organization}
//       members={data.members}
//       stats={data.stats}
//       recentApplications={data.recentApplications}
//     />
//   );
// }