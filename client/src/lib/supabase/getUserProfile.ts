// 'use server'

// import { cookies } from 'next/headers';
// import { createClient } from '@/lib/auth/serverAuth';
// import type { Database } from '@/types/database';

// export async function getUserProfileServer() {
//   const cookieStore = await cookies();

//   const supabase = await createClient<Database>({
//     cookies: () => cookieStore, 
//   });

//   const { data: user } = await supabase.auth.getUser();
//   return user;
// }
