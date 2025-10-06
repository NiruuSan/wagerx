"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { createOrJoinMatch } from "@/lib/matches/actions"
import { BET_AMOUNTS, calculateFeePercentage } from "@/lib/matches/constants"
import { useToast } from "@/hooks/use-toast"
import { Coins } from "lucide-react"
import { useCurrency } from "@/lib/currency/context"
import { getUserWallet } from "@/lib/wallet/actions"
import { getActiveTokens, getUserTokenBalances, type SupportedToken } from "@/lib/tokens/actions"
import { solToTokenAmount } from "@/lib/tokens/price-oracle"
import useSWR from "swr"

interface CreateMatchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onMatchCreated: (matchId: string) => void
}

const balanceFetcher = async () => {
  const { data: wallet } = await getUserWallet()
  return wallet ? Number(wallet.balance) : 0
}

export function CreateMatchDialog({ open, onOpenChange, onMatchCreated }: CreateMatchDialogProps) {
  const { toast } = useToast()
  const [selectedBet, setSelectedBet] = useState<string>("1")
  const [selectedToken, setSelectedToken] = useState<string>("SOL")
  const [tokens, setTokens] = useState<SupportedToken[]>([])
  const [tokenBalances, setTokenBalances] = useState<Record<string, number>>({})
  const [tokenAmount, setTokenAmount] = useState<number>(0)
  const [isCreating, setIsCreating] = useState(false)
  const [isLoadingTokens, setIsLoadingTokens] = useState(true)
  const { formatAmount } = useCurrency()

  const { data: userBalance = 0, isLoading: isLoadingBalance } = useSWR("user-balance", balanceFetcher, {
    refreshInterval: 10000,
    revalidateOnFocus: true,
    revalidateOnReconnect: true,
    dedupingInterval: 2000,
  })

  useEffect(() => {
    async function loadTokens() {
      try {
        const activeTokens = await getActiveTokens()
        setTokens(activeTokens)

        // Get user ID from wallet to fetch token balances
        const { data: wallet } = await getUserWallet()
        if (wallet?.user_id) {
          const balances = await getUserTokenBalances(wallet.user_id)
          setTokenBalances(balances)
        }
      } catch (error) {
        console.error("[v0] Error loading tokens:", error)
      } finally {
        setIsLoadingTokens(false)
      }
    }

    if (open) {
      loadTokens()
    }
  }, [open])

  useEffect(() => {
    async function calculateTokenAmount() {
      const solAmount = Number.parseFloat(selectedBet)
      const selectedTokenData = tokens.find((t) => t.mint_address === selectedToken)

      if (selectedTokenData) {
        try {
          const amount = await solToTokenAmount(solAmount, selectedToken, selectedTokenData.decimals)
          setTokenAmount(amount)
        } catch (error) {
          console.error("[v0] Error calculating token amount:", error)
          setTokenAmount(0)
        }
      }
    }

    if (selectedBet && selectedToken && tokens.length > 0) {
      calculateTokenAmount()
    }
  }, [selectedBet, selectedToken, tokens])

  const handleCreate = async () => {
    const amount = Number.parseFloat(selectedBet)

    if (isNaN(amount) || amount <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please select a valid bet amount",
        variant: "destructive",
      })
      return
    }

    const selectedTokenData = tokens.find((t) => t.mint_address === selectedToken)
    if (!selectedTokenData) {
      toast({
        title: "Error",
        description: "Selected token not found",
        variant: "destructive",
      })
      return
    }

    const totalTokenCost = calculateTotal(tokenAmount)
    const currentBalance = selectedToken === "SOL" ? userBalance : tokenBalances[selectedToken] || 0

    if (totalTokenCost > currentBalance) {
      toast({
        title: "Insufficient Balance",
        description: `You need ${totalTokenCost.toFixed(4)} ${selectedTokenData.symbol} but only have ${currentBalance.toFixed(4)}`,
        variant: "destructive",
      })
      return
    }

    setIsCreating(true)
    const { data, error } = await createOrJoinMatch(amount, selectedToken)

    if (error) {
      toast({
        title: "Error",
        description: error,
        variant: "destructive",
      })
      setIsCreating(false)
    } else if (data) {
      const message = data.isPlayer2
        ? "Joined existing match! Play your best game!"
        : "Match created! Waiting for opponent..."

      toast({
        title: "Success",
        description: message,
      })
      setIsCreating(false)
      onMatchCreated(data.id)
    }
  }

  const calculateFee = (bet: number) => bet * calculateFeePercentage(Number.parseFloat(selectedBet))
  const calculateTotal = (bet: number) => bet + calculateFee(bet)
  const calculatePrize = (bet: number) => bet * 2

  const formatFeePercentage = (bet: number) => {
    const percentage = calculateFeePercentage(bet) * 100
    return percentage.toFixed(1) + "%"
  }

  const canAffordBet = (solAmount: number) => {
    const selectedTokenData = tokens.find((t) => t.mint_address === selectedToken)
    if (!selectedTokenData) return false

    const currentBalance = selectedToken === "SOL" ? userBalance : tokenBalances[selectedToken] || 0
    // Rough estimate - actual calculation happens in useEffect
    return currentBalance > 0
  }

  const selectedTokenData = tokens.find((t) => t.mint_address === selectedToken)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Select Bet Amount & Token</DialogTitle>
          <DialogDescription>
            Choose your bet amount (in SOL) and token. You'll be matched with another player who bets the same SOL
            amount. Winner gets paid in their chosen token!
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Select Token</Label>
            <Select value={selectedToken} onValueChange={setSelectedToken} disabled={isLoadingTokens}>
              <SelectTrigger>
                <SelectValue placeholder="Select a token" />
              </SelectTrigger>
              <SelectContent>
                {tokens.map((token) => {
                  const balance = token.mint_address === "SOL" ? userBalance : tokenBalances[token.mint_address] || 0
                  return (
                    <SelectItem key={token.mint_address} value={token.mint_address}>
                      <div className="flex items-center justify-between w-full gap-4">
                        <span>{token.symbol}</span>
                        <span className="text-xs text-muted-foreground">Balance: {balance.toFixed(4)}</span>
                      </div>
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-lg bg-muted/50 p-3 text-sm">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Your {selectedTokenData?.symbol || "Token"} Balance:</span>
              <span className="font-semibold">
                {isLoadingBalance || isLoadingTokens
                  ? "Loading..."
                  : `${(selectedToken === "SOL" ? userBalance : tokenBalances[selectedToken] || 0).toFixed(4)} ${selectedTokenData?.symbol || ""}`}
              </span>
            </div>
          </div>

          <RadioGroup value={selectedBet} onValueChange={setSelectedBet}>
            <div className="grid grid-cols-2 gap-3">
              {BET_AMOUNTS.map((amount) => {
                const isAffordable = canAffordBet(amount)
                const isDisabled = !isAffordable || isLoadingBalance || isLoadingTokens

                return (
                  <div key={amount} className="flex items-center space-x-2">
                    <RadioGroupItem value={amount.toString()} id={`bet-${amount}`} disabled={isDisabled} />
                    <Label
                      htmlFor={`bet-${amount}`}
                      className={`flex-1 flex items-center justify-between rounded-lg border p-3 ${
                        isDisabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:bg-accent"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Coins className="h-4 w-4 text-muted-foreground" />
                        <span className="font-semibold">{amount} SOL</span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {isDisabled && !isLoadingBalance && !isLoadingTokens ? (
                          <span className="text-destructive">Can't afford</span>
                        ) : (
                          `Prize: ${calculatePrize(amount)} SOL`
                        )}
                      </div>
                    </Label>
                  </div>
                )
              })}
            </div>
          </RadioGroup>

          <div className="rounded-lg bg-muted p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span>Bet Amount (SOL):</span>
              <span className="font-semibold">{Number.parseFloat(selectedBet)} SOL</span>
            </div>
            <div className="flex justify-between text-sm">
              <span>Bet Amount ({selectedTokenData?.symbol || "Token"}):</span>
              <span className="font-semibold">
                {tokenAmount.toFixed(selectedTokenData?.decimals === 9 ? 4 : 2)} {selectedTokenData?.symbol || ""}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span>Platform Fee ({formatFeePercentage(Number.parseFloat(selectedBet))}):</span>
              <span className="font-semibold">
                {calculateFee(tokenAmount).toFixed(selectedTokenData?.decimals === 9 ? 4 : 2)}{" "}
                {selectedTokenData?.symbol || ""}
              </span>
            </div>
            <div className="flex justify-between text-sm border-t pt-2">
              <span className="font-semibold">Total Cost:</span>
              <span className="font-bold">
                {calculateTotal(tokenAmount).toFixed(selectedTokenData?.decimals === 9 ? 4 : 2)}{" "}
                {selectedTokenData?.symbol || ""}
              </span>
            </div>
            <div className="flex justify-between text-sm text-green-600 dark:text-green-400">
              <span className="font-semibold">Potential Prize:</span>
              <span className="font-bold">
                {calculatePrize(tokenAmount).toFixed(selectedTokenData?.decimals === 9 ? 4 : 2)}{" "}
                {selectedTokenData?.symbol || ""}
              </span>
            </div>
          </div>

          <p className="text-xs text-muted-foreground text-center">
            Bets are matched by SOL value. You and your opponent can use different tokens. Winner gets paid in their
            chosen token!
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isCreating}>
            Cancel
          </Button>
          <Button onClick={handleCreate} disabled={isCreating || isLoadingBalance || isLoadingTokens}>
            {isCreating ? "Creating..." : "Start Playing"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
