"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { createClient } from "@/lib/supabase/client"
import { CheckCircle2, XCircle, AlertTriangle, RefreshCw } from "lucide-react"

interface WalletCheckResult {
  totalWallets: number
  placeholderWallets: number
  invalidFormatWallets: number
  suspiciousWallets: Array<{
    id: string
    user_id: string
    public_key: string
    created_at: string
  }>
}

export function PlaceholderWalletChecker() {
  const [isChecking, setIsChecking] = useState(false)
  const [result, setResult] = useState<WalletCheckResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const checkForPlaceholderWallets = async () => {
    setIsChecking(true)
    setError(null)

    try {
      const supabase = createClient()

      // Check 1: Total wallets
      const { count: totalWallets } = await supabase.from("wallets").select("*", { count: "exact", head: true })

      // Check 2: Placeholder pattern wallets
      const { data: placeholderData } = await supabase
        .from("wallets")
        .select("*")
        .or(
          "public_key.like.PLACEHOL%,public_key.like.PLACEHOLDER%,public_key.like.%975700%,public_key.like.TEMP%,public_key.like.DEFAULT%",
        )

      // Check 3: Get all wallets to check format
      const { data: allWallets } = await supabase.from("wallets").select("id, user_id, public_key, created_at")

      const invalidFormatWallets =
        allWallets?.filter((wallet) => {
          const key = wallet.public_key
          // Check if it's a valid Solana address format
          if (key.length < 32 || key.length > 44) return true
          // Check if it contains only valid base58 characters
          if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(key)) return true
          return false
        }) || []

      // Combine suspicious wallets
      const suspiciousWallets = [...(placeholderData || []), ...invalidFormatWallets]

      setResult({
        totalWallets: totalWallets || 0,
        placeholderWallets: placeholderData?.length || 0,
        invalidFormatWallets: invalidFormatWallets.length,
        suspiciousWallets: suspiciousWallets.map((w) => ({
          id: w.id,
          user_id: w.user_id,
          public_key: w.public_key,
          created_at: w.created_at,
        })),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to check wallets")
    } finally {
      setIsChecking(false)
    }
  }

  const isClean = result && result.placeholderWallets === 0 && result.invalidFormatWallets === 0

  return (
    <Card>
      <CardHeader>
        <CardTitle>Placeholder Wallet Checker</CardTitle>
        <CardDescription>Verify that all placeholder wallets have been removed from the database</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button onClick={checkForPlaceholderWallets} disabled={isChecking} className="w-full">
          <RefreshCw className={`h-4 w-4 mr-2 ${isChecking ? "animate-spin" : ""}`} />
          {isChecking ? "Checking..." : "Check for Placeholder Wallets"}
        </Button>

        {error && (
          <Alert variant="destructive">
            <XCircle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {result && (
          <div className="space-y-4">
            {isClean ? (
              <Alert>
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <AlertTitle className="text-green-600">All Clear!</AlertTitle>
                <AlertDescription>No placeholder wallets found. Your database is clean.</AlertDescription>
              </Alert>
            ) : (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Issues Found</AlertTitle>
                <AlertDescription>
                  Found {result.placeholderWallets + result.invalidFormatWallets} suspicious wallets that need to be
                  removed.
                </AlertDescription>
              </Alert>
            )}

            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">Total Wallets</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{result.totalWallets}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">Placeholder Wallets</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <div className="text-2xl font-bold">{result.placeholderWallets}</div>
                    {result.placeholderWallets === 0 ? (
                      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                        Clean
                      </Badge>
                    ) : (
                      <Badge variant="destructive">Issue</Badge>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">Invalid Format</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <div className="text-2xl font-bold">{result.invalidFormatWallets}</div>
                    {result.invalidFormatWallets === 0 ? (
                      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                        Clean
                      </Badge>
                    ) : (
                      <Badge variant="destructive">Issue</Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {result.suspiciousWallets.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm font-medium">Suspicious Wallets Found</CardTitle>
                  <CardDescription>These wallets should be removed</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {result.suspiciousWallets.map((wallet) => (
                      <div key={wallet.id} className="p-3 border rounded-lg text-sm">
                        <div className="font-mono text-xs break-all">{wallet.public_key}</div>
                        <div className="text-xs text-muted-foreground mt-1">
                          User: {wallet.user_id.slice(0, 8)}... | Created:{" "}
                          {new Date(wallet.created_at).toLocaleDateString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
