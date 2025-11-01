'use server';

import { redirect } from 'next/navigation';
import { getSupabaseServerClient } from './server'; // ✅ Correct import
import { toSerializableAuthUser, type AuthUser } from '@/types/user/authUser';

/**
 * Require authenticated user (any role)
 */
export async function requireUserAuth(): Promise<AuthUser> {
  const supabase = getSupabaseServerClient(); // ✅ no await needed

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    console.error('Auth error in requireUserAuth:', error);
    redirect('/login');
  }

  return toSerializableAuthUser(user);
}

/**
 * Require admin role
 */
export async function requireAdminAuth(): Promise<AuthUser> {
  const supabase = getSupabaseServerClient(); // ✅ no await needed

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  console.log('🔐 requireAdminAuth check:', {
    hasSession: !!user,
    email: user?.email,
  });

  if (error || !user) {
    console.log('❌ No session, redirecting to login');
    redirect('/login?redirect=/admin/dashboard');
  }

  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('is_admin')
    .eq('id', user.id)
    .single();

  if (profileError || !profile?.is_admin) {
    console.warn('❌ Non-admin attempted admin access');
    redirect('/dashboard');
  }

  console.log('✅ Admin auth verified');

  return {
    ...toSerializableAuthUser(user),
    is_admin: true,
  };
}

/**
 * Get session without throwing
 */
export async function getServerSession() {
  const supabase = getSupabaseServerClient(); // ✅ no await needed
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session;
}
export { getSupabaseServerClient };