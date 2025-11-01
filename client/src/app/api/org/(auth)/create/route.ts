// app/api/org/create/route.ts
// FIXED: Removed tenant dependency since tenants table lacks slug column
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    // Get the authenticated user from the request
    const authHeader = request.headers.get('Authorization');
    let userId: string | undefined;
    
    // Try to get user from Authorization header first
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.replace('Bearer ', '');
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      
      const { data: { user } } = await supabase.auth.getUser(token);
      userId = user?.id;
    }
    
    // If no Authorization header, try cookies (for client-side requests)
    if (!userId) {
      const cookies = request.headers.get('cookie') || '';
      
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          global: {
            headers: {
              Cookie: cookies,
            },
          },
        }
      );
      
      const { data: { user } } = await supabase.auth.getUser();
      userId = user?.id;
    }

    const body = await request.json();
    const { name, slug, industry, size, website, adminUserId, adminPosition } = body;

    // Use adminUserId from body if provided, otherwise use authenticated user
    const finalUserId = adminUserId || userId;

    if (!finalUserId) {
      return NextResponse.json(
        { success: false, message: 'User authentication required' },
        { status: 401 }
      );
    }

    console.log('🔍 Creating organization:', { name, slug, userId: finalUserId });

    // Validate required fields
    if (!name || !slug) {
      return NextResponse.json(
        { success: false, message: 'Organization name and slug are required' },
        { status: 400 }
      );
    }

    // Create Supabase admin client for database operations
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    // Check if slug is already taken
    const { data: existingOrg } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();

    if (existingOrg) {
      return NextResponse.json(
        { success: false, message: 'Organization ID is already taken' },
        { status: 400 }
      );
    }

    // ✅ REMOVED: No longer need to get/create tenant since tenants.slug doesn't exist
    // We'll set tenant_id to null or handle it differently

    // Create organization WITHOUT tenant_id (or set it to null if nullable)
    const { data: organization, error: orgError } = await supabaseAdmin
      .from('organizations')
      .insert({
        // tenant_id: null, // Remove or set to null if column allows
        name,
        slug,
        industry: industry || null,
        size: size || null,
        website: website || null,
        is_active: true,
      })
      .select()
      .single();

    if (orgError || !organization) {
      console.error('Failed to create organization:', orgError);
      return NextResponse.json(
        { success: false, message: orgError?.message || 'Failed to create organization' },
        { status: 500 }
      );
    }

    console.log('✅ Organization created:', organization.id);

    // ✅ Step 1: Create membership in organization_members table
    const { data: membership, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .insert({
        organization_id: organization.id,
        user_id: finalUserId,
        role: 'owner',
        position: adminPosition || 'Owner',
        is_active: true,
        invitation_accepted: true,
        joined_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (memberError || !membership) {
      console.error('Failed to create membership:', memberError);
      // Rollback - delete the organization
      await supabaseAdmin
        .from('organizations')
        .delete()
        .eq('id', organization.id);
        
      return NextResponse.json(
        { success: false, message: 'Failed to create organization membership' },
        { status: 500 }
      );
    }

    console.log('✅ organization_members record created:', membership.id);

    // ✅ Step 2: Update the user record
    await supabaseAdmin
      .from('users')
      .update({ 
        is_org_owner: true,
        current_organization_id: organization.id,
        organization_id: organization.id,
      })
      .eq('id', finalUserId);

    console.log('✅ User marked as org owner');

    return NextResponse.json({
      success: true,
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
      },
      membership: {
        id: membership.id,
        role: membership.role,
      },
    });

  } catch (error: unknown) {
    console.error('Organization creation error:', error);
    const message = error instanceof Error ? error.message : 'Unexpected error occurred';
    return NextResponse.json(
      { success: false, message },
      { status: 500 }
    );
  }
}
// // app/api/org/create/route.ts
// // FIXED: Properly use 'owner' role for organization_members table
// import { NextRequest, NextResponse } from 'next/server';
// import { createClient } from '@supabase/supabase-js';

// export async function POST(request: NextRequest) {
//   try {
//     // Get the authenticated user from the request
//     const authHeader = request.headers.get('Authorization');
//     let userId: string | undefined;
    
//     // Try to get user from Authorization header first
//     if (authHeader?.startsWith('Bearer ')) {
//       const token = authHeader.replace('Bearer ', '');
//       const supabase = createClient(
//         process.env.NEXT_PUBLIC_SUPABASE_URL!,
//         process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
//       );
      
//       const { data: { user } } = await supabase.auth.getUser(token);
//       userId = user?.id;
//     }
    
//     // If no Authorization header, try cookies (for client-side requests)
//     if (!userId) {
//       // For cookie-based auth, we need to use a different approach
//       // Get all cookies and pass them to Supabase
//       const cookies = request.headers.get('cookie') || '';
      
//       const supabase = createClient(
//         process.env.NEXT_PUBLIC_SUPABASE_URL!,
//         process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
//         {
//           global: {
//             headers: {
//               Cookie: cookies,
//             },
//           },
//         }
//       );
      
//       const { data: { user } } = await supabase.auth.getUser();
//       userId = user?.id;
//     }

//     const body = await request.json();
//     const { name, slug, industry, size, website, adminUserId, adminPosition } = body;

