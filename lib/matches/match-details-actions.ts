"use server"

import { createClient } from "@/lib/supabase/server"

export async function getMatchDetails(matchId: string) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  // Get match with player profiles
  const { data: match, error: matchError } = await supabase
    .from("matches")
    .select(
      `
      *,
      player1:profiles!matches_player1_id_fkey(
        id,
        username,
        display_id,
        total_games,
        total_wins
      ),
      player2:profiles!matches_player2_id_fkey(
        id,
        username,
        display_id,
        total_games,
        total_wins
      )
    `,
    )
    .eq("id", matchId)
    .single()

  if (matchError || !match) {
    return { error: "Match not found" }
  }

  // Verify user is part of this match
  if (match.player1_id !== user.id && match.player2_id !== user.id) {
    return { error: "You are not part of this match" }
  }

  let player1Profile = match.player1
  let player2Profile = match.player2

  // If player profiles are null, fetch them separately
  if (!player1Profile) {
    const { data } = await supabase.from("profiles").select("*").eq("id", match.player1_id).maybeSingle()
    player1Profile = data
  }

  if (!player2Profile) {
    const { data } = await supabase.from("profiles").select("*").eq("id", match.player2_id).maybeSingle()
    player2Profile = data
  }

  if (!player1Profile) {
    player1Profile = {
      id: match.player1_id,
      username: `Player ${match.player1_id.slice(0, 8)}`,
      display_id: match.player1_id.slice(0, 8),
      total_games: 0,
      total_wins: 0,
    }
  }

  if (!player2Profile) {
    player2Profile = {
      id: match.player2_id,
      username: `Player ${match.player2_id.slice(0, 8)}`,
      display_id: match.player2_id.slice(0, 8),
      total_games: 0,
      total_wins: 0,
    }
  }

  // Calculate win rates with null safety
  const player1WinRate =
    player1Profile.total_games > 0 ? (player1Profile.total_wins / player1Profile.total_games) * 100 : 0
  const player2WinRate =
    player2Profile.total_games > 0 ? (player2Profile.total_wins / player2Profile.total_games) * 100 : 0

  return {
    data: {
      match,
      player1Stats: {
        userId: player1Profile.id,
        username: player1Profile.username,
        displayId: player1Profile.display_id,
        score: match.player1_score || 0,
        winRate: Math.round(player1WinRate * 10) / 10,
        totalGames: player1Profile.total_games || 0,
        totalWins: player1Profile.total_wins || 0,
      },
      player2Stats: {
        userId: player2Profile.id,
        username: player2Profile.username,
        displayId: player2Profile.display_id,
        score: match.player2_score || 0,
        winRate: Math.round(player2WinRate * 10) / 10,
        totalGames: player2Profile.total_games || 0,
        totalWins: player2Profile.total_wins || 0,
      },
      isPlayer1: match.player1_id === user.id,
    },
  }
}
