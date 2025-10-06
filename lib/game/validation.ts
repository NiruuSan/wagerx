// Mulberry32 PRNG - same as client-side for deterministic validation
function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Calculate expected brick HP for a round (must match client-side logic)
function getLivesForRound(round: number): number {
  if (round <= 0) return 1
  if (round === 1) return 1
  if (round === 2) return 2
  if (round === 3) return 3
  if (round === 4) return 4
  if (round === 5) return 6
  if (round === 6) return 8
  if (round === 7) return 10
  if (round === 8) return 13
  if (round === 9) return 16
  if (round === 10) return 20
  return 20 + (round - 10) * 4
}

// Generate expected brick positions for a round using the game seed
export function generateExpectedBricks(gameSeed: number, round: number): Array<{ col: number; lives: number }> {
  const MIN_BRICKS = 1
  const MAX_BRICKS = 7
  const NUM_COLS = 7

  // Create PRNG with seed, then advance it to the correct round
  const prng = mulberry32(gameSeed)

  // Advance PRNG to match the state it would be at for this round
  // Each round uses 1 random call for brick count + N calls for column selection
  for (let r = 1; r < round; r++) {
    const numBricksInRound = Math.floor(prng() * (MAX_BRICKS - MIN_BRICKS + 1)) + MIN_BRICKS
    for (let i = 0; i < numBricksInRound; i++) {
      prng() // Consume random values for column selection
    }
  }

  // Generate bricks for the target round
  const randomValForNumBricks = prng()
  const numBricks = Math.floor(randomValForNumBricks * (MAX_BRICKS - MIN_BRICKS + 1)) + MIN_BRICKS

  const availableCols = Array.from({ length: NUM_COLS }, (_, i) => i + 1)
  const bricks: Array<{ col: number; lives: number }> = []
  const lives = getLivesForRound(round)

  for (let i = 0; i < numBricks; i++) {
    if (availableCols.length === 0) break
    const randomValForColIndex = prng()
    const randomColIndex = Math.floor(randomValForColIndex * availableCols.length)
    const selectedCol = availableCols.splice(randomColIndex, 1)[0]
    bricks.push({ col: selectedCol, lives })
  }

  return bricks
}

// Calculate theoretical maximum score for a round
export function calculateMaxScoreForRound(round: number, totalBalls: number): number {
  const bricks = generateExpectedBricks(Date.now(), round) // Seed doesn't matter for max calculation
  const totalBrickHP = bricks.reduce((sum, brick) => sum + brick.lives, 0)

  // Max score = total HP of all bricks (each hit = 1 point)
  // With perfect play, you can hit every brick until destroyed
  return totalBrickHP
}

// Calculate theoretical maximum score up to a given round
export function calculateMaxScoreUpToRound(gameSeed: number, maxRound: number, totalBalls: number): number {
  let maxScore = 0

  for (let round = 1; round <= maxRound; round++) {
    const bricks = generateExpectedBricks(gameSeed, round)
    const roundMaxScore = bricks.reduce((sum, brick) => sum + brick.lives, 0)
    maxScore += roundMaxScore
  }

  return maxScore
}

// Validate if a score is theoretically possible
export function isScorePossible(gameSeed: number, round: number, score: number, totalBalls: number): boolean {
  const maxPossibleScore = calculateMaxScoreUpToRound(gameSeed, round, totalBalls)

  // Score cannot exceed maximum possible
  if (score > maxPossibleScore) {
    return false
  }

  // Score cannot be negative
  if (score < 0) {
    return false
  }

  return true
}

// Validate ball count is correct based on rounds and board clears
export function isBallCountValid(round: number, totalBalls: number, boardClears: number): boolean {
  // Starting balls: 1
  // Each round: +1 ball (or +5 if board cleared)
  const roundsCompleted = round - 1
  const expectedMinBalls = 1 + roundsCompleted // Minimum if no board clears
  const expectedMaxBalls = 1 + roundsCompleted * 5 // Maximum if all board clears

  const expectedBalls = 1 + (roundsCompleted - boardClears) + boardClears * 5

  // Allow some tolerance for edge cases
  return totalBalls >= expectedMinBalls && totalBalls <= expectedMaxBalls
}

// Validate game timing (detect suspiciously fast games)
export function isGameTimingValid(round: number, durationMs: number): boolean {
  // Minimum time per round: ~5 seconds (very fast but possible)
  // Maximum time per round: ~5 minutes (reasonable upper bound)
  const MIN_MS_PER_ROUND = 5000
  const MAX_MS_PER_ROUND = 300000

  const minExpectedDuration = round * MIN_MS_PER_ROUND
  const maxExpectedDuration = round * MAX_MS_PER_ROUND

  return durationMs >= minExpectedDuration && durationMs <= maxExpectedDuration
}
