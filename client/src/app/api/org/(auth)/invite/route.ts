import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/supabaseAdmin';
import { EmailService } from '@/services/email/email-service';
import crypto from 'crypto';

const rateLimitCache = new Map<string, { count: number; timestamp: number }>();
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 5;

export async function POST(request: NextRequest) {
  try {
    const { organizationId, organizationName, email, role, invitedBy } = await request.json();

    // Basic rate limiting by email + IP
    const ip = request.headers.get('x-forwarded-for') || 'unknown';
    const rateKey = `${email}-${ip}`;
    const now = Date.now();
    const entry = rateLimitCache.get(rateKey);

    if (entry && now - entry.timestamp < RATE_LIMIT_WINDOW && entry.count >= MAX_REQUESTS_PER_WINDOW) {
      return NextResponse.json({ success: false, message: 'Too many requests. Please wait and try again.' }, { status: 429 });
    }

    if (!entry || now - entry.timestamp >= RATE_LIMIT_WINDOW) {
      rateLimitCache.set(rateKey, { count: 1, timestamp: now });
    } else {
      rateLimitCache.set(rateKey, { count: entry.count + 1, timestamp: entry.timestamp });
    }

    // Validation
    if (!organizationId || !email || !role || !invitedBy) {
      return NextResponse.json({ success: false, message: 'Missing required fields' }, { status: 400 });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json({ success: false, message: 'Invalid email format' }, { status: 400 });
    }

    const validRoles = ['owner', 'admin', 'manager', 'member', 'viewer', 'recruiter'];
    if (!validRoles.includes(role)) {
      return NextResponse.json({ success: false, message: 'Invalid role' }, { status: 400 });
    }

    const admin = await getSupabaseAdmin();

    const { data: org, error: orgError } = await admin
      .from('organizations')
      .select('id, name')
      .eq('id', organizationId)
      .single();

    if (orgError || !org) {
      return NextResponse.json({ success: false, message: 'Organization not found' }, { status: 404 });
    }

    const { data: existingUser } = await admin
      .from('users')
      .select('id, email')
      .eq('email', email)
      .maybeSingle();

    if (existingUser) {
      const { data: existingMember } = await admin
        .from('organization_members')
        .select('id, is_active')
        .eq('organization_id', organizationId)
        .eq('user_id', existingUser.id)
        .maybeSingle();

      if (existingMember?.is_active) {
        return NextResponse.json({ success: false, message: 'User is already a member of this organization' }, { status: 400 });
      }
    }

    const { data: existingInvite } = await admin
      .from('organization_invitations')
      .select('id, expires_at, accepted_at')
      .eq('organization_id', organizationId)
      .eq('email', email)
      .is('accepted_at', null)
      .maybeSingle();

    if (existingInvite) {
      const expiresAt = new Date(existingInvite.expires_at);
      if (expiresAt > new Date()) {
        return NextResponse.json({ success: false, message: 'An invitation has already been sent to this email' }, { status: 400 });
      }
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const { data: invitation, error: inviteError } = await admin
      .from('organization_invitations')
      .insert({
        organization_id: organizationId,
        email: email.toLowerCase(),
        role,
        invited_by: invitedBy,
        token,
        expires_at: expiresAt.toISOString(),
        created_at: new Date().toISOString(),
        metadata: {
          organization_name: organizationName,
          invited_at: new Date().toISOString(),
        },
      })
      .select()
      .single();

    if (inviteError) {
      console.error('Invitation creation error:', inviteError);
      return NextResponse.json({ success: false, message: 'Failed to create invitation' }, { status: 500 });
    }

    await admin.from('organization_audit_logs').insert({
      organization_id: organizationId,
      user_id: invitedBy,
      action: 'invite_member',
      entity_type: 'invitation',
      entity_id: invitation.id,
      new_values: { email, role },
    });

    const inviteLink = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/org/accept-invite?token=${token}`;

    const emailResult = await EmailService.sendInvitationEmail({
      to: email,
      organizationName,
      inviteLink,
      role,
      expiresAt: expiresAt.toISOString(),
      inviterName: 'The team',
      token, // include raw token for manual entry
    });

    if (!emailResult.success) {
      console.error('Email failed:', emailResult.error);
      return NextResponse.json({ success: false, message: 'Failed to send invitation email' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'Invitation sent successfully',
      data: {
        inviteLink,
        token,
        expiresAt,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    console.error('Invite API error:', message);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}





















// import { NextRequest, NextResponse } from 'next/server';
// import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
// import { EmailService } from '@/services/email/email-service';
// import crypto from 'crypto';

// export async function POST(request: NextRequest) {
//   try {
//     const { organizationId, organizationName, email, role, invitedBy } = await request.json();

//     // Validation
//     if (!organizationId || !email || !role || !invitedBy) {
//       return NextResponse.json({ success: false, message: 'Missing required fields' }, { status: 400 });
//     }

//     const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
//     if (!emailRegex.test(email)) {
//       return NextResponse.json({ success: false, message: 'Invalid email format' }, { status: 400 });
//     }

//     const validRoles = ['owner', 'admin', 'manager', 'member', 'viewer', 'recruiter'];
//     if (!validRoles.includes(role)) {
//       return NextResponse.json({ success: false, message: 'Invalid role' }, { status: 400 });
//     }

//     const admin = await getSupabaseAdmin();

//     // Check if organization exists
//     const { data: org, error: orgError } = await admin
//       .from('organizations')
//       .select('id, name')
//       .eq('id', organizationId)
//       .single();

//     if (orgError || !org) {
//       return NextResponse.json({ success: false, message: 'Organization not found' }, { status: 404 });
//     }

//     // Check if user exists
//     const { data: existingUser } = await admin
//       .from('users')
//       .select('id, email')
//       .eq('email', email)
//       .maybeSingle();

//     if (existingUser) {
//       const { data: existingMember } = await admin
//         .from('organization_members')
//         .select('id, is_active')
//         .eq('organization_id', organizationId)
//         .eq('user_id', existingUser.id)
//         .maybeSingle();

//       if (existingMember?.is_active) {
//         return NextResponse.json({ success: false, message: 'User is already a member of this organization' }, { status: 400 });
//       }
//     }

//     // Check for existing pending invitation
//     const { data: existingInvite } = await admin
//       .from('organization_invitations')
//       .select('id, expires_at, accepted_at')
//       .eq('organization_id', organizationId)
//       .eq('email', email)
//       .is('accepted_at', null)
//       .maybeSingle();

//     if (existingInvite) {
//       const expiresAt = new Date(existingInvite.expires_at);
//       if (expiresAt > new Date()) {
//         return NextResponse.json({ success: false, message: 'An invitation has already been sent to this email' }, { status: 400 });
//       }
//     }

//     // Generate token and expiration
//     const token = crypto.randomBytes(32).toString('hex');
//     const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

//     // Create invitation
//     const { data: invitation, error: inviteError } = await admin
//       .from('organization_invitations')
//       .insert({
//         organization_id: organizationId,
//         email: email.toLowerCase(),
//         role,
//         invited_by: invitedBy,
//         token,
//         expires_at: expiresAt.toISOString(),
//         metadata: {
//           organization_name: organizationName,
//           invited_at: new Date().toISOString(),
//         },
//       })
//       .select()
//       .single();

//     if (inviteError) {
//       console.error('Invitation creation error:', inviteError);
//       return NextResponse.json({ success: false, message: 'Failed to create invitation' }, { status: 500 });
//     }

//     // Log audit
//     await admin.from('organization_audit_logs').insert({
//       organization_id: organizationId,
//       user_id: invitedBy,
//       action: 'invite_member',
//       entity_type: 'invitation',
//       entity_id: invitation.id,
//       new_values: { email, role },
//     });

//     // Build invite link
//     const inviteLink = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/org/accept-invite?token=${token}`;

//     // ✅ Send email
//     const emailResult = await EmailService.sendInvitationEmail({
//       to: email,
//       organizationName,
//       inviteLink,
//       role,
//       expiresAt: expiresAt.toISOString(),
//       inviterName: 'The team', // or fetch from user profile
//     });

//     if (!emailResult.success) {
//       console.error('Email failed:', emailResult.error);
//       return NextResponse.json({ success: false, message: 'Failed to send invitation email' }, { status: 500 });
//     }

//     return NextResponse.json({
//       success: true,
//       message: 'Invitation sent successfully',
//       data: {
//         inviteLink,
//         expiresAt,
//       },
//     });
//   } catch (error) {
//     console.error('Invite API error:', error);
//     return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 });
//   }
// }