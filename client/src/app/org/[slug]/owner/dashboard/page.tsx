import { use } from 'react';
import { redirect } from 'next/navigation';
import { getSupabaseAdmin } from '@/lib/supabase/supabaseAdmin';
import { OrgUsageService } from '@/services/organization/org-usage';
import OwnerDashboardClient from './OwnerDashboardClient';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default function OwnerDashboard({ params }: PageProps) {
  // ✅ FIX: Unwrap the params Promise using React.use()
  const { slug } = use(params);

  return <OwnerDashboardContent slug={slug} />;
}

async function OwnerDashboardContent({ slug }: { slug: string }) {
  const admin = await getSupabaseAdmin();

  // Fetch organization
  const { data: organization, error: orgError } = await admin
    .from('organizations')
    .select('*')
    .eq('slug', slug)
    .single();

  if (orgError || !organization) {
    console.error('Organization not found:', orgError);
    redirect('/dashboard');
  }

  // Fetch all data in parallel
  const [
    membersResult,
    subscriptionResult,
    auditLogsResult,
    usageHistoryResult,
    detailedStatsResult,
  ] = await Promise.all([
    // Members
    admin
      .from('organization_members')
      .select(`
        *,
        users!organization_members_user_id_fkey(id, email, full_name, avatar_url)
      `)
      .eq('organization_id', organization.id)
      .eq('is_active', true),

    // Subscription
    admin
      .from('organization_subscriptions')
      .select('*, subscription_plans(*)')
      .eq('organization_id', organization.id)
      .eq('status', 'active')
      .maybeSingle(),

    // Audit logs (using organization_audit_logs table)
    admin
      .from('organization_audit_logs')
      .select('*')
      .eq('organization_id', organization.id)
      .order('created_at', { ascending: false })
      .limit(20),

    // Usage history (last 6 months)
    OrgUsageService.getUsageHistory(organization.id, 6),

    // Detailed stats for analytics
    OrgUsageService.getDetailedStats(organization.id),
  ]);

  // Calculate basic stats from usage and members
  const currentMonth = new Date().toISOString().slice(0, 7);
  const currentUsage = usageHistoryResult.find(u => u.month.startsWith(currentMonth));

  const stats = {
    total_members: membersResult.data?.length || 0,
    total_jobs: currentUsage?.jobs_scraped || 0,
    total_applications: currentUsage?.applications_sent || 0,
    total_resumes: currentUsage?.resumes_processed || 0,
  };

  // ✅ FIX: Serialize all data to plain objects
  const serializedData = {
    organization: JSON.parse(JSON.stringify(organization)),
    members: JSON.parse(JSON.stringify(membersResult.data || [])),
    stats: JSON.parse(JSON.stringify(stats)),
    subscription: JSON.parse(JSON.stringify(subscriptionResult.data || null)),
    auditLogs: JSON.parse(JSON.stringify(auditLogsResult.data || [])),
    usage: JSON.parse(JSON.stringify(usageHistoryResult || [])),
    detailedStats: JSON.parse(JSON.stringify(detailedStatsResult || null)),
  };

  return (
    <OwnerDashboardClient
      organization={serializedData.organization}
      members={serializedData.members}
      stats={serializedData.stats}
      subscription={serializedData.subscription}
      auditLogs={serializedData.auditLogs}
      usage={serializedData.usage}
      detailedStats={serializedData.detailedStats}
      userRole="owner"
    />
  );
}
          // // src/app/org/[slug]/owner/dashboard/page.tsx
// // This version trusts that middleware has already validated auth
// import { createClient } from '@/lib/supabase/server';

// async function getOwnerDashboardData(orgSlug: string) {
//   const supabase = await createClient();
  
//   // Get current user (middleware ensures this exists)
//   const { data: { user } } = await supabase.auth.getUser();
  
//   if (!user) {
//     // This should never happen if middleware is working
//     throw new Error('No user found');
//   }

//   // Get organization
//   const { data: org, error: orgError } = await supabase
//     .from('organizations')
//     .select('id, name, slug, logo_url, created_at')
//     .eq('slug', orgSlug)
//     .single();

