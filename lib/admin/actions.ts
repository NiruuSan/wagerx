"use server"

import { createClient, createAdminClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { getWalletBalance, sendSolana } from "@/lib/solana/transactions"
import bs58 from "bs58"

// Helper function to check if user is admin
export async function isAdmin() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return false
  }

  const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single()

  return profile?.is_admin === true
}

// Get all users with their profiles and wallet info
export async function getAllUsers() {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const adminSupabase = await createAdminClient()

  // Get all auth users
  const { data: authUsers, error: authError } = await adminSupabase.auth.admin.listUsers()

  if (authError) {
    throw new Error(`Failed to fetch auth users: ${authError.message}`)
  }

  // Get all profiles
  const { data: profiles, error: profileError } = await adminSupabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false })

  if (profileError) {
    throw new Error(`Failed to fetch profiles: ${profileError.message}`)
  }

  // Get all wallets
  const { data: wallets, error: walletsError } = await adminSupabase.from("wallets").select("*")

  if (walletsError) {
    throw new Error(`Failed to fetch wallets: ${walletsError.message}`)
  }

  // Combine auth users with their profiles and wallets
  const allUsers = authUsers.users.map((authUser) => {
    const profile = profiles?.find((p) => p.id === authUser.id)
    const wallet = wallets?.find((w) => w.user_id === authUser.id)

    return {
      id: authUser.id,
      email: authUser.email,
      created_at: authUser.created_at,
      username: profile?.username || null,
      display_id: profile?.display_id || null,
      is_admin: profile?.is_admin || false,
      is_banned: profile?.is_banned || false,
      banned_at: profile?.banned_at || null,
      banned_reason: profile?.banned_reason || null,
      total_games: profile?.total_games || 0,
      total_wins: profile?.total_wins || 0,
      total_wagered: profile?.total_wagered || 0,
      net_profit: profile?.net_profit || 0,
      wallets: wallet ? [{ balance: wallet.balance, public_key: wallet.public_key }] : null,
      has_profile: !!profile,
    }
  })

  return allUsers
}

// Ban a user
export async function banUser(userId: string, reason: string) {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const supabase = await createClient()

  const { error } = await supabase
    .from("profiles")
    .update({
      is_banned: true,
      banned_at: new Date().toISOString(),
      banned_reason: reason,
    })
    .eq("id", userId)

  if (error) {
    throw new Error(`Failed to ban user: ${error.message}`)
  }

  revalidatePath("/admin")
  return { success: true }
}

// Unban a user
export async function unbanUser(userId: string) {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const supabase = await createClient()

  const { error } = await supabase
    .from("profiles")
    .update({
      is_banned: false,
      banned_at: null,
      banned_reason: null,
    })
    .eq("id", userId)

  if (error) {
    throw new Error(`Failed to unban user: ${error.message}`)
  }

  revalidatePath("/admin")
  return { success: true }
}

// Get all matches
export async function getAllMatches() {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const supabase = await createClient()

  const { data: matches, error } = await supabase
    .from("matches")
    .select(`
      *,
      player1:profiles!matches_player1_id_fkey (
        id,
        username,
        display_id
      ),
      player2:profiles!matches_player2_id_fkey (
        id,
        username,
        display_id
      ),
      winner:profiles!matches_winner_id_fkey (
        id,
        username,
        display_id
      )
    `)
    .order("created_at", { ascending: false })

  if (error) {
    throw new Error(`Failed to fetch matches: ${error.message}`)
  }

  return matches
}

