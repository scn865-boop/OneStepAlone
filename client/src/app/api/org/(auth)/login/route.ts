import { createServerActionClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database';

export async function POST(req: Request) {
  const { email, password } = await req.json();

  const supabase = createServerActionClient<Database>({ cookies });

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return new Response(
      JSON.stringify({ success: false, message: error.message }),
      { status: 401 }
    );
  }

  return new Response(
    JSON.stringify({ success: true, user: data.user }),
    { status: 200 }
  );
}