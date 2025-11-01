'use server';

import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getSupabaseServerClient } from './server'; // ✅ Correct import

let adminClient: ReturnType<typeof createClient<Database>> | null = null;

/**
 * ⚠️ DANGER: This bypasses Row Level Security
 * Use ONLY after verifying user permissions
 */
export async function getSupabaseAdmin() {
  if (!adminClient) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error(
        'Missing Supabase environment variables. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'
      );
    }

    adminClient = createClient<Database>(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return adminClient;
}

/**
 * Get scoped admin client with user validation
 * Returns both admin client and verified user info
 */
export async function getScopedSupabaseClient() {
  const supabase = getSupabaseServerClient(); // ✅ no await needed

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error('No authenticated user');
  }

  const adminSupabase = await getSupabaseAdmin(); // ✅ now awaited

  return {
    supabase: adminSupabase,
    user: {
      sub: user.id,
      email: user.email!,
      user_metadata: user.user_metadata,
    },
  };
}

/**
 * Verify user is admin and return admin client
 */
export async function requireAdminClient() {
  const supabase = getSupabaseServerClient(); // ✅ no await needed

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error('Unauthorized: No user session');
  }

  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('is_admin')
    .eq('id', user.id)
    .single();

  if (profileError || !profile?.is_admin) {
    throw new Error('Unauthorized: User is not an admin');
  }

  return await getSupabaseAdmin(); // ✅ now awaited
}