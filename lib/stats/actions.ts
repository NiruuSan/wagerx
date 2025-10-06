"use server"

import { createClient } from "@/lib/supabase/server"
import { calculateFeePercentage } from "@/lib/matches/constants"

export async function refreshPlayerStats() {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  // Get all completed matches where user participated
  const { data: matches, error: matchesError } = await supabase
    .from("matches")
    .select("*")
    .eq("status", "completed")
    .or(`player1_id.eq.${user.id},player2_id.eq.${user.id}`)

  if (matchesError) {
    console.log("[v0] Error fetching matches:", matchesError)
    return { error: matchesError.message }
  }

  // Calculate stats from matches
  let totalGames = 0
  let totalWins = 0
  let totalWagered = 0
  let netProfit = 0

  for (const match of matches || []) {
    totalGames++
    const betAmount = Number(match.bet_amount)
    const feePercentage = calculateFeePercentage(betAmount)
    const fee = betAmount * feePercentage
    totalWagered += betAmount

    if (match.winner_id === user.id) {
      // Win: profit = payout - bet - fee
      const payout = betAmount * 2
      netProfit += payout - betAmount - fee
      totalWins++
    } else if (match.winner_id === null) {
      // Tie: profit = -fee (bet is refunded)
      netProfit -= fee
    } else {
      // Loss: profit = -bet - fee
      netProfit -= betAmount + fee
    }
  }

  // Update profile with calculated stats
  const { error: updateError } = await supabase
    .from("profiles")
    .update({
      total_games: totalGames,
      total_wins: totalWins,
      total_wagered: totalWagered,
      net_profit: netProfit,
      stats_updated_at: new Date().toISOString(),
    })
    .eq("id", user.id)

  if (updateError) {
    console.log("[v0] Error updating profile:", updateError)
    return { error: updateError.message }
  }

  return { success: true }
}

