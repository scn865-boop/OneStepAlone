import { AdminJob } from "@/types/admin/admin_jobs";
import { ExtendedAdminJob } from "@/components/adminDashboard/JobsManagement";

export function transformAdminJob(job: AdminJob): ExtendedAdminJob {
  return {
    id: job.id,
    title: job.title,
    company: job.company ?? undefined,
    job_location: job.job_location ?? undefined,
    salary: job.salary != null ? Number(job.salary) : undefined,
    status: job.status ?? null,
    date: job.date ?? undefined,
    link: job.site ?? null,
    saved: job.saved ?? false,
    applied: job.applied ?? false,
    applications_count: job.application_count ?? 0,
    views_count: job.views_count != null ? Number(job.views_count) : undefined,
    posted_date: job.inserted_at ?? undefined,
    site: job.site ?? undefined,
  };
}