// Delete a match
export async function deleteMatch(matchId: string) {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const supabase = await createClient()
  const adminSupabase = await createAdminClient()

  const { data: match, error: fetchError } = await adminSupabase.from("matches").select("*").eq("id", matchId).single()

  if (fetchError || !match) {
    throw new Error(`Failed to fetch match: ${fetchError?.message || "Match not found"}`)
  }

  const shouldRefund = match.status !== "completed"
  const refundAmount = Number(match.bet_amount)

  if (shouldRefund) {
    console.log("[v0] Match is not completed - refunding players")

    if (match.player1_id) {
      const { data: player1Wallet, error: wallet1Error } = await adminSupabase
        .from("wallets")
        .select("*")
        .eq("user_id", match.player1_id)
        .maybeSingle()

      if (wallet1Error) {
        console.error("[v0] Error fetching player 1 wallet:", wallet1Error)
      }

      if (player1Wallet) {
        const newBalance = Number(player1Wallet.balance) + refundAmount
        const { error: updateError } = await adminSupabase
          .from("wallets")
          .update({ balance: newBalance })
          .eq("user_id", match.player1_id)

        if (updateError) {
          console.error("[v0] Error updating player 1 wallet:", updateError)
        }

        const { error: txError } = await adminSupabase.from("transactions").insert({
          user_id: match.player1_id,
          wallet_id: player1Wallet.id,
          type: "withdrawal",
          amount: refundAmount,
          status: "completed",
          completed_at: new Date().toISOString(),
        })

        if (txError) {
          console.error("[v0] Error creating player 1 transaction:", txError)
        }

        console.log("[v0] Refunded player 1:", refundAmount, "SOL")
      } else {
        console.log("[v0] Player 1 has no wallet, skipping refund")
      }
    }

    if (match.player2_id) {
      const { data: player2Wallet, error: wallet2Error } = await adminSupabase
        .from("wallets")
        .select("*")
        .eq("user_id", match.player2_id)
        .maybeSingle()

      if (wallet2Error) {
        console.error("[v0] Error fetching player 2 wallet:", wallet2Error)
      }

      if (player2Wallet) {
        const newBalance = Number(player2Wallet.balance) + refundAmount
        const { error: updateError } = await adminSupabase
          .from("wallets")
          .update({ balance: newBalance })
          .eq("user_id", match.player2_id)

        if (updateError) {
          console.error("[v0] Error updating player 2 wallet:", updateError)
        }

        const { error: txError } = await adminSupabase.from("transactions").insert({
          user_id: match.player2_id,
          wallet_id: player2Wallet.id,
          type: "withdrawal",
          amount: refundAmount,
          status: "completed",
          completed_at: new Date().toISOString(),
        })

        if (txError) {
          console.error("[v0] Error creating player 2 transaction:", txError)
        }

        console.log("[v0] Refunded player 2:", refundAmount, "SOL")
      } else {
        console.log("[v0] Player 2 has no wallet, skipping refund")
      }
    }
  } else {
    console.log("[v0] Match is completed - skipping refunds (players already paid)")
  }

  if (match.player1_game_id) {
    console.log("[v0] Deleting player 1 game:", match.player1_game_id)
    const { error: game1Error } = await adminSupabase.from("games").delete().eq("id", match.player1_game_id)
    if (game1Error) {
      console.error("[v0] Error deleting player 1 game:", game1Error)
      throw new Error(`Failed to delete player 1 game: ${game1Error.message}`)
    }
    console.log("[v0] Player 1 game deleted successfully")
  }
  if (match.player2_game_id) {
    console.log("[v0] Deleting player 2 game:", match.player2_game_id)
    const { error: game2Error } = await adminSupabase.from("games").delete().eq("id", match.player2_game_id)
    if (game2Error) {
      console.error("[v0] Error deleting player 2 game:", game2Error)
      throw new Error(`Failed to delete player 2 game: ${game2Error.message}`)
    }
    console.log("[v0] Player 2 game deleted successfully")
  }

  const { data: deleteResult, error: deleteError } = await adminSupabase.rpc("delete_match_by_id", {
    match_id: matchId,
  })

  if (deleteError) {
    console.error("[v0] Error from delete function:", deleteError)
    if (deleteError.message?.includes("function") || deleteError.code === "42883") {
      console.log("[v0] RPC function not found, using direct delete")
      const { error: directDeleteError } = await adminSupabase.from("matches").delete().eq("id", matchId)

      if (directDeleteError) {
        console.error("[v0] Direct delete also failed:", directDeleteError)
        throw new Error(`Failed to delete match: ${directDeleteError.message}`)
      }
    } else {
      throw new Error(`Failed to delete match: ${deleteError.message}`)
    }
  }

  console.log("[v0] Delete operation completed, verifying deletion...")

  const { data: verifyMatch, error: verifyError } = await adminSupabase
    .from("matches")
    .select("id")
    .eq("id", matchId)
    .maybeSingle()

  if (verifyError) {
    console.error("[v0] Error verifying deletion:", verifyError)
  }

  if (verifyMatch) {
    console.error("[v0] DELETION FAILED - Match still exists after delete operation!")
    console.error("[v0] This indicates a database constraint or RLS policy is preventing deletion")
    console.error("[v0] Match ID:", matchId)
    console.error("[v0] You may need to check the Supabase dashboard for RLS policies on the matches table")
    throw new Error(
      "Match deletion failed - the match still exists in the database. Please check RLS policies in Supabase dashboard.",
    )
  }

  console.log("[v0] Match deletion verified - match no longer exists in database")
  revalidatePath("/admin")
  return { success: true }
}

