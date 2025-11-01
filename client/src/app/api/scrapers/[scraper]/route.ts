// client/src/app/api/scrapers/[scraper]/route.ts (FIXED)
import { getSupabaseAdmin } from "@/lib/supabase/supabaseAdmin";
import { createErrorResponse, createSuccessResponse, checkRateLimit } from "@/lib/api-utils";
import { validateAdminAuth } from "@/lib/supabase/admin";
import type { ScraperRequest } from "@/types/admin";
import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { OrgAuditLogger } from "@/services/organization/org-audit-logger";
import { OrgUsageService } from "@/services/organization/org-usage";
import { incrementUsage } from "@/services/user-services/usage-service";
import type { Json } from "@/types/database";

const SCRAPER_CONFIG = {
  TIMEOUT_MS: parseInt(process.env.SCRAPER_TIMEOUT_MS || "600000"),
  RATE_LIMIT_PER_HOUR: parseInt(process.env.SCRAPER_RATE_LIMIT || "10"),
};

const FASTAPI_BASE_URL = process.env.FASTAPI_URL || 'http://127.0.0.1:8000';

const SCRAPER_ENDPOINT_MAP: Record<string, string> = {
  'snag-playwright': 'snag-playwright',
  'snagajob': 'snag-playwright',
  'careerbuilder': 'careerbuilder',
  'indeed': 'indeed',
  'dice': 'dice',
  'zip': 'zip',
  'ziprecruiter': 'zip',
  'teksystems': 'teksystems',
  'monster': 'monster',
  'monster-playwright': 'monster-playwright',
  'zip-playwright': 'zip-playwright',
};

