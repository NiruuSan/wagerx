"use server"

import "server-only"
import { createClient } from "@/lib/supabase/server"
import { logAudit } from "@/lib/security/audit"

export async function verifyAdminMFA(code: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { success: false, error: "Not authenticated" }
  }

  // Check if user is admin
  const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single()

  if (!profile?.is_admin) {
    return { success: false, error: "Unauthorized" }
  }

  // Get user's MFA factors
  const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors()

  if (factorsError || !factors) {
    return { success: false, error: "Failed to retrieve MFA factors" }
  }

  const verifiedFactor = factors.totp?.find((f) => f.status === "verified")

  if (!verifiedFactor) {
    return { success: false, error: "MFA not enabled. Please enable 2FA in settings first." }
  }

  // Create MFA challenge
  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId: verifiedFactor.id,
  })

  if (challengeError || !challenge) {
    return { success: false, error: "Failed to create MFA challenge" }
  }

  // Verify the code
  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId: verifiedFactor.id,
    challengeId: challenge.id,
    code,
  })

  if (verifyError) {
    await logAudit("admin_action", { action: "mfa_verification_failed", reason: verifyError.message }, "warning")
    return { success: false, error: "Invalid verification code" }
  }

  // Update last verification timestamp
  await supabase.from("profiles").update({ last_mfa_verification: new Date().toISOString() }).eq("id", user.id)

  await logAudit("admin_action", { action: "mfa_verification_success", purpose: "treasury_access" }, "info")

  return { success: true }
}

export async function checkRecentMFAVerification(): Promise<{ verified: boolean; error?: string }> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { verified: false, error: "Not authenticated" }
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin, last_mfa_verification")
    .eq("id", user.id)
    .single()

  if (!profile?.is_admin) {
    return { verified: false, error: "Unauthorized" }
  }

  // Check if MFA was verified in the last 5 minutes
  if (profile.last_mfa_verification) {
    const lastVerification = new Date(profile.last_mfa_verification)
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000)

    if (lastVerification > fiveMinutesAgo) {
      return { verified: true }
    }
  }

  return { verified: false }
}

export async function hasAdminMFAEnabled(): Promise<{ enabled: boolean; error?: string }> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { enabled: false, error: "Not authenticated" }
  }

  const { data: factors, error } = await supabase.auth.mfa.listFactors()

  if (error) {
    return { enabled: false, error: error.message }
  }

  const hasVerifiedFactor = factors?.totp?.some((f) => f.status === "verified")

  return { enabled: !!hasVerifiedFactor }
}
