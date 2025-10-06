"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useToast } from "@/hooks/use-toast"
import { requestAirdrop, syncWalletBalance } from "@/lib/solana/transactions"
import { syncMyTokenBalances } from "@/lib/tokens/actions"
import { RefreshCw, Coins } from "lucide-react"

interface SolanaActionsProps {
  publicKey: string
  onBalanceUpdate: () => void
}

export function SolanaActions({ publicKey, onBalanceUpdate }: SolanaActionsProps) {
  const [isAirdropping, setIsAirdropping] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const { toast } = useToast()

  const handleAirdrop = async () => {
    setIsAirdropping(true)
    try {
      const { signature, error } = await requestAirdrop(publicKey, 1)

      if (error) {
        toast({
          title: "Airdrop failed",
          description: error,
          variant: "destructive",
        })
      } else {
        toast({
          title: "Airdrop successful",
          description: "1 SOL has been added to your wallet (devnet only)",
        })

        // Wait a bit for the transaction to be confirmed
        setTimeout(async () => {
          await handleSync()
        }, 2000)
      }
    } catch (error) {
      toast({
        title: "Airdrop failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      })
    } finally {
      setIsAirdropping(false)
    }
  }

  const handleSync = async () => {
    setIsSyncing(true)
    try {
      const [solResult, tokenResult] = await Promise.all([syncWalletBalance(), syncMyTokenBalances()])

      if (solResult.error && tokenResult.error) {
        toast({
          title: "Sync failed",
          description: solResult.error || tokenResult.error,
          variant: "destructive",
        })
      } else {
        toast({
          title: "Balances synced",
          description: `SOL: ${solResult.balance?.toFixed(4)} SOL${tokenResult.success ? " + SPL tokens updated" : ""}`,
        })
        onBalanceUpdate()
      }
    } catch (error) {
      toast({
        title: "Sync failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      })
    } finally {
      setIsSyncing(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Solana Actions</CardTitle>
        <CardDescription>Manage your Solana wallet</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button onClick={handleSync} disabled={isSyncing} variant="outline" className="w-full bg-transparent">
          <RefreshCw className={`h-4 w-4 mr-2 ${isSyncing ? "animate-spin" : ""}`} />
          {isSyncing ? "Syncing..." : "Sync All Balances"}
        </Button>

        <Button onClick={handleAirdrop} disabled={isAirdropping} variant="secondary" className="w-full">
          <Coins className="h-4 w-4 mr-2" />
          {isAirdropping ? "Requesting..." : "Request Airdrop (Devnet)"}
        </Button>

        <p className="text-xs text-muted-foreground text-center">
          Airdrop only works on Solana devnet for testing. To deposit USDC or other tokens, send them to your wallet
          address.
        </p>
      </CardContent>
    </Card>
  )
}