//   if (orgError || !org) {
//     throw new Error('Organization not found');
//   }

//   // Get membership
//   const { data: membership } = await supabase
//     .from('organization_members')
//     .select('*')
//     .eq('organization_id', org.id)
//     .eq('user_id', user.id)
//     .eq('is_active', true)
//     .single();

//   // Get organization stats
//   const { count: memberCount } = await supabase
//     .from('organization_members')
//     .select('*', { count: 'exact', head: true })
//     .eq('organization_id', org.id)
//     .eq('is_active', true);

//   const { count: jobsCount } = await supabase
//     .from('jobs')
//     .select('*', { count: 'exact', head: true })
//     .eq('organization_id', org.id)
//     .eq('status', 'active');

//   const { data: recentApplications } = await supabase
//     .from('job_applications')
//     .select('*')
//     .eq('organization_id', org.id)
//     .order('applied_at', { ascending: false })
//     .limit(10);

//   return {
//     user,
//     organization: org,
//     membership,
//     stats: {
//       memberCount: memberCount || 0,
//       jobsCount: jobsCount || 0,
//       applicationsCount: recentApplications?.length || 0,
//     },
//   };
// }

// export default async function OwnerDashboardPage({
//   params,
// }: {
//   params: Promise<{ slug: string }>;
// }) {
//   const { slug } = await params;
  
//   let data;
//   try {
//     data = await getOwnerDashboardData(slug);
//   } catch (error) {
//     console.error('Dashboard data fetch error:', error);
//     // Redirect to login if data fetch fails
//     return (
//       <div className="min-h-screen flex items-center justify-center bg-gray-50">
//         <div className="text-center">
//           <h2 className="text-2xl font-bold text-gray-900 mb-4">
//             Unable to load dashboard
//           </h2>
//           <p className="text-gray-600 mb-4">
//             Please try logging in again.
//           </p>
//           <a
//             href="/login"
//             className="inline-block bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700"
//           >
//             Go to Login
//           </a>
//         </div>
//       </div>
//     );
//   }

//   return (
//     <div className="min-h-screen bg-gray-50">
//       <div className="max-w-7xl mx-auto p-8">
//         {/* Header */}
//         <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
//           <div className="flex items-center justify-between">
//             <div>
//               <h1 className="text-3xl font-bold text-gray-900">
//                 Owner Dashboard
//               </h1>
//               <p className="text-gray-600 mt-2">
//                 {data.organization.name}
//               </p>
//               <p className="text-sm text-gray-500 mt-1">
//                 Welcome back, {data.user.email}
//               </p>
//             </div>
//             {data.organization.logo_url && (
//               <img 
//                 src={data.organization.logo_url} 
//                 alt="Organization Logo"
//                 className="h-16 w-16 rounded-lg object-cover"
//               />
//             )}
//           </div>
//         </div>

//         {/* Stats Grid */}
//         <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
//           <div className="bg-white rounded-lg shadow-sm p-6">
//             <div className="flex items-center justify-between">
//               <div>
//                 <p className="text-sm text-gray-500">Team Members</p>
//                 <p className="text-3xl font-bold text-gray-900 mt-1">
//                   {data.stats.memberCount}
//                 </p>
//               </div>
//               <div className="bg-blue-100 p-3 rounded-lg">
//                 <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
//                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
//                 </svg>
//               </div>
//             </div>
//           </div>

//           <div className="bg-white rounded-lg shadow-sm p-6">
//             <div className="flex items-center justify-between">
//               <div>
//                 <p className="text-sm text-gray-500">Active Jobs</p>
//                 <p className="text-3xl font-bold text-gray-900 mt-1">
//                   {data.stats.jobsCount}
//                 </p>
//               </div>
//               <div className="bg-green-100 p-3 rounded-lg">
//                 <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
//                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
//                 </svg>
//               </div>
//             </div>
//           </div>

//           <div className="bg-white rounded-lg shadow-sm p-6">
//             <div className="flex items-center justify-between">
//               <div>
//                 <p className="text-sm text-gray-500">Applications</p>
//                 <p className="text-3xl font-bold text-gray-900 mt-1">
//                   {data.stats.applicationsCount}
//                 </p>
//               </div>
//               <div className="bg-purple-100 p-3 rounded-lg">
//                 <svg className="w-8 h-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
//                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
//                 </svg>
//               </div>
//             </div>
//           </div>
//         </div>

