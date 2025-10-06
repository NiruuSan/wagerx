"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

export async function enrollMFA() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: "Not authenticated" }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: user.email || "Authenticator App",
  })

  if (error) {
    return { error: error.message }
  }

  return {
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
    uri: data.totp.uri,
  }
}

export async function verifyMFAEnrollment(factorId: string, code: string) {
  const supabase = await createClient()

  const challenge = await supabase.auth.mfa.challenge({ factorId })

  if (challenge.error) {
    return { error: challenge.error.message }
  }

  const verify = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.data.id,
    code,
  })

  if (verify.error) {
    return { error: verify.error.message }
  }

  revalidatePath("/settings")
  return { success: true }
}

export async function unenrollMFA(factorId: string) {
  const supabase = await createClient()

  const { error } = await supabase.auth.mfa.unenroll({ factorId })

  if (error) {
    return { error: error.message }
  }

  revalidatePath("/settings")
  return { success: true }
}

export async function listMFAFactors() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: "Not authenticated" }
  }

  const { data, error } = await supabase.auth.mfa.listFactors()

  if (error) {
    return { error: error.message }
  }

  return {
    factors: data.totp || [],
  }
}

export async function getAssuranceLevel() {
  const supabase = await createClient()

  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()

  if (error) {
    return { error: error.message }
  }

  return {
    currentLevel: data.currentLevel,
    nextLevel: data.nextLevel,
    currentAuthenticationMethods: data.currentAuthenticationMethods,
  }
}
