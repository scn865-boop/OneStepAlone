// client/src/services/organization/org-usage.ts (FIXED with proper relationship hints)
// import { supabase } from "@/lib/supabaseClient";
import { getSupabaseAdmin } from "@/lib/supabase/supabaseAdmin";
import type { SubscriptionPlan } from "@/types/user";
import { getSupabaseServerClient } from '@/lib/supabase/server';
import type { OrganizationUsage } from '@/types/org/organization';

export interface OrgUsageRecord {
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
}
interface MemberUser {
  id: string;
  email: string;
  full_name?: string;
}
export interface MemberActivity {
  user_id: string;
  user_email: string;
  user_name: string;
  role: string;
  jobs_scraped: number;
  applications_sent: number;
  resumes_uploaded: number;
  last_active: string;
}

export interface OrgUsageStats {
  current_period: {
    jobs_scraped: number;
    resumes_processed: number;
    applications_sent: number;
    api_calls: number;
    storage_used_mb: number;
  };
  limits: {
    max_jobs: number;
    max_resumes: number;
    max_applications: number;
    max_storage_mb: number;
  };
  usage_by_member: MemberActivity[];
  trending: {
    jobs_trend: number;
    applications_trend: number;
    resumes_trend: number;
  };
}

export interface UsageStats {
  jobs_scraped: number;
  resumes_processed: number;
  applications_sent: number;
  api_calls: number;
  storage_used_mb: number;
}



export class OrgUsageService {
  static async getOrgUsage(
    organizationId: string,
    monthYear?: string
  ): Promise<OrgUsageRecord | null> {
    try {
      const currentMonth = monthYear || new Date().toISOString().slice(0, 7);

      const admin = await getSupabaseAdmin();
      const { data, error } = await admin
        .from("organization_usage")
        .select("*")
        .eq("organization_id", organizationId)
        .eq("month", currentMonth)
        .maybeSingle();

      if (error && error.code !== "PGRST116") {
        console.error("Error fetching org usage:", error);
        return null;
      }

      if (data) return data as OrgUsageRecord;

      return await this.initializeOrgUsage(organizationId, currentMonth);
    } catch (error) {
      console.error("getOrgUsage error:", error);
      return null;
    }
  }

  static async initializeOrgUsage(
    organizationId: string,
    month: string
  ): Promise<OrgUsageRecord> {
    try {
      const admin = await getSupabaseAdmin();
      const { data, error } = await admin
        .from("organization_usage")
        .insert({
          organization_id: organizationId,
          month,
          jobs_scraped: 0,
          resumes_processed: 0,
          applications_sent: 0,
          api_calls: 0,
          storage_used_mb: 0,
        })
        .select()
        .single();

      if (error) {
        console.error("Error initializing org usage:", error);
        throw error;
      }

      return data as OrgUsageRecord;
    } catch (error) {
      console.error("initializeOrgUsage error:", error);
      throw error;
    }
  }

