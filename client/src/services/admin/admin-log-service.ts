// client/src/services/admin/admin-log-service.ts (FIXED with JSON types)
import { getSupabaseAdmin } from "@/lib/supabase/supabaseAdmin";
import type { Json } from "@/types/database";

export const logAdminAction = async (
  userId: string,
  userEmail: string,
  action: string,
  entityType: string,
  entityId: string,
  newValues: Json | null,
  oldValues?: Json | null
) => {
  console.log(`[ADMIN ACTION] ${action} by ${userId}`, {
    entityType,
    entityId,
    newValues,
    oldValues,
  });
  
  try {
    const supabaseAdmin = await getSupabaseAdmin();
    
    // Insert single record
    const { error } = await supabaseAdmin
      .from("admin_audit_log")
      .insert({
        user_id: userId,
        user_email: userEmail,
        action,
        entity_type: entityType,
        entity_id: entityId,
        new_values: newValues as Json,
        old_values: (oldValues ?? null) as Json,
        timestamp: new Date().toISOString(),
      });
    
    if (error) {
      console.error("Failed to log admin action to Supabase:", error);
    }
  } catch (err) {
    console.error("Failed to log admin action to Supabase:", err);
  }
};

/**
 * Bulk insert admin actions
 */
export const logBulkAdminActions = async (
  actions: Array<{
    userId: string;
    userEmail: string;
    action: string;
    entityType: string;
    entityId: string;
    newValues: Json | null;
    oldValues?: Json | null;
  }>
) => {
  try {
    const supabaseAdmin = await getSupabaseAdmin();
    
    const records = actions.map(a => ({
      user_id: a.userId,
      user_email: a.userEmail,
      action: a.action,
      entity_type: a.entityType,
      entity_id: a.entityId,
      new_values: a.newValues as Json,
      old_values: (a.oldValues ?? null) as Json,
      timestamp: new Date().toISOString(),
    }));
    
    const { error } = await supabaseAdmin
      .from("admin_audit_log")
      .insert(records);
    
    if (error) {
      console.error("Failed to log bulk admin actions:", error);
    }
  } catch (err) {
    console.error("Failed to log bulk admin actions:", err);
  }
};

/**
 * Example Usage: Bulk Job Update Logging
 */
export async function logBulkJobUpdate(
  user: { id: string; email?: string },
  ids: string[],
  status: string
): Promise<boolean> {
  await logAdminAction(
    user.id,
    user.email || "",
    "bulk_update",
    "jobs",
    ids.join(","),
    { status, count: ids.length } as Json,
    null
  );
  return true;
}

/**
 * Get admin audit logs with filters
 */
export async function getAdminAuditLogs(
  filters?: {
    userId?: string;
    action?: string;
    entityType?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
  }
) {
  try {
    const supabaseAdmin = await getSupabaseAdmin();
    
    let query = supabaseAdmin
      .from("admin_audit_log")
      .select("*")
      .order("timestamp", { ascending: false });
    
    if (filters?.userId) {
      query = query.eq("user_id", filters.userId);
    }
    
    if (filters?.action) {
      query = query.eq("action", filters.action);
    }
    
    if (filters?.entityType) {
      query = query.eq("entity_type", filters.entityType);
    }
    
    if (filters?.startDate) {
      query = query.gte("timestamp", filters.startDate);
    }
    
    if (filters?.endDate) {
      query = query.lte("timestamp", filters.endDate);
    }
    
    if (filters?.limit) {
      query = query.limit(filters.limit);
    }
    
    const { data, error } = await query;
    
    if (error) {
      console.error("Error fetching admin audit logs:", error);
      return [];
    }
    
    return data || [];
  } catch (err) {
    console.error("Error fetching admin audit logs:", err);
    return [];
  }
}

/**
 * Get admin activity stats
 */
export async function getAdminActivityStats(days: number = 30) {
  try {
    const supabaseAdmin = await getSupabaseAdmin();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    
    const { data, error } = await supabaseAdmin
      .from("admin_audit_log")
      .select("*")
      .gte("timestamp", startDate.toISOString());
    
    if (error) {
      console.error("Error fetching admin stats:", error);
      return null;
    }
    
    const logs = data || [];
    
    // Calculate stats
    const actionsByType: Record<string, number> = {};
    const actionsByUser: Record<string, number> = {};
    const actionsByEntity: Record<string, number> = {};
    
    logs.forEach(log => {
      actionsByType[log.action] = (actionsByType[log.action] || 0) + 1;
      actionsByUser[log.user_id] = (actionsByUser[log.user_id] || 0) + 1;
      actionsByEntity[log.entity_type] = (actionsByEntity[log.entity_type] || 0) + 1;
    });
    
    return {
      total_actions: logs.length,
      actions_by_type: actionsByType,
      actions_by_user: actionsByUser,
      actions_by_entity: actionsByEntity,
      recent_actions: logs.slice(0, 20),
    };
  } catch (err) {
    console.error("Error fetching admin stats:", err);
    return null;
  }
}