export async function POST(
  request: NextRequest,
  { params }: { params: { scraper: string } }
) {
  let logId: string | null = null;
  
  try {
    const scraperType = params.scraper;
    console.log(`🔐 Authenticating for ${scraperType} scraper...`);

    // Authentication
    let adminUser;
    try {
      adminUser = await validateAdminAuth(request);
    } catch (authError) {
      console.warn('⚠️ Admin auth failed, checking cookies:', authError);
    }
    
    if (!adminUser) {
      const cookieStore = await cookies();
      const token = cookieStore.get("sb-access-token")?.value;

      if (token) {
        console.log('✅ Found auth cookie, allowing request');
        // Get actual user from token
        const admin = await getSupabaseAdmin();
        const { data: { user } } = await admin.auth.getUser(token);
        if (user) {
          adminUser = { 
            id: user.id, 
            email: user.email || 'unknown@admin.com'
          };
        } else {
          return createErrorResponse("Invalid authentication token", 401);
        }
      } else {
        console.error('❌ No authentication found');
        return createErrorResponse("Authentication required", 401);
      }
    }
    
    console.log(`✅ User authenticated: ${adminUser.email}`);
    
    // Rate limiting
    const rateLimitKey = `${scraperType}-scraper:${adminUser.id}`;
    if (!checkRateLimit(rateLimitKey, SCRAPER_CONFIG.RATE_LIMIT_PER_HOUR, 3600000)) {
      return createErrorResponse("Rate limit exceeded. Try again later.", 429);
    }
    
    // Parse request body
    const body = await request.json().catch(() => ({}));
    console.log(`📦 ${scraperType} request body:`, body);
    
    // Get user's organization (if applicable)
    const admin = await getSupabaseAdmin();
    const { data: userOrg } = await admin
      .from("organization_members")
      .select("organization_id, role")
      .eq("user_id", adminUser.id)
      .eq("is_active", true)
      .single();
    
    // Build scraper request
    const scraperRequest: ScraperRequest = {
      id: crypto.randomUUID(),
      job_title: body.job_title || `${scraperType} Scrape`,
      max_results: body.max_results || 100,
      status: 'pending',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      completed_at: null,
      results_count: 0,
      error_message: null,
      admin_user_id: adminUser.id,
      admin_email: adminUser.email,
      location: body.location || 'remote',
      days: body.days || 15,
      keywords: Array.isArray(body.keywords) ? body.keywords : [],
      sites: [scraperType],
      debug: body.debug || false,
      priority: body.priority || 'medium',
      options: body.options || {},
      headless: body.headless !== false,
      skip_captcha: body.skip_captcha !== false,
      user_id: adminUser.id,
    };
    
    // Validate keywords
    if (!scraperRequest.keywords || scraperRequest.keywords.length === 0) {
      return createErrorResponse('At least one keyword is required', 400);
    }
    
    console.log(`✅ Validated ${scraperType} request:`, scraperRequest);

    // Create scraping log
    const supabaseAdmin = await getSupabaseAdmin();
    const { data: logData, error: logError } = await supabaseAdmin
      .from("scraping_logs")
      .insert({
        status: "running",
        jobs_found: 0,
        jobs_saved: 0,
        sites_scraped: [scraperType],
        keywords_used: scraperRequest.keywords,
        location: scraperRequest.location,
        started_at: new Date().toISOString(),
        user_id: adminUser.id,
        admin_initiated: true,
        admin_user_id: adminUser.id,
        scraper_type: scraperType,
        admin_email: adminUser.email,
      })
      .select()
      .single();

    if (logError) {
      throw new Error(`Failed to create scraping log: ${logError.message}`);
    }

    logId = logData.id;
    console.log(`✅ Created log: ${logId}`);

    // Create audit log (non-critical)
    try {
   
await supabaseAdmin.from("admin_audit_logs").insert({
  admin_user_id: adminUser.id,
  admin_email: adminUser.email,
  action: `${scraperType}_scraper_started`,
  entity_type: "system",
  entity_id: logId,
  new_values: JSON.parse(JSON.stringify(scraperRequest)) as Json, // Convert to Json type
  ip_address: getClientIP(request),
  user_agent: request.headers.get("user-agent") || "unknown",
});

      // Log to organization audit if user is in an org
      if (userOrg?.organization_id) {
        await OrgAuditLogger.logJobScraped(
          userOrg.organization_id,
          adminUser.id,
          scraperRequest.max_results,
          scraperType
        );
      }
    } catch (auditError) {
      console.warn("⚠️ Audit log failed (non-critical):", auditError);
    }

    // Run scraper via FastAPI
    const scraperResult = await runScraperViaFastAPI(
      scraperType,
      scraperRequest,
      logId,
      adminUser,
      userOrg?.organization_id
    );

    return createSuccessResponse(scraperResult);
  } catch (error) {
    console.error(`❌ Scraper route error:`, error);
    
    if (logId) {
      await updateScrapingLogOnError(logId, error);
    }
    
    return createErrorResponse(
      error instanceof Error ? error.message : "Unknown error",
      500
    );
  }
}

