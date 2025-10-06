"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Copy, Wallet, Trash2, ExternalLink, ArrowUpRight } from "lucide-react"
import { deleteWallet, getUserWallet } from "@/lib/wallet/actions"
import { createWithdrawal } from "@/lib/wallet/browser-wallet-actions"
import { getActiveTokens, getUserTokenBalances, type SupportedToken } from "@/lib/tokens/actions"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import useSWR from "swr"

interface WalletManagementDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  walletAddress?: string
}

const RENT_EXEMPT_MINIMUM = 0.00089088
const TRANSACTION_FEE_BUFFER = 0.00001
const TOTAL_WITHDRAWAL_FEE = RENT_EXEMPT_MINIMUM + TRANSACTION_FEE_BUFFER

export function WalletManagementDialog({ open, onOpenChange, walletAddress }: WalletManagementDialogProps) {
  const router = useRouter()
  const [isDeleting, setIsDeleting] = useState(false)
  const [isWithdrawing, setIsWithdrawing] = useState(false)

  const [withdrawAddress, setWithdrawAddress] = useState("")
  const [withdrawAmount, setWithdrawAmount] = useState("")
  const [selectedToken, setSelectedToken] = useState("SOL")
  const [tokens, setTokens] = useState<SupportedToken[]>([])
  const [tokenBalances, setTokenBalances] = useState<Record<string, number>>({})
  const [solBalance, setSolBalance] = useState(0)

  useEffect(() => {
    console.log("[v0] WalletManagementDialog state:", { open, walletAddress })
  }, [open, walletAddress])

  // Fetch wallet and token data
  const { data: wallet } = useSWR(
    open ? "wallet-data" : null,
    async () => {
      const { data } = await getUserWallet()
      console.log("[v0] Fetched wallet data:", data)
      return data
    },
    { refreshInterval: 5000 },
  )

  useEffect(() => {
    if (open && wallet) {
      setSolBalance(Number(wallet.balance) || 0)

      // Load token data
      async function loadTokens() {
        try {
          const activeTokens = await getActiveTokens()
          setTokens(activeTokens)

          if (wallet.user_id) {
            const balances = await getUserTokenBalances(wallet.user_id)
            setTokenBalances(balances)
          }
        } catch (error) {
          console.error("Failed to load tokens:", error)
        }
      }

      loadTokens()
    }
  }, [open, wallet])

  const copyAddress = () => {
    if (walletAddress) {
      navigator.clipboard.writeText(walletAddress)
      toast.success("Address copied to clipboard")
    }
  }

  const handleDeleteWallet = async () => {
    if (!confirm("Are you sure you want to delete your wallet? This action cannot be undone.")) {
      return
    }

    setIsDeleting(true)
    try {
      const result = await deleteWallet()
      if (result.success) {
        toast.success("Wallet deleted successfully")
        onOpenChange(false)
        router.refresh()
      } else {
        toast.error(result.error || "Failed to delete wallet")
      }
    } catch (error) {
      toast.error("An error occurred while deleting wallet")
    } finally {
      setIsDeleting(false)
    }
  }

  const getCurrentBalance = () => {
    if (selectedToken === "SOL") {
      return solBalance
    }
    return tokenBalances[selectedToken] || 0
  }

  const handleWithdrawMax = () => {
    const balance = getCurrentBalance()
    const maxWithdrawable = Math.max(0, balance - (selectedToken === "SOL" ? TOTAL_WITHDRAWAL_FEE : 0))

    if (maxWithdrawable <= 0) {
      toast.error("Insufficient balance", {
        description:
          selectedToken === "SOL"
            ? `You need at least ${TOTAL_WITHDRAWAL_FEE.toFixed(8)} SOL to cover transaction fees`
            : "Insufficient token balance",
      })
      return
    }

    setWithdrawAmount(maxWithdrawable.toFixed(8))
  }

  const handleWithdraw = async () => {
    if (!withdrawAddress || withdrawAddress.trim() === "") {
      toast.error("Missing wallet address", {
        description: "Please enter a destination wallet address",
      })
      return
    }

    const amount = Number.parseFloat(withdrawAmount)

    if (isNaN(amount) || amount <= 0) {
      toast.error("Invalid amount", {
        description: "Please enter a valid amount",
      })
      return
    }

    const balance = getCurrentBalance()
    if (amount > balance) {
      toast.error("Insufficient balance", {
        description: `You only have ${balance.toFixed(8)} ${selectedToken}`,
      })
      return
    }

    setIsWithdrawing(true)
    try {
      // For now, only SOL withdrawals are supported
      if (selectedToken !== "SOL") {
        toast.error("Token withdrawals coming soon", {
          description: "Currently only SOL withdrawals are supported",
        })
        return
      }

      const { data, error } = await createWithdrawal(withdrawAddress.trim(), amount)

      if (error || !data) {
        throw new Error(error || "Failed to process withdrawal")
      }

      setWithdrawAmount("")
      setWithdrawAddress("")
      toast.success("Withdrawal successful", {
        description: `${amount.toFixed(8)} ${selectedToken} sent to ${withdrawAddress.slice(0, 4)}...${withdrawAddress.slice(-4)}`,
      })

      router.refresh()
    } catch (error) {
      console.error("Withdrawal error:", error)
      toast.error("Withdrawal failed", {
        description: error instanceof Error ? error.message : "An error occurred",
      })
    } finally {
      setIsWithdrawing(false)
    }
  }

  const withdrawAmountNum = Number.parseFloat(withdrawAmount) || 0
  const estimatedFee = withdrawAmountNum > 0 && selectedToken === "SOL" ? TOTAL_WITHDRAWAL_FEE : 0
  const selectedTokenData = tokens.find((t) => t.mint_address === selectedToken)

  if (!walletAddress) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5" />
              Wallet Management
            </DialogTitle>
            <DialogDescription>Loading wallet information...</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" />
            Wallet Management
          </DialogTitle>
          <DialogDescription>Manage your Solana wallet and withdraw funds</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Wallet Address */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Wallet Address</label>
            <div className="flex items-center gap-2">
              <code className="flex-1 rounded bg-muted px-3 py-2 text-xs font-mono break-all">{walletAddress}</code>
              <Button size="icon" variant="outline" onClick={copyAddress}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* View on Solscan Button */}
          <Button className="w-full bg-transparent" variant="outline" asChild>
            <a
              href={`https://solscan.io/account/${walletAddress}${process.env.NEXT_PUBLIC_SOLANA_NETWORK === "devnet" ? "?cluster=devnet" : ""}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              View on Solscan
            </a>
          </Button>

          <div className="space-y-4 border-4 border-border rounded-lg p-4">
            <div className="flex items-center gap-2">
              <ArrowUpRight className="h-5 w-5" />
              <h4 className="text-sm font-semibold">Withdraw Funds</h4>
            </div>

            {/* Token Selector */}
            <div className="space-y-2">
              <Label htmlFor="token-select">Token</Label>
              <Select value={selectedToken} onValueChange={setSelectedToken}>
                <SelectTrigger id="token-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SOL">SOL - {solBalance.toFixed(8)} SOL</SelectItem>
                  {tokens
                    .filter((t) => t.mint_address !== "SOL")
                    .map((token) => (
                      <SelectItem key={token.mint_address} value={token.mint_address}>
                        {token.symbol} - {(tokenBalances[token.mint_address] || 0).toFixed(8)} {token.symbol}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            {/* Destination Address */}
            <div className="space-y-2">
              <Label htmlFor="withdraw-address">Destination Address</Label>
              <Input
                id="withdraw-address"
                type="text"
                placeholder="Enter Solana wallet address"
                value={withdrawAddress}
                onChange={(e) => setWithdrawAddress(e.target.value)}
                disabled={isWithdrawing}
              />
            </div>

            {/* Amount with Max Button */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="withdraw-amount">Amount</Label>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto py-0 px-2 text-xs"
                  onClick={handleWithdrawMax}
                  disabled={isWithdrawing}
                >
                  Max
                </Button>
              </div>
              <Input
                id="withdraw-amount"
                type="number"
                step="0.00000001"
                placeholder="0.00"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                disabled={isWithdrawing}
              />
            </div>

            {/* Fee Display */}
            {withdrawAmountNum > 0 && selectedToken === "SOL" && (
              <div className="text-xs text-muted-foreground bg-muted p-3 rounded space-y-1">
                <div className="flex justify-between">
                  <span>Withdrawal amount:</span>
                  <span className="font-mono">{withdrawAmountNum.toFixed(8)} SOL</span>
                </div>
                <div className="flex justify-between">
                  <span>Network fees:</span>
                  <span className="font-mono">~{estimatedFee.toFixed(8)} SOL</span>
                </div>
                <div className="flex justify-between font-medium pt-1 border-t border-border">
                  <span>Total deducted:</span>
                  <span className="font-mono">{(withdrawAmountNum + estimatedFee).toFixed(8)} SOL</span>
                </div>
              </div>
            )}

            <Button
              className="w-full"
              onClick={handleWithdraw}
              disabled={isWithdrawing || !withdrawAddress || !withdrawAmount}
            >
              {isWithdrawing ? "Processing..." : "Withdraw"}
            </Button>
          </div>

          {/* Danger Zone */}
          <div className="border-4 border-destructive rounded-lg p-4 space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-destructive">Danger Zone</h4>
              <p className="text-xs text-muted-foreground mt-1">
                Deleting your wallet will remove it from your account. Make sure to withdraw all funds first.
              </p>
            </div>
            <Button variant="destructive" className="w-full" onClick={handleDeleteWallet} disabled={isDeleting}>
              <Trash2 className="h-4 w-4 mr-2" />
              {isDeleting ? "Deleting..." : "Delete Wallet"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
