
// app/api/resume/analyze-match/route.ts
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

    const { 
      resume_id, 
      resume_text, 
      job_id,
      provider = "anthropic"
    } = await request.json();

    if (!job_id) {
      return NextResponse.json(
        { error: 'job_id is required' },
        { status: 400 }
      );
    }

    if (!resume_id && !resume_text) {
      return NextResponse.json(
        { error: 'Either resume_id or resume_text is required' },
        { status: 400 }
      );
    }

    // Call Python microservice
    const response = await fetch('http://localhost:8000/analyze-match', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        resume_id,
        resume_text,
        job_id,
        provider,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Match analysis error: ${error}`);
    }

    const data = await response.json();

    return NextResponse.json({
      success: true,
      analysis: data.analysis,
      job_title: data.job_title,
      company: data.company,
    });
  } catch (error) {
    console.error('Match analysis error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to analyze match' },
      { status: 500 }
    );
  }
}