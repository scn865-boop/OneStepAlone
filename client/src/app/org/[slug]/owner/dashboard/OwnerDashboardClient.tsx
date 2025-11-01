// client/src/app/org/[slug]/owner/dashboard/OwnerDashboardClient.tsx
"use client";

import { useState } from "react";
import {
  Users,
  Briefcase,
  FileText,
  TrendingUp,
  Settings,
  DollarSign,
  Activity,
  BarChart3,
  Zap,
  UserPlus,
} from "lucide-react";
import OrgAnalyticsPage from "@/components/org/OrgAnalyticsPage";
import type { LucideIcon } from "lucide-react";
import UsageDashboard from "@/components/org/UsageDashboard";
import { InviteUserForm } from "@/components/org/InviteUserForm";
import { useAuth } from "@/context/AuthUserContext";
import type {
  Organization,
  OrganizationMember,
} from "@/types/org/organization"; //
import type {
  UsageStats,
  AuditLogEntry,
  OrgUsageRecord,
  OrgUsageStats,
} from "@/types/usage"; // adjust paths as needed
import type { SubscriptionPlan } from "@/types/user/subscription";
type Props = {
  organization: Organization;
  members: OrganizationMember[];
  stats: UsageStats;
  subscription: SubscriptionPlan;
  auditLogs: AuditLogEntry[];
  usage: OrgUsageRecord[];
  detailedStats: OrgUsageStats;
  userRole: "owner" | "admin" | "manager" | "member" | "viewer" | "recruiter";
};
type TabKey = "overview" | "analytics" | "usage" | "members" | "activity";
export type SubscriptionStatus =
  | "active"
  | "canceled"
  | "past_due"
  | "trialing"
  | "paused";

