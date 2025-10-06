"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Copy, Eye, EyeOff } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { createWithdrawal } from "@/lib/wallet/browser-wallet-actions"
import { useCurrency } from "@/lib/currency/context"

interface WalletCardProps {
  publicKey: string
  balance: number
  onBalanceUpdate: () => void
}

const RENT_EXEMPT_MINIMUM = 0.00089088 // Minimum SOL to keep account rent-exempt
const TRANSACTION_FEE_BUFFER = 0.00001 // Buffer for transaction fees
const TOTAL_WITHDRAWAL_FEE = RENT_EXEMPT_MINIMUM + TRANSACTION_FEE_BUFFER // ~0.00090088 SOL

export function WalletCard({ publicKey, balance, onBalanceUpdate }: WalletCardProps) {
  const [showFullKey, setShowFullKey] = useState(false)
  const [withdrawAmount, setWithdrawAmount] = useState("")
  const [withdrawAddress, setWithdrawAddress] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const { toast } = useToast()
  const { formatAmount } = useCurrency()

  const copyToClipboard = () => {
    navigator.clipboard.writeText(publicKey)
    toast({
      title: "Copied!",
      description: "Wallet address copied to clipboard",
    })
  }

  const handleWithdraw = async () => {
    if (!withdrawAddress || withdrawAddress.trim() === "") {
      toast({
        title: "Missing wallet address",
        description: "Please enter a destination wallet address",
        variant: "destructive",
      })
      return
    }

    const amount = Number.parseFloat(withdrawAmount)

    if (isNaN(amount) || amount <= 0) {
      toast({
        title: "Invalid amount",
        description: "Please enter a valid amount",
        variant: "destructive",
      })
      return
    }

    if (amount > balance) {
      toast({
        title: "Insufficient balance",
        description: "You do not have enough SOL",
        variant: "destructive",
      })
      return
    }

    setIsLoading(true)
    try {
      const { data, error } = await createWithdrawal(withdrawAddress.trim(), amount)

      if (error || !data) {
        throw new Error(error || "Failed to process withdrawal")
      }

      setWithdrawAmount("")
      setWithdrawAddress("")
      toast({
        title: "Withdrawal successful",
        description: `${formatAmount(amount)} SOL sent to ${withdrawAddress.slice(0, 4)}...${withdrawAddress.slice(-4)}`,
      })

      onBalanceUpdate()
    } catch (error) {
      console.error("[v0] Withdrawal error:", error)
      toast({
        title: "Withdrawal failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleWithdrawMax = () => {
    const maxWithdrawable = Math.max(0, balance - TOTAL_WITHDRAWAL_FEE)

    if (maxWithdrawable <= 0) {
      toast({
        title: "Insufficient balance",
        description: `You need at least ${formatAmount(TOTAL_WITHDRAWAL_FEE)} SOL to cover transaction fees`,
        variant: "destructive",
      })
      return
    }

    setWithdrawAmount(formatAmount(maxWithdrawable))
  }

  const displayKey = showFullKey ? publicKey : `${publicKey.slice(0, 8)}...${publicKey.slice(-8)}`

  const withdrawAmountNum = Number.parseFloat(withdrawAmount) || 0
  const estimatedFee = withdrawAmountNum > 0 ? TOTAL_WITHDRAWAL_FEE : 0

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your Wallet</CardTitle>
        <CardDescription>Manage your Solana wallet</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Balance */}
        <div className="text-center p-6 bg-muted rounded-lg">
          <p className="text-sm text-muted-foreground mb-2">Balance</p>
          <p className="text-4xl font-bold">{formatAmount(balance)}</p>
        </div>

        {/* Wallet Address */}
        <div className="space-y-2">
          <Label>Wallet Address</Label>
          <div className="flex gap-2">
            <div className="flex-1 flex items-center gap-2 px-3 py-2 bg-muted rounded-md">
              <code className="text-sm flex-1">{displayKey}</code>
              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setShowFullKey(!showFullKey)}>
                {showFullKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
            <Button variant="outline" size="icon" onClick={copyToClipboard}>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Send SOL directly to this address to deposit funds into your gaming account
          </p>
        </div>

        {/* Withdraw */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="withdraw">Withdraw SOL</Label>
            <Button
              variant="ghost"
              size="sm"
              className="h-auto py-0 px-2 text-xs"
              onClick={handleWithdrawMax}
              disabled={isLoading || balance === 0}
            >
              Withdraw Max
            </Button>
          </div>
          <div className="space-y-2">
            <Label htmlFor="withdraw-address">Destination Wallet Address</Label>
            <Input
              id="withdraw-address"
              type="text"
              placeholder="Enter Solana wallet address"
              value={withdrawAddress}
              onChange={(e) => setWithdrawAddress(e.target.value)}
              disabled={isLoading}
            />
          </div>
          <div className="flex gap-2">
            <Input
              id="withdraw"
              type="number"
              step="0.00000001"
              placeholder="0.00"
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              disabled={isLoading}
            />
            <Button onClick={handleWithdraw} disabled={isLoading} variant="outline">
              Withdraw
            </Button>
          </div>
          {withdrawAmountNum > 0 && (
            <div className="text-xs text-muted-foreground bg-muted p-2 rounded">
              <div className="flex justify-between">
                <span>Withdrawal amount:</span>
                <span className="font-mono">{formatAmount(withdrawAmountNum)}</span>
              </div>
              <div className="flex justify-between">
                <span>Network fees:</span>
                <span className="font-mono">~{formatAmount(estimatedFee)}</span>
              </div>
              <div className="flex justify-between font-medium mt-1 pt-1 border-t border-border">
                <span>Total deducted:</span>
                <span className="font-mono">{formatAmount(withdrawAmountNum + estimatedFee)}</span>
              </div>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Send SOL from your gaming account to any Solana wallet address. Network fees are automatically calculated.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
