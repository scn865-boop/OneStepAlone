"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthUserContext";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import Link from "next/link";
import { Building2 } from "lucide-react";
import authenticatedAxios from "@/lib/authenticatedAxios";

export default function OrgLoginPage() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const searchParams = useSearchParams();
  const [manualToken, setManualToken] = useState("");
  const inviteToken = searchParams.get("token");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      console.log("🔍 Step 1: Signing in user...");
const supabase = getSupabaseBrowserClient(); // ✅ browser-safe

      const signInResult = await signIn(email, password);
      const user = signInResult.user;
      const signInError = signInResult.error;

      if (signInError) {
        throw new Error(signInError.message || "Failed to sign in");
      }

      if (!user?.id) {
        throw new Error("User ID not returned from signin");
      }

      console.log("✅ User signed in:", user.email);
      console.log("🔍 Step 2: Waiting for session to stabilize...");

      let session = null;
      let attempts = 0;
      const maxAttempts = 10;

      while (!session && attempts < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        const {
          data: { session: currentSession },
        } = await supabase.auth.getSession();

        if (currentSession?.access_token && currentSession?.refresh_token) {
          session = currentSession;
          break;
        }
        attempts++;
      }

      if (!session?.access_token) {
        throw new Error("Session not established after signin");
      }

      console.log("✅ Session established with JWT token");
      localStorage.setItem("supabase_token", session.access_token);

      const tokenToUse = inviteToken || manualToken;

      if (tokenToUse) {
        console.log("🔍 Accepting invitation...");
        const acceptResponse = await authenticatedAxios.post(
          "/api/org/accept-invite",
          {
            token: tokenToUse,
            userId: user.id,
          }
        );

        if (!acceptResponse.data.success) {
          throw new Error(
            acceptResponse.data.message || "Failed to accept invitation"
          );
        }

        console.log("✅ Invitation accepted");
        const org = acceptResponse.data.organization;
        router.push(`/org/${org.slug}/member/dashboard`);
        return;
      }

      console.log("🔍 Step 3: Fetching user organizations with axios...");
      const orgsResponse = await authenticatedAxios.get(
        "/api/org/user-organizations"
      );

      if (!orgsResponse.data.success) {
        throw new Error(
          orgsResponse.data.message || "Failed to fetch organizations"
        );
      }

      const organizations = orgsResponse.data.organizations || [];
      console.log(`✅ Found ${organizations.length} organizations`);

      if (organizations.length === 0) {
        console.log("No organizations found, redirecting to create page");
        router.push("/org/register");
        return;
      }

      console.log("🔍 Step 4: Fetching organization context...");
      try {
        const orgContextResponse = await authenticatedAxios.get(
          "/api/org/context"
        );

        if (
          !orgContextResponse.data.success ||
          !orgContextResponse.data.organization ||
          !orgContextResponse.data.membership
        ) {
          console.warn("⚠️ Org context incomplete, redirecting to select page");
          router.push("/org/select");
          return;
        }

        const { organization, membership } = orgContextResponse.data;

        console.log("✅ Organization context loaded:", {
          org: organization.name,
          role: membership.role,
        });

        if (membership.role === "owner" || membership.role === "admin") {
          router.push(`/org/${organization.slug}/owner/dashboard`);
        } else if (membership.role === "manager") {
          router.push(`/org/${organization.slug}/manager/dashboard`);
        } else {
          router.push(`/org/${organization.slug}/member/dashboard`);
        }
      } catch (contextError: unknown) {
        const message =
          contextError instanceof Error
            ? contextError.message
            : "Unknown error";
        console.error("❌ Failed to fetch org context:", message);

        if (organizations.length > 0) {
          router.push("/org/select");
        } else {
          router.push("/org/register");
        }
      }
    } catch (err: unknown) {
      let message = "Failed to sign in";

      if (err instanceof Error) {
        message = err.message;
      } else if (
        typeof err === "object" &&
        err !== null &&
        "response" in err &&
        typeof (err as { response?: { data?: { message?: string } } }).response
          ?.data?.message === "string"
      ) {
        message = (err as { response?: { data?: { message?: string } } })
          .response!.data!.message!;
      }

      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 py-12">
      <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-xl w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <Building2 className="h-12 w-12 text-blue-600 dark:text-blue-400" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Sign In to Organization
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Access your team workspace
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Work Email
            </label>
            <input
              type="email"
              required
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              disabled={loading}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Password
            </label>
            <input
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              disabled={loading}
            />
          </div>

          {!inviteToken && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Invitation Code (optional)
              </label>
              <input
                type="text"
                placeholder="Paste your invite code"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                disabled={loading}
              />
            </div>
          )}

          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-4 rounded-lg transition duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mx-auto" />
            ) : (
              "Sign In"
            )}
          </button>
        </form>

        <div className="mt-6 text-center">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Don&apos;t have an organization?{" "}
            <Link
              href="/org/register"
              className="text-blue-600 hover:text-blue-700 dark:text-blue-400 font-semibold"
            >
              Create one
            </Link>
          </p>
        </div>

        <div className="mt-4 text-center">
          <Link
            href="/forgot-password"
            className="text-sm text-blue-600 hover:text-blue-700 dark:text-blue-400"
          >
            Forgot password?
          </Link>
        </div>
     </div>
     </div>
  );
}
