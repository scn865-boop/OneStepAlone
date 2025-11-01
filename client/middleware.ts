import { type NextRequest } from "next/server";
import { updateSession } from '@/lib/supabase/middleware'
import { NextResponse } from "next/server";

export async function middleware(req: NextRequest) {
  const { supabase, response } = await updateSession(req);

  // Use getUser() instead of getSession() for better security
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  const path = req.nextUrl.pathname;

  // Define public routes that don't require authentication
  const publicRoutes = [
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/org/login",
    "/org/register",
  ];

  const isPublicRoute = publicRoutes.some((route) => path.startsWith(route));

  // 🔒 Redirect unauthenticated users away from protected routes
  if (!user && !isPublicRoute) {
    console.log(`🔒 No user - redirecting to login from: ${path}`);
    const redirectUrl = new URL("/login", req.url);
    redirectUrl.searchParams.set("redirect", path);
    return NextResponse.redirect(redirectUrl);
  }

  // 🔁 Redirect authenticated users away from public auth pages
  if (user && isPublicRoute) {
    console.log(`🔁 User exists on public route: ${path} (${user.email})`);
    
    try {
      const { data: userProfile, error: profileError } = await supabase
        .from("users")
        .select("id, is_admin, is_tenant_owner, is_org_owner")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) {
        console.error("❌ Error fetching user profile:", profileError);
        return NextResponse.redirect(new URL("/dashboard", req.url));
      }

      if (!userProfile) {
        console.warn("⚠️ No user profile found for user");
        return NextResponse.redirect(new URL("/dashboard", req.url));
      }

      // System Admin - highest priority
      if (userProfile.is_admin) {
        console.log("✅ Admin user - redirecting to admin dashboard");
        return NextResponse.redirect(new URL("/admin/dashboard", req.url));
      }

      // Tenant Owner
      if (userProfile.is_tenant_owner) {
        console.log("✅ Tenant owner - redirecting to tenant dashboard");
        return NextResponse.redirect(new URL("/tenant/dashboard", req.url));
      }

      // Check organization membership
      const { data: memberships, error: memberError } = await supabase
        .from("organization_members")
        .select(`
          organization_id, 
          role, 
          is_active,
          organizations!inner(id, name, slug)
        `)
        .eq("user_id", user.id)
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (memberError) {
        console.error("❌ Error fetching memberships:", memberError);
        return NextResponse.redirect(new URL("/dashboard", req.url));
      }

      // If user has organization memberships
      if (memberships && memberships.length > 0) {
        const membership = memberships[0];
        const org = membership.organizations;

        if (org && typeof org === 'object' && 'slug' in org) {
          const role = membership.role;
          let dashboardPath = '';
          
          console.log(`✅ User has org membership - Role: ${role}, Org: ${org.slug}`);
          
          // Map database roles to route paths
          switch (role) {
            case 'org_admin':
              dashboardPath = `/org/admin/${org.slug}/dashboard`;
              break;
            case 'org_manager':
              dashboardPath = `/org/manager/${org.slug}/dashboard`;
              break;
            case 'org_user':
              dashboardPath = `/org/member/${org.slug}/dashboard`;
              break;
            case 'recruiter':
              dashboardPath = `/org/recruiter/${org.slug}/dashboard`;
              break;
            default:
              console.warn(`⚠️ Unknown role: ${role}`);
              dashboardPath = `/org/${org.slug}/dashboard`;
          }
          
          console.log(`➡️ Redirecting to: ${dashboardPath}`);
          return NextResponse.redirect(new URL(dashboardPath, req.url));
        }
      }

      // No org membership — fallback to generic dashboard
      console.log("ℹ️ No org membership - redirecting to generic dashboard");
      return NextResponse.redirect(new URL("/dashboard", req.url));
      
    } catch (error) {
      console.error("❌ Middleware error:", error);
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
  }

  // Verify user has access to role-specific routes
  if (user && path.startsWith('/org/')) {
    const pathParts = path.split('/');
    // Path structure: /org/{role}/{slug}/...
    if (pathParts.length >= 4) {
      const routeRole = pathParts[2]; // 'admin', 'manager', 'member', 'recruiter'
      const orgSlug = pathParts[3];
      
      // Skip verification for non-role routes (like /org/login, /org/register)
      const roleRoutes = ['admin', 'manager', 'member', 'recruiter'];
      if (!roleRoutes.includes(routeRole)) {
        return response;
      }

      try {
        // Verify user has the correct role for this route
        const { data: memberships, error: memberError } = await supabase
          .from("organization_members")
          .select(`
            role,
            organizations!inner(slug)
          `)
          .eq("user_id", user.id)
          .eq("is_active", true);

        if (memberError) {
          console.error("❌ Error verifying membership:", memberError);
          return NextResponse.redirect(new URL("/dashboard", req.url));
        }

        // Find the membership for this specific org
        const membership = memberships?.find((m) => {
          const org = m.organizations;
          return org && typeof org === 'object' && 'slug' in org && org.slug === orgSlug;
        });

        if (!membership) {
          console.warn(`⚠️ User not member of org: ${orgSlug}`);
          return NextResponse.redirect(new URL("/dashboard", req.url));
        }

        const org = membership.organizations;
        if (org && typeof org === 'object' && 'slug' in org && org.slug !== orgSlug) {
          console.warn(`⚠️ Org slug mismatch`);
          return NextResponse.redirect(new URL("/dashboard", req.url));
        }

        // Verify role matches the route
        const userRole = membership.role;
        
        // Map database roles to route roles
        const dbRoleToRouteRole: Record<string, string> = {
          'org_admin': 'admin',
          'org_manager': 'manager',
          'org_user': 'member',
          'recruiter': 'recruiter',
        };
        
        const expectedRouteRole = dbRoleToRouteRole[userRole];
        
        if (expectedRouteRole !== routeRole) {
          console.warn(`⚠️ Role mismatch: user has ${userRole} (${expectedRouteRole}), trying to access ${routeRole}`);
          
          // Redirect to correct dashboard for their role
          const correctPath = `/org/${expectedRouteRole}/${orgSlug}/dashboard`;
          return NextResponse.redirect(new URL(correctPath, req.url));
        }
      } catch (error) {
        console.error("❌ Role verification error:", error);
        return NextResponse.redirect(new URL("/dashboard", req.url));
      }
    }
  }

  // Verify admin routes
  if (user && path.startsWith('/admin/')) {
    try {
      const { data: userProfile, error: profileError } = await supabase
        .from("users")
        .select("id, is_admin")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError || !userProfile?.is_admin) {
        console.warn(`⚠️ Non-admin user attempting to access admin route: ${path}`);
        return NextResponse.redirect(new URL("/dashboard", req.url));
      }
    } catch (error) {
      console.error("❌ Admin verification error:", error);
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
  }

  // Verify tenant routes
  if (user && path.startsWith('/tenant/')) {
    try {
      const { data: userProfile, error: profileError } = await supabase
        .from("users")
        .select("id, is_tenant_owner")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError || !userProfile?.is_tenant_owner) {
        console.warn(`⚠️ Non-tenant-owner attempting to access tenant route: ${path}`);
        return NextResponse.redirect(new URL("/dashboard", req.url));
      }
    } catch (error) {
      console.error("❌ Tenant verification error:", error);
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};