// Get treasury balance
export async function getTreasuryBalance() {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const supabase = await createClient()

  const { data: treasury, error } = await supabase
    .from("treasury")
    .select("id, balance, total_deposits, total_withdrawals, updated_at, created_at, public_key, encrypted_private_key")
    .single()

  if (error) {
    throw new Error(`Failed to fetch treasury: ${error.message}`)
  }

  return treasury
}

// Get treasury transactions
export async function getTreasuryTransactions(limit = 50) {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const supabase = await createClient()

  const { data: transactions, error } = await supabase
    .from("treasury_transactions")
    .select(`
      *,
      admin:profiles (
        username
      )
    `)
    .eq("status", "completed")
    .not("transaction_hash", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) {
    throw new Error(`Failed to fetch treasury transactions: ${error.message}`)
  }

  return transactions
}

// Admin deposit to treasury
export async function adminDepositToTreasury(amount: number, description: string) {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("User not authenticated")
  }

  const { data: treasury, error: treasuryError } = await supabase
    .from("treasury")
    .select("balance, public_key, encrypted_private_key, user_id")
    .single()

  if (treasuryError) {
    throw new Error(`Failed to fetch treasury: ${treasuryError.message}`)
  }

  if (!treasury?.public_key) {
    throw new Error("Treasury wallet not configured. Please generate a wallet first.")
  }

  throw new Error(
    "Manual deposits are not supported. All treasury deposits must be actual blockchain transactions. Please send SOL directly to the treasury wallet address and use the 'Sync Balance' button to update the balance.",
  )
}

// Admin withdraw from treasury
export async function adminWithdrawFromTreasury(amount: number, description: string) {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("User not authenticated")
  }

  const { data: treasury, error: treasuryError } = await supabase
    .from("treasury")
    .select("balance, public_key, encrypted_private_key, user_id")
    .single()

  if (treasuryError) {
    throw new Error(`Failed to fetch treasury: ${treasuryError.message}`)
  }

  const currentBalance = Number(treasury?.balance || 0)

  if (currentBalance < amount) {
    throw new Error("Insufficient treasury balance")
  }

  if (!treasury?.public_key || !treasury?.encrypted_private_key || !treasury?.user_id) {
    throw new Error("Treasury wallet not properly configured")
  }

  throw new Error(
    "Direct withdrawals require a destination address. Please use the manual payout function for matches or contact support for other withdrawals.",
  )
}

