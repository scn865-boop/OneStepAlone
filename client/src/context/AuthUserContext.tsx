"use client";
import React, {
  createContext,
  useContext,
  useMemo,
  useEffect,
  useState,
  useCallback,
} from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import type {
  AuthUser,
  UserRole,
  OrganizationContext,
  OrganizationMember,
  OrgRole,
} from "@/types/org/organization";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getPrimaryRole } from "@/utils/roleUtils";

// Get Supabase client
const supabase = getSupabaseBrowserClient();

interface UserProfile {
  id: string;
  email: string;
  is_admin: boolean;
  is_tenant_owner: boolean;
  is_org_owner?: boolean;
}

interface OrganizationMembershipResponse {
  id: string;
  organization_id: string;
  user_id: string;
  role: string;
  is_active: boolean;
  joined_at: string | null;
  created_at: string;
  invitation_accepted: boolean;
  invited_at: string | null;
  invited_by: string | null;
  department?: string;
  position?: string;
  organizations: {
    id: string;
    tenant_id: string;
    name: string;
    slug: string;
    description?: string;
    logo_url?: string;
    website?: string;
    industry?: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;
  } | null;
  users: {
    id: string;
    email: string;
    full_name: string | null;
    avatar_url: string | null;
    created_at: string;
  };
}

function isValidOrgRole(role: string): role is OrgRole {
  return ["org_admin", "org_manager", "org_user"].includes(role);
}

interface AuthContextType {
  user: AuthUser | null;
  authUser: AuthUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  displayName?: string;

  isAdmin: boolean;
  isOrgOwner: boolean;
  isTenantOwner: boolean;

  roles?: UserRole[];
  is_admin?: boolean;
  is_tenant_owner?: boolean;
  organization: OrganizationContext | null;
  organizations?: OrganizationMember[];
  current_organization_id?: string;

  accessToken?: string;

  signIn: (
    email: string,
    password: string
  ) => Promise<{ user: User | null; error: Error | null }>;
  signUp: (
    email: string,
    password: string,
    metadata?: Record<string, unknown>
  ) => Promise<{ user: User | null; error: Error | null }>;
  signOut: () => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  switchOrganization: (orgId: string) => Promise<void>;
}

export const AuthUserContext = createContext<AuthContextType>({
  user: null,
  authUser: null,
  loading: true,
  isAuthenticated: false,
  isAdmin: false,
  isOrgOwner: false,
  isTenantOwner: false,
  organization: null,
  signIn: async () => ({ user: null, error: null }),
  signUp: async () => ({ user: null, error: null }),
  signOut: async () => {},
  logout: async () => {},
  refreshUser: async () => {},
  switchOrganization: async () => {},
});

export const useAuth = () => useContext(AuthUserContext);

