"use server"

import { createClient, createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { validateUsername, validateEmail, validatePassword } from "@/lib/security/validation"
import { logAudit } from "@/lib/security/audit"

export async function updateUsername(newUsername: string) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  const validation = validateUsername(newUsername)
  if (!validation.valid) {
    return { error: validation.error }
  }

  const sanitized = validation.sanitized!

  // Check if username is already taken
  const { data: existingUser } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", sanitized)
    .neq("id", user.id)
    .maybeSingle()

  if (existingUser) {
    return { error: "Username is already taken" }
  }

  // Update username
  const { error: updateError } = await supabase
    .from("profiles")
    .update({ username: sanitized, updated_at: new Date().toISOString() })
    .eq("id", user.id)

  if (updateError) {
    return { error: updateError.message }
  }

  await logAudit("update_profile", { field: "username", old_value: null, new_value: sanitized })

  revalidatePath("/settings")
  return { success: true }
}

export async function updatePassword(currentPassword: string, newPassword: string) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  const validation = validatePassword(newPassword)
  if (!validation.valid) {
    return { error: validation.error }
  }

  // Verify current password by attempting to sign in
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: user.email!,
    password: currentPassword,
  })

  if (signInError) {
    return { error: "Current password is incorrect" }
  }

  // Update password
  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  })

  if (updateError) {
    return { error: updateError.message }
  }

  await logAudit("update_profile", { field: "password" }, "info")

  return { success: true }
}

export async function getUserProfile() {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  const { data: profile, error: profileError } = await supabase.from("profiles").select("*").eq("id", user.id).single()

  if (profileError) {
    return { error: profileError.message }
  }

  return {
    data: {
      ...profile,
      email: user.email,
    },
  }
}

export async function deleteUserAccount() {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  await logAudit("delete_account", { user_id: user.id }, "critical")

  // Use admin client to delete user
  const adminClient = await createAdminClient()

  // Delete user from auth (this will cascade delete profile and related data due to foreign keys)
  const { error: deleteError } = await adminClient.auth.admin.deleteUser(user.id)

  if (deleteError) {
    return { error: deleteError.message }
  }

  // Sign out
  await supabase.auth.signOut()

  return { success: true }
}

export async function requestEmailChange(newEmail: string) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  const validation = validateEmail(newEmail)
  if (!validation.valid) {
    return { error: validation.error }
  }

  // Update email (Supabase will send confirmation emails to both addresses)
  const { error: updateError } = await supabase.auth.updateUser({
    email: newEmail,
  })

  if (updateError) {
    return { error: updateError.message }
  }

  await logAudit("update_profile", { field: "email", new_value: newEmail }, "info")

  return { success: true, message: "Confirmation emails sent to both addresses" }
}
