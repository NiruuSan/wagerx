"use server"

import { createClient } from "@/lib/supabase/server"
import { logAudit } from "@/lib/security/audit"
import { getTokenBalance } from "@/lib/solana/token-balance"

export interface SupportedToken {
  id: string
  mint_address: string
  symbol: string
  name: string
  decimals: number
  logo_url: string | null
  is_active: boolean
  coingecko_id: string | null
  created_at: string
  updated_at: string
}

export interface TokenAccount {
  id: string
  user_id: string
  token_mint: string
  public_key: string
  balance: number
  created_at: string
  updated_at: string
}

/**
 * Get all active tokens available for betting
 */
export async function getActiveTokens(): Promise<SupportedToken[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("supported_tokens")
    .select("*")
    .eq("is_active", true)
    .order("symbol", { ascending: true })

  if (error) {
    if (error.code === "PGRST204" || error.code === "PGRST205" || error.message?.includes("Could not find")) {
      console.log("[v0] Token system not initialized yet - run migration script 023")
      return []
    }
    console.error("[v0] Error fetching active tokens:", error)
    throw new Error("Failed to fetch active tokens")
  }

  return data || []
}

/**
 * Check if the token system is initialized (tables exist)
 */
export async function isTokenSystemInitialized(): Promise<boolean> {
  const supabase = await createClient()

  const { error } = await supabase.from("supported_tokens").select("id").limit(1)

  if (error) {
    if (error.code === "PGRST204" || error.code === "PGRST205" || error.message?.includes("Could not find")) {
      return false
    }
  }

  return true
}

/**
 * Get all tokens (admin only)
 */
