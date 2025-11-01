// "use server";

// import { getSupabaseAdmin } from "./supabaseAdmin";
// import { cookies } from "next/headers";
// import { decode } from "jsonwebtoken";
// import { z } from "zod";

// const JwtPayloadSchema = z.object({
//   sub: z.string(),
//   email: z.string().email(),
//   user_metadata: z.object({
//     role: z.string().optional(),
//   }).optional(),
// });

// export async function getScopedSupabaseClient() {
//   const cookieStore = cookies(); // no need for await
//   const token = cookieStore.get("sb-access-token")?.value;

//   const decoded = token ? decode(token) : null;
//   const parsed = JwtPayloadSchema.safeParse(decoded);
//   const user = parsed.success ? parsed.data : null;

//   const supabase = getSupabaseAdmin(); // already sync

//   return { supabase, user };
// }


"use server";

import { cookies } from "next/headers";
import { createServerClient } from '@supabase/ssr';
import type { Database } from '@/types/database';

export async function getScopedSupabaseClient() {
  const cookieStore = cookies();

  // Use Supabase SSR's built-in session management
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value;
        },
        set(name: string, value: string, options: any) {
          try {
            cookieStore.set({ name, value, ...options });
          } catch (error) {
            // Cookie setting might fail in server components
          }
        },
        remove(name: string, options: any) {
          try {
            cookieStore.set({ name, value: '', ...options });
          } catch (error) {
            // Cookie removal might fail in server components
          }
        },
      },
    }
  );

  // Get the authenticated user from the session
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return { supabase, user: null };
  }

  return { 
    supabase, 
    user: {
      sub: user.id,
      email: user.email!,
      user_metadata: user.user_metadata,
    }
  };
}