// Generate treasury wallet
export async function generateTreasuryWallet() {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  console.log("[v0] Starting treasury wallet generation...")

  const supabase = await createClient()

  const { Keypair } = await import("@solana/web3.js")
  const { encryptPrivateKey } = await import("@/lib/wallet/solana")

  const keypair = Keypair.generate()
  const publicKey = keypair.publicKey.toString()

  const privateKeyBase58 = bs58.encode(keypair.secretKey)
  const systemUserId = "treasury-system-key"
  const encryptedPrivateKey = encryptPrivateKey(privateKeyBase58, systemUserId)

  console.log("[v0] Generated new keypair:", publicKey)

  const { data: existingTreasury, error: fetchError } = await supabase.from("treasury").select("id").single()

  if (fetchError) {
    console.error("[v0] Error fetching treasury:", fetchError)
    throw new Error(`Failed to fetch treasury: ${fetchError.message}`)
  }

  console.log("[v0] Found treasury record with ID:", existingTreasury.id)

  const { error } = await supabase
    .from("treasury")
    .update({
      public_key: publicKey,
      encrypted_private_key: encryptedPrivateKey,
      user_id: systemUserId,
    })
    .eq("id", existingTreasury.id)

  if (error) {
    console.error("[v0] Error updating treasury:", error)
    throw new Error(`Failed to generate treasury wallet: ${error.message}`)
  }

  console.log("[v0] Successfully updated treasury with new wallet")

  revalidatePath("/admin")
  return { success: true, publicKey }
}

// Sync treasury balance
export async function syncTreasuryBalance() {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const supabase = await createClient()

  const { data: treasury, error: treasuryError } = await supabase.from("treasury").select("public_key").single()

  if (treasuryError || !treasury?.public_key) {
    throw new Error("Treasury wallet not configured")
  }

  const { balance, error: balanceError } = await getWalletBalance(treasury.public_key)

  if (balanceError || balance === undefined) {
    throw new Error(balanceError || "Failed to get blockchain balance")
  }

  const { error: updateError } = await supabase
    .from("treasury")
    .update({
      balance: balance,
      total_deposits: 0,
      total_withdrawals: 0,
      updated_at: new Date().toISOString(),
    })
    .eq("public_key", treasury.public_key)

  if (updateError) {
    throw new Error(`Failed to update treasury balance: ${updateError.message}`)
  }

  revalidatePath("/admin")
  return { success: true, balance }
}