export async function getUserStats() {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  const [profileResult, highestRoundResult, highestScoreResult] = await Promise.all([
    supabase.from("profiles").select("total_games, total_wins, total_wagered, net_profit").eq("id", user.id).single(),
    supabase
      .from("games")
      .select("round_reached")
      .eq("user_id", user.id)
      .order("round_reached", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("games")
      .select("score")
      .eq("user_id", user.id)
      .order("score", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const profile = profileResult.data
  const highestRoundGame = highestRoundResult.data
  const highestScoreGame = highestScoreResult.data

  // Calculate win rate
  const totalGames = profile?.total_games || 0
  const totalWins = profile?.total_wins || 0
  const winRate = totalGames > 0 ? (totalWins / totalGames) * 100 : 0

  return {
    data: {
      totalGames,
      totalWins,
      totalWagered: Number(profile?.total_wagered || 0),
      netProfit: Number(profile?.net_profit || 0),
      winRate: Math.round(winRate * 10) / 10,
      highestRound: highestRoundGame?.round_reached || 0,
      highestScore: highestScoreGame?.score || 0,
    },
  }
}

export async function getRecentGames(limit = 5) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  const { data: games, error } = await supabase
    .from("games")
    .select(`
      *,
      bets (
        id,
        amount,
        payout,
        multiplier,
        status
      ),
      player1_matches:matches!matches_player1_game_id_fkey(
        id,
        bet_amount,
        status,
        winner_id,
        player1_id,
        player2_id,
        player1_score,
        player2_score,
        created_at,
        player1_wallet_address,
        player2_wallet_address,
        player1:profiles!matches_player1_id_fkey (
          id,
          username,
          display_id,
          total_games,
          total_wins
        ),
        player2:profiles!matches_player2_id_fkey (
          id,
          username,
          display_id,
          total_games,
          total_wins
        )
      ),
      player2_matches:matches!matches_player2_game_id_fkey(
        id,
        bet_amount,
        status,
        winner_id,
        player1_id,
        player2_id,
        player1_score,
        player2_score,
        created_at,
        player1_wallet_address,
        player2_wallet_address,
        player1:profiles!matches_player1_id_fkey (
          id,
          username,
          display_id,
          total_games,
          total_wins
        ),
        player2:profiles!matches_player2_id_fkey (
          id,
          username,
          display_id,
          total_games,
          total_wins
        )
      )
    `)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) {
    console.log("[v0] Error fetching recent games:", error)
    return { error: error.message }
  }

  return { data: games }
}

export async function getLeaderboard(limit = 10) {
  const supabase = await createClient()

  // Get top players by net profit
  const { data: topProfit, error: profitError } = await supabase
    .from("profiles")
    .select("id, username, net_profit, total_games, total_wins")
    .order("net_profit", { ascending: false })
    .limit(limit)

  // Get top players by win rate (minimum 10 games)
  const { data: topWinRate, error: winRateError } = await supabase
    .from("profiles")
    .select("id, username, total_games, total_wins, net_profit")
    .gte("total_games", 10)
    .order("total_wins", { ascending: false })
    .limit(limit)

  if (profitError || winRateError) {
    return { error: "Failed to fetch leaderboard" }
  }

  return {
    data: {
      topProfit: topProfit || [],
      topWinRate: topWinRate || [],
    },
  }
}

export async function resetUserStats() {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  console.log("[v0] Starting stats reset for user:", user.id)

  // Delete all games for the user (this will also delete associated bets due to cascade)
  const { error: gamesError } = await supabase.from("games").delete().eq("user_id", user.id)

  if (gamesError) {
    console.log("[v0] Error deleting games:", gamesError)
    return { error: "Failed to reset game history: " + gamesError.message }
  }

  console.log("[v0] Games deleted successfully")

  // Reset only game-related stats, not wallet balance
  const { error } = await supabase
    .from("profiles")
    .update({
      total_games: 0,
      total_wins: 0,
      total_wagered: 0,
      net_profit: 0,
    })
    .eq("id", user.id)

  if (error) {
    console.log("[v0] Error updating profile:", error)
    return { error: "Failed to reset stats: " + error.message }
  }

  console.log("[v0] Stats reset completed successfully")

  return { success: true }
}

export async function getUserStatsById(userId: string) {
  const supabase = await createClient()

  console.log("[v0] getUserStatsById called for userId:", userId)

  // Get profile with stats
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, username, display_id, total_games, total_wins, total_wagered, net_profit, created_at")
    .eq("id", userId)
    .maybeSingle()

  if (profileError) {
    console.log("[v0] Profile error:", profileError)
    return { error: profileError.message }
  }

  console.log("[v0] Profile result:", profile)

  if (!profile) {
    console.log("[v0] No profile found, calculating from matches...")

    // Get all completed matches where user participated
    const { data: matches, error: matchesError } = await supabase
      .from("matches")
      .select("*")
      .eq("status", "completed")
      .or(`player1_id.eq.${userId},player2_id.eq.${userId}`)

    if (matchesError) {
      return { error: matchesError.message }
    }

    let walletAddress: string | null = null
    for (const match of matches || []) {
      if (match.player1_id === userId && match.player1_wallet_address) {
        walletAddress = match.player1_wallet_address
        break
      } else if (match.player2_id === userId && match.player2_wallet_address) {
        walletAddress = match.player2_wallet_address
        break
      }
    }

    console.log("[v0] Wallet address from matches:", walletAddress)

    // Calculate stats from matches
    let totalGames = 0
    let totalWins = 0
    let totalWagered = 0
    let netProfit = 0

    for (const match of matches || []) {
      totalGames++
      const betAmount = Number(match.bet_amount)
      const feePercentage = calculateFeePercentage(betAmount)
      const fee = betAmount * feePercentage
      totalWagered += betAmount

      if (match.winner_id === userId) {
        // Win: profit = payout - bet - fee
        const payout = betAmount * 2
        netProfit += payout - betAmount - fee
        totalWins++
      } else if (match.winner_id === null) {
        // Tie: profit = -fee (bet is refunded)
        netProfit -= fee
      } else {
        // Loss: profit = -bet - fee
        netProfit -= betAmount + fee
      }
    }

    const displayId = walletAddress ? walletAddress.slice(-8) : userId.slice(-8)
    console.log("[v0] Generated displayId:", displayId, "from wallet:", walletAddress)

    // Return calculated stats with a default profile
    const winRate = totalGames > 0 ? (totalWins / totalGames) * 100 : 0

    return {
      data: {
        profile: {
          id: userId,
          username: null,
          display_id: displayId,
          created_at: null,
        },
        stats: {
          totalGames,
          totalWins,
          totalWagered,
          netProfit,
          winRate: Math.round(winRate * 10) / 10,
          highestRound: 0,
          highestScore: 0,
        },
      },
    }
  }

  // Get highest round
  const { data: highestRoundGame } = await supabase
    .from("games")
    .select("round_reached")
    .eq("user_id", userId)
    .order("round_reached", { ascending: false })
    .limit(1)
    .maybeSingle()

  // Get highest score
  const { data: highestScoreGame } = await supabase
    .from("games")
    .select("score")
    .eq("user_id", userId)
    .order("score", { ascending: false })
    .limit(1)
    .maybeSingle()

  // Calculate win rate
  const totalGames = profile.total_games || 0
  const totalWins = profile.total_wins || 0
  const winRate = totalGames > 0 ? (totalWins / totalGames) * 100 : 0

  return {
    data: {
      profile: {
        id: profile.id,
        username: profile.username,
        display_id: profile.display_id,
        created_at: profile.created_at,
      },
      stats: {
        totalGames,
        totalWins,
        totalWagered: Number(profile.total_wagered || 0),
        netProfit: Number(profile.net_profit || 0),
        winRate: Math.round(winRate * 10) / 10,
        highestRound: highestRoundGame?.round_reached || 0,
        highestScore: highestScoreGame?.score || 0,
      },
    },
  }
}