//         {/* Quick Actions */}
//         <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
//           <a href={`/org/${slug}/members`} className="bg-white rounded-lg shadow-sm p-6 hover:shadow-md transition">
//             <h3 className="text-lg font-semibold text-gray-900 mb-2">
//               Manage Members
//             </h3>
//             <p className="text-gray-600 text-sm">
//               Add, remove, and manage team members
//             </p>
//           </a>

//           <a href={`/org/${slug}/jobs`} className="bg-white rounded-lg shadow-sm p-6 hover:shadow-md transition">
//             <h3 className="text-lg font-semibold text-gray-900 mb-2">
//               Job Postings
//             </h3>
//             <p className="text-gray-600 text-sm">
//               Create and manage job postings
//             </p>
//           </a>

//           <a href={`/org/${slug}/settings`} className="bg-white rounded-lg shadow-sm p-6 hover:shadow-md transition">
//             <h3 className="text-lg font-semibold text-gray-900 mb-2">
//               Settings
//             </h3>
//             <p className="text-gray-600 text-sm">
//               Configure organization settings
//             </p>
//           </a>

//           <a href={`/org/${slug}/analytics`} className="bg-white rounded-lg shadow-sm p-6 hover:shadow-md transition">
//             <h3 className="text-lg font-semibold text-gray-900 mb-2">
//               Analytics
//             </h3>
//             <p className="text-gray-600 text-sm">
//               View performance metrics
//             </p>
//           </a>
//         </div>

//         {/* Success Message */}
//         <div className="bg-green-50 border border-green-200 rounded-lg p-4">
//           <p className="text-green-800 font-medium">
//             🎉 Successfully logged in as owner of {data.organization.name}!
//           </p>
//           <p className="text-green-600 text-sm mt-1">
//             Role: {data.membership?.role} | Member since: {new Date(data.membership?.joined_at || '').toLocaleDateString()}
//           </p>
//         </div>
//       </div>
//     </div>
//   );
// }
// // src/app/org/[slug]/owner/dashboard/page.tsx
// import { requireOrgAuth } from '@/lib/supabase/auth-org';
// import { createClient } from '@/lib/supabase/server';
// import { redirect } from 'next/navigation';
// import { getOrgRole } from '@/services/organization/getOrgRole';

// async function getOwnerDashboardData(orgId: string) {
//   const supabase = await createClient();

//   // Get organization details
//   const { data: org, error: orgError } = await supabase
//     .from('organizations')
//     .select('id, name, slug, logo_url, created_at')
//     .eq('id', orgId)
//     .single();

//   if (orgError || !org) {
//     console.error('Error fetching organization:', orgError);
//     return null;
//   }

//   // Get organization members count
//   const { count: memberCount } = await supabase
//     .from('organization_members')
//     .select('*', { count: 'exact', head: true })
//     .eq('organization_id', orgId)
//     .eq('is_active', true);

//   // Get active jobs count (if you have a jobs table)
//   const { count: jobsCount } = await supabase
//     .from('jobs')
//     .select('*', { count: 'exact', head: true })
//     .eq('organization_id', orgId)
//     .eq('status', 'active')
//     .throwOnError();

//   // Get recent applications (if you have applications table)
//   const { data: recentApplications } = await supabase
//     .from('job_applications')
//     .select('*')
//     .eq('organization_id', orgId)
//     .order('applied_at', { ascending: false })
//     .limit(10);

//   return {
//     organization: org,
//     stats: {
//       memberCount: memberCount || 0,
//       jobsCount: jobsCount || 0,
//       applicationsCount: recentApplications?.length || 0,
//     },
//     recentApplications: recentApplications || [],
//   };
// }

// export default async function OwnerDashboardPage({
//   params,
// }: {
//   params: { slug: string };
// }) {
//   const orgAuth = await requireOrgAuth(params.slug);

//   // Normalize role safely
//   const role = getOrgRole(orgAuth);

