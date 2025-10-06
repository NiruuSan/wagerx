"use client"

import { useEffect, useState, useRef } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { CreateMatchDialog } from "@/components/matches/create-match-dialog"
import { MatchDetailsDialog } from "@/components/matches/match-details-dialog"
import { getMyMatches, getMatchById, createGameForMatch } from "@/lib/matches/actions"
import { useToast } from "@/hooks/use-toast"
import { Coins, Trophy, Clock, Eye } from "lucide-react"
import { BettingGameContainer } from "@/components/game/betting-game-container"
import useSWR from "swr"
import { Navbar } from "@/components/navbar/navbar"

interface Match {
  id: string
  bet_amount: number
  player1_id: string
  player2_id: string | null
  player1_score: number
  player2_score: number
  status: string
  created_at: string
  player1_username?: string
  player2_username?: string
  player1_display_id?: string | null
  player2_display_id?: string | null
  is_paired?: boolean
  winner_id?: string | null
}

interface MatchesContentProps {
  user: {
    id: string
    email?: string
  }
  matchId?: string
  initialData?: {
    match?: Match
    matches?: Match[]
  }
}

function cleanMatchId(matchId: string | undefined): string | undefined {
  if (!matchId) return undefined
  const uuidMatch = matchId.match(/^([a-f0-9-]{36})/i)
  return uuidMatch ? uuidMatch[1] : matchId.split("?")[0]
}

