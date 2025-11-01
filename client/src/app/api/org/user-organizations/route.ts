import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase/server';
import type { Organization, OrganizationMember } from '@/types/org/organization';
import type { AuthUser } from '@/types/user/authUser';

type MembershipSummary = Pick<OrganizationMember, 'organization_id' | 'role' | 'joined_at'>;
type OrganizationSummary = Pick<Organization, 'id' | 'name' | 'slug'>;

export async function GET(req: NextRequest) {
  try {
    const supabase = getSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      console.warn('❌ Unauthorized: No user session');
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    console.log('🔍 Fetching organizations for user:', user.id);

    const { data: membershipsRaw, error: memberError } = await supabase
      .from('organization_members')
      .select('organization_id, role, joined_at')
      .eq('user_id', user.id)
      .eq('is_active', true);

    if (memberError) {
      console.error('❌ Membership query error:', memberError);
      return NextResponse.json(
        { success: false, message: 'Failed to fetch memberships', error: memberError.message },
        { status: 500 }
      );
    }

    const memberships = membershipsRaw as MembershipSummary[] | null;

    if (!memberships || memberships.length === 0) {
      return NextResponse.json({ success: true, organizations: [] });
    }

    const orgIds = memberships.map(m => m.organization_id);
    const { data: organizationsRaw, error: orgsError } = await supabase
      .from('organizations')
      .select('id, name, slug')
      .in('id', orgIds);

    if (orgsError) {
      console.error('❌ Organizations query error:', orgsError);
      return NextResponse.json(
        { success: false, message: 'Failed to fetch organizations', error: orgsError.message },
        { status: 500 }
      );
    }

    const organizations = organizationsRaw as OrganizationSummary[] | null;

    const orgData = await Promise.all(
      (organizations || []).map(async (org) => {
        const membership = memberships.find(m => m.organization_id === org.id);

        const { count: memberCount } = await supabase
          .from('organization_members')
          .select('*', { count: 'exact', head: true })
          .eq('organization_id', org.id)
          .eq('is_active', true);

        return {
          organization_id: org.id,
          organization_name: org.name,
          organization_slug: org.slug,
          user_role: membership?.role || 'member',
          joined_at: membership?.joined_at,
          member_count: memberCount || 0,
          active_jobs: 0, // Replace with real query if needed
        };
      })
    );

    console.log(`✅ Found ${orgData.length} organizations for user ${user.email}`);

    return NextResponse.json({ success: true, organizations: orgData });

  } catch (error: unknown) {
    console.error('❌ Get user organizations error:', error);
    const message = error instanceof Error ? error.message : 'Unexpected error occurred';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}