// app/api/resume/match-jobs/route.ts
import { NextRequest, NextResponse } from 'next/server';
// import { getServerUser } from '@/lib/supabase/server';
// ✅ Correct
import { getServerAuth } from '@/lib/auth/serverAuth';
export async function POST(request: NextRequest) {
  try {
    const { user } = await getServerAuth();
    
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { resume_id, resume_text, top_k = 10, min_similarity = 0.3, filters } = await request.json();

    if (!resume_id && !resume_text) {
      return NextResponse.json(
        { error: 'Either resume_id or resume_text is required' },
        { status: 400 }
      );
    }

    // Call Python microservice
    const response = await fetch('http://localhost:8000/match-resume', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        user_id: user.id,
        resume_id,
        resume_text,
        top_k,
        min_similarity,
        filters,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Matching service error: ${error}`);
    }

    const data = await response.json();

    return NextResponse.json({
      success: true,
      matches: data.matches,
      count: data.count,
    });
  } catch (error) {
    console.error('Resume matching error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to match resume to jobs' },
      { status: 500 }
    );
  }
}


