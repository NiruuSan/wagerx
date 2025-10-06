"use client"

import type React from "react"

import { useEffect, useRef, useState } from "react"
import { useTheme } from "next-themes"
import { GAME_CONFIG, type GameState, type Ball, type GameConfig } from "@/lib/game/types"
import { checkBrickCollision, checkGroundCollision, reflectBall, getInitialBallPosition } from "@/lib/game/utils"

interface GameCanvasProps {
  gameState: GameState
  onBallLanded: () => void
  onBrickHit: (brickId: string) => void
  onUpdateBalls: (balls: Ball[]) => void
  config?: Partial<GameConfig>
}

export function GameCanvas({ gameState, onBallLanded, onBrickHit, onUpdateBalls, config }: GameCanvasProps) {
  const gameConfig = { ...GAME_CONFIG, ...config }
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === "dark"

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationFrameRef = useRef<number>()
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 })

  const colors = {
    background: isDark ? "#0a0a0a" : "#ffffff",
    grid: isDark ? "#1a1a1a" : "#e5e5e5",
    ground: isDark ? "#ffffff" : "#0a0a0a",
    fail: "#ef4444",
    ball: isDark ? "#00d9ff" : "#0891b2",
    text: isDark ? "#ffffff" : "#0a0a0a",
    aimLine: isDark ? "#00d9ff" : "#0891b2",
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (gameState.gameStatus !== "aiming") return

    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    setMousePos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    })
  }

  const handleClick = () => {
    if (gameState.gameStatus !== "aiming") return

    const initialPos = getInitialBallPosition()
    const angle = Math.atan2(mousePos.y - initialPos.y, mousePos.x - initialPos.x)

    const updatedBalls = gameState.balls.map((ball, index) => ({
      ...ball,
      launched: true,
      vx: Math.cos(angle) * gameConfig.ballSpeed,
      vy: Math.sin(angle) * gameConfig.ballSpeed,
      active: true,
    }))

    onUpdateBalls(updatedBalls)
  }

  useEffect(() => {
    if (gameState.gameStatus !== "playing") return

    const canvas = canvasRef.current
    if (!canvas) return

    const activeBallCount = gameState.balls.filter((b) => b.active).length
    let ballsLanded = 0

    const gameLoop = () => {
      const updatedBalls = gameState.balls.map((ball) => {
        if (!ball.active || !ball.launched) return ball

        let newX = ball.x + ball.vx
        let newY = ball.y + ball.vy
        let newVx = ball.vx
        let newVy = ball.vy

        if (newX - gameConfig.ballRadius <= 0 || newX + gameConfig.ballRadius >= gameConfig.width) {
          newVx = -newVx
          newX = Math.max(gameConfig.ballRadius, Math.min(gameConfig.width - gameConfig.ballRadius, newX))
        }

        if (newY - gameConfig.ballRadius <= 0) {
          newVy = -newVy
          newY = gameConfig.ballRadius
        }

        if (checkGroundCollision({ ...ball, x: newX, y: newY })) {
          ballsLanded++
          if (ballsLanded === activeBallCount) {
            onBallLanded()
          }
          return { ...ball, active: false, x: newX, y: newY }
        }

        let hitBrick = false
        for (const brick of gameState.bricks) {
          if (checkBrickCollision({ ...ball, x: newX, y: newY }, brick)) {
            const reflection = reflectBall({ ...ball, x: newX, y: newY }, brick)
            newVx = reflection.vx
            newVy = reflection.vy
            onBrickHit(brick.id)
            hitBrick = true
            break
          }
        }

        return {
          ...ball,
          x: newX,
          y: newY,
          vx: newVx,
          vy: newVy,
        }
      })

      onUpdateBalls(updatedBalls)
      animationFrameRef.current = requestAnimationFrame(gameLoop)
    }

    animationFrameRef.current = requestAnimationFrame(gameLoop)

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
    }
  }, [gameState, onBallLanded, onBrickHit, onUpdateBalls])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    ctx.fillStyle = colors.background
    ctx.fillRect(0, 0, gameConfig.width, gameConfig.height)

    ctx.strokeStyle = colors.grid
    ctx.lineWidth = 1
    for (let i = 0; i <= gameConfig.cols; i++) {
      ctx.beginPath()
      ctx.moveTo(i * gameConfig.cellSize, 0)
      ctx.lineTo(i * gameConfig.cellSize, gameConfig.height)
      ctx.stroke()
    }
    for (let i = 0; i <= gameConfig.rows; i++) {
      ctx.beginPath()
      ctx.moveTo(0, i * gameConfig.cellSize)
      ctx.lineTo(gameConfig.width, i * gameConfig.cellSize)
      ctx.stroke()
    }

    const groundY = gameConfig.height - gameConfig.groundRow * gameConfig.cellSize
    ctx.strokeStyle = colors.ground
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, groundY)
    ctx.lineTo(gameConfig.width, groundY)
    ctx.stroke()

    const failY = gameConfig.height - gameConfig.failRow * gameConfig.cellSize
    ctx.strokeStyle = colors.fail
    ctx.lineWidth = 1
    ctx.setLineDash([5, 5])
    ctx.beginPath()
    ctx.moveTo(0, failY)
    ctx.lineTo(gameConfig.width, failY)
    ctx.stroke()
    ctx.setLineDash([])

    gameState.bricks.forEach((brick) => {
      const x = (brick.position.col - 1) * gameConfig.cellSize
      const y = gameConfig.height - brick.position.row * gameConfig.cellSize - gameConfig.cellSize

      const hpPercent = brick.hp / brick.maxHp
      const hue = hpPercent * 120
      ctx.fillStyle = `hsl(${hue}, 70%, 50%)`
      ctx.fillRect(x + 2, y + 2, gameConfig.cellSize - 4, gameConfig.cellSize - 4)

      ctx.fillStyle = colors.text
      ctx.font = "bold 20px sans-serif"
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText(brick.hp.toString(), x + gameConfig.cellSize / 2, y + gameConfig.cellSize / 2)
    })

    gameState.balls.forEach((ball) => {
      if (!ball.active && !ball.launched) return

      ctx.fillStyle = colors.ball
      ctx.beginPath()
      ctx.arc(ball.x, ball.y, gameConfig.ballRadius, 0, Math.PI * 2)
      ctx.fill()
    })

    if (gameState.gameStatus === "aiming") {
      const initialPos = getInitialBallPosition()
      ctx.strokeStyle = colors.aimLine
      ctx.lineWidth = 2
      ctx.setLineDash([5, 5])
      ctx.beginPath()
      ctx.moveTo(initialPos.x, initialPos.y)
      ctx.lineTo(mousePos.x, mousePos.y)
      ctx.stroke()
      ctx.setLineDash([])
    }
  }, [gameState, mousePos])

  return (
    <canvas
      ref={canvasRef}
      width={gameConfig.width}
      height={gameConfig.height}
      onMouseMove={handleMouseMove}
      onClick={handleClick}
      className="border-2 border-border rounded-lg cursor-crosshair"
    />
  )
}