//   // Guard: ensure role is allowed (owner or admin)
//   if (!['owner', 'admin'].includes(role)) {
//     redirect(`/org/${params.slug}/member/dashboard`);
//   }

//   // Guard: ensure required ids are present
//   const orgId = orgAuth?.organizationId;
//   if (!orgId) {
//     console.error('Missing orgId on orgAuth', { orgAuth });
//     redirect('/org/error');
//   }

//   const data = await getOwnerDashboardData(orgId);

//   if (!data) {
//     redirect('/org/error');
//   }

//   return (
//     <div className="min-h-screen bg-gray-50">
//       <div className="max-w-7xl mx-auto p-8">
//         {/* Header */}
//         <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
//           <div className="flex items-center justify-between">
//             <div>
//               <h1 className="text-3xl font-bold text-gray-900">
//                 Owner Dashboard
//               </h1>
//               <p className="text-gray-600 mt-2">
//                 {data.organization.name}
//               </p>
//             </div>
//             {data.organization.logo_url && (
//               <img 
//                 src={data.organization.logo_url} 
//                 alt="Organization Logo"
//                 className="h-16 w-16 rounded-lg object-cover"
//               />
//             )}
//           </div>
//         </div>

//         {/* Stats Grid */}
//         <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
//           <div className="bg-white rounded-lg shadow-sm p-6">
//             <div className="flex items-center justify-between">
//               <div>
//                 <p className="text-sm text-gray-500">Team Members</p>
//                 <p className="text-3xl font-bold text-gray-900 mt-1">
//                   {data.stats.memberCount}
//                 </p>
//               </div>
//               <div className="bg-blue-100 p-3 rounded-lg">
//                 <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
//                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
//                 </svg>
//               </div>
//             </div>
//           </div>

//           <div className="bg-white rounded-lg shadow-sm p-6">
//             <div className="flex items-center justify-between">
//               <div>
//                 <p className="text-sm text-gray-500">Active Jobs</p>
//                 <p className="text-3xl font-bold text-gray-900 mt-1">
//                   {data.stats.jobsCount}
//                 </p>
//               </div>
//               <div className="bg-green-100 p-3 rounded-lg">
//                 <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
//                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
//                 </svg>
//               </div>
//             </div>
//           </div>

//           <div className="bg-white rounded-lg shadow-sm p-6">
//             <div className="flex items-center justify-between">
//               <div>
//                 <p className="text-sm text-gray-500">Applications</p>
//                 <p className="text-3xl font-bold text-gray-900 mt-1">
//                   {data.stats.applicationsCount}
//                 </p>
//               </div>
//               <div className="bg-purple-100 p-3 rounded-lg">
//                 <svg className="w-8 h-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
//                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
//                 </svg>
//               </div>
//             </div>
//           </div>
//         </div>

//         {/* Quick Actions */}
//         <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
//           <a href={`/org/${params.slug}/members`} className="bg-white rounded-lg shadow-sm p-6 hover:shadow-md transition">
//             <h3 className="text-lg font-semibold text-gray-900 mb-2">
//               Manage Members
//             </h3>
//             <p className="text-gray-600 text-sm">
//               Add, remove, and manage team members
//             </p>
//           </a>

//           <a href={`/org/${params.slug}/jobs`} className="bg-white rounded-lg shadow-sm p-6 hover:shadow-md transition">
//             <h3 className="text-lg font-semibold text-gray-900 mb-2">
//               Job Postings
//             </h3>
//             <p className="text-gray-600 text-sm">
//               Create and manage job postings
//             </p>
//           </a>

//           <a href={`/org/${params.slug}/settings`} className="bg-white rounded-lg shadow-sm p-6 hover:shadow-md transition">
//             <h3 className="text-lg font-semibold text-gray-900 mb-2">
//               Settings
//             </h3>
//             <p className="text-gray-600 text-sm">
//               Configure organization settings
//             </p>
//           </a>

//           <a href={`/org/${params.slug}/analytics`} className="bg-white rounded-lg shadow-sm p-6 hover:shadow-md transition">
//             <h3 className="text-lg font-semibold text-gray-900 mb-2">
//               Analytics
//             </h3>
//             <p className="text-gray-600 text-sm">
//               View performance metrics
//             </p>
//           </a>
//         </div>

