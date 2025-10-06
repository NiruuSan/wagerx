"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { validateGameCompletion, checkGameCreationRateLimit } from "@/lib/game/validation-actions"

export async function createBet(amount: number) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  const rateLimitCheck = await checkGameCreationRateLimit(user.id)
  if (!rateLimitCheck.allowed) {
    return { error: rateLimitCheck.reason || "Rate limit exceeded" }
  }

  // Check wallet balance
  const { data: wallet, error: walletError } = await supabase
    .from("wallets")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle()

  if (walletError || !wallet) {
    return { error: "Wallet not found" }
  }

  if (Number(wallet.balance) < amount) {
    return { error: "Insufficient balance" }
  }

  const gameSeed = Date.now() + Math.floor(Math.random() * 1000000)

  // Create game session with seed
  const { data: game, error: gameError } = await supabase
    .from("games")
    .insert({
      user_id: user.id,
      round_reached: 1,
      score: 0,
      balls_used: 1,
      status: "active",
      game_seed: gameSeed, // Store seed for validation
      total_balls_earned: 1,
      board_clears: 0,
      validation_status: "pending",
    })
    .select()
    .single()

  if (gameError) {
    return { error: gameError.message }
  }

  // Create bet
  const { data: bet, error: betError } = await supabase
    .from("bets")
    .insert({
      user_id: user.id,
      game_id: game.id,
      amount,
      multiplier: 1.0,
      status: "pending",
    })
    .select()
    .single()

  if (betError) {
    return { error: betError.message }
  }

  // Deduct bet amount from wallet
  const newBalance = Number(wallet.balance) - amount
  const { error: updateError } = await supabase
    .from("wallets")
    .update({ balance: newBalance, updated_at: new Date().toISOString() })
    .eq("user_id", user.id)

  if (updateError) {
    return { error: updateError.message }
  }

  // Create transaction record
  await supabase.from("transactions").insert({
    user_id: user.id,
    wallet_id: wallet.id,
    type: "bet",
    amount,
    status: "completed",
    completed_at: new Date().toISOString(),
  })

  revalidatePath("/matches")
  return { data: { game, bet } }
}

export async function completeGame(
  gameId: string,
  roundReached: number,
  score: number,
  ballsUsed: number,
  status: "completed" | "failed",
  totalBallsEarned?: number,
  boardClears?: number,
  gameDurationMs?: number,
) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  const { data: gameData, error: gameDataError } = await supabase
    .from("games")
    .select("game_seed, started_at")
    .eq("id", gameId)
    .eq("user_id", user.id)
    .single()

  if (gameDataError || !gameData || !gameData.game_seed) {
    return { error: "Game not found or missing seed" }
  }

  const actualDurationMs = gameDurationMs || Date.now() - new Date(gameData.started_at).getTime()

  const validation = await validateGameCompletion(
    gameId,
    gameData.game_seed,
    roundReached,
    score,
    totalBallsEarned || ballsUsed,
    boardClears || 0,
    actualDurationMs,
  )

  if (!validation.valid && validation.status === "invalid") {
    // Update game as invalid
    await supabase
      .from("games")
      .update({
        status: "failed",
        validation_status: "invalid",
        validation_notes: validation.reason,
        ended_at: new Date().toISOString(),
      })
      .eq("id", gameId)

    return { error: `Game validation failed: ${validation.reason}` }
  }

  // Update game with validation status
  const { error: gameError } = await supabase
    .from("games")
    .update({
      round_reached: roundReached,
      score,
      balls_used: ballsUsed,
      total_balls_earned: totalBallsEarned || ballsUsed,
      board_clears: boardClears || 0,
      game_duration_ms: actualDurationMs,
      status,
      validation_status: validation.status, // Store validation result
      validation_notes: validation.reason || null,
      ended_at: new Date().toISOString(),
    })
    .eq("id", gameId)
    .eq("user_id", user.id)

  if (gameError) {
    return { error: gameError.message }
  }

  const { data: bet, error: betError } = await supabase
    .from("bets")
    .select("*")
    .eq("game_id", gameId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (betError) {
    return { error: betError.message }
  }

  if (!bet) {
    revalidatePath("/matches")
    revalidatePath("/dashboard")
    return { data: { payout: 0, multiplier: 0 } }
  }

  const multiplier = calculateMultiplier(roundReached, score)
  const suspiciousPenalty = validation.status === "suspicious" ? 0.5 : 1.0
  const payout = status === "completed" ? Number(bet.amount) * multiplier * suspiciousPenalty : 0

  // Update bet
  const { error: updateBetError } = await supabase
    .from("bets")
    .update({
      multiplier: multiplier * suspiciousPenalty,
      payout,
      status: payout > 0 ? "won" : "lost",
      settled_at: new Date().toISOString(),
    })
    .eq("id", bet.id)

  if (updateBetError) {
    return { error: updateBetError.message }
  }

  // Add payout to wallet if won
  if (payout > 0) {
    const { data: wallet, error: walletError } = await supabase
      .from("wallets")
      .select("balance, id")
      .eq("user_id", user.id)
      .single()

    if (walletError) {
      return { error: walletError.message }
    }

    const newBalance = Number(wallet.balance) + payout
    const { error: updateWalletError } = await supabase
      .from("wallets")
      .update({ balance: newBalance, updated_at: new Date().toISOString() })
      .eq("user_id", user.id)

    if (updateWalletError) {
      return { error: updateWalletError.message }
    }

    // Create payout transaction
    await supabase.from("transactions").insert({
      user_id: user.id,
      wallet_id: wallet.id,
      type: "payout",
      amount: payout,
      status: "completed",
      completed_at: new Date().toISOString(),
    })
  }

  revalidatePath("/matches")
  revalidatePath("/dashboard")

  return {
    data: {
      payout,
      multiplier: multiplier * suspiciousPenalty,
      validationStatus: validation.status,
      validationMessage:
        validation.status === "suspicious" ? "Game flagged as suspicious - payout reduced by 50%" : undefined,
    },
  }
}

export async function getActiveGame() {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  const { data: game, error } = await supabase
    .from("games")
    .select("*, bets(*)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    return { error: null } // No active game
  }

  return { data: game }
}

function calculateMultiplier(round: number, score: number): number {
  // Base multiplier on round reached
  let multiplier = 1.0

  if (round >= 5) multiplier = 1.5
  if (round >= 10) multiplier = 2.0
  if (round >= 15) multiplier = 3.0
  if (round >= 20) multiplier = 5.0
  if (round >= 25) multiplier = 10.0

  // Bonus for high scores
  if (score >= 100) multiplier += 0.5
  if (score >= 250) multiplier += 1.0
  if (score >= 500) multiplier += 2.0

  return Math.round(multiplier * 100) / 100
}
