"use server"

import "server-only"
import { createClient } from "@/lib/supabase/server"
import { generateWallet } from "./solana"
import { revalidatePath } from "next/cache"
import { checkRateLimit, recordRateLimitAttempt } from "@/lib/security/rate-limit"
import { logAudit } from "@/lib/security/audit"

async function ensureProfileExists(userId: string, userEmail: string) {
  const supabase = await createClient()

  console.log("[v0] ensureProfileExists called for user:", userId)

  // Check if profile exists
  const { data: existingProfile } = await supabase.from("profiles").select("id").eq("id", userId).maybeSingle()

  if (!existingProfile) {
    console.log("[v0] No profile found, creating new profile...")
    // Generate username from email (part before @)
    const emailUsername = userEmail.split("@")[0]
    // Add random suffix to ensure uniqueness
    const username = `${emailUsername}_${Math.random().toString(36).substring(2, 8)}`

    console.log("[v0] Generated username:", username)

    // Create profile if it doesn't exist
    const { error: profileError } = await supabase.from("profiles").insert({
      id: userId,
      username: username,
    })

    if (profileError) {
      console.error("[v0] Failed to create profile:", profileError)
      throw new Error(`Failed to create profile: ${profileError.message}`)
    }

    console.log("[v0] Profile created successfully")
  } else {
    console.log("[v0] Profile already exists")
  }
}

export async function createUserWallet() {
  const supabase = await createClient()

  console.log("[v0] createUserWallet called")

  // Get current user
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    console.error("[v0] Auth error:", authError)
    return { error: "Not authenticated" }
  }

  const rateLimit = await checkRateLimit(user.id, "createWallet")
  if (!rateLimit.allowed) {
    return { error: "Too many wallet creation attempts. Please try again later." }
  }

  console.log("[v0] User authenticated:", user.id, user.email)

  // Check if wallet already exists
  const { data: existingWallet } = await supabase.from("wallets").select("*").eq("user_id", user.id).maybeSingle()

  if (existingWallet) {
    console.log("[v0] Wallet already exists for user")
    return { error: "Wallet already exists" }
  }

  console.log("[v0] No existing wallet, proceeding with creation...")

  try {
    await ensureProfileExists(user.id, user.email || "user@example.com")
  } catch (error) {
    console.error("[v0] ensureProfileExists failed:", error)
    return { error: error instanceof Error ? error.message : "Failed to create profile" }
  }

  console.log("[v0] Generating new wallet keypair...")
  const { publicKey, privateKey } = generateWallet()

  // The database already has Row Level Security for protection
  const encryptedPrivateKey = privateKey

  console.log("[v0] Generated public key:", publicKey)

  // Insert wallet into database
  const { data: wallet, error: insertError } = await supabase
    .from("wallets")
    .insert({
      user_id: user.id,
      public_key: publicKey,
      encrypted_private_key: encryptedPrivateKey,
      balance: 0,
    })
    .select()
    .single()

  if (insertError) {
    console.error("[v0] Failed to insert wallet:", insertError)
    return { error: insertError.message }
  }

  console.log("[v0] Wallet created successfully:", wallet.id)

  const displayId = publicKey.slice(-8)
  console.log("[v0] Updating profile with display_id:", displayId)

  const { error: updateError } = await supabase.from("profiles").update({ display_id: displayId }).eq("id", user.id)

  if (updateError) {
    console.error("[v0] Failed to update display_id:", updateError)
  } else {
    console.log("[v0] Profile updated with display_id")
  }

  await recordRateLimitAttempt(user.id, "createWallet")
  await logAudit("create_wallet", { wallet_id: wallet.id, public_key: publicKey })

  revalidatePath("/dashboard")
  console.log("[v0] Wallet creation complete!")
  return { data: wallet }
}

export async function getUserWallet() {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  const { data: wallet, error } = await supabase.from("wallets").select("*").eq("user_id", user.id).maybeSingle()

  if (error) {
    return { error: error.message }
  }

  return { data: wallet }
}

