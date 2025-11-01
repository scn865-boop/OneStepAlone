// app/api/org/context/route.ts
// Fixed to handle organization_members table roles correctly
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Define types for the response
type Organization = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
};

type Membership = {
  id: string;
  role: string;
  position: string | null;
  joined_at: string;
  is_active: boolean;
  invitation_accepted: boolean | null;
  organization_id: string;
  organizations: Organization;
};

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('Authorization');
    
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized - No token' },
        { status: 401 }
      );
    }

    const token = authHeader.replace('Bearer ', '');

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      }
    );

    // Verify token and get user
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      console.error('❌ Auth error in context route:', authError);
      return NextResponse.json(
        { success: false, message: 'Unauthorized - Invalid token' },
        { status: 401 }
      );
    }

    console.log('🔍 Fetching organization context for user:', user.id);

    // Fetch ALL memberships (don't filter yet - we'll do it in code)
    const { data: memberships, error: memberError } = await supabase
      .from('organization_members')
      .select(`
        id,
        role,
        position,
        joined_at,
        is_active,
        invitation_accepted,
        organization_id,
        organizations (
          id,
          name,
          slug,
          created_at
        )
      `)
      .eq('user_id', user.id)
      .order('joined_at', { ascending: true });
    
    console.log('🔍 [/api/org/context] Raw memberships from DB:', {
      count: memberships?.length || 0,
      memberships: memberships?.map(m => ({
        role: m.role,
        isActive: m.is_active,
        invitationAccepted: m.invitation_accepted,
        orgId: m.organization_id,
      }))
    });

    if (memberError) {
      console.error('❌ Membership query error:', memberError);
      return NextResponse.json(
        { 
          success: false, 
          message: 'Failed to fetch organization context',
          error: memberError.message 
        },
        { status: 500 }
      );
    }

    if (!memberships || memberships.length === 0) {
      console.log('⚠️ User has no organization memberships');
      return NextResponse.json(
        { 
          success: false, 
          message: 'No organization memberships found',
        },
        { status: 404 }
      );
    }

    // Cast to proper type
    const typedMemberships = memberships as unknown as Membership[];
    
    // ✅ Filter for active memberships
    // organization_members roles: owner, admin, manager, member, viewer, recruiter
    const activeMemberships = typedMemberships.filter(m => {
      // Owners and admins are automatically active (they don't need invitations)
      if (m.role === 'owner' || m.role === 'admin') {
        console.log('✅ Found owner/admin membership:', m.role);
        return true;
      }
      // For other roles, check both is_active and invitation_accepted
      const isActive = m.is_active && m.invitation_accepted;
      if (!isActive) {
        console.log('⚠️ Inactive membership:', m.role, 'is_active:', m.is_active, 'invitation_accepted:', m.invitation_accepted);
      }
      return isActive;
    });

    if (activeMemberships.length === 0) {
      console.log('⚠️ User has no active organization memberships');
      return NextResponse.json(
        { 
          success: false, 
          message: 'No active organization memberships found. You may need to accept an invitation.',
        },
        { status: 404 }
      );
    }

    const primaryMembership = activeMemberships[0];
    const organization = primaryMembership.organizations;

    if (!organization) {
      console.error('❌ Organization data missing from membership');
      return NextResponse.json(
        { 
          success: false, 
          message: 'Organization data not found' 
        },
        { status: 404 }
      );
    }

    console.log('✅ Organization context fetched:', {
      org: organization.name,
      role: primaryMembership.role,
      total_orgs: activeMemberships.length,
    });

    return NextResponse.json({
      success: true,
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        created_at: organization.created_at,
      },
      membership: {
        id: primaryMembership.id,
        role: primaryMembership.role,
        position: primaryMembership.position,
        joined_at: primaryMembership.joined_at,
        organization_id: primaryMembership.organization_id,
        invitation_accepted: primaryMembership.invitation_accepted,
      },

      all_memberships: activeMemberships.map(m => ({
        organization_id: m.organization_id,
        organization_name: m.organizations?.name,
        organization_slug: m.organizations?.slug,
        role: m.role,
      })),
    });

  } catch (error: unknown) {
    console.error('❌ Get organization context error:', error);
    const message = error instanceof Error ? error.message : 'Unexpected error occurred';
    return NextResponse.json(
      { success: false, message },
      { status: 500 }
    );
  }
}