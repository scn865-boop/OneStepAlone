import { createServerComponentClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { JobManagement } from "@/components/adminDashboard/JobsManagement";
import { toSerializableAuthUser } from "@/types/user/authUser";
import type { Database } from "@/types/database";
import { getAllJobs } from "@/services/admin/admin_jobs";
import { transformAdminJob } from "@/utils/jobTransform"; // optional helper

export const dynamic = "force-dynamic";

export default async function AdminJobsPage() {
  const supabase = createServerComponentClient<Database>({ cookies });

  const {
    data: { user: rawUser },
    error,
  } = await supabase.auth.getUser();

  if (error || !rawUser) {
    console.error("Auth error:", error);
    redirect("/login");
  }

  const user = toSerializableAuthUser(rawUser);

  if (!user || user.user_metadata?.role !== "admin") {
    console.error("User is not admin:", user.email);
    redirect("/login");
  }

  const jobs = await getAllJobs(); // ✅ server-side fetch
  const transformedJobs = jobs.map(transformAdminJob); // optional normalization

  return (
    <div className="container mx-auto py-6">
      <JobManagement
        user={user}
        jobs={transformedJobs} // ✅ pass jobs as prop
        onStatsUpdate={() => console.log("Stats updated")}
      />
    </div>
  );
}