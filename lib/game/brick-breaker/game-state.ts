import type { Ball, Brick } from "./physics-engine"
import { GROUND_Y_POSITION, BALL_SIZE, GAME_AREA_CONTENT_WIDTH, NUM_COLS } from "./constants"

export interface GameState {
  // Game status
  status: "ready" | "aiming" | "playing" | "gameOver"
  round: number
  gameOver: boolean

  // Ball management
  balls: Ball[]
  totalBallCount: number
  aimOrigin: { x: number; y: number }
  gatherTarget: number | null

  // Brick management
  bricks: Brick[]

  // Aiming
  aimStart: { x: number; y: number } | null
  aimEnd: { x: number; y: number } | null

  // Fast forward
  fastForwardActive: boolean
  showFastForwardButton: boolean
  roundStartTime: number | null

  // Stats
  boardClearsThisRound: boolean
  totalBoardClears: number
  gameStartTime: number
  gameSeed: number
}

export function createInitialGameState(seed: number): GameState {
  const initialX = GAME_AREA_CONTENT_WIDTH / 2 - BALL_SIZE / 2
  const initialY = GROUND_Y_POSITION - BALL_SIZE

  return {
    status: "ready",
    round: 1,
    gameOver: false,
    balls: [],
    totalBallCount: 1,
    aimOrigin: { x: initialX, y: initialY },
    gatherTarget: null,
    bricks: [],
    aimStart: null,
    aimEnd: null,
    fastForwardActive: false,
    showFastForwardButton: false,
    roundStartTime: null,
    boardClearsThisRound: false,
    totalBoardClears: 0,
    gameStartTime: Date.now(),
    gameSeed: seed,
  }
}

/**
 * Calculate brick lives for a given round
 */
export function getLivesForRound(round: number): number {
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

/**
 * Seedable PRNG (Mulberry32)
 */
export function createPRNG(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) | 0
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Generate new bricks for a round
 */
export function generateBricks(
  round: number,
  spawnRow: number,
  minBricks: number,
  maxBricks: number,
  prng: () => number,
): Brick[] {
  const numBricks = Math.floor(prng() * (maxBricks - minBricks + 1)) + minBricks
  const lives = getLivesForRound(round)
  const availableCols = Array.from({ length: NUM_COLS }, (_, i) => i + 1)
  const bricks: Brick[] = []

  for (let i = 0; i < numBricks && availableCols.length > 0; i++) {
    const colIndex = Math.floor(prng() * availableCols.length)
    const col = availableCols.splice(colIndex, 1)[0]
    bricks.push({
      id: crypto.randomUUID(),
      row: spawnRow,
      col,
      lives,
    })
  }

  return bricks
}

/**
 * Move all bricks down one row
 * Returns true if game should end
 */
export function moveBricksDown(bricks: Brick[]): { bricks: Brick[]; gameOver: boolean } {
  const movedBricks = bricks.map((brick) => ({
    ...brick,
    row: brick.row - 1,
  }))

  // Check if any brick reached row 2 (game over condition)
  const gameOver = movedBricks.some((brick) => brick.row === 2)

  // Filter out bricks that fell below row 1
  const filteredBricks = movedBricks.filter((brick) => brick.row >= 1)

  return { bricks: filteredBricks, gameOver }
}
