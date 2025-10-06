"use client"

import { useState, useCallback } from "react"
import { GameCanvas } from "./game-canvas"
import { GameStats } from "./game-stats"
import type { GameState, Ball, GameConfig } from "@/lib/game/types"
import { generateBricks, moveBricksDown, checkGameOver, getInitialBallPosition } from "@/lib/game/utils"
import { Button } from "@/components/ui/button"

interface GameContainerProps {
  config?: Partial<GameConfig>
  previewMode?: boolean
}

export function GameContainer({ config, previewMode = false }: GameContainerProps = {}) {
  const [gameState, setGameState] = useState<GameState>(() => {
    const initialPos = getInitialBallPosition()
    return {
      round: 1,
      score: 0,
      bricks: [],
      balls: [
        {
          id: "ball-0",
          x: initialPos.x,
          y: initialPos.y,
          vx: 0,
          vy: 0,
          active: false,
          launched: false,
        },
      ],
      totalBalls: 1,
      gameStatus: "idle",
      launchAngle: 0,
    }
  })

  const startGame = useCallback(() => {
    const initialPos = getInitialBallPosition()
    const bricks = generateBricks(1)

    setGameState({
      round: 1,
      score: 0,
      bricks,
      balls: [
        {
          id: "ball-0",
          x: initialPos.x,
          y: initialPos.y,
          vx: 0,
          vy: 0,
          active: false,
          launched: false,
        },
      ],
      totalBalls: 1,
      gameStatus: "aiming",
      launchAngle: 0,
    })
  }, [])

  const handleBrickHit = useCallback((brickId: string) => {
    setGameState((prev) => {
      const updatedBricks = prev.bricks
        .map((brick) => {
          if (brick.id === brickId) {
            const newHp = brick.hp - 1
            if (newHp <= 0) {
              return null // Brick destroyed
            }
            return { ...brick, hp: newHp }
          }
          return brick
        })
        .filter(Boolean) as typeof prev.bricks

      return {
        ...prev,
        bricks: updatedBricks,
        score: prev.score + 1,
      }
    })
  }, [])

  const handleBallLanded = useCallback(() => {
    setGameState((prev) => {
      // Check if all bricks were cleared
      const allBricksCleared = prev.bricks.length === 0
      const bonusBalls = allBricksCleared ? 5 : 1

      // Move existing bricks down
      const movedBricks = moveBricksDown(prev.bricks)

      // Check game over
      if (checkGameOver(movedBricks)) {
        return {
          ...prev,
          gameStatus: "failed",
          balls: prev.balls.map((b) => ({ ...b, active: false })),
        }
      }

      // Generate new bricks
      const newBricks = generateBricks(prev.round + 1)
      const allBricks = [...movedBricks, ...newBricks]

      // Reset balls
      const initialPos = getInitialBallPosition()
      const newTotalBalls = prev.totalBalls + bonusBalls
      const newBalls: Ball[] = Array.from({ length: newTotalBalls }, (_, i) => ({
        id: `ball-${i}`,
        x: initialPos.x,
        y: initialPos.y,
        vx: 0,
        vy: 0,
        active: false,
        launched: false,
      }))

      return {
        ...prev,
        round: prev.round + 1,
        bricks: allBricks,
        balls: newBalls,
        totalBalls: newTotalBalls,
        gameStatus: "aiming",
      }
    })
  }, [])

  const handleUpdateBalls = useCallback((balls: Ball[]) => {
    setGameState((prev) => {
      const hasActiveBalls = balls.some((b) => b.active)
      return {
        ...prev,
        balls,
        gameStatus: hasActiveBalls ? "playing" : prev.gameStatus,
      }
    })
  }, [])

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start justify-center p-6">
      <div className="flex flex-col gap-4">
        <GameCanvas
          gameState={gameState}
          onBallLanded={handleBallLanded}
          onBrickHit={handleBrickHit}
          onUpdateBalls={handleUpdateBalls}
          config={config}
        />

        {gameState.gameStatus === "idle" && (
          <Button onClick={startGame} size="lg" className="w-full">
            Start Game
          </Button>
        )}

        {gameState.gameStatus === "failed" && (
          <div className="flex flex-col gap-2">
            <p className="text-center text-lg font-semibold text-destructive">Game Over!</p>
            <Button onClick={startGame} size="lg" className="w-full">
              Play Again
            </Button>
          </div>
        )}

        {gameState.gameStatus === "aiming" && (
          <p className="text-center text-sm text-muted-foreground">Click to launch balls</p>
        )}
      </div>

      {!previewMode && <GameStats gameState={gameState} />}
    </div>
  )
}
