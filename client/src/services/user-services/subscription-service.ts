"use server";
import { getSupabaseServerClient } from '@/lib/supabase/server';
import { cookies } from "next/headers";
import type {
  SubscriptionPlan,
  UserSubscription,
  PaymentHistory,
  UserUsage,
  CurrentSubscription,
  SubscriptionStatus,
  BillingCycle,
  PaymentStatus
} from "@/types/user/index";
import { safeSelect } from "@/lib/safeFetch";
import { createClient } from '@supabase/supabase-js';
import { Database } from '@/types/database';


interface RawPaymentHistoryRow {
  id: string;
  user_id: string;
  subscription_id: string;
  stripe_payment_intent_id: string | null;
  amount: number;
  currency: string | null;
  status: string;
  payment_date: string | null;
  created_at: string | null;
  price_paid: number | null;
}

async function getSupabaseClient() {
  return await getSupabaseServerClient();
}

export async function getSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  try {
    const supabase = await getSupabaseClient();

    const { data, error } = await supabase
      .from("subscription_plans")
      .select("*")
      .eq("active", true)
      .order("price_monthly", { ascending: true });

    if (error || !data) {
      console.error("Error fetching subscription plans:", error);
      return [];
    }
const { data: rawPlans } = await supabase
  .from('subscription_plans')
  .select('*');
const plans: SubscriptionPlan[] = (rawPlans ?? []).map((plan) => ({
  ...plan,
  price_monthly: plan.price_monthly ?? undefined, // ✅ fixes the type mismatch
  description: plan.description ?? undefined,
  features: Array.isArray(plan.features)
    ? plan.features
    : typeof plan.features === 'string'
      ? JSON.parse(plan.features)
      : [],
}));
    return safeSelect<SubscriptionPlan[]>({ data: plans, error }, "subscription_plans");
  } catch (error) {
    console.error("Error fetching subscription plans:", error);
    return [];
  }
}

export async function getCurrentSubscription(
  userId: string
): Promise<CurrentSubscription | null> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("user_subscriptions")
      .select(`
        id,
        status,
        billing_cycle,
        price_paid,
        current_period_end,
        subscription_plans!inner (
          name,
          auto_scrape_enabled,
          priority_support,
          max_jobs_per_month,
          max_applications_per_day,
          max_resumes,
          features
        )
      `)
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data || !data.subscription_plans) return null;

    const plan = Array.isArray(data.subscription_plans)
      ? data.subscription_plans[0]
      : data.subscription_plans;

    // Normalize features
    const parsedFeatures = Array.isArray(plan.features)
      ? plan.features
      : typeof plan.features === "string"
        ? JSON.parse(plan.features)
        : [];

    return {
      subscription_id: data.id,
      plan_name: plan.name,
      billing_cycle: data.billing_cycle as BillingCycle,
      status: data.status as SubscriptionStatus,
      current_period_end: data.current_period_end,
      max_jobs_per_month: plan.max_jobs_per_month,
      max_resumes: plan.max_resumes,
      max_applications_per_day: plan.max_applications_per_day,
      auto_scrape_enabled: plan.auto_scrape_enabled,
      priority_support: plan.priority_support,
      features: parsedFeatures.join(", "),
      price_paid: data.price_paid ?? undefined,
    };
  } catch (error) {
    console.error("Error in subscription-service:", error);
    return null;
  }
}

export async function getUserSubscription(
  userId: string
): Promise<UserSubscription | null> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("user_subscriptions")
      .select("*, plan:subscription_plans(*)")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;

    // Cast status to proper type
    return {
      ...data,
      status: data.status as SubscriptionStatus
    } as UserSubscription;
  } catch (error) {
    console.error("getUserSubscription error:", error);
    return null;
  }
}

