"use server"

import { createClient } from "@/lib/supabase/server"

// Log anti-cheat violation
export async function logAntiCheatViolation(
  userId: string,
  gameId: string | null,
  violationType: "impossible_score" | "invalid_timing" | "brick_mismatch" | "rate_limit" | "behavioral_anomaly",
  severity: "low" | "medium" | "high" | "critical",
  details: any,
) {
  const supabase = await createClient()

  const { error } = await supabase.from("anti_cheat_logs").insert({
    user_id: userId,
    game_id: gameId,
    violation_type: violationType,
    severity,
    details,
  })

  if (error) {
    console.error("[v0] Error logging anti-cheat violation:", error)
  }
}

// Check user's anti-cheat history
export async function getUserViolationHistory(userId: string): Promise<{
  totalViolations: number
  criticalViolations: number
  recentViolations: number
}> {
  const supabase = await createClient()

  // Total violations
  const { count: totalCount } = await supabase
    .from("anti_cheat_logs")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)

  // Critical violations
  const { count: criticalCount } = await supabase
    .from("anti_cheat_logs")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("severity", "critical")

  // Recent violations (last 24 hours)
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { count: recentCount } = await supabase
    .from("anti_cheat_logs")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", oneDayAgo)

  return {
    totalViolations: totalCount || 0,
    criticalViolations: criticalCount || 0,
    recentViolations: recentCount || 0,
  }
}

// Auto-ban users with too many violations
export async function checkAndEnforceViolationLimits(userId: string): Promise<{ banned: boolean; reason?: string }> {
  const history = await getUserViolationHistory(userId)

  // Ban if 3+ critical violations
  if (history.criticalViolations >= 3) {
    return {
      banned: true,
      reason: "Multiple critical anti-cheat violations detected",
    }
  }

  // Ban if 10+ violations in 24 hours
  if (history.recentViolations >= 10) {
    return {
      banned: true,
      reason: "Excessive anti-cheat violations in short time period",
    }
  }

  return { banned: false }
}
