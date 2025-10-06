import { GAME_AREA_CONTENT_WIDTH, SQUARE_SIZE, BALL_SIZE, GROUND_Y_POSITION } from "./constants"

export interface Vector2D {
  x: number
  y: number
}

export interface Ball {
  id: string
  position: Vector2D
  velocity: Vector2D
  status: "launching" | "active" | "gathering" | "stopped"
  launchDelay: number
}

export interface Brick {
  id: string
  row: number
  col: number
  lives: number
}

export interface CollisionResult {
  hit: boolean
  normal?: Vector2D
  point?: Vector2D
  brickId?: string
}

const BALL_RADIUS = BALL_SIZE / 2
const EPSILON = 0.001

/**
 * Normalize a vector to unit length
 */
function normalize(v: Vector2D): Vector2D {
  const mag = Math.sqrt(v.x * v.x + v.y * v.y)
  if (mag < EPSILON) return { x: 0, y: 0 }
  return { x: v.x / mag, y: v.y / mag }
}

/**
 * Dot product of two vectors
 */
function dot(a: Vector2D, b: Vector2D): number {
  return a.x * b.x + a.y * b.y
}

/**
 * Reflect a vector across a normal
 */
function reflect(v: Vector2D, normal: Vector2D): Vector2D {
  const d = 2 * dot(v, normal)
  return {
    x: v.x - d * normal.x,
    y: v.y - d * normal.y,
  }
}

/**
 * Get brick bounds in world space
 */
function getBrickBounds(brick: Brick): { left: number; right: number; top: number; bottom: number } {
  const left = (brick.col - 1) * SQUARE_SIZE
  const top = (9 - brick.row) * SQUARE_SIZE
  return {
    left,
    right: left + SQUARE_SIZE,
    top,
    bottom: top + SQUARE_SIZE,
  }
}

/**
 * Swept circle-rectangle collision detection
 * Returns the time of impact (0-1) and collision normal
 */
function sweptCircleRect(
  circleStart: Vector2D,
  circleEnd: Vector2D,
  radius: number,
  rect: { left: number; right: number; top: number; bottom: number },
): { t: number; normal: Vector2D | null } {
  // Expand rectangle by circle radius to treat circle as a point
  const expandedRect = {
    left: rect.left - radius,
    right: rect.right + radius,
    top: rect.top - radius,
    bottom: rect.bottom + radius,
  }

  // Ray from start to end
  const ray = {
    x: circleEnd.x - circleStart.x,
    y: circleEnd.y - circleStart.y,
  }

  // Check if ray intersects expanded rectangle
  let tMin = 0
  let tMax = 1
  let normal: Vector2D | null = null

  // X axis
  if (Math.abs(ray.x) > EPSILON) {
    const tx1 = (expandedRect.left - circleStart.x) / ray.x
    const tx2 = (expandedRect.right - circleStart.x) / ray.x

    const txMin = Math.min(tx1, tx2)
    const txMax = Math.max(tx1, tx2)

    if (txMin > tMin) {
      tMin = txMin
      normal = ray.x > 0 ? { x: -1, y: 0 } : { x: 1, y: 0 }
    }
    tMax = Math.min(tMax, txMax)
  } else {
    // Ray parallel to X axis
    if (circleStart.x < expandedRect.left || circleStart.x > expandedRect.right) {
      return { t: Number.POSITIVE_INFINITY, normal: null }
    }
  }

  // Y axis
  if (Math.abs(ray.y) > EPSILON) {
    const ty1 = (expandedRect.top - circleStart.y) / ray.y
    const ty2 = (expandedRect.bottom - circleStart.y) / ray.y

    const tyMin = Math.min(ty1, ty2)
    const tyMax = Math.max(ty1, ty2)

    if (tyMin > tMin) {
      tMin = tyMin
      normal = ray.y > 0 ? { x: 0, y: -1 } : { x: 0, y: 1 }
    }
    tMax = Math.min(tMax, tyMax)
  } else {
    // Ray parallel to Y axis
    if (circleStart.y < expandedRect.top || circleStart.y > expandedRect.bottom) {
      return { t: Number.POSITIVE_INFINITY, normal: null }
    }
  }

  // Check if there's a valid intersection
  if (tMin > tMax || tMax < 0 || tMin > 1) {
    return { t: Number.POSITIVE_INFINITY, normal: null }
  }

  return { t: tMin, normal }
}

/**
 * Check collision between a moving ball and all bricks
 * Uses Continuous Collision Detection to prevent tunneling
 */
