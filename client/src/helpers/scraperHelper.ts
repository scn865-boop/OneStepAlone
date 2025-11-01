import { NextRequest } from 'next/server';
import { validateAdminAuth, createAuthResponse } from '@/lib/supabase/admin';
import {
  createErrorResponse,
  createSuccessResponse,
  checkRateLimit,
  getClientIP,
} from '@/utils/api-utils';
import { getSupabaseAdmin } from '@/lib/supabase/supabaseAdmin';
import { ScraperRequest } from '@/types/admin';
import type { Json } from '@/types/database';

// Keep the existing AuthUser interface and other helper functions...
interface AuthUser {
  id: string;
  email?: string;
  role?: string;
  aud?: string;
  created_at?: string;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
}

interface RawScraperPayload {
  location?: string;
  days?: number | string;
  keywords?: unknown;
  priority?: string;
  user_id?: string;
  debug?: boolean;
  headless?: boolean;
  skip_captcha?: boolean;
  job_title?: string;
  max_results?: number;
}

interface ScraperResult {
  success: boolean;
  jobs_found?: number;
  error?: string;
}

const SCRAPER_CONFIG = {
  RATE_LIMIT_PER_HOUR: parseInt(process.env.SCRAPER_RATE_LIMIT || '10'),
};

export async function handleScraper(
  request: NextRequest,
  scraperType: string,
  runScraper: (req: ScraperRequest) => Promise<ScraperResult>
) {
  const adminUser = await validateAdminAuth(request);
  if (!adminUser) {
    return createAuthResponse('Admin access required', 403);
  }

  const rateLimitKey = `${scraperType}-scraper:${adminUser.id}`;
  if (
    !checkRateLimit(rateLimitKey, SCRAPER_CONFIG.RATE_LIMIT_PER_HOUR, 3600000)
  ) {
    return createErrorResponse('Rate limit exceeded. Try again later.', 429);
  }

  return await runScraperJob({
    request,
    adminUser,
    scraperType,
    runScraper,
  });
}

async function runScraperJob({
  request,
  adminUser,
  scraperType,
  runScraper,
}: {
  request: NextRequest;
  adminUser: { id: string; email: string };
  scraperType: string;
  runScraper: (req: ScraperRequest) => Promise<ScraperResult>;
}) {
  let logId: string | null = null;
  const ipAddress = await getClientIP(request);
  const userAgent = request.headers.get('user-agent') || 'unknown';

  try {
    const body: RawScraperPayload = await request.json().catch(() => ({}));
    const validated = validateScraperRequest(body);

    const scraperRequest: ScraperRequest = {
      ...validated,
      id: crypto.randomUUID(),
      job_title: body.job_title || `${scraperType} Scrape`,
      max_results: body.max_results ?? 100,
      status: 'pending',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      completed_at: null,
      results_count: 0,
      error_message: null,
      admin_user_id: adminUser.id,
      admin_email: adminUser.email,
      headless: validated.headless ?? false,
      skip_captcha: validated.skip_captcha ?? false,
      sites: [scraperType],
    };

    const supabase = await getSupabaseAdmin();

    const { data: logData, error: logError } = await supabase
      .from('scraping_logs')
      .insert({
        status: 'running',
        jobs_found: 0,
        jobs_saved: 0,
        sites_scraped: [scraperType],
        keywords_used: scraperRequest.keywords as Json,
        location: scraperRequest.location,
        started_at: new Date().toISOString(),
        user_id: scraperRequest.user_id || adminUser.id,
        admin_initiated: true,
        admin_user_id: adminUser.id,
        scraper_type: scraperType,
        ip_address: ipAddress,
        user_agent: userAgent,
      })
      .select()
      .single();

    if (logError)
      throw new Error(`Failed to create scraping log: ${logError.message}`);
    logId = logData.id;

    await supabase.from('admin_audit_logs').insert({
      action: `${scraperType}_scraper_started`,
      admin_email: adminUser.email,
      admin_user_id: adminUser.id,
      entity_type: 'system',
      entity_id: logId,
      new_values: scraperRequest as unknown as Json,
      ip_address: ipAddress,
      user_agent: userAgent,
    });

    const scraperResult = await runScraper(scraperRequest);
    const finalStatus = scraperResult.success ? 'completed' : 'failed';

    await supabase
      .from('scraping_logs')
      .update({
        status: finalStatus,
        jobs_found: scraperResult.jobs_found ?? 0,
        jobs_saved: scraperResult.jobs_found ?? 0,
        completed_at: new Date().toISOString(),
        error_message: scraperResult.error ?? null,
      })
      .eq('id', logId);

    await supabase.from('admin_audit_logs').insert({
      action: scraperResult.success
        ? `${scraperType}_scraper_completed`
        : `${scraperType}_scraper_failed`,
      admin_email: adminUser.email,
      admin_user_id: adminUser.id,
      entity_type: 'system',
      entity_id: logId,
      new_values: {
        jobs_found: scraperResult.jobs_found ?? 0,
        jobs_saved: scraperResult.jobs_found ?? 0,
        status: finalStatus,
      } as unknown as Json,
      ip_address: ipAddress,
      user_agent: userAgent,
    });
    return createSuccessResponse({
      ...scraperResult,
      log_id: logId,
      scraper_name: scraperType,
    });
  } catch (error) {
    console.error(`${scraperType} scraper error:`, error);

    if (logId) {
      const supabase = await getSupabaseAdmin();
      await supabase
        .from('scraping_logs')
        .update({
          status: 'failed',
          completed_at: new Date().toISOString(),
          error_message:
            error instanceof Error ? error.message : 'Unknown error',
        })
        .eq('id', logId);
    }

    return createErrorResponse(
      error instanceof Error
        ? error.message
        : `Failed to start ${scraperType} scraper`
    );
  }
}

function validateScraperRequest(
  body: RawScraperPayload
): Partial<ScraperRequest> {
  const location =
    typeof body.location === 'string' ? body.location.trim() : 'remote';
  const days = Math.min(30, Math.max(1, parseInt(String(body.days)) || 15));
  const keywords =
    Array.isArray(body.keywords) &&
    body.keywords.every((k) => typeof k === 'string')
      ? body.keywords.slice(0, 10)
      : [];

  const priority =
    body.priority === 'low' ||
    body.priority === 'medium' ||
    body.priority === 'high'
      ? body.priority
      : 'medium';

  const user_id = typeof body.user_id === 'string' ? body.user_id : 'unknown';
  const debug = !!body.debug;
  const headless = typeof body.headless === 'boolean' ? body.headless : false;
  const skip_captcha =
    typeof body.skip_captcha === 'boolean' ? body.skip_captcha : false;

  if (keywords.length === 0) {
    throw new Error('At least one keyword is required');
  }

  return {
    location,
    days,
    keywords,
    sites: [],
    priority,
    user_id,
    debug,
    headless,
    skip_captcha,
  };
}