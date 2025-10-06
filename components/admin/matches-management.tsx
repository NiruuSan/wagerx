"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { getAllMatches, deleteMatch, manualPayout, clearAllMatches } from "@/lib/admin/actions"
import { Search, Trash2, Trophy, Clock, CheckCircle2, XCircle, DollarSign } from "lucide-react"
import { useToast } from "@/hooks/use-toast"

type Match = {
  id: string
  player1_id: string
  player2_id: string
  player1_score: number | null
  player2_score: number | null
  winner_id: string | null
  status: string
  bet_amount: number
  player1_has_played: boolean
  player2_has_played: boolean
  created_at: string
  updated_at: string
  player1_wallet_address: string | null
  player2_wallet_address: string | null
  player1: {
    id: string
    username: string
    display_id: string | null
  }
  player2: {
    id: string
    username: string
    display_id: string | null
  }
  winner: {
    id: string
    username: string
    display_id: string | null
  } | null
}

export function MatchesManagement() {
  const [matches, setMatches] = useState<Match[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [payoutDialogOpen, setPayoutDialogOpen] = useState(false)
  const [clearAllDialogOpen, setClearAllDialogOpen] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const { toast } = useToast()

  function getPlayerDisplayId(
    profile: { display_id: string | null; username: string } | null,
    walletAddress: string | null,
    userId: string,
  ): string {
    // First priority: display_id from profile
    if (profile?.display_id) {
      return profile.display_id
    }
    // Second priority: last 8 characters of wallet address
    if (walletAddress) {
      return walletAddress.slice(-8)
    }
    // Fallback: last 8 characters of user ID
    return userId.slice(-8)
  }

  useEffect(() => {
    loadMatches()
  }, [])

  async function loadMatches() {
    try {
      setLoading(true)
      const data = await getAllMatches()
      console.log("[v0] Admin matches data:", data)
      setMatches(data)
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to load matches",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleDeleteMatch() {
    if (!selectedMatch) return

    try {
      setActionLoading(true)
      await deleteMatch(selectedMatch.id)
      toast({
        title: "Match Deleted",
        description: "The match has been deleted successfully.",
      })
      setSelectedMatch(null)
      setDeleteDialogOpen(false)
      await loadMatches()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete match",
        variant: "destructive",
      })
    } finally {
      setActionLoading(false)
    }
  }

  async function handleManualPayout() {
    if (!selectedMatch) return

    console.log("[v0] Manual payout button clicked for match:", selectedMatch.id)
    console.log("[v0] Match details:", {
      status: selectedMatch.status,
      winner_id: selectedMatch.winner_id,
      bet_amount: selectedMatch.bet_amount,
      player1_score: selectedMatch.player1_score,
      player2_score: selectedMatch.player2_score,
    })

    try {
      setActionLoading(true)
      console.log("[v0] Calling manualPayout action...")
      const result = await manualPayout(selectedMatch.id)
      console.log("[v0] Payout result:", result)
      toast({
        title: "Payout Successful",
        description: result.message,
      })
      setSelectedMatch(null)
      setPayoutDialogOpen(false)
      await loadMatches()
    } catch (error) {
      console.error("[v0] Payout error:", error)
      toast({
        title: "Payout Failed",
        description: error instanceof Error ? error.message : "Failed to process payout",
        variant: "destructive",
      })
    } finally {
      setActionLoading(false)
    }
  }

  async function handleClearAllMatches() {
    try {
      setActionLoading(true)
      const result = await clearAllMatches()
      toast({
        title: "All Matches Cleared",
        description: `Successfully deleted ${result.deletedCount} match(es) and refunded all players.`,
      })
      setClearAllDialogOpen(false)
      await loadMatches()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to clear matches",
        variant: "destructive",
      })
    } finally {
      setActionLoading(false)
    }
  }

  const filteredMatches = matches.filter(
    (match) =>
      match.player1?.username?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      match.player2?.username?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      match.player1?.display_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      match.player2?.display_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      match.id.toLowerCase().includes(searchQuery.toLowerCase()),
  )

  function getStatusBadge(status: string) {
    switch (status) {
      case "pending":
        return (
          <Badge variant="secondary" className="gap-1">
            <Clock className="h-3 w-3" />
            Pending
          </Badge>
        )
      case "active":
        return (
          <Badge variant="default" className="gap-1">
            <Clock className="h-3 w-3" />
            Active
          </Badge>
        )
      case "completed":
        return (
          <Badge variant="default" className="gap-1 bg-green-500">
            <CheckCircle2 className="h-3 w-3" />
            Completed
          </Badge>
        )
      case "cancelled":
        return (
          <Badge variant="destructive" className="gap-1">
            <XCircle className="h-3 w-3" />
            Cancelled
          </Badge>
        )
      default:
        return <Badge>{status}</Badge>
    }
  }

  const totalMatches = matches.length
  const completedMatches = matches.filter((m) => m.status === "completed").length
  const activeMatches = matches.filter((m) => m.status === "active" || m.status === "pending").length
  const totalBetAmount = matches.reduce((sum, m) => sum + Number(m.bet_amount || 0) * 2, 0)

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Match Management</CardTitle>
          <CardDescription>View and manage all matches</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Search */}
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by player wallet ID or match ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="max-w-sm"
            />
            <Button
              variant="destructive"
              onClick={() => setClearAllDialogOpen(true)}
              disabled={loading || matches.length === 0}
              className="ml-auto"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Clear All Matches
            </Button>
          </div>

          {/* Matches Table */}
          {loading ? (
            <div className="text-center py-8 text-muted-foreground">Loading matches...</div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Players</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Bet Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMatches.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        No matches found
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredMatches.map((match) => (
                      <TableRow key={match.id}>
                        <TableCell>
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-medium font-mono">
                                {getPlayerDisplayId(match.player1, match.player1_wallet_address, match.player1_id)}
                              </span>
                              {match.winner_id === match.player1_id && <Trophy className="h-4 w-4 text-yellow-500" />}
                            </div>
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <span>vs</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium font-mono">
                                {match.player2_id
                                  ? getPlayerDisplayId(match.player2, match.player2_wallet_address, match.player2_id)
                                  : "Waiting..."}
                              </span>
                              {match.winner_id === match.player2_id && <Trophy className="h-4 w-4 text-yellow-500" />}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          {match.player1_score !== null && match.player2_score !== null ? (
                            <div className="space-y-1">
                              <div>{match.player1_score}</div>
                              <div className="text-muted-foreground">-</div>
                              <div>{match.player2_score}</div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>{Number(match.bet_amount).toFixed(4)} SOL</TableCell>
                        <TableCell>{getStatusBadge(match.status)}</TableCell>
                        <TableCell>{new Date(match.created_at).toLocaleDateString()}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            {match.status === "completed" && (
                              <Button
                                size="sm"
                                variant="default"
                                onClick={() => {
                                  setSelectedMatch(match)
                                  setPayoutDialogOpen(true)
                                }}
                                disabled={actionLoading}
                              >
                                <DollarSign className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => {
                                setSelectedMatch(match)
                                setDeleteDialogOpen(true)
                              }}
                              disabled={actionLoading}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Stats */}
          <div className="grid grid-cols-4 gap-4 pt-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Matches</CardDescription>
                <CardTitle className="text-2xl">{totalMatches}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Active</CardDescription>
                <CardTitle className="text-2xl">{activeMatches}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Completed</CardDescription>
                <CardTitle className="text-2xl">{completedMatches}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Bet Volume</CardDescription>
                <CardTitle className="text-2xl">{totalBetAmount.toFixed(2)} SOL</CardTitle>
              </CardHeader>
            </Card>
          </div>
        </CardContent>
      </Card>

      {/* Delete Match Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Match</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this match? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {selectedMatch && (
            <div className="py-4 space-y-2">
              <div className="text-sm">
                <span className="font-medium">Players:</span> {selectedMatch.player1?.username} vs{" "}
                {selectedMatch.player2?.username}
              </div>
              <div className="text-sm">
                <span className="font-medium">Bet Amount:</span> {Number(selectedMatch.bet_amount).toFixed(4)} SOL
              </div>
              <div className="text-sm">
                <span className="font-medium">Status:</span> {selectedMatch.status}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteMatch} disabled={actionLoading}>
              {actionLoading ? "Deleting..." : "Delete Match"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Payout Dialog */}
      <Dialog open={payoutDialogOpen} onOpenChange={setPayoutDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manual Payout</DialogTitle>
            <DialogDescription>
              This will send the prize money from the treasury to the winner on the blockchain. This action cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          {selectedMatch && (
            <div className="py-4 space-y-3">
              <div className="text-sm">
                <span className="font-medium">Match:</span>{" "}
                <span className="font-mono">
                  {getPlayerDisplayId(
                    selectedMatch.player1,
                    selectedMatch.player1_wallet_address,
                    selectedMatch.player1_id,
                  )}
                </span>{" "}
                vs{" "}
                <span className="font-mono">
                  {getPlayerDisplayId(
                    selectedMatch.player2,
                    selectedMatch.player2_wallet_address,
                    selectedMatch.player2_id,
                  )}
                </span>
              </div>
              <div className="text-sm">
                <span className="font-medium">Scores:</span> {selectedMatch.player1_score} -{" "}
                {selectedMatch.player2_score}
              </div>
              <div className="text-sm">
                <span className="font-medium">Bet Amount:</span> {Number(selectedMatch.bet_amount).toFixed(4)} SOL
              </div>
              {selectedMatch.winner_id ? (
                <>
                  <div className="text-sm">
                    <span className="font-medium">Winner:</span>{" "}
                    <span className="font-mono">
                      {selectedMatch.winner?.display_id ||
                        (selectedMatch.winner_id === selectedMatch.player1_id
                          ? getPlayerDisplayId(
                              selectedMatch.player1,
                              selectedMatch.player1_wallet_address,
                              selectedMatch.player1_id,
                            )
                          : getPlayerDisplayId(
                              selectedMatch.player2,
                              selectedMatch.player2_wallet_address,
                              selectedMatch.player2_id,
                            ))}
                    </span>{" "}
                    <Trophy className="h-4 w-4 text-yellow-500 inline" />
                  </div>
                  <div className="text-sm font-semibold text-green-600">
                    Payout Amount: {(Number(selectedMatch.bet_amount) * 2).toFixed(4)} SOL
                  </div>
                  <div className="text-xs text-muted-foreground">
                    (Winner receives both bets. Fees remain in treasury.)
                  </div>
                </>
              ) : (
                <>
                  <div className="text-sm font-semibold text-blue-600">Tie - Refunding both players</div>
                  <div className="text-sm">
                    Each player will receive: {Number(selectedMatch.bet_amount).toFixed(4)} SOL
                  </div>
                  <div className="text-xs text-muted-foreground">(Fees remain in treasury.)</div>
                </>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayoutDialogOpen(false)} disabled={actionLoading}>
              Cancel
            </Button>
            <Button onClick={handleManualPayout} disabled={actionLoading}>
              {actionLoading ? "Processing..." : "Confirm Payout"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Clear All Matches Dialog */}
      <Dialog open={clearAllDialogOpen} onOpenChange={setClearAllDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear All Matches</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete ALL matches? This will refund all players and cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-2">
            <div className="text-sm font-medium">This action will:</div>
            <ul className="text-sm space-y-1 list-disc list-inside text-muted-foreground">
              <li>Delete all {matches.length} match(es)</li>
              <li>Refund all players their bet amounts</li>
              <li>Delete all associated game records</li>
              <li>Create refund transaction records</li>
            </ul>
            <div className="text-sm font-semibold text-destructive pt-2">This action cannot be undone!</div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearAllDialogOpen(false)} disabled={actionLoading}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleClearAllMatches} disabled={actionLoading}>
              {actionLoading ? "Clearing..." : "Clear All Matches"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
