import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ArrowDownLeft, ArrowUpRight, Gamepad2, Trophy, ExternalLink } from "lucide-react"

interface Transaction {
  id: string
  type: "deposit" | "withdrawal" | "bet" | "payout"
  amount: number
  status: string
  created_at: string
  transaction_hash?: string | null
}

interface TransactionHistoryProps {
  transactions: Transaction[]
}

export function TransactionHistory({ transactions }: TransactionHistoryProps) {
  const getIcon = (type: string) => {
    switch (type) {
      case "deposit":
        return <ArrowDownLeft className="h-4 w-4 text-green-500" />
      case "withdrawal":
        return <ArrowUpRight className="h-4 w-4 text-red-500" />
      case "bet":
        return <Gamepad2 className="h-4 w-4 text-blue-500" />
      case "payout":
        return <Trophy className="h-4 w-4 text-yellow-500" />
      default:
        return null
    }
  }

  const getTypeLabel = (type: string) => {
    return type.charAt(0).toUpperCase() + type.slice(1)
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const getSolanaExplorerUrl = (signature: string) => {
    const network = process.env.NEXT_PUBLIC_SOLANA_NETWORK || "devnet"
    const cluster = network === "mainnet-beta" ? "" : `?cluster=${network}`
    return `https://explorer.solana.com/tx/${signature}${cluster}`
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Transaction History</CardTitle>
        <CardDescription>Your recent wallet activity</CardDescription>
      </CardHeader>
      <CardContent>
        {transactions.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">No transactions yet</p>
        ) : (
          <div className="space-y-4">
            {transactions.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between p-3 rounded-lg border">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-full bg-muted">{getIcon(tx.type)}</div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{getTypeLabel(tx.type)}</p>
                      {tx.transaction_hash && (
                        <a
                          href={getSolanaExplorerUrl(tx.transaction_hash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-muted-foreground hover:text-foreground transition-colors"
                          title="View on Solana Explorer"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{formatDate(tx.created_at)}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p
                    className={`font-semibold ${
                      tx.type === "deposit" || tx.type === "payout" ? "text-green-500" : "text-red-500"
                    }`}
                  >
                    {tx.type === "deposit" || tx.type === "payout" ? "+" : "-"}
                    {tx.amount.toFixed(4)} SOL
                  </p>
                  <Badge variant="outline" className="text-xs">
                    {tx.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