// Manual payout function for admin to manually trigger payouts
export async function manualPayout(matchId: string) {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  console.log("[v0] Manual payout initiated for match:", matchId)

  const supabase = await createClient()

  const { data: match, error: matchError } = await supabase
    .from("matches")
    .select(`
      *,
      player1:profiles!matches_player1_id_fkey (
        id,
        username
      ),
      player2:profiles!matches_player2_id_fkey (
        id,
        username
      ),
      winner:profiles!matches_winner_id_fkey (
        id,
        username
      )
    `)
    .eq("id", matchId)
    .single()

  if (matchError || !match) {
    throw new Error(`Match not found: ${matchError?.message || "Unknown error"}`)
  }

  console.log("[v0] Match details:", {
    status: match.status,
    winner_id: match.winner_id,
    bet_amount: match.bet_amount,
    payout_amount: match.payout_amount,
  })

  if (match.status !== "completed") {
    throw new Error("Match is not completed yet")
  }

  const isTie = !match.winner_id && match.player1_score === match.player2_score

  const { data: treasury, error: treasuryError } = await supabase
    .from("treasury")
    .select("id, public_key, encrypted_private_key, balance, total_withdrawals, user_id")
    .single()

  if (treasuryError || !treasury?.public_key || !treasury?.encrypted_private_key || !treasury?.user_id) {
    throw new Error("Treasury wallet not configured properly")
  }

  console.log("[v0] Treasury wallet:", treasury.public_key)
  console.log("[v0] Treasury balance:", treasury.balance)

  const betAmount = Number(match.bet_amount)
  const payoutAmount = betAmount * 2

  if (isTie) {
    console.log("[v0] Processing tie - refunding both players:", betAmount, "SOL each")

    let player1WalletAddress = match.player1_wallet_address
    let player2WalletAddress = match.player2_wallet_address

    if (!player1WalletAddress) {
      console.log("[v0] Player 1 wallet not in match, querying wallets table for user:", match.player1_id)
      const { data: p1Wallet, error: p1Error } = await supabase
        .from("wallets")
        .select("public_key")
        .eq("user_id", match.player1_id)
        .maybeSingle()

      if (p1Error) {
        console.error("[v0] Error fetching player 1 wallet:", p1Error)
      }

      player1WalletAddress = p1Wallet?.public_key
      console.log("[v0] Player 1 wallet from DB:", player1WalletAddress || "NOT FOUND")
    }

    if (!player2WalletAddress) {
      console.log("[v0] Player 2 wallet not in match, querying wallets table for user:", match.player2_id)
      const { data: p2Wallet, error: p2Error } = await supabase
        .from("wallets")
        .select("public_key")
        .eq("user_id", match.player2_id)
        .maybeSingle()

      if (p2Error) {
        console.error("[v0] Error fetching player 2 wallet:", p2Error)
      }

      player2WalletAddress = p2Wallet?.public_key
      console.log("[v0] Player 2 wallet from DB:", player2WalletAddress || "NOT FOUND")
    }

    if (!player1WalletAddress) {
      throw new Error(
        `Player 1 (${match.player1?.username || match.player1_id}) does not have a wallet. They need to create one first.`,
      )
    }

    if (!player2WalletAddress) {
      throw new Error(
        `Player 2 (${match.player2?.username || match.player2_id}) does not have a wallet. They need to create one first.`,
      )
    }

    console.log("[v0] Sending", betAmount, "SOL to player1:", player1WalletAddress)
    const { signature: sig1, error: err1 } = await sendSolana(
      treasury.public_key,
      player1WalletAddress,
      betAmount,
      treasury.user_id,
      treasury.encrypted_private_key,
    )

    if (err1 || !sig1) {
      throw new Error(`Failed to send payout to player 1: ${err1}`)
    }

    console.log("[v0] Player 1 payout signature:", sig1)

    const { data: p1Wallet } = await supabase
      .from("wallets")
      .select("id, balance")
      .eq("user_id", match.player1_id)
      .maybeSingle()

    if (p1Wallet) {
      await supabase
        .from("wallets")
        .update({ balance: Number(p1Wallet.balance) + betAmount })
        .eq("user_id", match.player1_id)

      await supabase.from("transactions").insert({
        user_id: match.player1_id,
        wallet_id: p1Wallet.id,
        type: "payout",
        amount: betAmount,
        status: "completed",
        transaction_hash: sig1,
        completed_at: new Date().toISOString(),
      })
    }

    console.log("[v0] Sending", betAmount, "SOL to player2:", player2WalletAddress)
    const { signature: sig2, error: err2 } = await sendSolana(
      treasury.public_key,
      player2WalletAddress,
      betAmount,
      treasury.user_id,
      treasury.encrypted_private_key,
    )

    if (err2 || !sig2) {
      throw new Error(`Failed to send payout to player 2: ${err2}`)
    }

    console.log("[v0] Player 2 payout signature:", sig2)

    const { data: p2Wallet } = await supabase
      .from("wallets")
      .select("id, balance")
      .eq("user_id", match.player2_id)
      .maybeSingle()

    if (p2Wallet) {
      await supabase
        .from("wallets")
        .update({ balance: Number(p2Wallet.balance) + betAmount })
        .eq("user_id", match.player2_id)

      await supabase.from("transactions").insert({
        user_id: match.player2_id,
        wallet_id: p2Wallet.id,
        type: "payout",
        amount: betAmount,
        status: "completed",
        transaction_hash: sig2,
        completed_at: new Date().toISOString(),
      })
    }

    await supabase
      .from("treasury")
      .update({
        balance: Number(treasury.balance) - betAmount * 2,
        total_withdrawals: Number(treasury.total_withdrawals) + betAmount * 2,
      })
      .eq("id", treasury.id)

    console.log("[v0] Manual payout completed for tie")
    revalidatePath("/admin")
    return {
      success: true,
      message: `Refunded ${betAmount} SOL to both players`,
      signatures: [sig1, sig2],
    }
  } else if (match.winner_id) {
    console.log("[v0] Processing winner payout:", payoutAmount, "SOL to", match.winner_id)

    const isPlayer1Winner = match.winner_id === match.player1_id
    let winnerWalletAddress = isPlayer1Winner ? match.player1_wallet_address : match.player2_wallet_address

    if (!winnerWalletAddress) {
      console.log("[v0] Winner wallet not in match, querying wallets table for user:", match.winner_id)
      const { data: winnerWallet, error: walletError } = await supabase
        .from("wallets")
        .select("public_key")
        .eq("user_id", match.winner_id)
        .maybeSingle()

      if (walletError) {
        console.error("[v0] Error fetching winner wallet:", walletError)
      }

      winnerWalletAddress = winnerWallet?.public_key
      console.log("[v0] Winner wallet from DB:", winnerWalletAddress || "NOT FOUND")
    }

    if (!winnerWalletAddress) {
      throw new Error(
        `Winner (${match.winner?.username || match.winner_id}) does not have a wallet. They need to create one first.`,
      )
    }

    console.log("[v0] Sending", payoutAmount, "SOL to winner:", winnerWalletAddress)

    const { signature, error: transferError } = await sendSolana(
      treasury.public_key,
      winnerWalletAddress,
      payoutAmount,
      treasury.user_id,
      treasury.encrypted_private_key,
    )

    if (transferError || !signature) {
      throw new Error(`Failed to send payout: ${transferError}`)
    }

    console.log("[v0] Payout signature:", signature)

    const { data: winnerWallet } = await supabase
      .from("wallets")
      .select("id, balance")
      .eq("user_id", match.winner_id)
      .maybeSingle()

    if (winnerWallet) {
      await supabase
        .from("wallets")
        .update({ balance: Number(winnerWallet.balance) + payoutAmount })
        .eq("user_id", match.winner_id)

      await supabase.from("transactions").insert({
        user_id: match.winner_id,
        wallet_id: winnerWallet.id,
        type: "payout",
        amount: payoutAmount,
        status: "completed",
        transaction_hash: signature,
        completed_at: new Date().toISOString(),
      })
    }

    await supabase
      .from("treasury")
      .update({
        balance: Number(treasury.balance) - payoutAmount,
        total_withdrawals: Number(treasury.total_withdrawals) + payoutAmount,
      })
      .eq("id", treasury.id)

    console.log("[v0] Manual payout completed successfully")
    revalidatePath("/admin")
    return {
      success: true,
      message: `Paid ${payoutAmount} SOL to ${match.winner?.username || "winner"}`,
      signature,
    }
  } else {
    throw new Error("Match has no winner and is not a tie")
  }
}