//         {/* Debug Info */}
//         <div className="bg-gray-100 rounded-lg p-4">
//           <details>
//             <summary className="cursor-pointer font-medium text-gray-700">
//               Debug Info (Developer)
//             </summary>
//             <pre className="mt-4 text-xs text-gray-600 overflow-auto">
//               {JSON.stringify({ orgAuth, data }, null, 2)}
//             </pre>
//           </details>
//         </div>
//       </div>
//     </div>
//   );
// }// // client\src\app\org\[slug]\owner\dashboard\page.tsx
// import React from 'react';
// import { redirect } from 'next/navigation';
// import { requireOrgAuth } from '@/lib/supabase/auth-org';
// import { getOrgRole } from '@/services/organization/getOrgRole';
// import OwnerDashboardClient from './OwnerDashboardClient';
// import { createClient } from '@/lib/supabase/server';

// async function getOwnerDashboardData(orgId: string) {
//   const supabase = await createClient();

//   const { data: org, error: orgError } = await supabase
//     .from('organizations')
//     .select('*')
//     .eq('id', orgId)
//     .single();

//   if (orgError || !org) {
//     console.error('Error fetching organization:', orgError);
//     return null;
//   }

//   const { data: members, error: membersError } = await supabase
//     .from('organization_members')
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
//     .eq('organization_id', orgId)
//     .eq('is_active', true)
//     .order('joined_at', { ascending: false });

//   if (membersError) console.error('Error fetching members:', membersError);

//   const { data: stats, error: statsError } = await supabase.rpc(
//     'get_organization_stats',
//     { org_uuid: orgId }
//   );
//   if (statsError) console.error('Error fetching stats:', statsError);

//   const { data: subscription, error: subError } = await supabase
//     .from('organization_subscriptions')
//     .select('*')
//     .eq('organization_id', orgId)
//     .single();
//   if (subError) console.error('Error fetching subscription:', subError);

//   const { data: auditLogs, error: auditError } = await supabase
//     .from('organization_audit_logs')
//     .select('*')
//     .eq('organization_id', orgId)
//     .order('created_at', { ascending: false })
//     .limit(10);
//   if (auditError) console.error('Error fetching audit logs:', auditError);

//   const { data: usage, error: usageError } = await supabase
//     .from('organization_usage')
//     .select('*')
//     .eq('organization_id', orgId)
//     .order('month', { ascending: false })
//     .limit(3);
//   if (usageError) console.error('Error fetching usage:', usageError);

//   return {
//     organization: org,
//     members: members || [],
//     stats: stats?.[0] || {
//       total_members: 0,
//       total_jobs: 0,
//       total_applications: 0,
//       total_resumes: 0,
//     },
//     subscription: subscription || null,
//     auditLogs: auditLogs || [],
//     usage: usage || [],
//   };
// }

// export default async function OwnerDashboardPage({
//   params,
// }: {
//   params: { slug: string };
// }) {
//   const orgSlug = params.slug;

//   const orgAuth = await requireOrgAuth(orgSlug);
//   if (!orgAuth) redirect(`/org/${orgSlug}/login`);

//   // Normalize role and guard
//   const role = getOrgRole(orgAuth); // guaranteed string from helper

//   if (!['owner', 'admin'].includes(role)) {
//     redirect(`/org/${orgSlug}/dashboard`);
//   }

//   // Validate IDs exist before calling data loader
//   const orgId = orgAuth.organizationId;
//   const userId = orgAuth.user?.id;

//   if (!orgId || !userId) {
//     console.error('Missing orgId or userId on orgAuth', { orgAuth });
//     redirect('/org/error');
//   }

//   const data = await getOwnerDashboardData(orgId);
//   if (!data) redirect('/org/error');

//   return (
//     <OwnerDashboardClient
//       organization={data.organization}
//       members={data.members}
//       stats={data.stats}
//       subscription={data.subscription}
//       auditLogs={data.auditLogs}
//       usage={data.usage}
//       userRole={role} // role is a string, not string | undefined
//     />
//   );
// }