export async function getAllTokens(): Promise<SupportedToken[]> {
  const supabase = await createClient()

  // Check if user is admin
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error("Not authenticated")

  const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single()

  if (!profile?.is_admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const { data, error } = await supabase.from("supported_tokens").select("*").order("created_at", { ascending: false })

  if (error) {
    if (error.code === "PGRST204" || error.code === "PGRST205" || error.message?.includes("Could not find")) {
      console.log("[v0] Token system not initialized - tables don't exist yet")
      return []
    }
    console.error("[v0] Error fetching all tokens:", error)
    throw new Error("Failed to fetch tokens")
  }

  return data || []
}

/**
 * Get a specific token by mint address
 */
export async function getToken(mintAddress: string): Promise<SupportedToken | null> {
  const supabase = await createClient()

  const { data, error } = await supabase.from("supported_tokens").select("*").eq("mint_address", mintAddress).single()

  if (error) {
    console.error("[v0] Error fetching token:", error)
    return null
  }

  return data
}

/**
 * Add a new supported token (admin only)
 */
export async function addToken(token: {
  mint_address: string
  symbol: string
  name: string
  decimals: number
  logo_url?: string
  coingecko_id?: string
}): Promise<SupportedToken> {
  const supabase = await createClient()

  // Check if user is admin
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error("Not authenticated")

  const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single()

  if (!profile?.is_admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const { data, error } = await supabase
    .from("supported_tokens")
    .insert({
      mint_address: token.mint_address,
      symbol: token.symbol.toUpperCase(),
      name: token.name,
      decimals: token.decimals,
      logo_url: token.logo_url || null,
      coingecko_id: token.coingecko_id || null,
      is_active: true,
    })
    .select()
    .single()

  if (error) {
    if (error.code === "PGRST204" || error.code === "PGRST205" || error.message?.includes("Could not find")) {
      throw new Error(
        "Token system not initialized. Please run migration script 023_add_multi_token_support.sql first.",
      )
    }
    console.error("[v0] Error adding token:", error)
    throw new Error("Failed to add token")
  }

  await logAudit(
    "admin_action",
    {
      action: "token_added",
      token_mint: token.mint_address,
      symbol: token.symbol,
      name: token.name,
    },
    "warning",
  )

  return data
}

/**
 * Update token status (admin only)
 */
export async function updateTokenStatus(mintAddress: string, isActive: boolean): Promise<void> {
  const supabase = await createClient()

  // Check if user is admin
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error("Not authenticated")

  const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single()

  if (!profile?.is_admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const { error } = await supabase
    .from("supported_tokens")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("mint_address", mintAddress)

  if (error) {
    console.error("[v0] Error updating token status:", error)
    throw new Error("Failed to update token status")
  }

  await logAudit(
    "admin_action",
    {
      action: "token_status_updated",
      token_mint: mintAddress,
      is_active: isActive,
    },
    "info",
  )
}

/**
 * Get user's token balances for all active tokens
 */
export async function getUserTokenBalances(userId: string): Promise<Record<string, number>> {
  const supabase = await createClient()

  const { data, error } = await supabase.from("user_token_accounts").select("token_mint, balance").eq("user_id", userId)

  if (error) {
    if (error.code === "PGRST204" || error.code === "PGRST205" || error.message?.includes("Could not find")) {
      console.log("[v0] Token accounts table not initialized yet")
      return {}
    }
    console.error("[v0] Error fetching user token balances:", error)
    return {}
  }

  const balances: Record<string, number> = {}
  data?.forEach((account) => {
    balances[account.token_mint] = account.balance
  })

  return balances
}

/**
 * Get or create user token account for a specific token
 */
export async function getOrCreateUserTokenAccount(userId: string, tokenMint: string): Promise<TokenAccount> {
  const supabase = await createClient()

  // First, try to get existing account
  const { data: existing } = await supabase
    .from("user_token_accounts")
    .select("*")
    .eq("user_id", userId)
    .eq("token_mint", tokenMint)
    .single()

  if (existing) {
    return existing
  }

  // Create new account (public_key will be generated when needed)
  const { data, error } = await supabase
    .from("user_token_accounts")
    .insert({
      user_id: userId,
      token_mint: tokenMint,
      public_key: "", // Will be set when ATA is created on-chain
      balance: 0,
    })
    .select()
    .single()

  if (error) {
    console.error("[v0] Error creating user token account:", error)
    throw new Error("Failed to create token account")
  }

  return data
}

/**
 * Sync user's SPL token balances from blockchain to database
 */
export async function syncUserTokenBalances(userId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient()

    // Get user's wallet
    const { data: wallet, error: walletError } = await supabase
      .from("wallets")
      .select("public_key")
      .eq("user_id", userId)
      .single()

    if (walletError || !wallet) {
      return { success: false, error: "Wallet not found" }
    }

    // Get all active tokens (excluding SOL which is handled separately)
    const tokens = await getActiveTokens()
    const splTokens = tokens.filter((t) => t.mint_address !== "SOL")

    console.log(`[v0] Syncing ${splTokens.length} SPL token balances for user ${userId}`)

    // Sync each token balance
    for (const token of splTokens) {
      const { balance, error } = await getTokenBalance(wallet.public_key, token.mint_address)

      if (error) {
        console.error(`[v0] Error fetching balance for ${token.symbol}:`, error)
        continue
      }

      // Update or create user token account
      const { error: upsertError } = await supabase.from("user_token_accounts").upsert(
        {
          user_id: userId,
          token_mint: token.mint_address,
          public_key: wallet.public_key, // Store the main wallet address
          balance: balance,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "user_id,token_mint",
        },
      )

      if (upsertError) {
        console.error(`[v0] Error updating balance for ${token.symbol}:`, upsertError)
      } else {
        console.log(`[v0] Updated ${token.symbol} balance: ${balance}`)
      }
    }

    return { success: true }
  } catch (error) {
    console.error("[v0] Error syncing token balances:", error)
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" }
  }
}

/**
 * Sync current user's token balances (convenience function)
 */
export async function syncMyTokenBalances(): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { success: false, error: "Not authenticated" }
  }

  return syncUserTokenBalances(user.id)
}
