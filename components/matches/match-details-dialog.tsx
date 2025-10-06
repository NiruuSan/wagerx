"use client"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Trophy, TrendingUp, Target, User } from "lucide-react"
import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { useCurrency } from "@/lib/currency/context"

interface MatchData {
  id: string
  bet_amount: number
  status: string
  winner_id: string | null
  player1_id: string
  player2_id: string | null
  player1_score: number | null
  player2_score: number | null
  created_at: string
  player1_wallet_address: string | null
  player2_wallet_address: string | null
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
  player1_token_amount?: number
  player2_token_amount?: number
  player1_token_symbol?: string
  player2_token_symbol?: string
}

interface MatchDetailsDialogProps {
  match: MatchData | null
  currentUserId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function MatchDetailsDialog({ match, currentUserId, open, onOpenChange }: MatchDetailsDialogProps) {
  const [opponentStats, setOpponentStats] = useState<{
    total_games: number
    total_wins: number
  } | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const { formatAmount } = useCurrency()

  useEffect(() => {
    async function fetchOpponentStats() {
      if (!match || !open) return

      const isPlayer1 = match.player1_id === currentUserId
      const opponentId = isPlayer1 ? match.player2_id : match.player1_id

      setIsLoading(true)
      const supabase = createClient()

      // First, try to fetch from profiles table
      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("total_games, total_wins")
        .eq("id", opponentId)
        .maybeSingle()

      if (profileError) {
        console.error("Error fetching opponent profile:", profileError)
      }

      if (profileData) {
        setOpponentStats(profileData)
        setIsLoading(false)
        return
      }

      // If no profile found, calculate stats from matches table
      const { data: matchesData, error: matchesError } = await supabase
        .from("matches")
        .select("winner_id, status")
        .or(`player1_id.eq.${opponentId},player2_id.eq.${opponentId}`)
        .eq("status", "completed")

      if (matchesError) {
        console.error("Error fetching opponent matches:", matchesError)
        setOpponentStats(null)
      } else if (matchesData) {
        const totalGames = matchesData.length
        const totalWins = matchesData.filter((m) => m.winner_id === opponentId).length
        setOpponentStats({ total_games: totalGames, total_wins: totalWins })
      } else {
        setOpponentStats(null)
      }

      setIsLoading(false)
    }

    fetchOpponentStats()
  }, [match, currentUserId, open])

  if (!match) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <div className="flex items-center justify-center py-8">
            <p className="text-muted-foreground">No match data available</p>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  const isPlayer1 = match.player1_id === currentUserId
  const myProfile = isPlayer1 ? match.player1 : match.player2
  const opponentProfile = opponentStats

  const myScore = isPlayer1 ? match.player1_score : match.player2_score
  const opponentScore = isPlayer1 ? match.player2_score : match.player1_score

  const myWalletAddress = isPlayer1 ? match.player1_wallet_address : match.player2_wallet_address
  const opponentWalletAddress = isPlayer1 ? match.player2_wallet_address : match.player1_wallet_address

  const myDisplayId = myWalletAddress ? myWalletAddress.slice(-8) : currentUserId.slice(-8)
  const opponentId = isPlayer1 ? match.player2_id : match.player1_id
  const opponentDisplayId = opponentWalletAddress
    ? opponentWalletAddress.slice(-8)
    : opponentId
      ? opponentId.slice(-8)
      : "Waiting..."

  const isWinner = match.winner_id === currentUserId
  const isTie = !match.winner_id && match.player1_score === match.player2_score

  const myWinRate = myProfile?.total_games ? Math.round((myProfile.total_wins / myProfile.total_games) * 100) : 0
  const opponentWinRate = opponentProfile?.total_games
    ? Math.round((opponentProfile.total_wins / opponentProfile.total_games) * 100)
    : 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trophy className="h-5 w-5" />
            Match Details
          </DialogTitle>
          <DialogDescription>{new Date(match.created_at).toLocaleString()}</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Match Result */}
          <div className="flex items-center justify-center gap-4">
            <Badge variant={isWinner ? "default" : isTie ? "secondary" : "destructive"} className="text-lg px-4 py-2">
              {isWinner ? "Victory" : isTie ? "Tie" : "Defeat"}
            </Badge>
            <div className="text-sm text-muted-foreground">
              Bet:{" "}
              {formatAmount(
                isPlayer1
                  ? match.player1_token_amount || match.bet_amount
                  : match.player2_token_amount || match.bet_amount,
                isPlayer1 ? match.player1_token_symbol || "SOL" : match.player2_token_symbol || "SOL",
              )}
            </div>
          </div>

          <Separator />

          {/* Your Stats */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-lg font-semibold">
              <User className="h-5 w-5" />
              Your Stats
            </div>
            <div className="grid grid-cols-2 gap-4 p-4 bg-muted/50 rounded-lg">
              <div className="space-y-1 col-span-2">
                <div className="text-sm text-muted-foreground">User ID</div>
                <div className="font-mono text-sm">{myDisplayId}</div>
              </div>
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground flex items-center gap-1">
                  <Target className="h-3 w-3" />
                  Score
                </div>
                <div className="text-2xl font-bold">{myScore ?? 0}</div>
              </div>
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground flex items-center gap-1">
                  <TrendingUp className="h-3 w-3" />
                  Win Rate
                </div>
                <div className="text-2xl font-bold">{myWinRate}%</div>
              </div>
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground">Total Games</div>
                <div className="font-medium">{myProfile?.total_games ?? 0}</div>
              </div>
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground">Total Wins</div>
                <div className="font-medium">{myProfile?.total_wins ?? 0}</div>
              </div>
            </div>
          </div>

          <Separator />

          {/* Opponent Stats */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-lg font-semibold">
                <User className="h-5 w-5" />
                Opponent Stats
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/profile/${opponentId}`}>View Full Profile</Link>
              </Button>
            </div>
            {isLoading ? (
              <div className="p-4 bg-muted/50 rounded-lg text-center text-muted-foreground">
                Loading opponent stats...
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 p-4 bg-muted/50 rounded-lg">
                <div className="space-y-1 col-span-2">
                  <div className="text-sm text-muted-foreground">User ID</div>
                  <Link href={`/profile/${opponentId}`} className="font-mono text-sm hover:underline text-primary">
                    {opponentDisplayId}
                  </Link>
                </div>
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground flex items-center gap-1">
                    <Target className="h-3 w-3" />
                    Score
                  </div>
                  <div className="text-2xl font-bold">{opponentScore ?? 0}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground flex items-center gap-1">
                    <TrendingUp className="h-3 w-3" />
                    Win Rate
                  </div>
                  <div className="text-2xl font-bold">{opponentWinRate}%</div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground">Total Games</div>
                  <div className="font-medium">{opponentProfile?.total_games ?? 0}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-sm text-muted-foreground">Total Wins</div>
                  <div className="font-medium">{opponentProfile?.total_wins ?? 0}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
