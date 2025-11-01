// app/api/admin/resumes/route.ts
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAllResumes } from "@/services/admin/admin_resume";

export async function GET(request: NextRequest) {
  try {
    // Validate authentication
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      console.error("Auth error:", userError);
      return NextResponse.json(
        { error: "Unauthorized - Not authenticated" },
        { status: 401 }
      );
    }

    // Verify admin role
    const isAdminByMetadata =
      user.user_metadata?.role === "admin" ||
      user.app_metadata?.role === "admin";

    if (!isAdminByMetadata) {
      const { data: profile } = await supabase
        .from("user_profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profile?.role !== "admin") {
        console.error("User is not admin:", user.email);
        return NextResponse.json(
          { error: "Forbidden - Admin access required" },
          { status: 403 }
        );
      }
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1");
    const search = searchParams.get("search") || undefined;
    const status = searchParams.get("status") || undefined;

    console.log("Fetching resumes with filters:", { page, search, status });

    // Use the proper service function with pagination
    const { resumes, total, limit } = await import("@/services/admin/admin_resume").then(
      mod => mod.getResumes(page, search || "", status || "all")
    );

    console.log(`Successfully fetched ${resumes.length} of ${total} resumes`);

    return NextResponse.json({
      resumes,
      total,
      page,
      limit,
      count: resumes.length,
    });
  } catch (error) {
    console.error("Error in /api/admin/resumes:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to fetch resumes",
        resumes: [],
        total: 0,
        page: 1,
        limit: 20,
      },
      { status: 500 }
    );
  }
}

// DELETE endpoint for deleting a resume
export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Verify admin role
    const isAdminByMetadata =
      user.user_metadata?.role === "admin" ||
      user.app_metadata?.role === "admin";

    if (!isAdminByMetadata) {
      const { data: profile } = await supabase
        .from("user_profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profile?.role !== "admin") {
        return NextResponse.json(
          { error: "Forbidden" },
          { status: 403 }
        );
      }
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "Resume ID is required" },
        { status: 400 }
      );
    }

    const { deleteResume } = await import("@/services/admin/admin_resume");
    const success = await deleteResume(id);

    if (!success) {
      return NextResponse.json(
        { error: "Failed to delete resume" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting resume:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to delete resume" },
      { status: 500 }
    );
  }
}