export async function getUserUsage(
  userId: string,
  monthYear?: string
): Promise<UserUsage | null> {
  try {
    const supabase = await getSupabaseClient();
    const currentMonth = monthYear || new Date().toISOString().slice(0, 7);

    const { data, error } = await supabase
      .from("user_usage")
      .select("*")
      .eq("user_id", userId)
      .eq("month_year", currentMonth)
      .maybeSingle();

    if (error) return null;
    if (!data) return await initializeUserUsage(userId, currentMonth);

    // Transform null to undefined for optional fields
    return {
      ...data,
      jobs_scraped: data.jobs_scraped ?? undefined,
      applications_sent: data.applications_sent ?? undefined,
      resumes_uploaded: data.resumes_uploaded ?? undefined,
    } as UserUsage;
  } catch (error) {
    console.error("getUserUsage error:", error);
    return {
      id: "",
      user_id: userId,
      month_year: monthYear || new Date().toISOString().slice(0, 7),
      jobs_scraped: 0,
      applications_sent: 0,
      resumes_uploaded: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }
}

export async function initializeUserUsage(
  userId: string,
  monthYear: string
): Promise<UserUsage> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("user_usage")
      .insert({
        user_id: userId,
        month_year: monthYear,
        jobs_scraped: 0,
        applications_sent: 0,
        resumes_uploaded: 0,
      })
      .select()
      .single();

    if (error || !data) {
      throw error;
    }

    // Transform null to undefined for optional fields
    return {
      ...data,
      jobs_scraped: data.jobs_scraped ?? 0,
      applications_sent: data.applications_sent ?? 0,
      resumes_uploaded: data.resumes_uploaded ?? 0,
    } as UserUsage;
  } catch (error) {
    console.error("initializeUserUsage error:", error);
    return {
      id: "",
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

export async function updateUserUsage(
  userId: string,
  monthYear: string,
  usage: Partial<
    Pick<UserUsage, "jobs_scraped" | "applications_sent" | "resumes_uploaded">
  >
): Promise<UserUsage | null> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("user_usage")
      .upsert({
        user_id: userId,
        month_year: monthYear,
        ...usage,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error || !data) return null;

    // Transform null to undefined for optional fields
    return {
      ...data,
      jobs_scraped: data.jobs_scraped ?? undefined,
      applications_sent: data.applications_sent ?? undefined,
      resumes_uploaded: data.resumes_uploaded ?? undefined,
    } as UserUsage;
  } catch (error) {
    console.error("updateUserUsage error:", error);
    return null;
  }
}

export async function incrementUsage(
  userId: string,
  type: "jobs_scraped" | "applications_sent" | "resumes_uploaded",
  amount: number = 1
): Promise<void> {
  try {
    const monthYear = new Date().toISOString().slice(0, 7);
    let currentUsage = await getUserUsage(userId, monthYear);
    if (!currentUsage) {
      currentUsage = await initializeUserUsage(userId, monthYear);
    }

    const updatedUsage = {
      [type]: (currentUsage[type] || 0) + amount,
    };

    await updateUserUsage(userId, monthYear, updatedUsage);
  } catch (error) {
    console.error("incrementUsage error:", error);
  }
}

export async function checkUsageLimits(userId: string): Promise<{
  canScrapeJobs: boolean;
  canSendApplications: boolean;
  canUploadResumes: boolean;
  limits: {
    max_jobs_per_month: number;
    max_applications_per_day: number;
    max_resumes: number;
  };
  usage: UserUsage | null;
}> {
  try {
    const subscription = await getCurrentSubscription(userId);
    const usage = await getUserUsage(userId);
    const defaultLimits = {
      max_jobs_per_month: 50,
      max_applications_per_day: 5,
      max_resumes: 1,
    };

    if (!subscription) {
      return {
        canScrapeJobs: (usage?.jobs_scraped || 0) < defaultLimits.max_jobs_per_month,
        canSendApplications: (usage?.applications_sent || 0) < defaultLimits.max_applications_per_day,
        canUploadResumes: (usage?.resumes_uploaded || 0) < defaultLimits.max_resumes,
        limits: defaultLimits,
        usage,
      };
    }

    return {
      canScrapeJobs:
        subscription.max_jobs_per_month === -1 ||
        (usage?.jobs_scraped || 0) < (subscription.max_jobs_per_month ?? 0),
      canSendApplications:
        subscription.max_applications_per_day === -1 ||
        (usage?.applications_sent || 0) < (subscription.max_applications_per_day ?? 0),
      canUploadResumes:
        subscription.max_resumes === -1 ||
        (usage?.resumes_uploaded || 0) < (subscription.max_resumes ?? 0),
      limits: {
        max_jobs_per_month: subscription.max_jobs_per_month ?? 0,
        max_applications_per_day: subscription.max_applications_per_day ?? 0,
        max_resumes: subscription.max_resumes ?? 0,
      },
      usage,
    };
  } catch (error) {
    console.error("checkUsageLimits error:", error);
    return {
      canScrapeJobs: true,
      canSendApplications: true,
      canUploadResumes: true,
      limits: {
        max_jobs_per_month: 50,
        max_applications_per_day: 5,
        max_resumes: 1,
      },
      usage: null,
    };
  }
}

export async function getPaymentHistory(userId: string): Promise<PaymentHistory[]> {
  try {
    const supabase = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { data: rawData, error } = await supabase
      .from('payment_history')
      .select('*')
      .eq('user_id', userId)
      .order('payment_date', { ascending: false });

    if (error || !rawData) {
      console.error('Error fetching payment history:', error);
      return [];
    }

    const validStatuses: PaymentStatus[] = ['succeeded', 'failed', 'pending', 'canceled'];


    const payments: PaymentHistory[] = rawData.map((p) => ({
      id: p.id,
      user_id: p.user_id,
      subscription_id: p.subscription_id,
      stripe_payment_intent_id: p.stripe_payment_intent_id ?? undefined,
      amount: p.amount,
      currency: p.currency ?? 'USD',
      status: validStatuses.includes(p.status as PaymentStatus)
        ? (p.status as PaymentStatus)
        : 'pending',
      payment_date: p.payment_date ?? undefined,
      created_at: p.created_at ?? undefined,
price_paid: p.price_paid ?? 0, // ✅ valid
    }));

    return safeSelect<PaymentHistory[]>({ data: payments, error: null }, 'payment_history');
  } catch (error) {
    console.error('Error fetching payment history:', error);
    return [];
  }
}

