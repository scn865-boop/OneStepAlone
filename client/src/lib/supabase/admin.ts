'use server';

import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

let adminClient: ReturnType<typeof createClient<Database>> | null = null;

/**
 * Get Supabase Admin Client (Service Role)
 * Use ONLY for admin operations that bypass RLS
 * WARNING: This has full database access - use with caution
 */
export function getSupabaseAdmin() {
  if (!adminClient) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error(
        'Missing Supabase environment variables. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'
      );
    }

    adminClient = createClient<Database>(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
  }

  return adminClient;
}
import { getSupabaseServerClient } from './server';
// import { getSupabaseAdmin } from './admin';

/**
 * Example admin function - verify user is actually an admin before using
 */
export async function adminOnlyOperation() {
  // Get the current user's scoped Supabase client (respects RLS and session)
  const supabase = getSupabaseServerClient();

  // Get the authenticated user
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error('Unauthorized: No user session');
  }

  // Verify user is marked as admin in the database
  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('is_admin')
    .eq('id', user.id)
    .single();

  if (profileError || !profile?.is_admin) {
    throw new Error('Unauthorized: User is not an admin');
  }

  // Now safe to use the Supabase Admin client (bypasses RLS)
  const admin = getSupabaseAdmin();
  return admin;
}