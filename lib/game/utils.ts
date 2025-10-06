import { GAME_CONFIG, type Brick, type Ball, type Position } from "./types"

// Calculate brick HP based on round
export function calculateBrickHP(round: number): number {
  if (round <= 3) return round
  if (round === 4) return 5
  if (round === 5) return 7

  // After round 5: start at 7, add 3 per round until we reach +4 per round
  const roundsAfter5 = round - 5
  if (roundsAfter5 <= 5) {
    return 7 + roundsAfter5 * 3
  }

  // After round 10: add 4 per round
  return 7 + 5 * 3 + (roundsAfter5 - 5) * 4
}

// Convert grid position to pixel coordinates
export function gridToPixel(position: Position): { x: number; y: number } {
  return {
    x: (position.col - 1) * GAME_CONFIG.cellSize + GAME_CONFIG.cellSize / 2,
    y: GAME_CONFIG.height - position.row * GAME_CONFIG.cellSize - GAME_CONFIG.cellSize / 2,
  }
}

// Convert pixel coordinates to grid position
export function pixelToGrid(x: number, y: number): Position {
  return {
    col: Math.floor(x / GAME_CONFIG.cellSize) + 1,
    row: Math.floor((GAME_CONFIG.height - y) / GAME_CONFIG.cellSize),
  }
}

// Generate random brick positions for a round
export function generateBricks(round: number): Brick[] {
  const numBricks = Math.floor(Math.random() * 7) + 1 // 1-7 bricks
  const positions = new Set<number>()
  const bricks: Brick[] = []
  const hp = calculateBrickHP(round)

  while (positions.size < numBricks) {
    const col = Math.floor(Math.random() * 7) + 1 // 1-7
    positions.add(col)
  }

  Array.from(positions).forEach((col, index) => {
    bricks.push({
      id: `brick-${round}-${index}`,
      position: { row: GAME_CONFIG.spawnRow, col },
      hp,
      maxHp: hp,
    })
  })

  return bricks
}

// Move all bricks down one row
export function moveBricksDown(bricks: Brick[]): Brick[] {
  return bricks.map((brick) => ({
    ...brick,
    position: { ...brick.position, row: brick.position.row - 1 },
  }))
}

// Check if any brick has reached the fail row
export function checkGameOver(bricks: Brick[]): boolean {
  return bricks.some((brick) => brick.position.row <= GAME_CONFIG.failRow)
}

// Check collision between ball and brick
export function checkBrickCollision(ball: Ball, brick: Brick): boolean {
  const brickPixel = gridToPixel(brick.position)
  const halfCell = GAME_CONFIG.cellSize / 2

  return (
    ball.x + GAME_CONFIG.ballRadius > brickPixel.x - halfCell &&
    ball.x - GAME_CONFIG.ballRadius < brickPixel.x + halfCell &&
    ball.y + GAME_CONFIG.ballRadius > brickPixel.y - halfCell &&
    ball.y - GAME_CONFIG.ballRadius < brickPixel.y + halfCell
  )
}

// Calculate ball reflection after hitting brick
export function reflectBall(ball: Ball, brick: Brick): { vx: number; vy: number } {
  const brickPixel = gridToPixel(brick.position)
  const halfCell = GAME_CONFIG.cellSize / 2

  const dx = ball.x - brickPixel.x
  const dy = ball.y - brickPixel.y

  // Determine which side was hit
  const overlapX = halfCell + GAME_CONFIG.ballRadius - Math.abs(dx)
  const overlapY = halfCell + GAME_CONFIG.ballRadius - Math.abs(dy)

  if (overlapX < overlapY) {
    // Hit left or right side
    return { vx: -ball.vx, vy: ball.vy }
  } else {
    // Hit top or bottom
    return { vx: ball.vx, vy: -ball.vy }
  }
}

// Check if ball hit ground
export function checkGroundCollision(ball: Ball): boolean {
  const groundY = GAME_CONFIG.height - GAME_CONFIG.groundRow * GAME_CONFIG.cellSize
  return ball.y + GAME_CONFIG.ballRadius >= groundY
}

// Get initial ball position (center of ground)
export function getInitialBallPosition(): { x: number; y: number } {
  return {
    x: GAME_CONFIG.width / 2,
    y: GAME_CONFIG.height - GAME_CONFIG.groundRow * GAME_CONFIG.cellSize - GAME_CONFIG.ballRadius,
  }
}
