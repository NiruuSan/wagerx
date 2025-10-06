"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Search, Wallet, CheckCircle2, XCircle } from "lucide-react"
import { checkWalletExists } from "@/lib/admin/actions"
import { toast } from "sonner"

export function WalletChecker() {
  const [walletAddress, setWalletAddress] = useState("")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{
    exists: boolean
    wallet?: {
      user_id: string
      balance: number
      created_at: string
      public_key: string
    }
  } | null>(null)

  const handleCheck = async () => {
    if (!walletAddress.trim()) {
      toast.error("Please enter a wallet address")
      return
    }

    setLoading(true)
    setResult(null)

    try {
      const data = await checkWalletExists(walletAddress.trim())
      setResult(data)

      if (data.exists) {
        toast.success("Wallet found in database!")
      } else {
        toast.info("Wallet not found in database")
      }
    } catch (error) {
      console.error("[v0] Error checking wallet:", error)
      toast.error(error instanceof Error ? error.message : "Failed to check wallet")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" />
            Wallet Checker
          </CardTitle>
          <CardDescription>Check if a wallet address exists in the database</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="Enter wallet address (e.g., GPV2wtq389i7uZ4Foo2W2TMwkU8Z61wnpNtQpGbqRURN)"
              value={walletAddress}
              onChange={(e) => setWalletAddress(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleCheck()
                }
              }}
            />
            <Button onClick={handleCheck} disabled={loading}>
              <Search className="h-4 w-4 mr-2" />
              {loading ? "Checking..." : "Check"}
            </Button>
          </div>

          {result && (
            <Card className={result.exists ? "border-green-500" : "border-muted"}>
              <CardContent className="pt-6">
                <div className="flex items-start gap-3">
                  {result.exists ? (
                    <CheckCircle2 className="h-6 w-6 text-green-500 flex-shrink-0 mt-1" />
                  ) : (
                    <XCircle className="h-6 w-6 text-muted-foreground flex-shrink-0 mt-1" />
                  )}
                  <div className="space-y-2 flex-1">
                    <h3 className="font-semibold text-lg">{result.exists ? "Wallet Found" : "Wallet Not Found"}</h3>
                    {result.exists && result.wallet && (
                      <div className="space-y-1 text-sm">
                        <div className="grid grid-cols-[120px_1fr] gap-2">
                          <span className="text-muted-foreground">Public Key:</span>
                          <span className="font-mono break-all">{result.wallet.public_key}</span>
                        </div>
                        <div className="grid grid-cols-[120px_1fr] gap-2">
                          <span className="text-muted-foreground">User ID:</span>
                          <span className="font-mono">{result.wallet.user_id}</span>
                        </div>
                        <div className="grid grid-cols-[120px_1fr] gap-2">
                          <span className="text-muted-foreground">Balance:</span>
                          <span className="font-semibold">{result.wallet.balance} SOL</span>
                        </div>
                        <div className="grid grid-cols-[120px_1fr] gap-2">
                          <span className="text-muted-foreground">Created:</span>
                          <span>{new Date(result.wallet.created_at).toLocaleString()}</span>
                        </div>
                      </div>
                    )}
                    {!result.exists && (
                      <p className="text-sm text-muted-foreground">
                        This wallet address does not exist in the database. The user may not have generated a wallet
                        yet.
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