export default function OwnerDashboardClient({
  organization,
  members,
  stats,
  subscription,
  auditLogs,
  usage,
  detailedStats,
  userRole,
}: Props) {
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [showInviteModal, setShowInviteModal] = useState(false);
  const tabs: { key: TabKey; label: string; icon: LucideIcon }[] = [
    { key: "overview", label: "Overview", icon: DollarSign },
    { key: "analytics", label: "Analytics", icon: BarChart3 },
    { key: "usage", label: "Usage", icon: Zap },
    { key: "members", label: "Members", icon: Users },
    { key: "activity", label: "Activity", icon: Activity },
  ];
  const handleInviteSuccess = () => {
    setShowInviteModal(false);
    // Optionally refresh the page or reload members
    window.location.reload();
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                {organization.name}
              </h1>
              <p className="text-sm text-gray-600 mt-1">
                Owner Dashboard • {organization.slug}
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowInviteModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
              >
                <UserPlus className="w-5 h-5" />
                Invite Member
              </button>
              <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">
                <Settings className="w-5 h-5" />
                Settings
              </button>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="flex items-center gap-3">
                <Users className="w-8 h-8 text-blue-600" />
                <div>
                  <p className="text-sm text-gray-600">Total Members</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {stats.total_members || 0}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-green-50 rounded-lg p-4">
              <div className="flex items-center gap-3">
                <Briefcase className="w-8 h-8 text-green-600" />
                <div>
                  <p className="text-sm text-gray-600">Active Jobs</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {stats.total_jobs || 0}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-purple-50 rounded-lg p-4">
              <div className="flex items-center gap-3">
                <FileText className="w-8 h-8 text-purple-600" />
                <div>
                  <p className="text-sm text-gray-600">Applications</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {stats.total_applications || 0}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-orange-50 rounded-lg p-4">
              <div className="flex items-center gap-3">
                <TrendingUp className="w-8 h-8 text-orange-600" />
                <div>
                  <p className="text-sm text-gray-600">Resumes</p>
                  <p className="text-2xl font-bold text-gray-900">
                    {stats.total_resumes || 0}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex gap-8 overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`py-4 px-2 border-b-2 font-medium transition flex items-center gap-2 whitespace-nowrap ${
                    activeTab === tab.key
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Overview Tab */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Subscription Info */}
            {subscription && (
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <DollarSign className="w-5 h-5" />
                  Subscription Details
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm text-gray-600">Status</p>
                    <p className="text-lg font-semibold capitalize">
                      {subscription.status}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Seats Used</p>
                    <p className="text-lg font-semibold">
                      {subscription.seats_used} / {subscription.seats_included}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Next Billing</p>
                    <p className="text-lg font-semibold">
                      {subscription.current_period_end
                        ? new Date(
                            subscription.current_period_end
                          ).toLocaleDateString()
                        : "N/A"}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Recent Usage Summary */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Activity className="w-5 h-5" />
                Recent Usage
              </h3>
              {usage.length > 0 ? (
                <div className="space-y-3">
                  {usage.slice(0, 3).map((month) => (
                    <div
                      key={month.month}
                      className="flex items-center justify-between py-2 border-b last:border-b-0"
                    >
                      <span className="font-medium">{month.month}</span>
                      <div className="flex gap-6 text-sm">
                        <span>Jobs: {month.jobs_scraped}</span>
                        <span>Apps: {month.applications_sent}</span>
                        <span>Storage: {month.storage_used_mb} MB</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-600">No usage data available</p>
              )}
            </div>

            {/* Quick Stats */}
            {detailedStats && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                  <h4 className="text-sm font-medium text-gray-600 mb-2">
                    Jobs Trend
                  </h4>
                  <p
                    className={`text-2xl font-bold ${detailedStats.trending.jobs_trend >= 0 ? "text-green-600" : "text-red-600"}`}
                  >
                    {detailedStats.trending.jobs_trend >= 0 ? "+" : ""}
                    {detailedStats.trending.jobs_trend}%
                  </p>
                  <p className="text-sm text-gray-600 mt-1">vs last month</p>
                </div>
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                  <h4 className="text-sm font-medium text-gray-600 mb-2">
                    Applications Trend
                  </h4>
                  <p
                    className={`text-2xl font-bold ${detailedStats.trending.applications_trend >= 0 ? "text-green-600" : "text-red-600"}`}
                  >
                    {detailedStats.trending.applications_trend >= 0 ? "+" : ""}
                    {detailedStats.trending.applications_trend}%
                  </p>
                  <p className="text-sm text-gray-600 mt-1">vs last month</p>
                </div>
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                  <h4 className="text-sm font-medium text-gray-600 mb-2">
                    Resumes Trend
                  </h4>
                  <p
                    className={`text-2xl font-bold ${detailedStats.trending.resumes_trend >= 0 ? "text-green-600" : "text-red-600"}`}
                  >
                    {detailedStats.trending.resumes_trend >= 0 ? "+" : ""}
                    {detailedStats.trending.resumes_trend}%
                  </p>
                  <p className="text-sm text-gray-600 mt-1">vs last month</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Analytics Tab */}
        {activeTab === "analytics" && (
          <OrgAnalyticsPage
            organizationId={organization.id}
            userRole={userRole}
          />
        )}

        {/* Usage Tab */}
        {activeTab === "usage" && user && (
          <UsageDashboard
            userId={user.id}
            organizationId={organization.id}
            userRole={userRole}
            viewType="organization"
          />
        )}

        {/* Members Tab */}
        {activeTab === "members" && (
          <div className="space-y-6">
            {/* Invite Form */}
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Invite New Member
              </h3>
              <InviteUserForm
                organizationId={organization.id}
                organizationName={organization.name}
                onSuccess={handleInviteSuccess}
              />
            </div>

            {/* Members List */}
            <div className="bg-white rounded-lg border border-gray-200">
              <div className="p-6 border-b border-gray-200">
                <h3 className="text-lg font-semibold text-gray-900">
                  Team Members
                </h3>
                <p className="text-sm text-gray-600 mt-1">
                  {members.length} active members
                </p>
              </div>
              <div className="divide-y divide-gray-200">
                {members.map((member) => (
                  <div
                    key={member.id}
                    className="p-4 flex items-center justify-between hover:bg-gray-50 transition"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                        <span className="text-blue-600 font-semibold">
                          {member.users?.email?.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">
                          {member.users?.full_name || member.users?.email}
                        </p>
                        <p className="text-sm text-gray-600">
                          {member.users?.email}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm font-medium capitalize">
                        {member.role}
                      </span>
                      <span className="text-sm text-gray-600">
                        Joined {new Date(member.joined_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Activity Tab */}
        {activeTab === "activity" && (
          <div className="bg-white rounded-lg border border-gray-200">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                Recent Activity
              </h3>
              <p className="text-sm text-gray-600 mt-1">
                Latest organization actions and events
              </p>
            </div>
            <div className="divide-y divide-gray-200">
              {auditLogs.length > 0 ? (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-4 hover:bg-gray-50 transition">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-gray-900">
                          {log.action}
                        </p>
                        <p className="text-sm text-gray-600">
                          {log.entity_type && `${log.entity_type} • `}
                          {log.created_at
                            ? new Date(log.created_at).toLocaleString()
                            : "Unknown date"}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <p className="p-6 text-gray-600">No recent activity</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full m-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold">Invite Team Member</h3>
              <button
                onClick={() => setShowInviteModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
            <InviteUserForm
              organizationId={organization.id}
              organizationName={organization.name}
              onSuccess={handleInviteSuccess}
            />
          </div>
        </div>
      )}
    </div>
  );
}
