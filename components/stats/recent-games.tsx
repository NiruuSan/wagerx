"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Trophy, XCircle, Swords, Eye } from "lucide-react"
import { MatchDetailsDialog } from "@/components/matches/match-details-dialog"
import { createClient } from "@/lib/supabase/client"
import { useCurrency } from "@/lib/currency/context"

interface Game {
  id: string
  round_reached: number
  score: number
  status: string
  created_at: string
  user_id: string
  bets: Array<{
    amount: number
    payout: number
    multiplier: number
    status: string
  }>
  player1_matches: Array<{
    id: string
    bet_amount: number
    status: string
    winner_id: string | null
    player1_id: string
    player2_id: string
    player1_score: number | null
    player2_score: number | null
    created_at: string
    player1: {
      id: string
      username: string
      display_id: string | null
      total_games: number
      total_wins: number
    } | null
    player2: {
      id: string
      username: string
      display_id: string | null
      total_games: number
      total_wins: number
    } | null
    player1_token_symbol?: string
  }>
  player2_matches: Array<{
    id: string
    bet_amount: number
    status: string
    winner_id: string | null
    player1_id: string
    player2_id: string
    player1_score: number | null
    player2_score: number | null
    created_at: string
    player1: {
      id: string
      username: string
      display_id: string | null
      total_games: number
      total_wins: number
    } | null
    player2: {
      id: string
      username: string
      display_id: string | null
      total_games: number
      total_wins: number
    } | null
    player2_token_symbol?: string
  }>
}

interface RecentGamesProps {
  games: Game[]
}

export function RecentGames({ games }: RecentGamesProps) {
  const [selectedMatch, setSelectedMatch] = useState<Game["player1_matches"][0] | null>(null)
  const [isDetailsDialogOpen, setIsDetailsDialogOpen] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string>("")
  const { formatAmount, formatTokenAmount } = useCurrency()

  useEffect(() => {
    const getUserId = async () => {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (user) {
        setCurrentUserId(user.id)
      }
    }
    getUserId()
  }, [])

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const handleViewDetails = (match: Game["player1_matches"][0]) => {
    setSelectedMatch(match)
    setIsDetailsDialogOpen(true)
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Recent Games</CardTitle>
          <CardDescription>Your latest game sessions</CardDescription>
        </CardHeader>
        <CardContent>
          {games.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No games played yet</p>
          ) : (
            <div className="space-y-4">
              {games.map((game) => {
                const bet = game.bets?.[0]
                const match = game.player1_matches?.[0] || game.player2_matches?.[0]
                const isMatchGame = !!match
                const betAmount = isMatchGame ? match.bet_amount : bet?.amount
                const tokenSymbol = isMatchGame ? match.player1_token_symbol || "SOL" : "SOL"

                const isMatchCompleted =
                  isMatchGame && match
                    ? match.status === "completed" && match.player1_score !== null && match.player2_score !== null
                    : false

                const isSoloCompleted = !isMatchGame && game.status === "completed"
                const isCompleted = isMatchCompleted || isSoloCompleted

                let profit = 0
                let isWinner = false

                if (isMatchGame && match && isMatchCompleted) {
                  isWinner = match.winner_id === game.user_id
                  profit = isWinner ? match.bet_amount : -match.bet_amount
                } else if (bet && isSoloCompleted) {
                  profit = Number(bet.payout) - Number(bet.amount)
                }

                return (
                  <div key={game.id} className="flex items-center justify-between p-4 rounded-lg border">
                    <div className="flex items-center gap-4">
                      <div className={`p-2 rounded-full ${isCompleted ? "bg-green-500/10" : "bg-yellow-500/10"}`}>
                        {isMatchGame ? (
                          <Swords className={`h-5 w-5 ${isCompleted ? "text-blue-500" : "text-yellow-500"}`} />
                        ) : isCompleted ? (
                          <Trophy className="h-5 w-5 text-green-500" />
                        ) : (
                          <XCircle className="h-5 w-5 text-red-500" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-medium">
                            {betAmount ? formatTokenAmount(Number(betAmount), tokenSymbol) : "No Bet"}
                          </p>
                          <Badge variant="outline" className="text-xs">
                            Score: {game.score}
                          </Badge>
                          <Badge variant={isMatchGame ? "default" : "secondary"} className="text-xs">
                            {isMatchGame ? "Match" : "Solo"}
                          </Badge>
                          <Badge variant={isCompleted ? "default" : "secondary"} className="text-xs">
                            {isCompleted ? "Completed" : "Ongoing"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{formatDate(game.created_at)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        {betAmount && (
                          <>
                            {isCompleted ? (
                              <>
                                <p
                                  className={`font-semibold ${profit > 0 ? "text-green-500" : profit < 0 ? "text-red-500" : "text-muted-foreground"}`}
                                >
                                  {profit > 0 ? "+" : ""}
                                  {formatTokenAmount(profit, tokenSymbol)}{" "}
                                  {profit > 0 ? "Won" : profit < 0 ? "Lost" : ""}
                                </p>
                                {!isMatchGame && bet && (
                                  <p className="text-xs text-muted-foreground">{bet.multiplier}x multiplier</p>
                                )}
                              </>
                            ) : (
                              <p className="font-medium text-muted-foreground">
                                {formatTokenAmount(Number(betAmount), tokenSymbol)}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                      {isMatchGame && isMatchCompleted && match && (
                        <Button variant="outline" size="sm" onClick={() => handleViewDetails(match)}>
                          <Eye className="h-4 w-4 mr-2" />
                          Details
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <MatchDetailsDialog
        match={selectedMatch}
        currentUserId={currentUserId}
        open={isDetailsDialogOpen}
        onOpenChange={setIsDetailsDialogOpen}
      />
    </>
  )
}