export const AuthUserProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [organization, setOrganization] = useState<OrganizationContext | null>(
    null
  );
  const [organizations, setOrganizations] = useState<OrganizationMember[]>([]);
  const [roles, setRoles] = useState<UserRole[]>([]);
  const [accessToken, setAccessToken] = useState<string | undefined>();
  const router = useRouter();

  const normalizeRole = useCallback((role: string | undefined): UserRole => {
    const allowed: UserRole[] = [
      "user",
      "admin",
      "tenant_owner",
      "org_admin",
      "org_manager",
      "org_user",
      "recruiter",
      "unassigned_user",
    ];
    return allowed.includes(role as UserRole) ? (role as UserRole) : "user";
  }, []);

  const fetchUserProfile = useCallback(
    async (supabaseUser: User, token: string) => {
      try {
        const { data: userProfile, error: profileError } = await supabase
          .from("users")
          .select("id, email, is_admin, is_tenant_owner, is_org_owner")
          .eq("id", supabaseUser.id)
          .maybeSingle();

        if (profileError || !userProfile) {
          console.error(
            "Profile fetch error:",
            profileError || "No user profile found"
          );
          return null;
        }

        const profile = userProfile as UserProfile;
        const userRoles: UserRole[] = [];

        if (profile.is_admin) userRoles.push("admin");
        if (profile.is_tenant_owner) userRoles.push("tenant_owner");

        const { data: memberships, error: orgError } = await supabase
          .from("organization_members")
          .select(
            `
          *,
          organizations (*),
          users!organization_members_user_id_fkey (
            id,
            email,
            full_name,
            avatar_url,
            created_at
          )
        `
          )
          .eq("user_id", supabaseUser.id)
          .eq("is_active", true);

        if (orgError) {
          console.error("Organization fetch error:", orgError);
        }

        const rawMemberships = (memberships ||
          []) as OrganizationMembershipResponse[];
        const orgMemberships: OrganizationMember[] = rawMemberships
          .filter((m) => m.organizations && isValidOrgRole(m.role))
          .map((m) => ({
            id: m.id,
            organization_id: m.organization_id,
            user_id: m.user_id,
            role: m.role as OrgRole,
            is_active: m.is_active,
            joined_at: m.joined_at || m.created_at,
            invited_by: m.invited_by || undefined,
            invitation_accepted: m.invitation_accepted,
            department: m.department,
            position: m.position,
            users: {
              id: m.users.id,
              email: m.users.email,
              full_name: m.users.full_name || undefined,
              avatar_url: m.users.avatar_url || undefined,
              created_at: m.users.created_at,
            },
            organizations: m.organizations || undefined,
          }));

        if (orgMemberships?.length) {
          for (const membership of orgMemberships) {
            if (
              membership.role === "org_admin" &&
              !userRoles.includes("org_admin")
            ) {
              userRoles.push("org_admin");
            } else if (
              membership.role === "org_manager" &&
              !userRoles.includes("org_manager")
            ) {
              userRoles.push("org_manager");
            } else if (
              membership.role === "org_user" &&
              !userRoles.includes("org_user")
            ) {
              userRoles.push("org_user");
            }
          }
        }

        if (userRoles.length === 0) {
          userRoles.push("unassigned_user");
        }

        let primaryRole: UserRole;
        if (typeof getPrimaryRole === "function") {
          primaryRole = getPrimaryRole({
            is_admin: profile.is_admin,
            is_tenant_owner: profile.is_tenant_owner,
            organizations: orgMemberships.map((org) => ({ role: org.role })),
          });
        } else {
          primaryRole = normalizeRole(
            supabaseUser.user_metadata?.role ||
              supabaseUser.app_metadata?.role ||
              userRoles[0]
          );
        }

        const currentOrg = orgMemberships?.[0];
        if (currentOrg?.organizations) {
          const context: OrganizationContext = {
            organization: currentOrg.organizations,
            membership: currentOrg,
            permissions: {
              canManageMembers: currentOrg.role === "org_admin",
              canManageSettings: currentOrg.role === "org_admin",
              canManageBilling: false,
              canViewAnalytics: ["org_admin", "org_manager"].includes(
                currentOrg.role
              ),
              canInviteMembers: ["org_admin", "org_manager"].includes(
                currentOrg.role
              ),
              canRemoveMembers: currentOrg.role === "org_admin",
            },
          };
          setOrganization(context);
        }

        setOrganizations(orgMemberships);
        setRoles(userRoles);
        setAccessToken(token);

        const authUserResult: AuthUser = {
          id: supabaseUser.id,
          email: supabaseUser.email ?? "",
          role: primaryRole,
          aud: supabaseUser.aud ?? "",
          created_at: supabaseUser.created_at ?? "",
          app_metadata: supabaseUser.app_metadata ?? {},
          user_metadata: supabaseUser.user_metadata ?? {},
          is_admin: profile.is_admin || false,
          is_org_owner:
            profile.is_org_owner ||
            orgMemberships.some((m) => m.role === "org_admin"),
          is_tenant_owner: profile.is_tenant_owner || false,
          current_organization_id: orgMemberships[0]?.organization_id,
          organizations: orgMemberships,
          accessToken: token,
        };

        setUser(authUserResult);
        setAuthUser(authUserResult);
        setLoading(false);
        return authUserResult;
      } catch (error) {
        console.error("Unexpected error fetching user profile:", error);
        setLoading(false);
        return null;
      }
    },
    [normalizeRole]
  );

  const checkUser = useCallback(async () => {
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.user) {
        setUser(null);
        setAuthUser(null);
        setOrganization(null);
        setOrganizations([]);
        setRoles([]);
        setAccessToken(undefined);
        setLoading(false);
        return;
      }

      const supabaseUser = session.user;
      const fullUser = await fetchUserProfile(
        supabaseUser,
        session.access_token
      );

      if (!fullUser) {
        const basicUser: AuthUser = {
          id: supabaseUser.id,
          email: supabaseUser.email ?? "",
          role: normalizeRole(
            supabaseUser.user_metadata?.role || supabaseUser.app_metadata?.role
          ),
          aud: supabaseUser.aud ?? "",
          created_at: supabaseUser.created_at ?? "",
          app_metadata: supabaseUser.app_metadata ?? {},
          user_metadata: supabaseUser.user_metadata ?? {},
          is_admin: false,
          is_org_owner: supabaseUser.user_metadata?.is_org_owner || false,
          is_tenant_owner: supabaseUser.user_metadata?.is_tenant_owner || false,
          organizations: [],
        };
        setUser(basicUser);
        setAuthUser(basicUser);
      }
    } catch (error) {
      console.error("Error checking user:", error);
      setUser(null);
      setAuthUser(null);
      setOrganization(null);
      setOrganizations([]);
      setRoles([]);
      setAccessToken(undefined);
    } finally {
      setLoading(false);
    }
  }, [fetchUserProfile, normalizeRole]);

  useEffect(() => {
    checkUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log("Auth state changed:", event, session?.user?.email);

      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        await checkUser();
      } else if (event === "SIGNED_OUT") {
        setUser(null);
        setAuthUser(null);
        setOrganization(null);
        setOrganizations([]);
        setRoles([]);
        setAccessToken(undefined);
        setLoading(false);
      }
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, [checkUser]);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        console.error("Sign in error:", error);
        return { user: null, error: error as Error };
      }

      if (data.session && data.user) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        console.log("✅ Sign in successful:", data.user.email);
      }

      return { user: data.user, error: null };
    } catch (err) {
      console.error("Sign in exception:", err);
      return { user: null, error: err as Error };
    }
  }, []);

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      metadata?: Record<string, unknown>
    ) => {
      try {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: metadata,
          },
        });

        if (error) {
          return { user: null, error: error as Error };
        }

        if (data.user) {
          const userInsert = {
            id: data.user.id,
            email: data.user.email ?? "",
            role: (metadata?.role as string) || "user",
            is_admin: (metadata?.is_admin as boolean) || false,
            is_org_owner: (metadata?.is_org_owner as boolean) || false,
            is_tenant_owner: (metadata?.is_tenant_owner as boolean) || false,
          };

          await supabase.from("users").insert(userInsert);
          await checkUser();
        }

        return { user: data.user, error: null };
      } catch (err) {
        return { user: null, error: err as Error };
      }
    },
    [checkUser]
  );

  const signOut = useCallback(async () => {
    try {
      console.log("🔴 Starting logout process...");

      setUser(null);
      setAuthUser(null);
      setOrganization(null);
      setOrganizations([]);
      setRoles([]);
      setAccessToken(undefined);

      await supabase.auth.signOut();

      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch (e) {
        console.warn("Storage clear warning:", e);
      }

      console.log("🔄 Redirecting to login...");
      router.push("/login");
      router.refresh();
    } catch (err) {
      console.error("❌ Logout exception:", err);
      window.location.href = "/login";
    }
  }, [router]);

  const logout = signOut;

  const switchOrganization = useCallback(
    async (orgId: string) => {
      try {
        const response = await fetch("/api/user/update-current-org", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({ organizationId: orgId }),
        });

        if (response.ok) {
          await checkUser();
          router.refresh();
          window.location.reload();
        }
      } catch (error) {
        console.error("Error switching organization:", error);
      }
    },
    [checkUser, router]
  );

  const value = useMemo(
    () => ({
      user,
      authUser,
      loading,
      isAuthenticated: !!user,
      displayName: user?.user_metadata?.full_name
        ? String(user.user_metadata.full_name)
        : user?.user_metadata?.name
          ? String(user.user_metadata.name)
          : user?.email?.split("@")[0],

      isAdmin: user?.is_admin === true || user?.role === "admin",
      isOrgOwner: user?.is_org_owner === true,
      isTenantOwner: user?.is_tenant_owner === true,

      roles,
      is_admin: user?.is_admin,
      is_tenant_owner: user?.is_tenant_owner,

      organization,
      organizations,
      current_organization_id: user?.current_organization_id,

      accessToken,

      signIn,
      signUp,
      signOut,
      logout,
      refreshUser: checkUser,
      switchOrganization,
    }),
    [
      user,
      authUser,
      loading,
      organization,
      organizations,
      roles,
      accessToken,
      signIn,
      signUp,
      signOut,
      checkUser,
      switchOrganization,
    ]
  );

  return (
    <AuthUserContext.Provider value={value}>
      {children}
    </AuthUserContext.Provider>
  );
};

export const AuthProvider = AuthUserProvider;