import { getSupabaseAdmin } from "@/lib/supabase/supabaseAdmin";
import type { Json } from "@/types/database";

export type AuditAction =
  | "member_added"
  | "member_removed"
  | "member_role_changed"
  | "job_created"
  | "job_updated"
  | "job_deleted"
  | "job_scraped"
  | "application_sent"
  | "resume_uploaded"
  | "resume_deleted"
  | "settings_updated"
  | "subscription_changed"
  | "billing_updated"
  | "api_key_created"
  | "api_key_revoked"
  | "export_data"
  | "import_data";

export type EntityType =
  | "member"
  | "job"
  | "application"
  | "resume"
  | "settings"
  | "subscription"
  | "billing"
  | "api_key"
  | "data";

export interface AuditLogWithUser {
  action: string;
  created_at?: string;
  entity_id?: string;
  entity_type?: string;
  id: string;
  ip_address: unknown;
  new_values: Json;
  old_values: Json;
  organization_id: string;
  user_agent?: string;
  user_id: string;
  users?: {
    email: string;
    full_name?: string;
  } | null;
}
export interface AuditLogEntry {
  action: string;
  created_at?: string;
  entity_id?: string;
  entity_type?: string;
  id: string;
  ip_address: unknown;
  new_values: Json;
  old_values: Json;
  organization_id: string;
  user_agent?: string;
  user_id: string;
}
export interface AuditLogWithUser extends AuditLogEntry {
  users?: {
    email: string;
    full_name?: string;
  } | null;
}
export interface AuditLogFilter {
  user_id?: string;
  action?: AuditAction;
  entity_type?: EntityType;
  start_date?: string;
  end_date?: string;
  limit?: number;
  offset?: number;
}


// Type guard to validate usable logs

export interface AuditLogStats {
  total_actions: number;
  actions_by_type: Record<AuditAction, number>;
  actions_by_user: Record<string, number>;
  actions_by_entity: Record<EntityType, number>;
  recent_actions: AuditLogEntry[];
  top_users: Array<{ user_id: string; user_email: string; count: number }>;
}

export class OrgAuditLogger {
  static async log(
    organizationId: string,
    userId: string,
    action: AuditAction,
    entityType: EntityType,
    options?: {
      entityId?: string;
      oldValues?: Record<string, unknown>;
      newValues?: Record<string, unknown>;
      ipAddress?: string;
      userAgent?: string;
    }
  ): Promise<boolean> {
    try {
      const admin = await getSupabaseAdmin();

      const logEntry = {
        organization_id: organizationId,
        user_id: userId,
        action,
        entity_type: entityType,
        entity_id: options?.entityId || null,
        old_values: (options?.oldValues || null) as Json,
        new_values: (options?.newValues || null) as Json,
        ip_address: options?.ipAddress || null,
        user_agent: options?.userAgent || null,
        created_at: new Date().toISOString(),
      };

      const { error } = await admin
        .from("organization_audit_logs")
        .insert(logEntry);

      if (error) {
        console.error("Failed to log audit entry:", error);
        return false;
      }

      console.log(
        `[ORG AUDIT] ${action} by ${userId} in org ${organizationId}`
      );
      return true;
    } catch (error) {
      console.error("Audit logging error:", error);
      return false;
    }
  }

