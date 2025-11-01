'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { OrgUsageService, type OrgUsageStats, type OrgUsageRecord } from '@/services/organization/org-usage';
import { OrgAuditLogger, type AuditLogStats } from '@/services/organization/org-audit-logger';
import { supabase } from '@/lib/supabaseClient';
type OrgAnalyticsPageProps = {
  organizationId: string;
  userRole: string;
};

export default function OrgAnalyticsPage({ organizationId, userRole }: OrgAnalyticsPageProps) {

    
  const params = useParams();
  const router = useRouter();
  const slug = params.slug as string;

  const [loading, setLoading] = useState(true);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [usageStats, setUsageStats] = useState<OrgUsageStats | null>(null);
  const [auditStats, setAuditStats] = useState<AuditLogStats | null>(null);
  const [usageHistory, setUsageHistory] = useState<OrgUsageRecord[]>([]);
  const [timeRange, setTimeRange] = useState<30 | 60 | 90>(30);

  useEffect(() => {
    loadAnalytics();
  }, [slug, timeRange]);
const loadAnalytics = async () => {
  try {
    setLoading(true);

    // Get organization with explicit type
    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .select('id')
      .eq('slug', slug)
      .single<{ id: string }>();

    if (orgError || !org) {
      console.error('Organization not found:', orgError);
      setLoading(false);
      return;
    }

    // Now TypeScript knows org.id exists
    setOrgId(org.id);

    // Load usage stats
    const usage = await OrgUsageService.getDetailedStats(org.id);
    setUsageStats(usage);

    // Load audit stats
    const audit = await OrgAuditLogger.getStats(org.id, timeRange);
    setAuditStats(audit);

    // Load usage history
    const history = await OrgUsageService.getUsageHistory(org.id, 6);
    setUsageHistory(history);

  } catch (error) {
    console.error('Error loading analytics:', error);
  } finally {
    setLoading(false);
  }
};

  const exportAuditLogs = async () => {
    if (!orgId) return;
    
    try {
      const csv = await OrgAuditLogger.exportToCSV(orgId);
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `org-audit-logs-${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export error:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4" />
          <p className="text-gray-600">Loading analytics...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto p-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Organization Analytics</h1>
            <p className="text-gray-600 mt-2">Detailed insights and usage statistics</p>
          </div>
          <div className="flex gap-4">
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(Number(e.target.value) as 30 | 60 | 90)}
              className="px-4 py-2 border border-gray-300 rounded-lg"
            >
              <option value={30}>Last 30 days</option>
              <option value={60}>Last 60 days</option>
              <option value={90}>Last 90 days</option>
            </select>
            <button
              onClick={exportAuditLogs}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Export Audit Logs
            </button>
          </div>
        </div>

        {/* Usage Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Jobs Scraped</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">
                  {usageStats?.current_period.jobs_scraped || 0}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  of {usageStats?.limits.max_jobs || 0} limit
                </p>
              </div>
              <div className={`p-3 rounded-lg ${
                (usageStats?.trending.jobs_trend || 0) >= 0 
                  ? 'bg-green-100 text-green-600' 
                  : 'bg-red-100 text-red-600'
              }`}>
                {(usageStats?.trending.jobs_trend || 0) >= 0 ? '↑' : '↓'} 
                {Math.abs(usageStats?.trending.jobs_trend || 0)}%
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Applications Sent</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">
                  {usageStats?.current_period.applications_sent || 0}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  of {usageStats?.limits.max_applications || 0} daily
                </p>
              </div>
              <div className={`p-3 rounded-lg ${
                (usageStats?.trending.applications_trend || 0) >= 0 
                  ? 'bg-green-100 text-green-600' 
                  : 'bg-red-100 text-red-600'
              }`}>
                {(usageStats?.trending.applications_trend || 0) >= 0 ? '↑' : '↓'} 
                {Math.abs(usageStats?.trending.applications_trend || 0)}%
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Resumes Processed</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">
                  {usageStats?.current_period.resumes_processed || 0}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  of {usageStats?.limits.max_resumes || 0} limit
                </p>
              </div>
              <div className={`p-3 rounded-lg ${
                (usageStats?.trending.resumes_trend || 0) >= 0 
                  ? 'bg-green-100 text-green-600' 
                  : 'bg-red-100 text-red-600'
              }`}>
                {(usageStats?.trending.resumes_trend || 0) >= 0 ? '↑' : '↓'} 
                {Math.abs(usageStats?.trending.resumes_trend || 0)}%
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Total Actions</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">
                  {auditStats?.total_actions || 0}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  in last {timeRange} days
                </p>
              </div>
              <div className="p-3 rounded-lg bg-purple-100">
                <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Usage History Chart */}
        <div className="bg-white rounded-lg shadow-sm p-6 mb-8">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Usage History (6 Months)</h2>
          <div className="space-y-4">
            {usageHistory.map((record) => (
              <div key={record.id} className="border-b border-gray-200 pb-4 last:border-0">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium text-gray-900">{record.month}</span>
                  <span className="text-sm text-gray-500">
                    {record.jobs_scraped + record.applications_sent + record.resumes_processed} total actions
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <span className="text-gray-500">Jobs:</span>
                    <span className="ml-2 font-medium text-gray-900">{record.jobs_scraped}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Applications:</span>
                    <span className="ml-2 font-medium text-gray-900">{record.applications_sent}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Resumes:</span>
                    <span className="ml-2 font-medium text-gray-900">{record.resumes_processed}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Member Activity */}
        <div className="bg-white rounded-lg shadow-sm p-6 mb-8">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Team Member Activity</h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Member
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Jobs Scraped
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Applications
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Resumes
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Last Active
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {usageStats?.usage_by_member.map((member) => (
                  <tr key={member.user_id}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-gray-900">{member.user_name}</div>
                        <div className="text-sm text-gray-500">{member.user_email}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="px-2 py-1 text-xs font-medium rounded-full bg-blue-100 text-blue-800">
                        {member.role}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {member.jobs_scraped}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {member.applications_sent}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {member.resumes_uploaded}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {member.last_active === 'Never' 
                        ? 'Never' 
                        : new Date(member.last_active).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Audit Activity Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow-sm p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Actions by Type</h2>
            <div className="space-y-3">
              {auditStats && Object.entries(auditStats.actions_by_type).map(([action, count]) => (
                <div key={action} className="flex items-center justify-between">
                  <div className="flex items-center">
                    <div className="w-32 text-sm text-gray-600">
                      {action.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                    </div>
                    <div className="flex-1 ml-4">
                      <div className="bg-gray-200 rounded-full h-2 overflow-hidden">
                        <div 
                          className="bg-blue-600 h-2" 
                          style={{ 
                            width: `${(count / (auditStats?.total_actions || 1)) * 100}%` 
                          }}
                        />
                      </div>
                    </div>
                  </div>
                  <span className="ml-4 text-sm font-medium text-gray-900">{count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Top Contributors</h2>
            <div className="space-y-3">
              {auditStats?.top_users.slice(0, 10).map((user, index) => (
                <div key={user.user_id} className="flex items-center justify-between">
                  <div className="flex items-center">
                    <span className="w-6 text-sm font-bold text-gray-400">#{index + 1}</span>
                    <span className="ml-4 text-sm text-gray-900">{user.user_email}</span>
                  </div>
                  <span className="text-sm font-medium text-gray-900">{user.count} actions</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Audit Logs */}
        <div className="bg-white rounded-lg shadow-sm p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Recent Activity</h2>
          <div className="space-y-4">
            {auditStats?.recent_actions.map((log) => (
              <div key={log.id} className="border-l-4 border-blue-500 pl-4 py-2">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-gray-900">
                        {(log as any).users?.email || 'Unknown User'}
                      </span>
                      <span className="text-sm text-gray-500">
                        {log.action.replace(/_/g, ' ')}
                      </span>
                      <span className="text-xs text-gray-400">
                        {log.entity_type}
                      </span>
                    </div>
                    {log.new_values && Object.keys(log.new_values).length > 0 && (
                      <div className="mt-1 text-xs text-gray-500">
                        {Object.entries(log.new_values).slice(0, 3).map(([key, value]) => (
                          <span key={key} className="mr-3">
                            {key}: {String(value).slice(0, 50)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="text-xs text-gray-400">
                    {new Date(log.created_at!).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}