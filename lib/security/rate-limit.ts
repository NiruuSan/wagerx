"use server"

import "server-only"
import { createClient } from "@/lib/supabase/server"

interface RateLimitConfig {
  maxAttempts: number
  windowMs: number
}

const RATE_LIMITS: Record<string, RateLimitConfig> = {
  login: { maxAttempts: 5, windowMs: 15 * 60 * 1000 }, // 5 attempts per 15 minutes
  createMatch: { maxAttempts: 10, windowMs: 60 * 1000 }, // 10 matches per minute
  createWallet: { maxAttempts: 3, windowMs: 60 * 60 * 1000 }, // 3 wallets per hour
  withdrawal: { maxAttempts: 5, windowMs: 60 * 60 * 1000 }, // 5 withdrawals per hour
}

export async function checkRateLimit(
  userId: string,
  action: keyof typeof RATE_LIMITS,
): Promise<{ allowed: boolean; remaining?: number; resetAt?: Date }> {
  const config = RATE_LIMITS[action]
  if (!config) {
    return { allowed: true }
  }

  const supabase = await createClient()
  const now = new Date()
  const windowStart = new Date(now.getTime() - config.windowMs)

  // Count recent attempts (using audit_logs table)
  const { data: attempts, error } = await supabase
    .from("audit_logs")
    .select("id")
    .eq("user_id", userId)
    .eq("action", action)
    .gte("created_at", windowStart.toISOString())

  if (error) {
    console.error("[v0] Rate limit check error:", error)
    return { allowed: true } // Fail open to avoid blocking legitimate users
  }

  const attemptCount = attempts?.length || 0
  const remaining = Math.max(0, config.maxAttempts - attemptCount)
  const allowed = attemptCount < config.maxAttempts

  return {
    allowed,
    remaining,
    resetAt: new Date(now.getTime() + config.windowMs),
  }
}

export async function recordRateLimitAttempt(userId: string, action: keyof typeof RATE_LIMITS): Promise<void> {
  const supabase = await createClient()

  await supabase.from("audit_logs").insert({
    user_id: userId,
    action,
    details: { timestamp: new Date().toISOString() },
  })
}
