"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { TrendingUp, TrendingDown, Trophy, Target, Coins, Percent } from "lucide-react"
import { useCurrency } from "@/lib/currency/context"

interface StatsCardsProps {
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

export function StatsCards({ stats, tokenSymbol = "SOL" }: StatsCardsProps) {
  const { formatAmount } = useCurrency()
  const totalLosses = stats.totalGames - stats.totalWins

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Games</CardTitle>
          <Target className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalGames}</div>
          <p className="text-xs text-muted-foreground">
            {stats.totalWins} wins, {totalLosses} losses
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Win Rate</CardTitle>
          <Percent className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.winRate}%</div>
          <p className="text-xs text-muted-foreground">{stats.totalWins} victories</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Net Profit</CardTitle>
          {stats.netProfit >= 0 ? (
            <TrendingUp className="h-4 w-4 text-green-500" />
          ) : (
            <TrendingDown className="h-4 w-4 text-red-500" />
          )}
        </CardHeader>
        <CardContent>
          <div className={`text-2xl font-bold ${stats.netProfit >= 0 ? "text-green-500" : "text-red-500"}`}>
            {stats.netProfit >= 0 ? "+" : ""}
            {formatAmount(stats.netProfit, tokenSymbol)}
          </div>
          <p className="text-xs text-muted-foreground">
            Total wagered: {formatAmount(stats.totalWagered, tokenSymbol)}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Wagered</CardTitle>
          <Coins className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{formatAmount(stats.totalWagered, tokenSymbol)}</div>
          <p className="text-xs text-muted-foreground">Across all matches</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Highest Round</CardTitle>
          <Trophy className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.highestRound}</div>
          <p className="text-xs text-muted-foreground">Best performance</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Highest Score</CardTitle>
          <Trophy className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.highestScore}</div>
          <p className="text-xs text-muted-foreground">Most bricks destroyed</p>
        </CardContent>
      </Card>
    </div>
  )
}