// Delete user account and transfer SOL to treasury
export async function deleteUserAccount(userId: string, reason: string) {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const supabase = await createClient()
  const adminSupabase = await createAdminClient()

  console.log("[v0] Starting user account deletion for:", userId)

  // Get user's wallet and balance
  const { data: wallet, error: walletError } = await adminSupabase
    .from("wallets")
    .select("id, balance, public_key, encrypted_private_key")
    .eq("user_id", userId)
    .maybeSingle()

  if (walletError) {
    console.error("[v0] Error fetching user wallet:", walletError)
  }

  // Transfer SOL to treasury if user has balance
  if (wallet && Number(wallet.balance) > 0) {
    console.log("[v0] User has balance:", wallet.balance, "SOL - transferring to treasury")

    const { data: treasury, error: treasuryError } = await adminSupabase
      .from("treasury")
      .select("id, balance, public_key, total_deposits")
      .single()

    if (treasuryError || !treasury) {
      console.error("[v0] Error fetching treasury:", treasuryError)
      throw new Error("Failed to fetch treasury for balance transfer")
    }

    const transferAmount = Number(wallet.balance)
    const newTreasuryBalance = Number(treasury.balance) + transferAmount

    // Update treasury balance
    const { error: treasuryUpdateError } = await adminSupabase
      .from("treasury")
      .update({
        balance: newTreasuryBalance,
        total_deposits: Number(treasury.total_deposits) + transferAmount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", treasury.id)

    if (treasuryUpdateError) {
      console.error("[v0] Error updating treasury balance:", treasuryUpdateError)
      throw new Error("Failed to transfer balance to treasury")
    }

    // Record treasury transaction
    const {
      data: { user: adminUser },
    } = await supabase.auth.getUser()

    const { error: txError } = await adminSupabase.from("treasury_transactions").insert({
      type: "deposit",
      amount: transferAmount,
      balance_after: newTreasuryBalance,
      description: `Confiscated from banned user (${reason})`,
      admin_id: adminUser?.id,
      status: "completed",
    })

    if (txError) {
      console.error("[v0] Error recording treasury transaction:", txError)
    }

    console.log("[v0] Transferred", transferAmount, "SOL to treasury")
  } else {
    console.log("[v0] User has no balance to transfer")
  }

  // Delete user data in order (respecting foreign key constraints)
  console.log("[v0] Deleting user data...")

  // Delete transactions
  const { error: txDeleteError } = await adminSupabase.from("transactions").delete().eq("user_id", userId)

  if (txDeleteError) {
    console.error("[v0] Error deleting transactions:", txDeleteError)
  }

  // Delete bets
  const { error: betsDeleteError } = await adminSupabase.from("bets").delete().eq("user_id", userId)

  if (betsDeleteError) {
    console.error("[v0] Error deleting bets:", betsDeleteError)
  }

  // Get all games for this user
  const { data: userGames, error: gamesError } = await adminSupabase.from("games").select("id").eq("user_id", userId)

  if (gamesError) {
    console.error("[v0] Error fetching user games:", gamesError)
  }

  const gameIds = userGames?.map((g) => g.id) || []

  // Delete matches where user is player1 or player2
  const { error: matchesDeleteError } = await adminSupabase
    .from("matches")
    .delete()
    .or(`player1_id.eq.${userId},player2_id.eq.${userId}`)

  if (matchesDeleteError) {
    console.error("[v0] Error deleting matches:", matchesDeleteError)
  }

  // Delete games
  const { error: gamesDeleteError } = await adminSupabase.from("games").delete().eq("user_id", userId)

  if (gamesDeleteError) {
    console.error("[v0] Error deleting games:", gamesDeleteError)
  }

  // Delete wallet
  if (wallet) {
    const { error: walletDeleteError } = await adminSupabase.from("wallets").delete().eq("user_id", userId)

    if (walletDeleteError) {
      console.error("[v0] Error deleting wallet:", walletDeleteError)
      throw new Error("Failed to delete user wallet")
    }
  }

  // Delete profile
  const { error: profileDeleteError } = await adminSupabase.from("profiles").delete().eq("id", userId)

  if (profileDeleteError) {
    console.error("[v0] Error deleting profile:", profileDeleteError)
    throw new Error("Failed to delete user profile")
  }

  // Delete from auth.users
  const { error: authDeleteError } = await adminSupabase.auth.admin.deleteUser(userId)

  if (authDeleteError) {
    console.error("[v0] Error deleting auth user:", authDeleteError)
    throw new Error("Failed to delete user from authentication system")
  }

  console.log("[v0] User account deleted successfully")

  revalidatePath("/admin")
  return { success: true }
}

// Check if a specific wallet exists
export async function checkWalletExists(publicKey: string) {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const adminSupabase = await createAdminClient()

  console.log("[v0] Checking if wallet exists:", publicKey)

  const { data: wallet, error } = await adminSupabase
    .from("wallets")
    .select("*")
    .eq("public_key", publicKey)
    .maybeSingle()

  if (error) {
    console.error("[v0] Error checking wallet:", error)
    throw new Error(`Failed to check wallet: ${error.message}`)
  }

  console.log("[v0] Wallet found:", wallet ? "YES" : "NO")
  if (wallet) {
    console.log("[v0] Wallet details:", {
      user_id: wallet.user_id,
      balance: wallet.balance,
      created_at: wallet.created_at,
    })
  }

  return { exists: !!wallet, wallet }
}

// Clear all matches
export async function clearAllMatches() {
  const admin = await isAdmin()
  if (!admin) {
    throw new Error("Unauthorized: Admin access required")
  }

  const adminSupabase = await createAdminClient()

  console.log("[v0] Starting to clear all matches...")

  // Get all matches
  const { data: matches, error: fetchError } = await adminSupabase.from("matches").select("*")

  if (fetchError) {
    throw new Error(`Failed to fetch matches: ${fetchError.message}`)
  }

  if (!matches || matches.length === 0) {
    return { success: true, deletedCount: 0 }
  }

  console.log("[v0] Found", matches.length, "matches to delete")

  for (const match of matches) {
    const shouldRefund = match.status !== "completed"
    const refundAmount = Number(match.bet_amount)

    if (shouldRefund) {
      console.log("[v0] Refunding match", match.id, "- status:", match.status)

      // Refund player 1
      if (match.player1_id) {
        const { data: player1Wallet } = await adminSupabase
          .from("wallets")
          .select("*")
          .eq("user_id", match.player1_id)
          .maybeSingle()

        if (player1Wallet) {
          const newBalance = Number(player1Wallet.balance) + refundAmount
          await adminSupabase.from("wallets").update({ balance: newBalance }).eq("user_id", match.player1_id)

          await adminSupabase.from("transactions").insert({
            user_id: match.player1_id,
            wallet_id: player1Wallet.id,
            type: "withdrawal",
            amount: refundAmount,
            status: "completed",
            completed_at: new Date().toISOString(),
          })
        }
      }

      // Refund player 2
      if (match.player2_id) {
        const { data: player2Wallet } = await adminSupabase
          .from("wallets")
          .select("*")
          .eq("user_id", match.player2_id)
          .maybeSingle()

        if (player2Wallet) {
          const newBalance = Number(player2Wallet.balance) + refundAmount
          await adminSupabase.from("wallets").update({ balance: newBalance }).eq("user_id", match.player2_id)

          await adminSupabase.from("transactions").insert({
            user_id: match.player2_id,
            wallet_id: player2Wallet.id,
            type: "withdrawal",
            amount: refundAmount,
            status: "completed",
            completed_at: new Date().toISOString(),
          })
        }
      }
    } else {
      console.log("[v0] Skipping refund for completed match", match.id)
    }

    // Delete games (always delete regardless of match status)
    if (match.player1_game_id) {
      await adminSupabase.from("games").delete().eq("id", match.player1_game_id)
    }
    if (match.player2_game_id) {
      await adminSupabase.from("games").delete().eq("id", match.player2_game_id)
    }
  }

  // Delete all matches
  const { error: deleteError } = await adminSupabase
    .from("matches")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000")

  if (deleteError) {
    throw new Error(`Failed to delete matches: ${deleteError.message}`)
  }

  console.log("[v0] Successfully cleared all matches")

  revalidatePath("/admin")
  return { success: true, deletedCount: matches.length }
}