export function MatchesContent({ user, matchId: rawMatchId, initialData }: MatchesContentProps) {
  const router = useRouter()
  const { toast } = useToast()

  const matchId = cleanMatchId(rawMatchId)

  const { data: matches, mutate: mutateMatches } = useSWR(
    !matchId ? "matches" : null,
    async () => {
      const { data } = await getMyMatches()
      return data || []
    },
    { fallbackData: initialData?.matches || [] },
  )

  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false)
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null)
  const [isDetailsDialogOpen, setIsDetailsDialogOpen] = useState(false)
  const [currentMatch, setCurrentMatch] = useState<Match | null>(initialData?.match || null)
  const [gameId, setGameId] = useState<string | null>(null)
  const [isLoadingGame, setIsLoadingGame] = useState(false)
  const hasInitializedRef = useRef<string | null>(null)

  useEffect(() => {
    if (matchId && hasInitializedRef.current === matchId && gameId) {
      return
    }

    if (matchId) {
      initializeMatchGame(matchId)
    } else {
      hasInitializedRef.current = null
      if (!initialData?.matches) {
        mutateMatches()
      }
    }
  }, [matchId])

  const initializeMatchGame = async (matchIdToLoad: string) => {
    setIsLoadingGame(true)

    try {
      const { data, error } = await getMatchById(matchIdToLoad)

      if (error || !data) {
        toast({
          title: "Error",
          description: error || "Match not found",
          variant: "destructive",
        })
        router.push("/matches")
        return
      }

      const isPlayer1 = data.player1_id === user.id
      const isPlayer2 = data.player2_id === user.id

      if (!isPlayer1 && !isPlayer2) {
        toast({
          title: "Error",
          description: "You are not part of this match",
          variant: "destructive",
        })
        router.push("/matches")
        return
      }

      if (data.status === "completed") {
        toast({
          title: "Already Completed",
          description: "You have already completed this match.",
        })
        router.push("/matches")
        return
      }

      if (isPlayer1 && data.player1_score > 0) {
        toast({
          title: "Already Submitted",
          description: "You have already submitted your score for this match.",
        })
        router.push("/matches")
        return
      }

      if (isPlayer2 && data.player2_score > 0) {
        toast({
          title: "Already Submitted",
          description: "You have already submitted your score for this match.",
        })
        router.push("/matches")
        return
      }

      setCurrentMatch(data)

      const { data: gameData, error: gameError } = await createGameForMatch(matchIdToLoad)

      if (gameError || !gameData) {
        toast({
          title: "Error",
          description: gameError || "Failed to create game",
          variant: "destructive",
        })
        router.push("/matches")
        return
      }

      setGameId(gameData.id)
      hasInitializedRef.current = matchIdToLoad
    } catch (error) {
      toast({
        title: "Error",
        description: "An unexpected error occurred",
        variant: "destructive",
      })
      router.push("/matches")
    } finally {
      setIsLoadingGame(false)
    }
  }

  const handleCreateMatch = (newMatchId: string) => {
    setIsCreateDialogOpen(false)
    setCurrentMatch(null)
    setGameId(null)
    hasInitializedRef.current = null
    router.push(`/matches?matchId=${newMatchId}`)
  }

  const handleBackToMatches = () => {
    setCurrentMatch(null)
    setGameId(null)
    hasInitializedRef.current = null
    router.push("/matches")
  }

  const unpairedMatches = (matches || []).filter((m) => !m.is_paired && m.status !== "completed")
  const activePairedMatches = (matches || []).filter((m) => m.is_paired && m.status !== "completed")
  const completedMatches = (matches || []).filter((m) => m.is_paired && m.status === "completed")

  const renderMatchCard = (match: Match) => {
    const isWinner = match.winner_id === user.id
    const isTie = match.is_paired && !match.winner_id
    const isPlayer1 = match.player1_id === user.id
    const myScore = isPlayer1 ? match.player1_score : match.player2_score
    const opponentScore = isPlayer1 ? match.player2_score : match.player1_score
    const opponentDisplayId = isPlayer1 ? match.player2_display_id : match.player1_display_id
    const opponentUsername = isPlayer1 ? match.player2_username : match.player1_username

    const isCompleted = match.status === "completed" && match.is_paired

    const handleViewDetails = () => {
      setSelectedMatchId(match.id)
      setIsDetailsDialogOpen(true)
    }

    return (
      <Card key={match.id}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coins className="h-5 w-5 text-yellow-500" />
              <CardTitle>{match.bet_amount} SOL</CardTitle>
            </div>
            <div className="flex items-center gap-2">
              {match.is_paired ? (
                <Badge variant={isWinner ? "default" : isTie ? "secondary" : "destructive"}>
                  {isWinner ? "Won" : isTie ? "Tie" : "Lost"}
                </Badge>
              ) : (
                <Badge variant="secondary">Waiting for Opponent</Badge>
              )}
              {isCompleted && (
                <Button variant="outline" size="sm" onClick={handleViewDetails}>
                  <Eye className="h-4 w-4 mr-1" />
                  Details
                </Button>
              )}
            </div>
          </div>
          <CardDescription className="flex items-center gap-2">
            <Clock className="h-4 w-4" />
            {new Date(match.created_at).toLocaleString()}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Your Score:</span>
              <span className="text-lg font-bold">{myScore}</span>
            </div>

            {match.is_paired && (opponentDisplayId || opponentUsername) && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Opponent:</span>
                  <span className="text-sm font-mono">{opponentDisplayId || opponentUsername}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Opponent Score:</span>
                  <span className="text-lg font-bold">{opponentScore}</span>
                </div>
              </>
            )}

            {!match.is_paired && (
              <div className="text-sm text-muted-foreground text-center py-2">
                Waiting for another player to submit their score...
              </div>
            )}

            {match.is_paired && isWinner && (
              <div className="flex items-center justify-center gap-2 text-green-600 font-semibold">
                <Trophy className="h-5 w-5" />
                Won {(match.bet_amount * 2).toFixed(4)} SOL!
              </div>
            )}

            {isCompleted && (
              <Button variant="outline" className="w-full bg-transparent" onClick={handleViewDetails}>
                <Eye className="h-4 w-4 mr-2" />
                View Match Details
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    )
  }

  if (isLoadingGame) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="text-muted-foreground">Loading game...</p>
        </div>
      </div>
    )
  }

  if (matchId && gameId && currentMatch) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar
          user={user}
          title="Match Game"
          subtitle="Submit your best score to compete!"
          showBackButton
          backHref="/matches"
        />
        <main>
          <BettingGameContainer gameId={gameId} betAmount={currentMatch.bet_amount} matchId={matchId} />
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar
        user={user}
        title="Match History"
        subtitle="Play and compete with other players"
        showBackButton
        backHref="/dashboard"
      />

      <main className="container mx-auto px-4 py-8">
        <div className="space-y-8">
          <div className="flex justify-end">
            <Button onClick={() => setIsCreateDialogOpen(true)} size="lg">
              Create New Match
            </Button>
          </div>

          {unpairedMatches.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold">Waiting for Opponent ({unpairedMatches.length})</h2>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {unpairedMatches.map((match) => renderMatchCard(match))}
              </div>
            </div>
          )}

          {activePairedMatches.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold">Active Matches ({activePairedMatches.length})</h2>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {activePairedMatches.map((match) => renderMatchCard(match))}
              </div>
            </div>
          )}

          <div className="space-y-4">
            <h2 className="text-xl font-semibold">Recent Games ({completedMatches.length})</h2>
            {completedMatches.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center">
                  <p className="text-muted-foreground">No completed matches yet. Start playing to see your history!</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {completedMatches.map((match) => renderMatchCard(match))}
              </div>
            )}
          </div>
        </div>
      </main>

      <CreateMatchDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        onMatchCreated={handleCreateMatch}
      />

      <MatchDetailsDialog matchId={selectedMatchId} open={isDetailsDialogOpen} onOpenChange={setIsDetailsDialogOpen} />
    </div>
  )
}