export function checkBrickCollisions(
  ballStart: Vector2D,
  ballEnd: Vector2D,
  bricks: Brick[],
): { collision: CollisionResult; newPosition: Vector2D; newVelocity: Vector2D } {
  let earliestT = Number.POSITIVE_INFINITY
  let earliestNormal: Vector2D | null = null
  let hitBrickId: string | null = null

  // Check collision with each brick
  for (const brick of bricks) {
    const bounds = getBrickBounds(brick)
    const { t, normal } = sweptCircleRect(ballStart, ballEnd, BALL_RADIUS, bounds)

    if (t < earliestT) {
      earliestT = t
      earliestNormal = normal
      hitBrickId = brick.id
    }
  }

  // If no collision, return end position
  if (earliestT === Number.POSITIVE_INFINITY || !earliestNormal || !hitBrickId) {
    return {
      collision: { hit: false },
      newPosition: ballEnd,
      newVelocity: {
        x: ballEnd.x - ballStart.x,
        y: ballEnd.y - ballStart.y,
      },
    }
  }

  // Calculate collision point
  const collisionPoint = {
    x: ballStart.x + (ballEnd.x - ballStart.x) * earliestT,
    y: ballStart.y + (ballEnd.y - ballStart.y) * earliestT,
  }

  // Calculate velocity
  const velocity = {
    x: ballEnd.x - ballStart.x,
    y: ballEnd.y - ballStart.y,
  }

  // Reflect velocity
  const reflectedVelocity = reflect(velocity, earliestNormal)

  // Calculate remaining distance after collision
  const remainingT = 1 - earliestT
  const newPosition = {
    x: collisionPoint.x + reflectedVelocity.x * remainingT,
    y: collisionPoint.y + reflectedVelocity.y * remainingT,
  }

  return {
    collision: {
      hit: true,
      normal: earliestNormal,
      point: collisionPoint,
      brickId: hitBrickId,
    },
    newPosition,
    newVelocity: reflectedVelocity,
  }
}

/**
 * Check and handle wall collisions
 */
export function checkWallCollisions(
  position: Vector2D,
  velocity: Vector2D,
): { position: Vector2D; velocity: Vector2D } {
  const newPos = { ...position }
  const newVel = { ...velocity }

  // Left wall
  if (newPos.x < BALL_RADIUS) {
    newPos.x = BALL_RADIUS
    newVel.x = Math.abs(newVel.x)
  }

  // Right wall
  if (newPos.x > GAME_AREA_CONTENT_WIDTH - BALL_RADIUS) {
    newPos.x = GAME_AREA_CONTENT_WIDTH - BALL_RADIUS
    newVel.x = -Math.abs(newVel.x)
  }

  // Top wall
  if (newPos.y < BALL_RADIUS) {
    newPos.y = BALL_RADIUS
    newVel.y = Math.abs(newVel.y)
  }

  return { position: newPos, velocity: newVel }
}

/**
 * Check if ball hit the ground
 */
export function checkGroundCollision(position: Vector2D, velocity: Vector2D): boolean {
  return position.y + BALL_RADIUS >= GROUND_Y_POSITION && velocity.y > 0
}

/**
 * Update ball physics for one timestep
 */
export function updateBallPhysics(
  ball: Ball,
  deltaTime: number,
  bricks: Brick[],
  gatherTarget: number | null,
  gatherSpeed: number,
): { ball: Ball; hitBrickId: string | null } {
  const newBall = { ...ball }
  let hitBrickId: string | null = null

  if (newBall.status === "launching") {
    newBall.launchDelay -= deltaTime
    if (newBall.launchDelay <= 0) {
      newBall.status = "active"
      newBall.launchDelay = 0
    }
    return { ball: newBall, hitBrickId: null }
  }

  if (newBall.status === "active") {
    // Calculate new position based on velocity
    const startPos = { ...newBall.position }
    const endPos = {
      x: startPos.x + newBall.velocity.x * deltaTime,
      y: startPos.y + newBall.velocity.y * deltaTime,
    }

    // Check brick collisions with CCD
    const brickResult = checkBrickCollisions(startPos, endPos, bricks)
    newBall.position = brickResult.newPosition
    newBall.velocity = brickResult.newVelocity

    if (brickResult.collision.hit && brickResult.collision.brickId) {
      hitBrickId = brickResult.collision.brickId
    }

    // Check wall collisions
    const wallResult = checkWallCollisions(newBall.position, newBall.velocity)
    newBall.position = wallResult.position
    newBall.velocity = wallResult.velocity

    // Check ground collision
    if (checkGroundCollision(newBall.position, newBall.velocity)) {
      newBall.position.y = GROUND_Y_POSITION - BALL_RADIUS
      newBall.velocity = { x: 0, y: 0 }
      newBall.status = "gathering"
    }
  } else if (newBall.status === "gathering" && gatherTarget !== null) {
    const diff = gatherTarget - newBall.position.x
    const moveDistance = gatherSpeed * deltaTime

    if (Math.abs(diff) <= moveDistance) {
      newBall.position.x = gatherTarget
      newBall.status = "stopped"
    } else {
      newBall.position.x += Math.sign(diff) * moveDistance
    }
  }

  return { ball: newBall, hitBrickId }
}
