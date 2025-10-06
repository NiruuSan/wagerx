"use server"

import "server-only"
import { createClient } from "@/lib/supabase/server"

export type AuditAction =
  | "login"
  | "logout"
  | "create_wallet"
  | "create_match"
  | "join_match"
  | "complete_match"
  | "withdrawal"
  | "deposit"
  | "admin_action"
  | "ban_user"
  | "unban_user"
  | "update_profile"
  | "delete_account"

export async function logAudit(
  action: AuditAction,
  details: Record<string, any>,
  severity: "info" | "warning" | "critical" = "info",
): Promise<void> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    console.error("[v0] Cannot log audit: user not authenticated")
    return
  }

  const { error } = await supabase.from("audit_logs").insert({
    user_id: user.id,
    action,
    details,
    severity,
    ip_address: null, // Would need to extract from request headers
    user_agent: null, // Would need to extract from request headers
  })

  if (error) {
    console.error("[v0] Failed to log audit:", error)
  }
}

// Log suspicious activity
export async function logSuspiciousActivity(
  action: string,
  reason: string,
  details: Record<string, any>,
): Promise<void> {
  await logAudit("admin_action" as AuditAction, { action, reason, ...details }, "warning")
}
