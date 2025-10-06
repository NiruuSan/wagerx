"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Wallet, ChevronDown, Check, Coins, Settings } from "lucide-react"
import { useCurrency } from "@/lib/currency/context"
import { getUserWallet } from "@/lib/wallet/actions"
import { getActiveTokens, getUserTokenBalances, type SupportedToken } from "@/lib/tokens/actions"
import { getMultipleTokenPrices } from "@/lib/tokens/price-oracle"
import { createClient } from "@/lib/supabase/client"
import { WalletManagementDialog } from "@/components/wallet/wallet-management-dialog"
import useSWR from "swr"

const balanceFetcher = async () => {
  const { data: wallet } = await getUserWallet()
  return wallet ? Number(wallet.balance) : 0
}

const walletFetcher = async () => {
  const { data } = await getUserWallet()
  return data
}

export function BalanceDisplay() {
  const { currency, setCurrency, formatAmount, formatTokenAmount } = useCurrency()
  const [tokens, setTokens] = useState<SupportedToken[]>([])
  const [tokenBalances, setTokenBalances] = useState<Record<string, number>>({})
  const [tokenPrices, setTokenPrices] = useState<Record<string, number>>({})
  const [selectedToken, setSelectedToken] = useState<string>("SOL")
  const [isTokenSystemReady, setIsTokenSystemReady] = useState(false)
  const [hasCheckedTokenSystem, setHasCheckedTokenSystem] = useState(false)
  const [showManageDialog, setShowManageDialog] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)

  const { data: solBalance = 0, mutate } = useSWR("user-balance", balanceFetcher, {
    refreshInterval: 10000,
    revalidateOnFocus: true,
    revalidateOnReconnect: true,
    dedupingInterval: 2000,
  })

  const { data: wallet } = useSWR("user-wallet", walletFetcher, {
    refreshInterval: 10000,
    revalidateOnFocus: true,
  })

  useEffect(() => {
    if (hasCheckedTokenSystem) return

    async function loadTokenData() {
      try {
        const activeTokens = await getActiveTokens()
        setHasCheckedTokenSystem(true)

        if (activeTokens.length > 0) {
          setTokens(activeTokens)
          setIsTokenSystemReady(true)

          const { data: wallet } = await getUserWallet()
          if (wallet?.user_id) {
            const balances = await getUserTokenBalances(wallet.user_id)
            setTokenBalances(balances)
          }

          const mintAddresses = activeTokens.map((t) => t.mint_address)
          const prices = await getMultipleTokenPrices(mintAddresses)
          setTokenPrices(prices)
        } else {
          setIsTokenSystemReady(false)
        }
      } catch (error) {
        setHasCheckedTokenSystem(true)
        setIsTokenSystemReady(false)
      }
    }

    loadTokenData()
  }, [hasCheckedTokenSystem])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase.channel("balance-changes").on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "wallets",
      },
      () => {
        mutate()
      },
    )
    if (isTokenSystemReady) {
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_token_accounts",
        },
        async () => {
          const { data: wallet } = await getUserWallet()
          if (wallet?.user_id) {
            const balances = await getUserTokenBalances(wallet.user_id)
            setTokenBalances(balances)
          }
        },
      )
    }

    channel.subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [mutate, isTokenSystemReady])

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        mutate()
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [mutate])

  useEffect(() => {
    console.log("[v0] BalanceDisplay dropdown open:", dropdownOpen)
  }, [dropdownOpen])

  useEffect(() => {
    console.log("[v0] BalanceDisplay showManageDialog:", showManageDialog)
  }, [showManageDialog])

  const getCurrentBalance = () => {
    if (selectedToken === "SOL") {
      return solBalance
    }
    return tokenBalances[selectedToken] || 0
  }

  const getUSDValue = () => {
    const balance = getCurrentBalance()
    const price = tokenPrices[selectedToken] || 0
    return balance * price
  }

  const selectedTokenData = tokens.find((t) => t.mint_address === selectedToken)
  const currentBalance = getCurrentBalance()

  return (
    <>
      <DropdownMenu
        open={dropdownOpen}
        onOpenChange={(open) => {
          console.log("[v0] Dropdown onOpenChange:", open)
          setDropdownOpen(open)
        }}
      >
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="gap-2 bg-transparent"
            onClick={() => console.log("[v0] Wallet button clicked")}
          >
            <Wallet className="h-4 w-4" />
            <div className="flex flex-col items-start">
              <span className="font-mono font-semibold text-sm">
                {formatTokenAmount(currentBalance, selectedTokenData?.symbol || "SOL")}
              </span>
              {currency === "USD" && <span className="text-xs text-muted-foreground">${getUSDValue().toFixed(2)}</span>}
            </div>
            <ChevronDown className="h-4 w-4 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-64 min-h-[200px] bg-white dark:bg-gray-900 border-4 border-red-500 shadow-2xl z-[9999]"
          sideOffset={8}
          onOpenAutoFocus={() => console.log("[v0] DropdownMenuContent opened and focused")}
        >
          <DropdownMenuLabel className="text-black dark:text-white">Your Balances</DropdownMenuLabel>
          <DropdownMenuSeparator />

          <DropdownMenuItem onClick={() => setSelectedToken("SOL")} className="cursor-pointer">
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-2">
                <Coins className="h-4 w-4" />
                <div>
                  <div className="font-medium">SOL</div>
                  <div className="text-xs text-muted-foreground">{formatTokenAmount(solBalance, "SOL")}</div>
                </div>
              </div>
              {selectedToken === "SOL" && <Check className="h-4 w-4" />}
            </div>
          </DropdownMenuItem>

          {isTokenSystemReady &&
            tokens
              .filter((t) => t.mint_address !== "SOL")
              .map((token) => {
                const balance = tokenBalances[token.mint_address] || 0
                const price = tokenPrices[token.mint_address] || 0
                const usdValue = balance * price

                return (
                  <DropdownMenuItem
                    key={token.mint_address}
                    onClick={() => setSelectedToken(token.mint_address)}
                    className="cursor-pointer"
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2">
                        {token.logo_url ? (
                          <img
                            src={token.logo_url || "/placeholder.svg"}
                            alt={token.symbol}
                            className="h-4 w-4 rounded-full"
                          />
                        ) : (
                          <Coins className="h-4 w-4" />
                        )}
                        <div>
                          <div className="font-medium">{token.symbol}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatTokenAmount(balance, token.symbol)} (${usdValue.toFixed(2)})
                          </div>
                        </div>
                      </div>
                      {selectedToken === token.mint_address && <Check className="h-4 w-4" />}
                    </div>
                  </DropdownMenuItem>
                )
              })}

          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-black dark:text-white">Display Currency</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => setCurrency("TOKEN")} className="cursor-pointer">
            <div className="flex items-center justify-between w-full">
              <span>Token Amount</span>
              {currency === "TOKEN" && <Check className="h-4 w-4" />}
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setCurrency("USD")} className="cursor-pointer">
            <div className="flex items-center justify-between w-full">
              <span>USD Value</span>
              {currency === "USD" && <Check className="h-4 w-4" />}
            </div>
          </DropdownMenuItem>

          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              console.log("[v0] Manage Wallet clicked")
              setShowManageDialog(true)
              setDropdownOpen(false)
            }}
            className="cursor-pointer"
          >
            <div className="flex items-center gap-2 w-full">
              <Settings className="h-4 w-4" />
              <span>Manage Wallet</span>
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <WalletManagementDialog
        open={showManageDialog}
        onOpenChange={setShowManageDialog}
        walletAddress={wallet?.public_key} // Fixed to use public_key instead of address
      />
    </>
  )
}
