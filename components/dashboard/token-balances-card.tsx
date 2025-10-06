"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Coins } from "lucide-react"
import { getUserWallet } from "@/lib/wallet/actions"
import { getActiveTokens, getUserTokenBalances, type SupportedToken } from "@/lib/tokens/actions"
import { getMultipleTokenPrices } from "@/lib/tokens/price-oracle"
import useSWR from "swr"

const balanceFetcher = async () => {
  const { data: wallet } = await getUserWallet()
  return wallet ? Number(wallet.balance) : 0
}

export function TokenBalancesCard() {
  const [tokens, setTokens] = useState<SupportedToken[]>([])
  const [tokenBalances, setTokenBalances] = useState<Record<string, number>>({})
  const [tokenPrices, setTokenPrices] = useState<Record<string, number>>({})
  const [isLoading, setIsLoading] = useState(true)

  const { data: solBalance = 0 } = useSWR("user-balance", balanceFetcher, {
    refreshInterval: 10000,
    revalidateOnFocus: true,
  })

  useEffect(() => {
    async function loadTokenData() {
      try {
        const activeTokens = await getActiveTokens()
        setTokens(activeTokens)

        const { data: wallet } = await getUserWallet()
        if (wallet?.user_id) {
          const balances = await getUserTokenBalances(wallet.user_id)
          setTokenBalances(balances)
        }

        const mintAddresses = activeTokens.map((t) => t.mint_address)
        const prices = await getMultipleTokenPrices(mintAddresses)
        setTokenPrices(prices)
      } catch (error) {
        console.error("[v0] Error loading token data:", error)
      } finally {
        setIsLoading(false)
      }
    }

    loadTokenData()
  }, [])

  const getTotalUSDValue = () => {
    let total = solBalance * (tokenPrices["SOL"] || 0)

    tokens.forEach((token) => {
      if (token.mint_address !== "SOL") {
        const balance = tokenBalances[token.mint_address] || 0
        const price = tokenPrices[token.mint_address] || 0
        total += balance * price
      }
    })

    return total
  }

  if (isLoading) {
    return (
      <Card className="p-6">
        <div className="text-center text-muted-foreground">Loading balances...</div>
      </Card>
    )
  }

  return (
    <Card className="p-6">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">Token Balances</h3>
          <div className="text-sm text-muted-foreground">Total: ${getTotalUSDValue().toFixed(2)}</div>
        </div>

        <div className="space-y-3">
          {/* SOL Balance */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-background flex items-center justify-center">
                <Coins className="h-5 w-5" />
              </div>
              <div>
                <div className="font-medium">Solana</div>
                <div className="text-sm text-muted-foreground">SOL</div>
              </div>
            </div>
            <div className="text-right">
              <div className="font-semibold">{solBalance.toFixed(4)} SOL</div>
              <div className="text-sm text-muted-foreground">
                ${(solBalance * (tokenPrices["SOL"] || 0)).toFixed(2)}
              </div>
            </div>
          </div>

          {/* Other Tokens */}
          {tokens
            .filter((t) => t.mint_address !== "SOL")
            .map((token) => {
              const balance = tokenBalances[token.mint_address] || 0
              const price = tokenPrices[token.mint_address] || 0
              const usdValue = balance * price

              return (
                <div key={token.mint_address} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div className="flex items-center gap-3">
                    {token.logo_url ? (
                      <img
                        src={token.logo_url || "/placeholder.svg"}
                        alt={token.symbol}
                        className="h-10 w-10 rounded-full"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-background flex items-center justify-center">
                        <Coins className="h-5 w-5" />
                      </div>
                    )}
                    <div>
                      <div className="font-medium">{token.name}</div>
                      <div className="text-sm text-muted-foreground">{token.symbol}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold">
                      {balance.toFixed(4)} {token.symbol}
                    </div>
                    <div className="text-sm text-muted-foreground">${usdValue.toFixed(2)}</div>
                  </div>
                </div>
              )
            })}
        </div>
      </div>
    </Card>
  )
}
