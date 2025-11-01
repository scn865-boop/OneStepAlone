// client/src/components/usage/UsageDashboard.tsx
'use client';

import { useEffect, useState } from 'react';
// import { } from '@/services/user-services/usage-service';
import { OrgUsageService, type OrgUsageStats } from '@/services/organization/org-usage';
import type { UsageStats } from '@/types/usage';
import { canViewUsage, canExportLogs } from '@/types/usage';

interface UsageDashboardProps {
  userId: string;
  organizationId?: string;
  userRole: string;
  viewType?: 'personal' | 'organization';
}

export default function UsageDashboard({
  userId,
  organizationId,
  userRole,
  viewType = 'personal',
}: UsageDashboardProps) {
  const [loading, setLoading] = useState(true);
  const [personalUsage, setPersonalUsage] = useState<UsageStats | null>(null);
  const [orgUsage, setOrgUsage] = useState<OrgUsageStats | null>(null);
  const [activeTab, setActiveTab] = useState<'personal' | 'organization'>(viewType);

  useEffect(() => {
    loadUsageData();
  }, [userId, organizationId, activeTab]);

  const loadUsageData = async () => {
    try {
      setLoading(true);

      if (activeTab === 'personal' && canViewUsage(userRole, 'own')) {
        const usage = await OrgUsageService.getOrgUsage(userId);
        const subscription = await import('@/services/user-services/subscription-service')
          .then(m => m.getCurrentSubscription(userId));
        const stats = OrgUsageService.calculateUsageStats(usage, subscription);
        setPersonalUsage(stats);
      }

      if (activeTab === 'organization' && organizationId && canViewUsage(userRole, 'all')) {
        const orgStats = await OrgUsageService.getDetailedStats(organizationId);
        setOrgUsage(orgStats);
      }
    } catch (error) {
      console.error('Error loading usage data:', error);
    } finally {
      setLoading(false);
    }
  };

  const exportData = async () => {
    if (!canExportLogs(userRole)) {
      alert('You do not have permission to export logs');
      return;
    }

    try {
      const data = activeTab === 'personal' ? personalUsage : orgUsage;
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `usage-export-${activeTab}-${new Date().toISOString().slice(0, 10)}.json`;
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
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      {organizationId && canViewUsage(userRole, 'all') && (
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('personal')}
              className={`px-4 py-2 rounded-lg font-medium transition ${
                activeTab === 'personal'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              My Usage
            </button>
            <button
              onClick={() => setActiveTab('organization')}
              className={`px-4 py-2 rounded-lg font-medium transition ${
                activeTab === 'organization'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Organization Usage
            </button>
          </div>
          {canExportLogs(userRole) && (
            <button
              onClick={exportData}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              Export Data
            </button>
          )}
        </div>
      )}

      {/* Personal Usage View */}
      {activeTab === 'personal' && personalUsage && (
        <div className="space-y-6">
          <h2 className="text-2xl font-bold text-gray-900">Personal Usage</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Jobs Scraped */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-gray-500">Jobs Scraped</h3>
                <div className="text-xs text-gray-400">
                  {personalUsage.percentage_used.jobs}%
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-gray-900">
                    {personalUsage.current_month.jobs_scraped}
                  </span>
                  <span className="text-sm text-gray-500">
                    / {personalUsage.limits.jobs_per_month}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      personalUsage.percentage_used.jobs > 90
                        ? 'bg-red-600'
                        : personalUsage.percentage_used.jobs > 70
                        ? 'bg-yellow-600'
                        : 'bg-green-600'
                    }`}
                    style={{ width: `${Math.min(personalUsage.percentage_used.jobs, 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Applications Sent */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-gray-500">Applications Sent</h3>
                <div className="text-xs text-gray-400">
                  {personalUsage.percentage_used.applications}%
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-gray-900">
                    {personalUsage.current_month.applications_sent}
                  </span>
                  <span className="text-sm text-gray-500">
                    / {personalUsage.limits.applications_per_day} daily
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      personalUsage.percentage_used.applications > 90
                        ? 'bg-red-600'
                        : personalUsage.percentage_used.applications > 70
                        ? 'bg-yellow-600'
                        : 'bg-blue-600'
                    }`}
                    style={{ width: `${Math.min(personalUsage.percentage_used.applications, 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Resumes Uploaded */}
            <div className="bg-white rounded-lg shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-gray-500">Resumes Uploaded</h3>
                <div className="text-xs text-gray-400">
                  {personalUsage.percentage_used.resumes}%
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-gray-900">
                    {personalUsage.current_month.resumes_uploaded}
                  </span>
                  <span className="text-sm text-gray-500">
                    / {personalUsage.limits.resumes}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      personalUsage.percentage_used.resumes > 90
                        ? 'bg-red-600'
                        : personalUsage.percentage_used.resumes > 70
                        ? 'bg-yellow-600'
                        : 'bg-purple-600'
                    }`}
                    style={{ width: `${Math.min(personalUsage.percentage_used.resumes, 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Features */}
          <div className="bg-white rounded-lg shadow-sm p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Your Features</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center gap-2">
                <div className={`w-4 h-4 rounded-full ${
                  personalUsage.limits.auto_scrape_enabled ? 'bg-green-500' : 'bg-gray-300'
                }`} />
                <span className="text-sm text-gray-700">Auto-scrape</span>
              </div>
              <div className="flex items-center gap-2">
                <div className={`w-4 h-4 rounded-full ${
                  personalUsage.limits.priority_support ? 'bg-green-500' : 'bg-gray-300'
                }`} />
                <span className="text-sm text-gray-700">Priority Support</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Organization Usage View */}
      {activeTab === 'organization' && orgUsage && (
        <div className="space-y-6">
          <h2 className="text-2xl font-bold text-gray-900">Organization Usage</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <UsageCard
              title="Jobs Scraped"
              value={orgUsage.current_period.jobs_scraped}
              limit={orgUsage.limits.max_jobs}
              trend={orgUsage.trending.jobs_trend}
              color="green"
            />
            <UsageCard
              title="Applications"
              value={orgUsage.current_period.applications_sent}
              limit={orgUsage.limits.max_applications}
              trend={orgUsage.trending.applications_trend}
              color="blue"
            />
            <UsageCard
              title="Resumes"
              value={orgUsage.current_period.resumes_processed}
              limit={orgUsage.limits.max_resumes}
              trend={orgUsage.trending.resumes_trend}
              color="purple"
            />
            <UsageCard
              title="API Calls"
              value={orgUsage.current_period.api_calls}
              limit={10000}
              trend={0}
              color="orange"
            />
          </div>

          {/* Team Activity */}
          {canViewUsage(userRole, 'team') && (
            <div className="bg-white rounded-lg shadow-sm p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Team Activity</h3>
              <div className="space-y-3">
                {orgUsage.usage_by_member.slice(0, 5).map((member) => (
                  <div key={member.user_id} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                        <span className="text-sm font-medium text-blue-600">
                          {member.user_name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-gray-900">{member.user_name}</div>
                        <div className="text-xs text-gray-500">{member.role}</div>
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <div className="text-gray-900 font-medium">
                        {member.jobs_scraped + member.applications_sent + member.resumes_uploaded} actions
                      </div>
                      <div className="text-gray-500 text-xs">
                        {member.last_active === 'Never' ? 'Never' : new Date(member.last_active).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Helper Component for Usage Cards
function UsageCard({
  title,
  value,
  limit,
  trend,
  color,
}: {
  title: string;
  value: number;
  limit: number;
  trend: number;
  color: 'green' | 'blue' | 'purple' | 'orange';
}) {
  const colorClasses = {
    green: 'bg-green-100 text-green-600',
    blue: 'bg-blue-100 text-blue-600',
    purple: 'bg-purple-100 text-purple-600',
    orange: 'bg-orange-100 text-orange-600',
  };

  return (
    <div className="bg-white rounded-lg shadow-sm p-6">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-medium text-gray-500">{title}</h3>
        <div className={`px-2 py-1 rounded text-xs font-medium ${
          trend >= 0 ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'
        }`}>
          {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}%
        </div>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold text-gray-900">{value}</span>
        <span className="text-sm text-gray-500">/ {limit}</span>
      </div>
    </div>
  );
}