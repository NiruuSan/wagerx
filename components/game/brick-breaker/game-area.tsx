"use client"

import type React from "react"
import { useState, useEffect, useRef, useCallback } from "react"
import { useTheme } from "next-themes"
import {
  GAME_AREA_CONTENT_WIDTH,
  GAME_AREA_CONTENT_HEIGHT,
  SQUARE_SIZE,
  NUM_ROWS,
  NUM_COLS,
  GAME_AREA_BACKGROUND_COLOR,
  GAME_AREA_BORDER_WIDTH,
  GAME_AREA_OUTLINE_COLOR,
  GROUND_LINE_COLOR,
  BALL_SIZE,
  BALL_SPEED as DEFAULT_BALL_SPEED,
  BALL_LAUNCH_DELAY_FRAMES as DEFAULT_BALL_LAUNCH_DELAY_FRAMES,
  BALL_GATHER_SPEED as DEFAULT_BALL_GATHER_SPEED,
  BALL_STATE_READY,
  BALL_STATE_AIMING,
  BALL_STATE_IN_FLIGHT,
  GAME_STATE_GAME_OVER,
  GROUND_Y_POSITION,
  AIMING_LINE_MAX_Y_FROM_TOP,
  MIN_AIM_TARGET_Y_CONSTRAINT,
  BRICK_SPAWN_ROW as DEFAULT_BRICK_SPAWN_ROW,
  MIN_BRICKS_PER_ROUND as DEFAULT_MIN_BRICKS_PER_ROUND,
  MAX_BRICKS_PER_ROUND as DEFAULT_MAX_BRICKS_PER_ROUND,
  BALL_INSTANCE_STATUS_LAUNCHING,
  BALL_INSTANCE_STATUS_IN_FLIGHT,
  BALL_INSTANCE_STATUS_GATHERING,
  BALL_INSTANCE_STATUS_STOPPED,
  FAST_FORWARD_THRESHOLD_SECONDS as DEFAULT_FAST_FORWARD_THRESHOLD_SECONDS,
  FAST_FORWARD_MULTIPLIER as DEFAULT_FAST_FORWARD_MULTIPLIER,
} from "@/lib/game/brick-breaker/constants"
import Ball from "./ball"
import AimingLine from "./aiming-line"
import Brick from "./brick"
import { saveGameSeed } from "@/lib/game/utils/seedManager"

interface Position {
  x: number
  y: number
}

interface BrickState {
  id: string
  row: number
  col: number
  lives: number
}

type BallInstanceStatus =
  | typeof BALL_INSTANCE_STATUS_LAUNCHING
  | typeof BALL_INSTANCE_STATUS_IN_FLIGHT
  | typeof BALL_INSTANCE_STATUS_GATHERING
  | typeof BALL_INSTANCE_STATUS_STOPPED

interface BallInstance {
  id: string
  x: number
  y: number
  dx: number
  dy: number
  status: BallInstanceStatus
  launchOrder: number
  launchDelayFramesLeft: number
}

interface GameAreaProps {
  onBricksHit: (count: number) => void
  onGameRestart: () => void
  onGameOver?: () => void
  gameId?: string
  userId?: string
  gameSeed?: number
  configOverride?: {
    ballSpeed?: number
    ballLaunchDelayFrames?: number
    ballGatherSpeed?: number
    minBricksPerRound?: number
    maxBricksPerRound?: number
    brickSpawnRow?: number
    fastForwardThresholdSeconds?: number
    fastForwardMultiplier?: number
    physicsTimestep?: number
    maxFrameTime?: number
  }
}