  static async getLogs(
    organizationId: string,
    filter?: AuditLogFilter
  ): Promise<AuditLogEntry[]> {
    try {
      const admin = await getSupabaseAdmin();
      let query = admin
        .from("organization_audit_logs")
        .select(
          `
          *,
          users!organization_audit_logs_user_id_fkey(email, full_name)
        `
        )
        .eq("organization_id", organizationId);

      if (filter?.user_id) {
        query = query.eq("user_id", filter.user_id);
      }

      if (filter?.action) {
        query = query.eq("action", filter.action);
      }

      if (filter?.entity_type) {
        query = query.eq("entity_type", filter.entity_type);
      }

      if (filter?.start_date) {
        query = query.gte("created_at", filter.start_date);
      }

      if (filter?.end_date) {
        query = query.lte("created_at", filter.end_date);
      }

      query = query
        .order("created_at", { ascending: false })
        .limit(filter?.limit || 100)
        .range(
          filter?.offset || 0,
          (filter?.offset || 0) + (filter?.limit || 100) - 1
        );

      const { data, error } = await query;

      if (error) {
        console.error("Error fetching audit logs:", error);
        return [];
      }

      return (data as AuditLogEntry[]) || [];
    } catch (error) {
      console.error("getLogs error:", error);
      return [];
    }
  }
static async getStats(
  organizationId: string,
  days: number = 30
): Promise<AuditLogStats | null> {
  try {
    const admin = await getSupabaseAdmin();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const { data: logs, error } = await admin
      .from("organization_audit_logs")
      .select(`
        *,
        users!organization_audit_logs_user_id_fkey(email, full_name)
      `)
      .eq("organization_id", organizationId)
      .gte("created_at", startDate.toISOString())
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching audit stats:", error);
      return null;
    }

    // Define raw log type based on Supabase response
    interface RawAuditLog {
      action: string;
      created_at?: string;
      entity_id?: string;
      entity_type?: string;
      id: string;
      ip_address: unknown;
      new_values: Json;
      old_values: Json;
      organization_id: string;
      user_agent?: string;
      user_id?: string;
      users?: {
        email?: string;
        full_name?: string;
      } | null;
    }

    // Type guard to validate usable logs
    function isAuditLogWithUser(log: RawAuditLog): log is AuditLogWithUser {
      return (
        typeof log.action === "string" &&
        typeof log.user_id === "string" &&
        (log.users === null ||
          (typeof log.users === "object" &&
            typeof log.users.email === "string"))
      );
    }

    const rawLogs = Array.isArray(logs) ? logs as RawAuditLog[] : [];
    const allLogs: AuditLogWithUser[] = rawLogs.filter(isAuditLogWithUser);

    const actionsByType: Record<string, number> = {};
    const actionsByUser: Record<string, number> = {};
    const actionsByEntity: Record<string, number> = {};

    for (const log of allLogs) {
      actionsByType[log.action] = (actionsByType[log.action] || 0) + 1;
      actionsByUser[log.user_id] = (actionsByUser[log.user_id] || 0) + 1;
      if (log.entity_type) {
        actionsByEntity[log.entity_type] =
          (actionsByEntity[log.entity_type] || 0) + 1;
      }
    }

    const topUsers = Object.entries(actionsByUser)
      .map(([userId, count]) => {
        const userLog = allLogs.find((l) => l.user_id === userId);
        return {
          user_id: userId,
          user_email: userLog?.users?.email ?? "Unknown",
          count,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      total_actions: allLogs.length,
      actions_by_type: actionsByType as Record<AuditAction, number>,
      actions_by_user: actionsByUser,
      actions_by_entity: actionsByEntity as Record<EntityType, number>,
      recent_actions: allLogs.slice(0, 20) as AuditLogEntry[],
      top_users: topUsers,
    };
  } catch (error) {
    console.error("getStats error:", error);
    return null;
  }
}

  static async logMemberAdded(
    organizationId: string,
    userId: string,
    newMember: { id: string; email: string; role: string }
  ) {
    return this.log(organizationId, userId, "member_added", "member", {
      entityId: newMember.id,
      newValues: { email: newMember.email, role: newMember.role },
    });
  }

  static async logMemberRoleChanged(
    organizationId: string,
    userId: string,
    memberId: string,
    oldRole: string,
    newRole: string
  ) {
    return this.log(organizationId, userId, "member_role_changed", "member", {
      entityId: memberId,
      oldValues: { role: oldRole },
      newValues: { role: newRole },
    });
  }

  static async logJobCreated(
    organizationId: string,
    userId: string,
    jobId: string,
    jobData: Record<string, unknown>
  ) {
    return this.log(organizationId, userId, "job_created", "job", {
      entityId: jobId,
      newValues: jobData,
    });
  }

  static async logJobScraped(
    organizationId: string,
    userId: string,
    jobCount: number,
    source: string
  ) {
    return this.log(organizationId, userId, "job_scraped", "job", {
      newValues: { count: jobCount, source },
    });
  }

  static async logSettingsUpdated(
    organizationId: string,
    userId: string,
    oldSettings: Record<string, unknown>,
    newSettings: Record<string, unknown>
  ) {
    return this.log(organizationId, userId, "settings_updated", "settings", {
      oldValues: oldSettings,
      newValues: newSettings,
    });
  }

  static async exportToCSV(
    organizationId: string,
    filter?: AuditLogFilter
  ): Promise<string> {
    const logs = await this.getLogs(organizationId, filter);

    const headers = [
      "Timestamp",
      "User",
      "Action",
      "Entity Type",
      "Entity ID",
      "Details",
    ];

    // Type the logs properly for CSV export
    const rows = (logs as AuditLogWithUser[]).map((log) => [
      new Date(log.created_at!).toISOString(),
      log.users?.email || log.user_id,
      log.action,
      log.entity_type,
      log.entity_id || "",
      JSON.stringify({
        old: log.old_values,
        new: log.new_values,
      }),
    ]);

    const csv = [headers, ...rows].map((row) => row.join(",")).join("\n");
    return csv;
  }
}