//     // Use adminUserId from body if provided, otherwise use authenticated user
//     const finalUserId = adminUserId || userId;

//     if (!finalUserId) {
//       return NextResponse.json(
//         { success: false, message: 'User authentication required' },
//         { status: 401 }
//       );
//     }

//     console.log('🔍 Creating organization:', { name, slug, userId: finalUserId });

//     // Validate required fields
//     if (!name || !slug) {
//       return NextResponse.json(
//         { success: false, message: 'Organization name and slug are required' },
//         { status: 400 }
//       );
//     }

//     // Create Supabase admin client for database operations
//     const supabaseAdmin = createClient(
//       process.env.NEXT_PUBLIC_SUPABASE_URL!,
//       process.env.SUPABASE_SERVICE_ROLE_KEY!,
//       {
//         auth: {
//           autoRefreshToken: false,
//           persistSession: false
//         }
//       }
//     );

//     // Check if slug is already taken
//     const { data: existingOrg } = await supabaseAdmin
//       .from('organizations')
//       .select('id')
//       .eq('slug', slug)
//       .maybeSingle();

//     if (existingOrg) {
//       return NextResponse.json(
//         { success: false, message: 'Organization ID is already taken' },
//         { status: 400 }
//       );
//     }

//     // Get or create default tenant
//     let tenantId: string;
//     const { data: defaultTenant } = await supabaseAdmin
//       .from('tenants')
//       .select('id')
//       .eq('slug', 'default')
//       .maybeSingle();

//     if (defaultTenant) {
//       tenantId = defaultTenant.id;
//     } else {
//       // Create default tenant
//       const { data: newTenant, error: tenantError } = await supabaseAdmin
//         .from('tenants')
//         .insert({
//           name: 'Default Tenant',
//           slug: 'default',
//           owner_user_id: finalUserId,
//           is_active: true,
//         })
//         .select()
//         .single();

//       if (tenantError || !newTenant) {
//         console.error('Failed to create tenant:', tenantError);
//         return NextResponse.json(
//           { success: false, message: 'Failed to create tenant' },
//           { status: 500 }
//         );
//       }
//       tenantId = newTenant.id;
//     }

//     // Create organization
//     const { data: organization, error: orgError } = await supabaseAdmin
//       .from('organizations')
//       .insert({
//         tenant_id: tenantId,
//         name,
//         slug,
//         industry: industry || null,
//         size: size || null,
//         website: website || null,
//         is_active: true,
//       })
//       .select()
//       .single();

//     if (orgError || !organization) {
//       console.error('Failed to create organization:', orgError);
//       return NextResponse.json(
//         { success: false, message: orgError?.message || 'Failed to create organization' },
//         { status: 500 }
//       );
//     }

//     console.log('✅ Organization created:', organization.id);

//     // ✅ Step 1: Create membership in organization_members table
//     // Use 'owner' role (valid for organization_members table)
//     const { data: membership, error: memberError } = await supabaseAdmin
//       .from('organization_members')
//       .insert({
//         organization_id: organization.id,
//         user_id: finalUserId,
//         role: 'owner', // ✅ Valid for organization_members table
//         position: adminPosition || 'Owner',
//         is_active: true,
//         invitation_accepted: true, // ✅ Owners don't need invitations
//         joined_at: new Date().toISOString(),
//       })
//       .select()
//       .single();

//     if (memberError || !membership) {
//       console.error('Failed to create membership:', memberError);
//       // Rollback - delete the organization
//       await supabaseAdmin
//         .from('organizations')
//         .delete()
//         .eq('id', organization.id);
        
//       return NextResponse.json(
//         { success: false, message: 'Failed to create organization membership' },
//         { status: 500 }
//       );
//     }

//     console.log('✅ organization_members record created:', membership.id);

//     // ✅ Step 2: Create/update user_org_roles entry
//     // Use 'org_admin' role (valid for user_org_roles table)
//     const { error: roleError } = await supabaseAdmin
//       .from('user_org_roles')
//       .upsert({
//         user_id: finalUserId,
//         organization_id: organization.id,
//         tenant_id: tenantId,
//         role: 'org_admin', // ✅ Valid for user_org_roles table
//         is_active: true,
//       }, {
//         onConflict: 'user_id,organization_id'
//       });

//     if (roleError) {
//       console.error('Failed to create user_org_roles:', roleError);
//       // Don't rollback - membership is more important
//       // Just log the error
//     } else {
//       console.log('✅ user_org_roles record created/updated');
//     }

//     // ✅ Step 3: Update the user record to mark them as org owner
//     await supabaseAdmin
//       .from('users')
//       .update({ is_org_owner: true })
//       .eq('id', finalUserId);

//     console.log('✅ User marked as org owner');

//     return NextResponse.json({
//       success: true,
//       organization: {
//         id: organization.id,
//         name: organization.name,
//         slug: organization.slug,
//       },
//       membership: {
//         id: membership.id,
//         role: membership.role,
//       },
//     });

//   } catch (error: unknown) {
//     console.error('Organization creation error:', error);
//     const message = error instanceof Error ? error.message : 'Unexpected error occurred';
//     return NextResponse.json(
//       { success: false, message },
//       { status: 500 }
//     );
//   }
// }