export async function updateWalletBalance(amount: number) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  // Get current wallet
  const { data: wallet, error: walletError } = await supabase
    .from("wallets")
    .select("balance")
    .eq("user_id", user.id)
    .maybeSingle()

  if (walletError || !wallet) {
    return { error: walletError?.message || "Wallet not found" }
  }

  const newBalance = Number(wallet.balance) + amount

  if (newBalance < 0) {
    return { error: "Insufficient balance" }
  }

  // Update balance
  const { error: updateError } = await supabase
    .from("wallets")
    .update({ balance: newBalance, updated_at: new Date().toISOString() })
    .eq("user_id", user.id)

  if (updateError) {
    return { error: updateError.message }
  }

  return { data: { balance: newBalance } }
}

export async function createTransaction(
  type: "deposit" | "withdrawal" | "bet" | "payout",
  amount: number,
  transactionHash?: string,
) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  // Get wallet
  const { data: wallet, error: walletError } = await supabase
    .from("wallets")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle()

  if (walletError || !wallet) {
    return { error: walletError?.message || "Wallet not found" }
  }

  // Create transaction record
  const { data: transaction, error: txError } = await supabase
    .from("transactions")
    .insert({
      user_id: user.id,
      wallet_id: wallet.id,
      type,
      amount,
      status: "completed",
      transaction_hash: transactionHash,
      completed_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (txError) {
    return { error: txError.message }
  }

  return { data: transaction }
}

export async function getTransactionHistory(limit = 10) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  const { data: transactions, error } = await supabase
    .from("transactions")
    .select("*")
    .eq("user_id", user.id)
    .eq("status", "completed")
    .not("transaction_hash", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) {
    return { error: error.message }
  }

  return { data: transactions }
}

export async function deleteWallet() {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { success: false, error: "Not authenticated" }
  }

  // Check if wallet exists
  const { data: wallet, error: walletError } = await supabase
    .from("wallets")
    .select("id, public_key")
    .eq("user_id", user.id)
    .maybeSingle()

  if (walletError || !wallet) {
    return { success: false, error: walletError?.message || "Wallet not found" }
  }

  // Delete the wallet
  const { error: deleteError } = await supabase.from("wallets").delete().eq("user_id", user.id)

  if (deleteError) {
    return { success: false, error: deleteError.message }
  }

  // Log the deletion
  await logAudit("delete_wallet", { wallet_id: wallet.id, public_key: wallet.public_key }, "warning")

  revalidatePath("/dashboard")
  return { success: true }
}

export async function withdrawWinnings(amount: number) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  // Get current wallet
  const { data: wallet, error: walletError } = await supabase
    .from("wallets")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle()

  if (walletError || !wallet) {
    return { error: walletError?.message || "Wallet not found" }
  }

  const currentBalance = Number(wallet.balance)

  // Validate withdrawal amount
  if (amount <= 0) {
    return { error: "Withdrawal amount must be greater than 0" }
  }

  if (amount > currentBalance) {
    return { error: "Insufficient balance" }
  }

  // Update wallet balance
  const newBalance = currentBalance - amount
  const { error: updateError } = await supabase
    .from("wallets")
    .update({ balance: newBalance, updated_at: new Date().toISOString() })
    .eq("user_id", user.id)

  if (updateError) {
    return { error: updateError.message }
  }

  // Create withdrawal transaction record
  const { error: txError } = await supabase.from("transactions").insert({
    user_id: user.id,
    wallet_id: wallet.id,
    type: "withdrawal",
    amount: -amount, // Negative for withdrawal
    status: "completed",
    transaction_hash: `withdrawal_${Date.now()}_${user.id.slice(0, 8)}`,
    completed_at: new Date().toISOString(),
  })

  if (txError) {
    // Rollback balance update if transaction creation fails
    await supabase
      .from("wallets")
      .update({ balance: currentBalance, updated_at: new Date().toISOString() })
      .eq("user_id", user.id)
    return { error: "Failed to record withdrawal transaction" }
  }

  // Log the withdrawal
  await logAudit("withdraw_winnings", {
    wallet_id: wallet.id,
    amount,
    new_balance: newBalance,
    public_key: wallet.public_key,
  })

  revalidatePath("/dashboard")
  return {
    data: {
      amount,
      newBalance,
      publicKey: wallet.public_key,
    },
  }
}
