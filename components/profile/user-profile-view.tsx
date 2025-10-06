import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { StatsCards } from "@/components/stats/stats-cards"
import { User, Calendar } from "lucide-react"
import { useCurrency } from "@/lib/currency/context"

interface UserProfileViewProps {
  profile: {
    id: string
    username: string | null
    display_id: string | null
    created_at: string | null
  }
  stats: {
    totalGames: number
    totalWins: number
    totalWagered: number
    netProfit: number
    winRate: number
    highestRound: number
    highestScore: number
  }
  tokenSymbol?: string
}

export function UserProfileView({ profile, stats, tokenSymbol = "SOL" }: UserProfileViewProps) {
  const displayName = profile.display_id || profile.username || `User ${profile.id.slice(0, 8)}`
  const totalLosses = stats.totalGames - stats.totalWins
  const joinDate = profile.created_at ? new Date(profile.created_at).toLocaleDateString() : "Unknown"
  const { formatAmount } = useCurrency()

  return (
    <div className="space-y-6">
      {/* Profile Header */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <User className="h-8 w-8 text-primary" />
            </div>
            <div className="flex-1">
              <CardTitle className="text-2xl">{displayName}</CardTitle>
              <CardDescription className="flex items-center gap-1 mt-2">
                <Calendar className="h-3 w-3" />
                Joined {joinDate}
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Badge variant="outline" className="text-sm">
                {stats.totalGames} {stats.totalGames === 1 ? "Game" : "Games"}
              </Badge>
              {stats.totalGames > 0 && (
                <Badge variant={stats.winRate >= 50 ? "default" : "secondary"} className="text-sm">
                  {stats.winRate}% Win Rate
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Stats Overview */}
      <Card>
        <CardHeader>
          <CardTitle>Performance Overview</CardTitle>
          <CardDescription>Career statistics and achievements</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Record</p>
              <p className="text-2xl font-bold">
                {stats.totalWins}W - {totalLosses}L
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Total Wagered</p>
              <p className="text-2xl font-bold">{formatAmount(stats.totalWagered, tokenSymbol)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Net Profit/Loss</p>
              <p className={`text-2xl font-bold ${stats.netProfit >= 0 ? "text-green-500" : "text-red-500"}`}>
                {stats.netProfit >= 0 ? "+" : ""}
                {formatAmount(stats.netProfit, tokenSymbol)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">ROI</p>
              <p
                className={`text-2xl font-bold ${
                  stats.totalWagered > 0 && (stats.netProfit / stats.totalWagered) * 100 >= 0
                    ? "text-green-500"
                    : "text-red-500"
                }`}
              >
                {stats.totalWagered > 0 ? `${((stats.netProfit / stats.totalWagered) * 100).toFixed(1)}%` : "N/A"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Detailed Stats */}
      <StatsCards stats={stats} tokenSymbol={tokenSymbol} />
    </div>
  )
}
