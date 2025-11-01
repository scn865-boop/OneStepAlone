import { supabase } from '@/lib/supabase/client';

export async function POST(req: Request) {
  const { email, password } = await req.json();

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return new Response(JSON.stringify({ success: false, message: error.message }), { status: 401 });
  }

  return new Response(JSON.stringify({ success: true, user: data.user }), { status: 200 });
}