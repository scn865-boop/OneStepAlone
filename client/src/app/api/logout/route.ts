// app/api/logout/route.ts
import { getSupabaseServerClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export async function POST() {
  try {
    const supabase = await getSupabaseServerClient();
    
    // Sign out the user
    const { error } = await supabase.auth.signOut();
    
    if (error) {
      console.error('Supabase signOut error:', error);
    } else {
      console.log('✅ User signed out successfully');
    }

    // Return success response
    return NextResponse.json(
      { success: true, message: 'Logged out successfully' },
      { status: 200 }
    );
  } catch (error) {
    console.error('Logout exception:', error);
    return NextResponse.json(
      { success: false, message: 'Logout failed' },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  try {
    const supabase = await getSupabaseServerClient();

    await supabase.auth.signOut();
    
    // Redirect to login page
    return NextResponse.redirect(new URL('/login', request.url));
  } catch (error) {
    console.error('Logout exception:', error);
    return NextResponse.redirect(new URL('/login', request.url));
  }
}