async function runScraperViaFastAPI(
  scraperType: string,
  config: ScraperRequest,
  logId: string,
  adminUser: { id: string; email: string },
  organizationId?: string
): Promise<any> {
  const startTime = Date.now();

  try {
    const endpoint = SCRAPER_ENDPOINT_MAP[scraperType] || scraperType;
    console.log(`🚀 Starting ${scraperType} via FastAPI (endpoint: ${endpoint}, log: ${logId})`);

    const payload = {
      location: config.location || 'remote',
      days: config.days || 15,
      keywords: config.keywords || [],
      debug: config.debug || false,
      priority: config.priority || 'medium',
      max_results: config.max_results || 100,
      headless: config.headless ?? true,
      skip_captcha: config.skip_captcha ?? true,
    };

    console.log(`📤 FastAPI payload for ${scraperType}:`, JSON.stringify(payload, null, 2));

    const fastApiUrl = `${FASTAPI_BASE_URL}/scrapers/${endpoint}/run`;
    console.log(`🔗 Calling FastAPI: ${fastApiUrl}`);

    const response = await fetch(fastApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(SCRAPER_CONFIG.TIMEOUT_MS),
    });

    console.log(`📡 FastAPI response status: ${response.status} ${response.statusText}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`❌ FastAPI error response:`, errorText);
      throw new Error(`FastAPI error: ${response.status} - ${errorText}`);
    }

    const result = await response.json();
    console.log(`✅ FastAPI result for ${scraperType}:`, JSON.stringify(result, null, 2));

    const durationSeconds = result.duration_seconds || Math.round((Date.now() - startTime) / 1000);
    const isSuccess = result.success === true;

    // Update database
    await updateFinalScrapingStatus(
      logId,
      isSuccess,
      result.jobs_found || 0,
      result.jobs_saved || result.jobs_found || 0,
      durationSeconds,
      result.error_details || result.message || '',
      adminUser
    );

    // Update usage tracking
    const jobsSaved = result.jobs_saved || 0;
    if (jobsSaved > 0 && config.user_id) {
      // Update user usage
      await UsageService.incrementUsage(config.user_id, "jobs_scraped", jobsSaved);

      // Update organization usage if applicable
      if (organizationId) {
        await OrgUsageService.incrementOrgUsage(
          organizationId,
          "jobs_scraped",
          jobsSaved
        );
      }
    }

    return {
      success: isSuccess,
      output: result.message,
      message: result.message,
      error: isSuccess ? undefined : result.error_details || result.message,
      jobs_found: result.jobs_found || 0,
      jobs_saved: jobsSaved,
      duration_seconds: durationSeconds,
      log_id: logId,
      scraper_name: scraperType,
    };

  } catch (error) {
    const durationSeconds = Math.round((Date.now() - startTime) / 1000);
    console.error(`❌ FastAPI error for ${scraperType}:`, error);

    await updateScrapingLogOnError(logId, error);

    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
      message: error instanceof Error ? error.message : "Unknown error",
      jobs_found: 0,
      jobs_saved: 0,
      duration_seconds: durationSeconds,
      log_id: logId,
      scraper_name: scraperType,
    };
  }
}

async function updateFinalScrapingStatus(
  logId: string,
  isSuccess: boolean,
  jobsFound: number,
  jobsSaved: number,
  durationSeconds: number,
  errorOutput: string,
  adminUser: { id: string; email: string }
) {
  try {
    const supabaseAdmin = await getSupabaseAdmin();
    await supabaseAdmin
      .from("scraping_logs")
      .update({
        status: isSuccess ? "completed" : "failed",
        jobs_found: jobsFound,
        jobs_saved: jobsSaved,
        completed_at: new Date().toISOString(),
        duration_seconds: durationSeconds,
        error_message: errorOutput || (isSuccess ? null : "Process failed"),
      })
      .eq("id", logId);
    
    console.log(`✅ Updated scraping log ${logId}: ${isSuccess ? 'completed' : 'failed'}`);
  } catch (error) {
    console.error(`Failed to update status for ${logId}:`, error);
  }
}

async function updateScrapingLogOnError(logId: string, error: any) {
  try {
    const supabaseAdmin = await getSupabaseAdmin();
    await supabaseAdmin
      .from("scraping_logs")
      .update({
        status: "failed",
        completed_at: new Date().toISOString(),
        error_message: error instanceof Error ? error.message : "Unknown error",
      })
      .eq("id", logId);
    
    console.log(`✅ Updated error status for ${logId}`);
  } catch (updateError) {
    console.error(`Failed to update error for ${logId}:`, updateError);
  }
}

function getClientIP(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

// // client/src/app/api/scrapers/[scraper]/route.ts (FIXED)
// import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
// import { createErrorResponse, createSuccessResponse, checkRateLimit } from "@/utils/api-utils";
// import { validateAdminAuth } from "@/lib/supabase/admin";
// import type { ScraperRequest } from "@/types/admin";
// import { NextRequest } from "next/server";
// import { cookies } from "next/headers";
// import { OrgAuditLogger } from "@/services/organization/org-audit-logger";
// import { OrgUsageService } from "@/services/organization/org-usage-service";
// import { UsageService } from "@/services/user-services/usage-service";

// const SCRAPER_CONFIG = {
//   TIMEOUT_MS: parseInt(process.env.SCRAPER_TIMEOUT_MS || "600000"),
//   RATE_LIMIT_PER_HOUR: parseInt(process.env.SCRAPER_RATE_LIMIT || "10"),
// };

// const FASTAPI_BASE_URL = process.env.FASTAPI_URL || 'http://127.0.0.1:8000';

// const SCRAPER_ENDPOINT_MAP: Record<string, string> = {
//   'snag-playwright': 'snag-playwright',
//   'snagajob': 'snag-playwright',
//   'careerbuilder': 'careerbuilder',
//   'indeed': 'indeed',
//   'dice': 'dice',
//   'zip': 'zip',
//   'ziprecruiter': 'zip',
//   'teksystems': 'teksystems',
//   'monster': 'monster',
//   'monster-playwright': 'monster-playwright',
//   'zip-playwright': 'zip-playwright',
// };

// export async function POST(
//   request: NextRequest,
//   { params }: { params: { scraper: string } }
// ) {
//   let logId: string | null = null;
  
//   try {
//     const scraperType = params.scraper;
//     console.log(`🔐 Authenticating for ${scraperType} scraper...`);

//     // Authentication
//     let adminUser;
//     try {
//       adminUser = await validateAdminAuth(request);
//     } catch (authError) {
//       console.warn('⚠️ Admin auth failed, checking cookies:', authError);
//     }
    
//     if (!adminUser) {
//       const cookieStore = await cookies();
//       const token = cookieStore.get("sb-access-token")?.value;

//       if (token) {
//         console.log('✅ Found auth cookie, allowing request');
//         // Get actual user from token
//         const admin = await getSupabaseAdmin();
//         const { data: { user } } = await admin.auth.getUser(token);
//         if (user) {
//           adminUser = { 
//             id: user.id, 
//             email: user.email || 'unknown@admin.com'
//           };
//         } else {
//           return createErrorResponse("Invalid authentication token", 401);
//         }
//       } else {
//         console.error('❌ No authentication found');
//         return createErrorResponse("Authentication required", 401);
//       }
//     }
    
//     console.log(`✅ User authenticated: ${adminUser.email}`);
    
//     // Rate limiting
//     const rateLimitKey = `${scraperType}-scraper:${adminUser.id}`;
//     if (!checkRateLimit(rateLimitKey, SCRAPER_CONFIG.RATE_LIMIT_PER_HOUR, 3600000)) {
//       return createErrorResponse("Rate limit exceeded. Try again later.", 429);
//     }
    
//     // Parse request body
//     const body = await request.json().catch(() => ({}));
//     console.log(`📦 ${scraperType} request body:`, body);
    
//     // Get user's organization (if applicable)
//     const admin = await getSupabaseAdmin();
//     const { data: userOrg } = await admin
//       .from("organization_members")
//       .select("organization_id, role")
//       .eq("user_id", adminUser.id)
//       .eq("is_active", true)
//       .single();
    
//     // Build scraper request
//     const scraperRequest: ScraperRequest = {
//       id: crypto.randomUUID(),
//       job_title: body.job_title || `${scraperType} Scrape`,
//       max_results: body.max_results || 100,
//       status: 'pending',
//       created_at: new Date().toISOString(),
//       updated_at: new Date().toISOString(),
//       completed_at: null,
//       results_count: 0,
//       error_message: null,
//       admin_user_id: adminUser.id,
//       admin_email: adminUser.email,
//       location: body.location || 'remote',
//       days: body.days || 15,
//       keywords: Array.isArray(body.keywords) ? body.keywords : [],
//       sites: [scraperType],
//       debug: body.debug || false,
//       priority: body.priority || 'medium',
//       options: body.options || {},
//       headless: body.headless !== false,
//       skip_captcha: body.skip_captcha !== false,
//       user_id: adminUser.id,
//     };
    
//     // Validate keywords
//     if (!scraperRequest.keywords || scraperRequest.keywords.length === 0) {
//       return createErrorResponse('At least one keyword is required', 400);
//     }
    
//     console.log(`✅ Validated ${scraperType} request:`, scraperRequest);

//     // Create scraping log
//     const supabaseAdmin = await getSupabaseAdmin();
//     const { data: logData, error: logError } = await supabaseAdmin
//       .from("scraping_logs")
//       .insert({
//         status: "running",
//         jobs_found: 0,
//         jobs_saved: 0,
//         sites_scraped: [scraperType],
//         keywords_used: scraperRequest.keywords,
//         location: scraperRequest.location,
//         started_at: new Date().toISOString(),
//         user_id: adminUser.id,
//         admin_initiated: true,
//         admin_user_id: adminUser.id,
//         scraper_type: scraperType,
//         admin_email: adminUser.email,
//       })
//       .select()
//       .single();

//     if (logError) {
//       throw new Error(`Failed to create scraping log: ${logError.message}`);
//     }

//     logId = logData.id;
//     console.log(`✅ Created log: ${logId}`);

//     // Create audit log (non-critical)
//     try {
//       await supabaseAdmin.from("admin_audit_logs").insert({
//         admin_user_id: adminUser.id,
//         admin_email: adminUser.email,
//         action: `${scraperType}_scraper_started`,
//         entity_type: "system",
//         entity_id: logId,
//         new_values: scraperRequest,
//         ip_address: getClientIP(request),
//         user_agent: request.headers.get("user-agent") || "unknown",
//       });

//       // Log to organization audit if user is in an org
//       if (userOrg?.organization_id) {
//         await OrgAuditLogger.logJobScraped(
//           userOrg.organization_id,
//           adminUser.id,
//           scraperRequest.max_results,
//           scraperType
//         );
//       }
//     } catch (auditError) {
//       console.warn("⚠️ Audit log failed (non-critical):", auditError);
//     }

//     // Run scraper via FastAPI
//     const scraperResult = await runScraperViaFastAPI(
//       scraperType,
//       scraperRequest,
//       logId,
//       adminUser,
//       userOrg?.organization_id
//     );

//     return createSuccessResponse(scraperResult);
//   } catch (error) {
//     console.error(`❌ Scraper route error:`, error);
    
//     if (logId) {
//       await updateScrapingLogOnError(logId, error);
//     }
    
//     return createErrorResponse(
//       error instanceof Error ? error.message : "Unknown error",
//       500
//     );
//   }
// }

// async function runScraperViaFastAPI(
//   scraperType: string,
//   config: ScraperRequest,
//   logId: string,
//   adminUser: { id: string; email: string },
//   organizationId?: string
// ): Promise<any> {
//   const startTime = Date.now();

//   try {
//     const endpoint = SCRAPER_ENDPOINT_MAP[scraperType] || scraperType;
//     console.log(`🚀 Starting ${scraperType} via FastAPI (endpoint: ${endpoint}, log: ${logId})`);

//     const payload = {
//       location: config.location || 'remote',
//       days: config.days || 15,
//       keywords: config.keywords || [],
//       debug: config.debug || false,
//       priority: config.priority || 'medium',
//       max_results: config.max_results || 100,
//       headless: config.headless ?? true,
//       skip_captcha: config.skip_captcha ?? true,
//     };

//     console.log(`📤 FastAPI payload for ${scraperType}:`, JSON.stringify(payload, null, 2));

//     const fastApiUrl = `${FASTAPI_BASE_URL}/scrapers/${endpoint}/run`;
//     console.log(`🔗 Calling FastAPI: ${fastApiUrl}`);

//     const response = await fetch(fastApiUrl, {
//       method: 'POST',
//       headers: {
//         'Content-Type': 'application/json',
//       },
//       body: JSON.stringify(payload),
//       signal: AbortSignal.timeout(SCRAPER_CONFIG.TIMEOUT_MS),
//     });

//     console.log(`📡 FastAPI response status: ${response.status} ${response.statusText}`);

//     if (!response.ok) {
//       const errorText = await response.text();
//       console.error(`❌ FastAPI error response:`, errorText);
//       throw new Error(`FastAPI error: ${response.status} - ${errorText}`);
//     }

//     const result = await response.json();
//     console.log(`✅ FastAPI result for ${scraperType}:`, JSON.stringify(result, null, 2));

//     const durationSeconds = result.duration_seconds || Math.round((Date.now() - startTime) / 1000);
//     const isSuccess = result.success === true;

//     // Update database
//     await updateFinalScrapingStatus(
//       logId,
//       isSuccess,
//       result.jobs_found || 0,
//       result.jobs_saved || result.jobs_found || 0,
//       durationSeconds,
//       result.error_details || result.message || '',
//       adminUser
//     );

//     // Update usage tracking
//     const jobsSaved = result.jobs_saved || 0;
//     if (jobsSaved > 0 && config.user_id) {
//       // Update user usage
//       await UsageService.incrementUsage(config.user_id, "jobs_scraped", jobsSaved);

//       // Update organization usage if applicable
//       if (organizationId) {
//         await OrgUsageService.incrementOrgUsage(
//           organizationId,
//           "jobs_scraped",
//           jobsSaved
//         );
//       }
//     }

//     return {
//       success: isSuccess,
//       output: result.message,
//       message: result.message,
//       error: isSuccess ? undefined : result.error_details || result.message,
//       jobs_found: result.jobs_found || 0,
//       jobs_saved: jobsSaved,
//       duration_seconds: durationSeconds,
//       log_id: logId,
//       scraper_name: scraperType,
//     };

//   } catch (error) {
//     const durationSeconds = Math.round((Date.now() - startTime) / 1000);
//     console.error(`❌ FastAPI error for ${scraperType}:`, error);

//     await updateScrapingLogOnError(logId, error);

//     return {
//       success: false,
//       error: error instanceof Error ? error.message : "Unknown error",
//       message: error instanceof Error ? error.message : "Unknown error",
//       jobs_found: 0,
//       jobs_saved: 0,
//       duration_seconds: durationSeconds,
//       log_id: logId,
//       scraper_name: scraperType,
//     };
//   }
// }

// async function updateFinalScrapingStatus(
//   logId: string,
//   isSuccess: boolean,
//   jobsFound: number,
//   jobsSaved: number,
//   durationSeconds: number,
//   errorOutput: string,
//   adminUser: { id: string; email: string }
// ) {
//   try {
//     const supabaseAdmin = await getSupabaseAdmin();
//     await supabaseAdmin
//       .from("scraping_logs")
//       .update({
//         status: isSuccess ? "completed" : "failed",
//         jobs_found: jobsFound,
//         jobs_saved: jobsSaved,
//         completed_at: new Date().toISOString(),
//         duration_seconds: durationSeconds,
//         error_message: errorOutput || (isSuccess ? null : "Process failed"),
//       })
//       .eq("id", logId);
    
//     console.log(`✅ Updated scraping log ${logId}: ${isSuccess ? 'completed' : 'failed'}`);
//   } catch (error) {
//     console.error(`Failed to update status for ${logId}:`, error);
//   }
// }

// async function updateScrapingLogOnError(logId: string, error: any) {
//   try {
//     const supabaseAdmin = await getSupabaseAdmin();
//     await supabaseAdmin
//       .from("scraping_logs")
//       .update({
//         status: "failed",
//         completed_at: new Date().toISOString(),
//         error_message: error instanceof Error ? error.message : "Unknown error",
//       })
//       .eq("id", logId);
    
//     console.log(`✅ Updated error status for ${logId}`);
//   } catch (updateError) {
//     console.error(`Failed to update error for ${logId}:`, updateError);
//   }
// }

// function getClientIP(request: NextRequest): string {
//   return (
//     request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
//     request.headers.get("x-real-ip") ||
//     "unknown"
//   );
// }