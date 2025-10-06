import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { GameState } from "@/lib/game/types"

interface GameStatsProps {
  gameState: GameState
}

export function GameStats({ gameState }: GameStatsProps) {
  return (
    <Card className="w-full lg:w-80">
      <CardHeader>
        <CardTitle>Game Stats</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex justify-between items-center">
          <span className="text-sm text-muted-foreground">Round</span>
          <span className="text-2xl font-bold">{gameState.round}</span>
        </div>

        <div className="flex justify-between items-center">
          <span className="text-sm text-muted-foreground">Score</span>
          <span className="text-2xl font-bold">{gameState.score}</span>
        </div>

        <div className="flex justify-between items-center">
          <span className="text-sm text-muted-foreground">Balls</span>
          <span className="text-2xl font-bold">{gameState.totalBalls}</span>
        </div>

        <div className="flex justify-between items-center">
          <span className="text-sm text-muted-foreground">Bricks</span>
          <span className="text-2xl font-bold">{gameState.bricks.length}</span>
        </div>

        <div className="pt-4 border-t">
          <h3 className="text-sm font-semibold mb-2">How to Play</h3>
          <ul className="text-xs text-muted-foreground space-y-1">
            <li>• Click to launch balls</li>
            <li>• Destroy bricks by hitting them</li>
            <li>• Clear all bricks for +5 balls</li>
            <li>• Game ends if brick reaches red line</li>
            <li>• Each round adds more HP to bricks</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  )
}
