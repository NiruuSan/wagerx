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
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  getTreasuryBalance,
  getTreasuryTransactions,
  adminDepositToTreasury,
  adminWithdrawFromTreasury,
  generateTreasuryWallet,
  syncTreasuryBalance,
} from "@/lib/admin/actions"
import {
  Wallet,
  ArrowUpCircle,
  ArrowDownCircle,
  TrendingUp,
  TrendingDown,
  Copy,
  Eye,
  EyeOff,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Shield,
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { TreasuryMFADialog } from "./treasury-mfa-dialog"
import { checkRecentMFAVerification, hasAdminMFAEnabled } from "@/lib/admin/mfa-verification-actions"

type Treasury = {
  id: string
  balance: number
  total_deposits: number
  total_withdrawals: number
  updated_at: string
  created_at: string
  public_key: string | null
  encrypted_private_key: string | null
}

type TreasuryTransaction = {
  id: string
  type: string
  amount: number
  balance_after: number
  description: string | null
  transaction_hash: string | null
  created_at: string
  admin: {
    username: string
  } | null
}

export function TreasuryManagement() {
  const [treasury, setTreasury] = useState<Treasury | null>(null)
  const [transactions, setTransactions] = useState<TreasuryTransaction[]>([])
  const [loading, setLoading] = useState(true)
  const [depositDialogOpen, setDepositDialogOpen] = useState(false)
  const [withdrawDialogOpen, setWithdrawDialogOpen] = useState(false)
  const [generateWalletDialogOpen, setGenerateWalletDialogOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const [description, setDescription] = useState("")
  const [actionLoading, setActionLoading] = useState(false)
  const [showPrivateKey, setShowPrivateKey] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [mfaDialogOpen, setMfaDialogOpen] = useState(false)
  const [hasMFA, setHasMFA] = useState(false)
  const [mfaVerified, setMfaVerified] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    loadTreasuryData()
    checkMFAStatus()
  }, [])

  async function loadTreasuryData() {
    try {
      setLoading(true)
      const [treasuryData, transactionsData] = await Promise.all([getTreasuryBalance(), getTreasuryTransactions()])
      setTreasury(treasuryData)
      setTransactions(transactionsData)
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to load treasury data",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleDeposit() {
    const amountNum = Number.parseFloat(amount)
    if (!amountNum || amountNum <= 0 || !description.trim()) return

    try {
      setActionLoading(true)
      await adminDepositToTreasury(amountNum, description)
      toast({
        title: "Deposit Successful",
        description: `${amountNum} SOL has been deposited to the treasury.`,
      })
      setDepositDialogOpen(false)
      setAmount("")
      setDescription("")
      await loadTreasuryData()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to deposit",
        variant: "destructive",
      })
    } finally {
      setActionLoading(false)
    }
  }

  async function handleWithdraw() {
    const amountNum = Number.parseFloat(amount)
    if (!amountNum || amountNum <= 0 || !description.trim()) return

    try {
      setActionLoading(true)
      await adminWithdrawFromTreasury(amountNum, description)
      toast({
        title: "Withdrawal Successful",
        description: `${amountNum} SOL has been withdrawn from the treasury.`,
      })
      setWithdrawDialogOpen(false)
      setAmount("")
      setDescription("")
      await loadTreasuryData()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to withdraw",
        variant: "destructive",
      })
    } finally {
      setActionLoading(false)
    }
  }

  async function handleGenerateWallet() {
    try {
      setActionLoading(true)
      const result = await generateTreasuryWallet()
      toast({
        title: "Wallet Generated",
        description: `New treasury wallet created: ${result.publicKey}`,
      })
      setGenerateWalletDialogOpen(false)
      await loadTreasuryData()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to generate wallet",
        variant: "destructive",
      })
    } finally {
      setActionLoading(false)
    }
  }

  async function handleSyncBalance() {
    if (!treasury?.public_key) {
      toast({
        title: "Error",
        description: "No treasury wallet configured",
        variant: "destructive",
      })
      return
    }

    setIsSyncing(true)
    try {
      const { balance, error } = await syncTreasuryBalance()

      if (error) {
        toast({
          title: "Sync Failed",
          description: error,
          variant: "destructive",
        })
      } else {
        toast({
          title: "Balance Synced",
          description: `Treasury balance updated: ${balance?.toFixed(4)} SOL`,
        })
        await loadTreasuryData()
      }
    } catch (error) {
      toast({
        title: "Sync Failed",
        description: error instanceof Error ? error.message : "Failed to sync balance",
        variant: "destructive",
      })
    } finally {
      setIsSyncing(false)
    }
  }

  function getTransactionIcon(type: string) {
    switch (type) {
      case "deposit":
      case "fee_collection":
        return <ArrowDownCircle className="h-4 w-4 text-green-500" />
      case "withdrawal":
      case "payout":
        return <ArrowUpCircle className="h-4 w-4 text-red-500" />
      default:
        return <Wallet className="h-4 w-4" />
    }
  }

  function getTransactionBadge(type: string) {
    switch (type) {
      case "deposit":
        return <Badge className="bg-green-500">Deposit</Badge>
      case "withdrawal":
        return <Badge variant="destructive">Withdrawal</Badge>
      case "fee_collection":
        return <Badge className="bg-blue-500">Fee Collection</Badge>
      case "payout":
        return <Badge variant="secondary">Payout</Badge>
      default:
        return <Badge>{type}</Badge>
    }
  }

  function copyToClipboard(text: string, label: string) {
    navigator.clipboard.writeText(text)
    toast({
      title: "Copied!",
      description: `${label} copied to clipboard`,
    })
  }

  function getSolanaExplorerUrl(signature: string) {
    const network = process.env.NEXT_PUBLIC_SOLANA_NETWORK || "devnet"
    const cluster = network === "mainnet-beta" ? "" : `?cluster=${network}`
    return `https://explorer.solana.com/tx/${signature}${cluster}`
  }

  async function checkMFAStatus() {
    const [mfaEnabled, recentVerification] = await Promise.all([hasAdminMFAEnabled(), checkRecentMFAVerification()])

    setHasMFA(mfaEnabled.enabled)
    setMfaVerified(recentVerification.verified)
  }

  async function handleTogglePrivateKey() {
    if (!showPrivateKey) {
      const recentVerification = await checkRecentMFAVerification()

      if (!recentVerification.verified) {
        setMfaDialogOpen(true)
        return
      }
    }

    setShowPrivateKey(!showPrivateKey)
  }

  function handleMFAVerified() {
    setMfaVerified(true)
    setShowPrivateKey(true)
  }

  return (
    <>
      <div className="space-y-6">
        {/* Treasury Overview */}
        {loading ? (
          <div className="text-center py-8 text-muted-foreground">Loading treasury data...</div>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wallet className="h-5 w-5" />
                  Treasury Wallet
                </CardTitle>
                <CardDescription>Solana wallet address for the platform treasury</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {treasury?.public_key ? (
                  <>
                    <div className="space-y-2">
                      <Label>Public Address</Label>
                      <div className="flex gap-2">
                        <Input value={treasury.public_key} readOnly className="font-mono text-sm" />
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => copyToClipboard(treasury.public_key!, "Public address")}
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        Private Key
                        <Badge variant="secondary" className="gap-1">
                          <Shield className="h-3 w-3" />
                          2FA Protected
                        </Badge>
                      </Label>
                      <Alert variant="destructive" className="mb-2">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>Security Warning</AlertTitle>
                        <AlertDescription>
                          This private key is protected by two-factor authentication. Never share it with anyone. Anyone
                          with access to this key can control the treasury funds.
                        </AlertDescription>
                      </Alert>
                      <div className="flex gap-2">
                        <Input
                          value={
                            showPrivateKey
                              ? treasury.encrypted_private_key || "Not available"
                              : "••••••••••••••••••••••••••••••••"
                          }
                          readOnly
                          type={showPrivateKey ? "text" : "password"}
                          className="font-mono text-sm"
                        />
                        <Button variant="outline" size="icon" onClick={handleTogglePrivateKey}>
                          {showPrivateKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </Button>
                        {showPrivateKey && treasury.encrypted_private_key && (
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => copyToClipboard(treasury.encrypted_private_key!, "Private key")}
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      {mfaVerified && showPrivateKey && (
                        <p className="text-xs text-green-600 flex items-center gap-1">
                          <Shield className="h-3 w-3" />
                          2FA verified - Key visible for 5 minutes
                        </p>
                      )}
                    </div>

                    <Button
                      variant="outline"
                      onClick={handleSyncBalance}
                      disabled={isSyncing}
                      className="gap-2 w-full bg-transparent"
                    >
                      <RefreshCw className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`} />
                      {isSyncing ? "Syncing..." : "Sync Balance from Blockchain"}
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() => setGenerateWalletDialogOpen(true)}
                      className="gap-2 w-full"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Generate New Wallet
                    </Button>
                  </>
                ) : (
                  <>
                    <Alert>
                      <AlertTriangle className="h-4 w-4" />
                      <AlertTitle>No Wallet Configured</AlertTitle>
                      <AlertDescription>
                        Generate a new wallet for the treasury to start managing funds.
                      </AlertDescription>
                    </Alert>
                    <Button onClick={() => setGenerateWalletDialogOpen(true)} className="gap-2 w-full">
                      <Wallet className="h-4 w-4" />
                      Generate Treasury Wallet
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center gap-2">
                    <Wallet className="h-4 w-4" />
                    Current Balance
                  </CardDescription>
                  <CardTitle className="text-3xl">{Number(treasury?.balance || 0).toFixed(4)} SOL</CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-green-500" />
                    Total Deposits
                  </CardDescription>
                  <CardTitle className="text-3xl">{Number(treasury?.total_deposits || 0).toFixed(4)} SOL</CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center gap-2">
                    <TrendingDown className="h-4 w-4 text-red-500" />
                    Total Withdrawals
                  </CardDescription>
                  <CardTitle className="text-3xl">{Number(treasury?.total_withdrawals || 0).toFixed(4)} SOL</CardTitle>
                </CardHeader>
              </Card>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-4">
              <Button onClick={() => setDepositDialogOpen(true)} className="gap-2">
                <ArrowDownCircle className="h-4 w-4" />
                Deposit
              </Button>
              <Button variant="outline" onClick={() => setWithdrawDialogOpen(true)} className="gap-2">
                <ArrowUpCircle className="h-4 w-4" />
                Withdraw
              </Button>
            </div>

            {/* Transaction History */}
            <Card>
              <CardHeader>
                <CardTitle>Transaction History</CardTitle>
                <CardDescription>Recent treasury transactions</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Type</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Balance After</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Admin</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Transaction</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {transactions.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground">
                            No transactions yet
                          </TableCell>
                        </TableRow>
                      ) : (
                        transactions.map((tx) => (
                          <TableRow key={tx.id}>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                {getTransactionIcon(tx.type)}
                                {getTransactionBadge(tx.type)}
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className={tx.amount >= 0 ? "text-green-500" : "text-red-500"}>
                                {tx.amount >= 0 ? "+" : ""}
                                {Number(tx.amount).toFixed(4)} SOL
                              </span>
                            </TableCell>
                            <TableCell>{Number(tx.balance_after).toFixed(4)} SOL</TableCell>
                            <TableCell className="max-w-xs truncate">{tx.description || "-"}</TableCell>
                            <TableCell>{tx.admin?.username || "System"}</TableCell>
                            <TableCell>{new Date(tx.created_at).toLocaleString()}</TableCell>
                            <TableCell>
                              {tx.transaction_hash ? (
                                <a
                                  href={getSolanaExplorerUrl(tx.transaction_hash)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-1 text-blue-500 hover:text-blue-600 hover:underline"
                                >
                                  <span className="font-mono text-xs">{tx.transaction_hash.slice(0, 8)}...</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              ) : (
                                <span className="text-muted-foreground text-xs">-</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Deposit Dialog */}
      <Dialog open={depositDialogOpen} onOpenChange={setDepositDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deposit to Treasury</DialogTitle>
            <DialogDescription>Add funds to the platform treasury</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="deposit-amount">Amount (SOL)</Label>
              <Input
                id="deposit-amount"
                type="number"
                step="0.0001"
                placeholder="0.0000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="deposit-description">Description</Label>
              <Textarea
                id="deposit-description"
                placeholder="Enter a description for this deposit..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDepositDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleDeposit}
              disabled={!amount || Number.parseFloat(amount) <= 0 || !description.trim() || actionLoading}
            >
              {actionLoading ? "Processing..." : "Deposit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Withdraw Dialog */}
      <Dialog open={withdrawDialogOpen} onOpenChange={setWithdrawDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw from Treasury</DialogTitle>
            <DialogDescription>
              Remove funds from the platform treasury. Current balance: {Number(treasury?.balance || 0).toFixed(4)} SOL
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="withdraw-amount">Amount (SOL)</Label>
              <Input
                id="withdraw-amount"
                type="number"
                step="0.0001"
                placeholder="0.0000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="withdraw-description">Description</Label>
              <Textarea
                id="withdraw-description"
                placeholder="Enter a description for this withdrawal..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWithdrawDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleWithdraw}
              disabled={!amount || Number.parseFloat(amount) <= 0 || !description.trim() || actionLoading}
            >
              {actionLoading ? "Processing..." : "Withdraw"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Wallet Generation Confirmation Dialog */}
      <Dialog open={generateWalletDialogOpen} onOpenChange={setGenerateWalletDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate New Treasury Wallet</DialogTitle>
            <DialogDescription>
              {treasury?.public_key
                ? "This will replace your existing treasury wallet with a new one."
                : "This will create a new Solana wallet for the treasury."}
            </DialogDescription>
          </DialogHeader>
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Warning</AlertTitle>
            <AlertDescription>
              {treasury?.public_key ? (
                <>
                  Generating a new wallet will replace your current wallet address. Make sure you have transferred all
                  funds from the old wallet before proceeding. This action cannot be undone.
                </>
              ) : (
                <>
                  Make sure to securely save the private key after generation. Anyone with access to the private key can
                  control the treasury funds.
                </>
              )}
            </AlertDescription>
          </Alert>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGenerateWalletDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleGenerateWallet} disabled={actionLoading}>
              {actionLoading ? "Generating..." : "Generate Wallet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 2FA Verification Dialog */}
      <TreasuryMFADialog
        open={mfaDialogOpen}
        onOpenChange={setMfaDialogOpen}
        onVerified={handleMFAVerified}
        hasMFA={hasMFA}
      />
    </>
  )
}
