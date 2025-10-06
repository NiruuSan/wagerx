"use server"

import { createClient } from "@/lib/supabase/server"
import { generateExpectedBricks, isScorePossible, isBallCountValid, isGameTimingValid } from "@/lib/game/validation"

// Main validation function - checks all anti-cheat rules
export async function validateGameCompletion(
  gameId: string,
  gameSeed: number,
  round: number,
  score: number,
  totalBalls: number,
  boardClears: number,
  durationMs: number,
): Promise<{ valid: boolean; reason?: string; status: "valid" | "suspicious" | "invalid" }> {
  // Check 1: Score is theoretically possible
  if (!isScorePossible(gameSeed, round, score, totalBalls)) {
    return {
      valid: false,
      reason: `Impossible score: ${score} exceeds maximum possible for round ${round}`,
      status: "invalid",
    }
  }

  // Check 2: Ball count matches rounds and board clears
  if (!isBallCountValid(round, totalBalls, boardClears)) {
    return {
      valid: false,
      reason: `Invalid ball count: ${totalBalls} doesn't match round ${round} with ${boardClears} board clears`,
      status: "invalid",
    }
  }

  // Check 3: Game timing is reasonable
  if (!isGameTimingValid(round, durationMs)) {
    return {
      valid: false,
      reason: `Suspicious timing: ${durationMs}ms for ${round} rounds`,
      status: "suspicious",
    }
  }

  // Check 4: Validate against stored round data
  const supabase = await createClient()
  const { data: rounds, error } = await supabase
    .from("game_rounds")
    .select("*")
    .eq("game_id", gameId)
    .order("round_number", { ascending: true })

  if (error) {
    console.error("[v0] Error fetching round data:", error)
  }

  // If we have round data, validate it
  if (rounds && rounds.length > 0) {
    for (const roundData of rounds) {
      const expectedBricks = generateExpectedBricks(gameSeed, roundData.round_number)
      const expectedPositions = expectedBricks.map((b) => b.col).sort()
      const storedPositions = (roundData.expected_brick_positions as any[]).map((b: any) => b.col).sort()

      if (JSON.stringify(expectedPositions) !== JSON.stringify(storedPositions)) {
        return {
          valid: false,
          reason: `Round ${roundData.round_number} brick positions don't match seed`,
          status: "invalid",
        }
      }
    }
  }

  // Check 5: Behavioral analysis - detect impossible patterns
  const avgTimePerRound = durationMs / round
  if (avgTimePerRound < 3000) {
    // Less than 3 seconds per round is suspicious
    return {
      valid: false,
      reason: `Suspiciously fast gameplay: ${avgTimePerRound}ms per round`,
      status: "suspicious",
    }
  }

  // Check 6: Score progression validation
  const scorePerRound = score / round
  const maxScorePerRound = calculateMaxScoreForRound(gameSeed, round, totalBalls)
  if (scorePerRound > maxScorePerRound * 1.5) {
    // Score per round exceeds reasonable maximum
    return {
      valid: false,
      reason: `Impossible score progression: ${scorePerRound} per round`,
      status: "invalid",
    }
  }

  // All checks passed
  return { valid: true, status: "valid" }
}

// Calculate max score for a single round
function calculateMaxScoreForRound(gameSeed: number, round: number, totalBalls: number): number {
  const bricks = generateExpectedBricks(gameSeed, round)
  const totalBrickHP = bricks.reduce((sum, brick) => sum + brick.lives, 0)
  return totalBrickHP
}

// Store round data for validation
export async function storeRoundData(
  gameId: string,
  userId: string,
  roundNumber: number,
  gameSeed: number,
  bricksDestroyed: number,
  scoreGained: number,
  boardCleared: boolean,
  ballsUsed: number,
) {
  const supabase = await createClient()

  const expectedBricks = generateExpectedBricks(gameSeed, roundNumber)

  const { error } = await supabase.from("game_rounds").insert({
    game_id: gameId,
    user_id: userId,
    round_number: roundNumber,
    bricks_spawned: expectedBricks.length,
    bricks_destroyed: bricksDestroyed,
    score_gained: scoreGained,
    balls_used: ballsUsed,
    board_cleared: boardCleared,
    expected_brick_positions: expectedBricks,
    validation_status: "pending",
  })

  if (error) {
    console.error("[v0] Error storing round data:", error)
  }
}

// Store game event for replay validation
export async function storeGameEvent(
  gameId: string,
  userId: string,
  eventType: "round_start" | "round_end" | "brick_hit" | "ball_landed" | "board_clear",
  roundNumber: number,
  eventData: any,
  timestampMs: number,
) {
  const supabase = await createClient()

  const { error } = await supabase.from("game_events").insert({
    game_id: gameId,
    user_id: userId,
    event_type: eventType,
    round_number: roundNumber,
    event_data: eventData,
    timestamp_ms: timestampMs,
  })

  if (error) {
    console.error("[v0] Error storing game event:", error)
  }
}

// Recalculate score from game events (server-side verification)
export async function recalculateScoreFromEvents(gameId: string): Promise<number> {
  const supabase = await createClient()

  const { data: events, error } = await supabase
    .from("game_events")
    .select("*")
    .eq("game_id", gameId)
    .eq("event_type", "brick_hit")
    .order("timestamp_ms", { ascending: true })

  if (error || !events) {
    console.error("[v0] Error fetching game events:", error)
    return 0
  }

  // Each brick hit = 1 point
  return events.length
}

// Check for rate limit violations
export async function checkGameCreationRateLimit(userId: string): Promise<{ allowed: boolean; reason?: string }> {
  const supabase = await createClient()

  // Check how many games created in last 5 minutes
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString()

  const { data: recentGames, error } = await supabase
    .from("games")
    .select("id")
    .eq("user_id", userId)
    .gte("created_at", fiveMinutesAgo)

  if (error) {
    console.error("[v0] Error checking rate limit:", error)
    return { allowed: true } // Allow on error to not block legitimate users
  }

  if (recentGames && recentGames.length >= 10) {
    return {
      allowed: false,
      reason: "Too many games created recently. Please wait a few minutes.",
    }
  }

  return { allowed: true }
}