  static async incrementOrgUsage(
    organizationId: string,
    type: "jobs_scraped" | "resumes_processed" | "applications_sent" | "api_calls",
    amount: number = 1
  ): Promise<void> {
    try {
      const month = new Date().toISOString().slice(0, 7);
      const admin = await getSupabaseAdmin();

      let usage = await this.getOrgUsage(organizationId, month);
      if (!usage) {
        usage = await this.initializeOrgUsage(organizationId, month);
      }

      const { error } = await admin
        .from("organization_usage")
        .update({
          [type]: (usage[type] || 0) + amount,
          updated_at: new Date().toISOString(),
        })
        .eq("id", usage.id);

      if (error) {
        console.error("Error incrementing org usage:", error);
      }
    } catch (error) {
      console.error("incrementOrgUsage error:", error);
    }
  }
static async getDetailedStats(
  organizationId: string
): Promise<OrgUsageStats | null> {
  try {
    const admin = await getSupabaseAdmin();
    const currentMonth = new Date().toISOString().slice(0, 7);
    const lastMonth = new Date(new Date().setMonth(new Date().getMonth() - 1))
      .toISOString()
      .slice(0, 7);

    const currentUsage = await this.getOrgUsage(organizationId, currentMonth);
    const lastMonthUsage = await this.getOrgUsage(organizationId, lastMonth);

    const { data: subscription } = await admin
      .from("organization_subscriptions")
      .select("*, subscription_plans(*)")
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .single();

    const { data: members } = await admin
      .from("organization_members")
      .select(`
        user_id,
        role,
        users!organization_members_user_id_fkey(id, email, full_name)
      `)
      .eq("organization_id", organizationId)
      .eq("is_active", true);

    const memberActivity: MemberActivity[] = [];
    if (members) {
      for (const member of members) {
        const { data: usage } = await admin
          .from("user_usage")
          .select("*")
          .eq("user_id", member.user_id)
          .eq("month_year", currentMonth)
          .maybeSingle();

        const { data: lastActive } = await admin
          .from("scraping_logs")
          .select("started_at")
          .eq("user_id", member.user_id)
          .order("started_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const userData = member.users as MemberUser | null | undefined;

        memberActivity.push({
          user_id: member.user_id,
          user_email: userData?.email ?? "Unknown",
          user_name: userData?.full_name ?? userData?.email ?? "Unknown",
          role: member.role,
          jobs_scraped: usage?.jobs_scraped ?? 0,
          applications_sent: usage?.applications_sent ?? 0,
          resumes_uploaded: usage?.resumes_uploaded ?? 0,
          last_active: lastActive?.started_at ?? "Never",
        });
      }
    }

    const jobsTrend = lastMonthUsage?.jobs_scraped
      ? ((currentUsage?.jobs_scraped ?? 0) - lastMonthUsage.jobs_scraped) /
        lastMonthUsage.jobs_scraped * 100
      : 0;

    const applicationsTrend = lastMonthUsage?.applications_sent
      ? ((currentUsage?.applications_sent ?? 0) -
          lastMonthUsage.applications_sent) /
        lastMonthUsage.applications_sent * 100
      : 0;

    const resumesTrend = lastMonthUsage?.resumes_processed
      ? ((currentUsage?.resumes_processed ?? 0) -
          lastMonthUsage.resumes_processed) /
        lastMonthUsage.resumes_processed * 100
      : 0;

    const plan = subscription?.subscription_plans as SubscriptionPlan | null;

    return {
      current_period: {
        jobs_scraped: currentUsage?.jobs_scraped ?? 0,
        resumes_processed: currentUsage?.resumes_processed ?? 0,
        applications_sent: currentUsage?.applications_sent ?? 0,
        api_calls: currentUsage?.api_calls ?? 0,
        storage_used_mb: currentUsage?.storage_used_mb ?? 0,
      },
      limits: {
        max_jobs: plan?.max_jobs_per_month ?? 1000,
        max_resumes: plan?.max_resumes ?? 100,
        max_applications: plan?.max_applications_per_day ?? 50,
        max_storage_mb: 1000,
      },
      usage_by_member: memberActivity,
      trending: {
        jobs_trend: Math.round(jobsTrend),
        applications_trend: Math.round(applicationsTrend),
        resumes_trend: Math.round(resumesTrend),
      },
    };
  } catch (error) {
    console.error("getDetailedStats error:", error);
    return null;
  }
}

static async getUsageHistory(
  organizationId: string,
  months: number = 6
): Promise<OrgUsageRecord[]> {
  try {
    const admin = await getSupabaseAdmin();
    const endDate = new Date();
    const startDate = new Date(endDate);
    startDate.setMonth(startDate.getMonth() - months);

    const { data, error } = await admin
      .from("organization_usage")
      .select("*")
      .eq("organization_id", organizationId)
      .gte("month", startDate.toISOString().slice(0, 7))
      .lte("month", endDate.toISOString().slice(0, 7))
      .order("month", { ascending: false });

    if (error) {
      console.error("Error fetching usage history:", error);
      return [];
    }

    return (data as OrgUsageRecord[]) ?? [];
  } catch (error) {
    console.error("getUsageHistory error:", error);
    return [];
  }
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
      created_at: usage.created_at ?? '',     // sanitize nulls
      updated_at: usage.updated_at ?? '',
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
}