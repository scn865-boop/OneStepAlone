'use server';
import { getSupabaseServerClient } from '@/lib/supabase/auth-helpers';
import {
  UserUsage,
  UsageStats,
  UsagePayload,
  UserSubscriptionLimits,
  CurrentSubscription,
} from '@/types/user';
import { isUserUsageSummary } from '@/types/user';

const supabase = getSupabaseServerClient(); // ✅ SSR-safe

export async function getUserUsage(userId: string, monthYear?: string): Promise<UserUsage | null> {
  try {
    const supabase = getSupabaseServerClient(); // ✅ no await needed
    const currentMonth = monthYear || new Date().toISOString().slice(0, 7);

    const { data, error } = await supabase
      .from('user_usage')
      .select('*')
      .eq('user_id', userId)
      .eq('month_year', currentMonth)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      console.error('Error fetching user usage:', error);
      return null;
    }

    if (data) return data as UserUsage;

    const { data: newUsage, error: insertError } = await supabase
      .from('user_usage')
      .insert({
        user_id: userId,
        month_year: currentMonth,
        jobs_scraped: 0,
        applications_sent: 0,
        resumes_uploaded: 0,
      } as any)
      .select()
      .single();

    if (insertError) {
      console.error('Error creating usage record:', insertError);
      return null;
    }

    return newUsage as UserUsage;
  } catch (error) {
    console.error('getUserUsage error:', error);
    return null;
  }
}

export async function getUsagePayload(userId: string): Promise<UsagePayload | null> {
  try {
    const supabase = getSupabaseServerClient(); // ✅ no await needed

    const { data: summary, error: summaryError } = await supabase
      .from('user_usage_summary')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    // If we have a summary view, transform it to match UserUsage structure
    if (summary) {
      // Check if it's a summary type (has total_* fields)
      if ('total_jobs_scraped' in summary || 'total_applications_sent' in summary) {
        const summaryData = summary as any; // Type assertion since we're transforming
        return {
          id: summaryData.user_id,
          user_id: summaryData.user_id,
          month_year: new Date().toISOString().slice(0, 7),
          jobs_scraped: summaryData.total_jobs_scraped ?? 0,
          applications_sent: summaryData.total_applications_sent ?? 0,
          resumes_uploaded: summaryData.total_resumes_uploaded ?? 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as UserUsage;
      }
    }

    if (summaryError && summaryError.code !== 'PGRST116') {
      console.warn('Usage summary fetch failed:', summaryError.message);
    }

    const { data: usageData, error: usageError } = await supabase
      .from('user_usage')
      .select('*')
      .eq('user_id', userId)
      .order('month_year', { ascending: false })
      .limit(1);

    if (usageError) {
      console.warn('Usage data fetch failed:', usageError.message);
      return null;
    }

    // Transform the data to match UserUsage type (convert null to undefined)
    const usage = usageData?.[0];
    if (!usage) return null;

    return {
      ...usage,
      jobs_scraped: usage.jobs_scraped ?? undefined,
      applications_sent: usage.applications_sent ?? undefined,
      resumes_uploaded: usage.resumes_uploaded ?? undefined,
    } as UserUsage;
  } catch (error) {
    console.error('getUsagePayload error:', error);
    return null;
  }
}

export async function initializeUserUsage(userId: string, monthYear: string): Promise<UserUsage> {
  try {
    const supabase = getSupabaseServerClient(); // ✅ Fixed: use correct function name

    const { data, error } = await supabase
      .from('user_usage')
      .insert({
        user_id: userId,
        month_year: monthYear,
        jobs_scraped: 0,
        applications_sent: 0,
        resumes_uploaded: 0,
      } as any)
      .select()
      .single();

    if (error) {
      console.error('Error initializing user usage:', error);
      return {
        id: '',
        user_id: userId,
        month_year: monthYear,
        jobs_scraped: 0,
        applications_sent: 0,
        resumes_uploaded: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
    }

    return data as UserUsage;
  } catch (error) {
    console.error('initializeUserUsage error:', error);
    return {
      id: '',
      user_id: userId,
      month_year: monthYear,
      jobs_scraped: 0,
      applications_sent: 0,
      resumes_uploaded: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }
}

function calculateUsageStats(
  usage: UserUsage | null,
  subscription: CurrentSubscription | null
): UsageStats {
  const defaultLimits: UserSubscriptionLimits = {
    jobs_per_month: 50,
    applications_per_day: 5,
    resumes: 1,
    auto_scrape_enabled: false,
    priority_support: false,
  };

  const limits: UserSubscriptionLimits = subscription
    ? {
        jobs_per_month: subscription.max_jobs_per_month || defaultLimits.jobs_per_month,
        applications_per_day:
          subscription.max_applications_per_day || defaultLimits.applications_per_day,
        resumes: subscription.max_resumes || defaultLimits.resumes,
        auto_scrape_enabled: subscription.features?.includes('auto_scrape') || false,
        priority_support: subscription.features?.includes('priority_support') || false,
      }
    : defaultLimits;

  const current = usage
    ? {
        jobs_scraped: usage.jobs_scraped || 0,
        applications_sent: usage.applications_sent || 0,
        resumes_uploaded: usage.resumes_uploaded || 0,
      }
    : {
        jobs_scraped: 0,
        applications_sent: 0,
        resumes_uploaded: 0,
      };

  return {
    current_month: current,
    limits,
    percentage_used: {
      jobs:
        limits.jobs_per_month > 0
          ? Math.round((current.jobs_scraped / limits.jobs_per_month) * 100)
          : 0,
      applications:
        limits.applications_per_day > 0
          ? Math.round((current.applications_sent / limits.applications_per_day) * 100)
          : 0,
      resumes:
        limits.resumes > 0
          ? Math.round((current.resumes_uploaded / limits.resumes) * 100)
          : 0,
    },
  };
}

export async function updateUserUsage(
  userId: string,
  monthYear: string,
  usage: Partial<Pick<UserUsage, "jobs_scraped" | "applications_sent" | "resumes_uploaded">>
): Promise<UserUsage | null> {
  try {
    const supabase = getSupabaseServerClient(); // ✅ no await needed

    const { data, error } = await supabase
      .from("user_usage")
      .upsert({
        user_id: userId,
        month_year: monthYear,
        ...usage,
        updated_at: new Date().toISOString(),
      } as any)
      .select()
      .single();

    if (error) {
      console.error("Error updating user usage:", error);
      return null;
    }

    return data as UserUsage;
  } catch (error) {
    console.error("updateUserUsage error:", error);
    return null;
  }
}