// Seedable PRNG (Mulberry32)
const mulberry32 = (a: number) => {
  return () => {
    let t = (a += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const getLivesForRound = (round: number): number => {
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

const GameArea: React.FC<GameAreaProps> = ({ onBricksHit, onGameRestart, onGameOver, gameSeed, configOverride }) => {
  const { theme, systemTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const currentTheme = mounted ? (theme === "system" ? systemTheme : theme) : "light"
  const isDark = currentTheme === "dark"

  const gameAreaBgColor = isDark ? "#1a1a1a" : GAME_AREA_BACKGROUND_COLOR
  const gameAreaBorderColor = isDark ? "#404040" : GAME_AREA_OUTLINE_COLOR
  const groundLineColorThemed = isDark ? "#505050" : GROUND_LINE_COLOR
  const gameOverBgColor = isDark ? "rgba(26, 26, 26, 0.95)" : "rgba(255, 255, 255, 0.9)"
  const gameOverTextColor = isDark ? "#ffffff" : "#000000"

  const BALL_SPEED = configOverride?.ballSpeed ? configOverride.ballSpeed / 60 : DEFAULT_BALL_SPEED
  const BALL_LAUNCH_DELAY_FRAMES = configOverride?.ballLaunchDelayFrames ?? DEFAULT_BALL_LAUNCH_DELAY_FRAMES
  const BALL_GATHER_SPEED = configOverride?.ballGatherSpeed
    ? configOverride.ballGatherSpeed / 60
    : DEFAULT_BALL_GATHER_SPEED
  const MIN_BRICKS_PER_ROUND = configOverride?.minBricksPerRound ?? DEFAULT_MIN_BRICKS_PER_ROUND
  const MAX_BRICKS_PER_ROUND = configOverride?.maxBricksPerRound ?? DEFAULT_MAX_BRICKS_PER_ROUND
  const BRICK_SPAWN_ROW = configOverride?.brickSpawnRow ?? DEFAULT_BRICK_SPAWN_ROW
  const FAST_FORWARD_THRESHOLD_SECONDS =
    configOverride?.fastForwardThresholdSeconds ?? DEFAULT_FAST_FORWARD_THRESHOLD_SECONDS
  const FAST_FORWARD_MULTIPLIER = configOverride?.fastForwardMultiplier ?? DEFAULT_FAST_FORWARD_MULTIPLIER

  const groundLineHeight = 2
  const groundLineBottomOffset = SQUARE_SIZE

  const initialBallTop = GROUND_Y_POSITION - BALL_SIZE
  const initialBallLeft = GAME_AREA_CONTENT_WIDTH / 2 - BALL_SIZE / 2

  const [aimingOriginPosition, setAimingOriginPosition] = useState<Position>({ x: initialBallLeft, y: initialBallTop })
  const [ballState, setBallState] = useState<string>(BALL_STATE_READY)

  const [aimStart, setAimStart] = useState<Position | null>(null)
  const [aimEnd, setAimEnd] = useState<Position | null>(null)

  const [bricks, setBricks] = useState<BrickState[]>([])
  const [gameOver, setGameOver] = useState<boolean>(false)
  const [roundNumber, setRoundNumber] = useState<number>(1)

  const [playerTotalBallCount, setPlayerTotalBallCount] = useState<number>(1)
  const [activeBalls, setActiveBalls] = useState<BallInstance[]>([])
  const [firstLandedBallXThisVolley, setFirstLandedBallXThisVolley] = useState<number | null>(null)
  const [boardClearedThisVolley, setBoardClearedThisVolley] = useState<boolean>(false)

  const [isFastForwardActive, setIsFastForwardActive] = useState<boolean>(false)
  const [roundStartTime, setRoundStartTime] = useState<number | null>(null)
  const [showFastForwardButton, setShowFastForwardButton] = useState<boolean>(false)

  // Seed and PRNG management
  const [currentGameSeed, setCurrentGameSeed] = useState<number>(() => {
    const newSeed = gameSeed || Date.now()
    return newSeed
  })
  const prngRef = useRef<() => number>(mulberry32(currentGameSeed))

  // Save the initial seed once the component has mounted
  useEffect(() => {
    saveGameSeed(currentGameSeed)
  }, []) // Empty dependency array ensures this runs only once on mount for the initial seed

  useEffect(() => {
    prngRef.current = mulberry32(currentGameSeed)
  }, [currentGameSeed])

  const gameAreaRef = useRef<HTMLDivElement>(null)
  const animationFrameId = useRef<number | null>(null)
  const fastForwardCheckIntervalId = useRef<number | null>(null)

  const getBallCenter = useCallback(
    (pos: Position = aimingOriginPosition): Position => {
      return {
        x: pos.x + BALL_SIZE / 2,
        y: pos.y + BALL_SIZE / 2,
      }
    },
    [aimingOriginPosition],
  )

  const getBrickCssPosition = useCallback((row: number, col: number): Position => {
    return {
      x: (col - 1) * SQUARE_SIZE,
      y: (NUM_ROWS - row) * SQUARE_SIZE,
    }
  }, [])

  const spawnNewBricks = useCallback(
    (currentRoundForSpawning: number) => {
      const randomValForNumBricks = prngRef.current() // Use PRNG
      const numNewBricks =
        Math.floor(randomValForNumBricks * (MAX_BRICKS_PER_ROUND - MIN_BRICKS_PER_ROUND + 1)) + MIN_BRICKS_PER_ROUND

      const availableCols = Array.from({ length: NUM_COLS }, (_, i) => i + 1)
      const newBricksArray: BrickState[] = []
      const livesForNewBricks = getLivesForRound(currentRoundForSpawning)

      // Previously, columns with existing bricks on spawn row were filtered out
      // Now all columns are always available for new brick spawning

      for (let i = 0; i < numNewBricks; i++) {
        if (availableCols.length === 0) break
        const randomValForColIndex = prngRef.current() // Use PRNG
        const randomColIndex = Math.floor(randomValForColIndex * availableCols.length)
        const selectedCol = availableCols.splice(randomColIndex, 1)[0]
        newBricksArray.push({
          id: crypto.randomUUID(),
          row: BRICK_SPAWN_ROW,
          col: selectedCol,
          lives: livesForNewBricks,
        })
      }
      setBricks((prevBricks) => {
        const otherBricks = prevBricks.filter((b) => b.row !== BRICK_SPAWN_ROW)
        return [...otherBricks, ...newBricksArray]
      })
    },
    [bricks, setBricks, prngRef],
  ) // Added prngRef to dependencies

  const moveBricksDown = useCallback(() => {
    const currentBricksSnapshot = bricks

    const movedBricksIntermediate = currentBricksSnapshot.map((brick) => ({
      ...brick,
      row: brick.row - 1,
    }))

    let gameShouldBeOver = false
    for (const brick of movedBricksIntermediate) {
      if (brick.row === 2) {
        gameShouldBeOver = true
        break
      }
    }

    setBricks(movedBricksIntermediate.filter((brick) => brick.row >= 1))

    if (gameShouldBeOver) {
      setGameOver(true)
      setBallState(GAME_STATE_GAME_OVER)
    }
    return gameShouldBeOver
  }, [bricks, setBricks, setGameOver, setBallState])

  useEffect(() => {
    if (roundNumber === 1 && bricks.length === 0 && !gameOver && ballState === BALL_STATE_READY) {
      spawnNewBricks(1)
    }
  }, [roundNumber, bricks, gameOver, ballState, spawnNewBricks])

  const updateAimLine = useCallback(
    (e: MouseEvent) => {
      if (!gameAreaRef.current || !aimStart) return

      const rect = gameAreaRef.current.getBoundingClientRect()
      let finalAimX = e.clientX - rect.left
      let finalAimY = e.clientY - rect.top

      const ballCenter = getBallCenter(aimingOriginPosition)
      let dirX = finalAimX - ballCenter.x
      let dirY = finalAimY - ballCenter.y
      const mag = Math.sqrt(dirX * dirX + dirY * dirY)

      if (mag === 0) {
        dirX = 0
        dirY = -1
        finalAimX = ballCenter.x
        finalAimY = ballCenter.y - SQUARE_SIZE
      } else {
        dirX /= mag
        dirY /= mag
      }

      if (dirY < 0 && finalAimY < AIMING_LINE_MAX_Y_FROM_TOP) {
        const t = (AIMING_LINE_MAX_Y_FROM_TOP - ballCenter.y) / dirY
        finalAimX = ballCenter.x + t * dirX
        finalAimY = AIMING_LINE_MAX_Y_FROM_TOP
      }
      finalAimY = Math.max(0, Math.min(finalAimY, MIN_AIM_TARGET_Y_CONSTRAINT))
      finalAimX = Math.max(0, Math.min(finalAimX, GAME_AREA_CONTENT_WIDTH))

      setAimEnd({ x: finalAimX, y: finalAimY })
    },
    [aimStart, getBallCenter, aimingOriginPosition, setAimEnd],
  )

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (ballState !== BALL_STATE_READY || gameOver || !gameAreaRef.current) return

      setBallState(BALL_STATE_AIMING)
      const ballCenter = getBallCenter(aimingOriginPosition)
      setAimStart(ballCenter)
      updateAimLine(e.nativeEvent as MouseEvent)
    },
    [ballState, gameOver, getBallCenter, updateAimLine, aimingOriginPosition, setBallState, setAimStart],
  )

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (ballState !== BALL_STATE_AIMING || !aimStart || gameOver) return
      updateAimLine(e)
    },
    [ballState, aimStart, gameOver, updateAimLine],
  )

  const handleMouseUp = useCallback(() => {
    if (ballState !== BALL_STATE_AIMING || !aimStart || !aimEnd || gameOver) return

    setBoardClearedThisVolley(false)
    setBallState(BALL_STATE_IN_FLIGHT)
    setRoundStartTime(Date.now())
    setIsFastForwardActive(false)
    setShowFastForwardButton(false)

    const originCenter = getBallCenter(aimingOriginPosition)
    const dx = aimEnd.x - originCenter.x
    const dy = aimEnd.y - originCenter.y
    const magnitude = Math.sqrt(dx * dx + dy * dy)

    const launchDx = magnitude === 0 ? 0 : (dx / magnitude) * BALL_SPEED
    const launchDy = magnitude === 0 ? -BALL_SPEED : (dy / magnitude) * BALL_SPEED

    setFirstLandedBallXThisVolley(null)

    const newBalls: BallInstance[] = Array.from({ length: playerTotalBallCount }, (_, i) => ({
      id: crypto.randomUUID(),
      x: aimingOriginPosition.x,
      y: aimingOriginPosition.y,
      dx: launchDx,
      dy: launchDy,
      status: BALL_INSTANCE_STATUS_LAUNCHING,
      launchOrder: i,
      launchDelayFramesLeft: i * BALL_LAUNCH_DELAY_FRAMES,
    }))
    setActiveBalls(newBalls)

    setAimStart(null)
    setAimEnd(null)
  }, [
    ballState,
    aimStart,
    aimEnd,
    gameOver,
    getBallCenter,
    aimingOriginPosition,
    playerTotalBallCount,
    setBallState,
    setRoundStartTime,
    setIsFastForwardActive,
    setShowFastForwardButton,
    setFirstLandedBallXThisVolley,
    setActiveBalls,
    setAimStart,
    setAimEnd,
    setBoardClearedThisVolley,
  ])

  useEffect(() => {
    if (ballState === BALL_STATE_AIMING && !gameOver) {
      window.addEventListener("mousemove", handleMouseMove)
      window.addEventListener("mouseup", handleMouseUp)
    } else {
      window.removeEventListener("mousemove", handleMouseMove)
      window.removeEventListener("mouseup", handleMouseUp)
    }
    return () => {
      window.removeEventListener("mousemove", handleMouseMove)
      window.removeEventListener("mouseup", handleMouseUp)
    }
  }, [ballState, gameOver, handleMouseMove, handleMouseUp])

  useEffect(() => {
    if (fastForwardCheckIntervalId.current) {
      clearInterval(fastForwardCheckIntervalId.current)
      fastForwardCheckIntervalId.current = null
    }

    if (
      ballState === BALL_STATE_IN_FLIGHT &&
      !gameOver &&
      roundStartTime &&
      !isFastForwardActive &&
      !showFastForwardButton
    ) {
      fastForwardCheckIntervalId.current = window.setInterval(() => {
        if (roundStartTime && (Date.now() - roundStartTime) / 1000 > FAST_FORWARD_THRESHOLD_SECONDS) {
          setShowFastForwardButton(true)
          if (fastForwardCheckIntervalId.current) {
            clearInterval(fastForwardCheckIntervalId.current)
            fastForwardCheckIntervalId.current = null
          }
        }
      }, 1000)
    }

    return () => {
      if (fastForwardCheckIntervalId.current) {
        clearInterval(fastForwardCheckIntervalId.current)
      }
    }
  }, [ballState, gameOver, roundStartTime, isFastForwardActive, showFastForwardButton, setShowFastForwardButton])

  useEffect(() => {
    if (ballState !== BALL_STATE_IN_FLIGHT || gameOver) {
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current)
        animationFrameId.current = null
      }
      return
    }

    let localFirstLandedX: number | null = firstLandedBallXThisVolley

    const gameLoop = () => {
      let activeVolleyBallsExist = false
      const hitBrickIdsThisFrame: Set<string> = new Set()

      const updatedActiveBalls = activeBalls.map((ball) => {
        const currentBall = { ...ball }

        if (currentBall.status === BALL_INSTANCE_STATUS_LAUNCHING) {
          currentBall.launchDelayFramesLeft--
          if (currentBall.launchDelayFramesLeft <= 0) {
            currentBall.status = BALL_INSTANCE_STATUS_IN_FLIGHT
            if (isFastForwardActive && (currentBall.dx !== 0 || currentBall.dy !== 0)) {
              const originalMagnitude = Math.sqrt(currentBall.dx * currentBall.dx + currentBall.dy * currentBall.dy)
              if (
                Math.abs(originalMagnitude - BALL_SPEED * FAST_FORWARD_MULTIPLIER) > 0.1 &&
                Math.abs(originalMagnitude - BALL_SPEED) < 0.1
              ) {
                currentBall.dx *= FAST_FORWARD_MULTIPLIER
                currentBall.dy *= FAST_FORWARD_MULTIPLIER
              }
            }
          }
          activeVolleyBallsExist = true
          return currentBall
        }

        if (currentBall.status === BALL_INSTANCE_STATUS_STOPPED) {
          return currentBall
        }

        activeVolleyBallsExist = true

        if (currentBall.status === BALL_INSTANCE_STATUS_IN_FLIGHT) {
          let newX = currentBall.x + currentBall.dx
          let newY = currentBall.y + currentBall.dy
          let newDx = currentBall.dx
          let newDy = currentBall.dy
          const ballRadius = BALL_SIZE / 2

          if (newX < 0) {
            newX = 0
            newDx = -newDx
          } else if (newX + BALL_SIZE > GAME_AREA_CONTENT_WIDTH) {
            newX = GAME_AREA_CONTENT_WIDTH - BALL_SIZE
            newDx = -newDx
          }
          if (newY < 0) {
            newY = 0
            newDy = -newDy
          }

          for (const brick of bricks) {
            const brickPos = getBrickCssPosition(brick.row, brick.col)
            const brickLeft = brickPos.x
            const brickTop = brickPos.y
            const brickRight = brickLeft + SQUARE_SIZE
            const brickBottom = brickTop + SQUARE_SIZE

            const ballNextCenterX = newX + ballRadius
            const ballNextCenterY = newY + ballRadius

            const closestX = Math.max(brickLeft, Math.min(ballNextCenterX, brickRight))
            const closestY = Math.max(brickTop, Math.min(ballNextCenterY, brickBottom))

            const collisionNormalVecX = ballNextCenterX - closestX
            const collisionNormalVecY = ballNextCenterY - closestY
            const distSqFromClosest =
              collisionNormalVecX * collisionNormalVecX + collisionNormalVecY * collisionNormalVecY

            if (distSqFromClosest < ballRadius * ballRadius) {
              if (!hitBrickIdsThisFrame.has(brick.id)) {
                hitBrickIdsThisFrame.add(brick.id)
              }

              const distFromClosest = Math.sqrt(distSqFromClosest)
              let unitPushNormalX, unitPushNormalY

              if (distFromClosest > 0) {
                unitPushNormalX = collisionNormalVecX / distFromClosest
                unitPushNormalY = collisionNormalVecY / distFromClosest
              } else {
                unitPushNormalX = currentBall.dx !== 0 ? -Math.sign(currentBall.dx) : 0
                unitPushNormalY = currentBall.dy !== 0 ? -Math.sign(currentBall.dy) : 0

                if (unitPushNormalX === 0 && unitPushNormalY === 0) {
                  if (ballNextCenterX < brickLeft + SQUARE_SIZE / 2) unitPushNormalX = -1
                  else if (ballNextCenterX > brickLeft + SQUARE_SIZE / 2) unitPushNormalX = 1
                  else if (ballNextCenterY < brickTop + SQUARE_SIZE / 2) unitPushNormalY = -1
                  else unitPushNormalY = 1
                  if (unitPushNormalX === 0 && unitPushNormalY === 0) unitPushNormalX = 1
                } else if (unitPushNormalX !== 0 && unitPushNormalY !== 0) {
                  const mag = Math.sqrt(unitPushNormalX * unitPushNormalX + unitPushNormalY * unitPushNormalY)
                  unitPushNormalX /= mag
                  unitPushNormalY /= mag
                }
              }

              newX = closestX + unitPushNormalX * ballRadius - ballRadius
              newY = closestY + unitPushNormalY * ballRadius - ballRadius

              const vDotN = currentBall.dx * unitPushNormalX + currentBall.dy * unitPushNormalY
              newDx = currentBall.dx - 2 * vDotN * unitPushNormalX
              newDy = currentBall.dy - 2 * vDotN * unitPushNormalY

              break
            }
          }
          currentBall.x = newX
          currentBall.y = newY
          currentBall.dx = newDx
          currentBall.dy = newDy

          if (currentBall.y + BALL_SIZE >= GROUND_Y_POSITION && currentBall.dy > 0) {
            currentBall.y = GROUND_Y_POSITION - BALL_SIZE
            currentBall.dx = 0
            currentBall.dy = 0
            currentBall.status = BALL_INSTANCE_STATUS_GATHERING
            if (localFirstLandedX === null) {
              localFirstLandedX = currentBall.x
              setFirstLandedBallXThisVolley(currentBall.x)
            }
          }
        } else if (currentBall.status === BALL_INSTANCE_STATUS_GATHERING) {
          if (localFirstLandedX !== null) {
            const diffX = localFirstLandedX - currentBall.x
            if (Math.abs(diffX) > BALL_GATHER_SPEED / 2) {
              currentBall.x += Math.sign(diffX) * BALL_GATHER_SPEED
            } else {
              currentBall.x = localFirstLandedX
              currentBall.status = BALL_INSTANCE_STATUS_STOPPED
            }
          } else {
            currentBall.status = BALL_INSTANCE_STATUS_STOPPED
          }
        }

        if (currentBall.status !== BALL_INSTANCE_STATUS_STOPPED) {
          activeVolleyBallsExist = true
        }

        return currentBall
      })

      setActiveBalls(updatedActiveBalls)

      if (hitBrickIdsThisFrame.size > 0) {
        onBricksHit(hitBrickIdsThisFrame.size)
        setBricks((prevBricks) => {
          const originalBrickCount = prevBricks.length
          const updatedBricksAfterHit = prevBricks
            .map((b) => {
              if (hitBrickIdsThisFrame.has(b.id)) {
                return { ...b, lives: b.lives - 1 }
              }
              return b
            })
            .filter((b) => b.lives > 0)

          if (originalBrickCount > 0 && updatedBricksAfterHit.length === 0 && !boardClearedThisVolley) {
            setBoardClearedThisVolley(true)
          }
          return updatedBricksAfterHit
        })
      }

      if (!activeVolleyBallsExist && ballState === BALL_STATE_IN_FLIGHT && !gameOver) {
        const finalAimX = localFirstLandedX !== null ? localFirstLandedX : initialBallLeft
        setAimingOriginPosition({ x: finalAimX, y: initialBallTop })

        setActiveBalls([])
        setFirstLandedBallXThisVolley(null)

        setIsFastForwardActive(false)
        setShowFastForwardButton(false)
        setRoundStartTime(null)
        if (fastForwardCheckIntervalId.current) {
          clearInterval(fastForwardCheckIntervalId.current)
          fastForwardCheckIntervalId.current = null
        }

        const gameWasOverAfterMove = moveBricksDown()

        if (!gameWasOverAfterMove) {
          setBallState(BALL_STATE_READY)
          const nextRound = roundNumber + 1
          setRoundNumber(nextRound)

          if (boardClearedThisVolley) {
            setPlayerTotalBallCount((prevCount) => prevCount + 5)
          } else {
            setPlayerTotalBallCount((prevCount) => prevCount + 1)
          }
          spawnNewBricks(nextRound)
        }
      } else if (ballState === BALL_STATE_IN_FLIGHT && !gameOver) {
        animationFrameId.current = requestAnimationFrame(gameLoop)
      } else {
        if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current)
        animationFrameId.current = null
      }
    }

    if (!gameOver && ballState === BALL_STATE_IN_FLIGHT) {
      animationFrameId.current = requestAnimationFrame(gameLoop)
    }

    return () => {
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current)
      }
    }
  }, [
    ballState,
    activeBalls,
    bricks,
    gameOver,
    getBrickCssPosition,
    moveBricksDown,
    spawnNewBricks,
    roundNumber,
    initialBallLeft,
    initialBallTop,
    firstLandedBallXThisVolley,
    boardClearedThisVolley,
    onBricksHit,
    isFastForwardActive,
    roundStartTime,
    setBricks,
    setGameOver,
    setAimingOriginPosition,
    setActiveBalls,
    setFirstLandedBallXThisVolley,
    setPlayerTotalBallCount,
    setIsFastForwardActive,
    setShowFastForwardButton,
    setRoundStartTime,
    setBoardClearedThisVolley,
    setBallState,
  ])

  useEffect(() => {
    if (gameOver && onGameOver) {
      onGameOver()
    }
  }, [gameOver, onGameOver])

  const ballCenterForAimingLine = aimStart || getBallCenter(aimingOriginPosition)

  const handleRestartGame = () => {
    onGameRestart()
    const newSeed = Date.now() // Generate a new seed
    saveGameSeed(newSeed) // Save the new seed
    setCurrentGameSeed(newSeed) // Set it in state to re-initialize PRNG

    setGameOver(false)
    setAimingOriginPosition({ x: initialBallLeft, y: initialBallTop })
    setActiveBalls([])
    setFirstLandedBallXThisVolley(null)
    setBoardClearedThisVolley(false)
    setPlayerTotalBallCount(1)
    setBricks([])
    setRoundNumber(1)
    setBallState(BALL_STATE_READY)
    setIsFastForwardActive(false)
    setShowFastForwardButton(false)
    setRoundStartTime(null)
    if (fastForwardCheckIntervalId.current) {
      clearInterval(fastForwardCheckIntervalId.current)
      fastForwardCheckIntervalId.current = null
    }
    // spawnNewBricks will be called by useEffect based on roundNumber, bricks.length, etc.
  }

  const handleFastForwardClick = () => {
    if (!isFastForwardActive && ballState === BALL_STATE_IN_FLIGHT) {
      setIsFastForwardActive(true)
      setShowFastForwardButton(false)
      if (fastForwardCheckIntervalId.current) {
        clearInterval(fastForwardCheckIntervalId.current)
        fastForwardCheckIntervalId.current = null
      }

      setActiveBalls((prevBalls) =>
        prevBalls.map((ball) => {
          if (
            ball.status === BALL_INSTANCE_STATUS_IN_FLIGHT ||
            (ball.status === BALL_INSTANCE_STATUS_LAUNCHING && ball.launchDelayFramesLeft <= 0)
          ) {
            if (ball.dx !== 0 || ball.dy !== 0) {
              const currentMagnitude = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy)
              if (Math.abs(currentMagnitude - BALL_SPEED) < 0.1 * BALL_SPEED) {
                return {
                  ...ball,
                  dx: ball.dx * FAST_FORWARD_MULTIPLIER,
                  dy: ball.dy * FAST_FORWARD_MULTIPLIER,
                }
              }
            }
          }
          return ball
        }),
      )
    }
  }

  return (
    <div
      ref={gameAreaRef}
      className={`
        relative 
        box-content 
      `}
      style={{
        width: `${GAME_AREA_CONTENT_WIDTH}px`,
        height: `${GAME_AREA_CONTENT_HEIGHT}px`,
        backgroundColor: gameAreaBgColor,
        border: `${GAME_AREA_BORDER_WIDTH}px solid ${gameAreaBorderColor}`,
        cursor: "crosshair",
        overflow: "hidden",
        touchAction: "none",
      }}
      onMouseDown={handleMouseDown}
    >
      {showFastForwardButton && !gameOver && ballState === BALL_STATE_IN_FLIGHT && (
        <button
          onClick={handleFastForwardClick}
          className="absolute top-2 right-2 z-20 px-3 py-1.5 bg-yellow-500 text-black text-xs font-bold rounded hover:bg-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-300 shadow-md"
          aria-label="Fast Forward Round"
        >
          Fast Forward &raquo;
        </button>
      )}

      <div
        className="absolute left-0 w-full"
        style={{
          bottom: `${groundLineBottomOffset}px`,
          height: `${groundLineHeight}px`,
          backgroundColor: groundLineColorThemed,
        }}
        aria-label="Ground line"
      />

      {bricks.map((brick) => {
        const pos = getBrickCssPosition(brick.row, brick.col)
        return <Brick key={brick.id} top={pos.y} left={pos.x} lives={brick.lives} />
      })}

      {(ballState === BALL_STATE_READY || ballState === BALL_STATE_AIMING) && !gameOver && playerTotalBallCount > 0 && (
        <Ball top={aimingOriginPosition.y} left={aimingOriginPosition.x} />
      )}

      {(ballState === BALL_STATE_READY || ballState === BALL_STATE_AIMING) && !gameOver && playerTotalBallCount > 0 && (
        <div
          className={`absolute text-xs font-bold select-none pointer-events-none ${isDark ? "text-white" : "text-black"}`}
          style={{
            top: `${aimingOriginPosition.y + BALL_SIZE + 3}px`,
            left: `${aimingOriginPosition.x + BALL_SIZE / 2}px`,
            transform: "translateX(-50%)",
          }}
          aria-hidden="true"
        >
          x{playerTotalBallCount}
        </div>
      )}

      {activeBalls.map(
        (ball) =>
          (ball.status === BALL_INSTANCE_STATUS_IN_FLIGHT ||
            ball.status === BALL_INSTANCE_STATUS_GATHERING ||
            ball.status === BALL_INSTANCE_STATUS_STOPPED ||
            (ball.status === BALL_INSTANCE_STATUS_LAUNCHING && ball.launchDelayFramesLeft <= 0)) && (
            <Ball key={ball.id} top={ball.y} left={ball.x} />
          ),
      )}

      {!gameOver && ballState === BALL_STATE_AIMING && aimStart && aimEnd && (
        <AimingLine
          startX={ballCenterForAimingLine.x}
          startY={ballCenterForAimingLine.y}
          endX={aimEnd.x}
          endY={aimEnd.y}
          isVisible={true}
        />
      )}

      {gameOver && (
        <div
          className="absolute inset-0 flex flex-col justify-center items-center z-10"
          style={{
            backgroundColor: gameOverBgColor,
          }}
        >
          <p className="text-4xl mb-4" style={{ color: gameOverTextColor }}>
            Game Over
          </p>
          <p className="text-2xl mb-6" style={{ color: gameOverTextColor }}>
            Round: {roundNumber}
          </p>
          <button
            onClick={handleRestartGame}
            className={`px-4 py-2 rounded focus:outline-none focus:ring-2 ${
              isDark
                ? "bg-white text-black hover:bg-gray-200 focus:ring-gray-400"
                : "bg-black text-white hover:bg-gray-800 focus:ring-gray-600"
            }`}
          >
            Restart Game
          </button>
        </div>
      )}
    </div>
  )
}

export default GameArea
