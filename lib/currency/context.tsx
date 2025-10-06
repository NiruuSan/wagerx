"use client"

import { createContext, useContext, useState, useEffect, type ReactNode } from "react"

type Currency = "TOKEN" | "USD"

interface CurrencyContextType {
  currency: Currency
  setCurrency: (currency: Currency) => void
  formatAmount: (amount: number, tokenSymbol?: string) => string
  formatTokenAmount: (amount: number, tokenSymbol: string) => string
  exchangeRates: Record<string, number>
  isLoading: boolean
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined)

const CACHE_KEY = "exchange_rates_cache"
const CACHE_DURATION = 30 * 60 * 1000 // 30 minutes
const RATE_LIMIT_BACKOFF = 60 * 60 * 1000 // 1 hour backoff when rate limited

interface CachedRates {
  rates: Record<string, number>
  timestamp: number
  rateLimited?: boolean
}

const FALLBACK_RATES = {
  SOL: 200,
  USDC: 1.0,
}

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrency] = useState<Currency>("TOKEN")
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>(FALLBACK_RATES)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const fetchExchangeRates = async () => {
      try {
        const cached = localStorage.getItem(CACHE_KEY)
        if (cached) {
          const { rates, timestamp, rateLimited }: CachedRates = JSON.parse(cached)
          const age = Date.now() - timestamp

          // If we were rate limited, wait longer before retrying
          const maxAge = rateLimited ? RATE_LIMIT_BACKOFF : CACHE_DURATION

          if (age < maxAge) {
            console.log("[v0] Using cached exchange rates")
            setExchangeRates(rates)
            setIsLoading(false)
            return
          }
        }

        console.log("[v0] Fetching fresh exchange rates")
        const response = await fetch(
          "https://api.coingecko.com/api/v3/simple/price?ids=solana,usd-coin&vs_currencies=usd",
        )

        if (response.status === 429) {
          console.warn("[v0] Rate limited by CoinGecko API, using cached/fallback rates")
          const cachedData: CachedRates = {
            rates: exchangeRates,
            timestamp: Date.now(),
            rateLimited: true,
          }
          localStorage.setItem(CACHE_KEY, JSON.stringify(cachedData))
          setIsLoading(false)
          return
        }

        if (!response.ok) {
          throw new Error(`API returned ${response.status}`)
        }

        const data = await response.json()
        const newRates = {
          SOL: data.solana?.usd || FALLBACK_RATES.SOL,
          USDC: data["usd-coin"]?.usd || FALLBACK_RATES.USDC,
        }

        const cachedData: CachedRates = {
          rates: newRates,
          timestamp: Date.now(),
          rateLimited: false,
        }
        localStorage.setItem(CACHE_KEY, JSON.stringify(cachedData))

        setExchangeRates(newRates)
        setIsLoading(false)
      } catch (error) {
        console.error("[v0] Failed to fetch exchange rates:", error)
        const cachedData: CachedRates = {
          rates: FALLBACK_RATES,
          timestamp: Date.now(),
          rateLimited: false,
        }
        localStorage.setItem(CACHE_KEY, JSON.stringify(cachedData))
        setExchangeRates(FALLBACK_RATES)
        setIsLoading(false)
      }
    }

    fetchExchangeRates()
    const interval = setInterval(fetchExchangeRates, CACHE_DURATION)

    return () => clearInterval(interval)
  }, [])

  const formatTokenAmount = (amount: number, tokenSymbol: string): string => {
    const decimals = tokenSymbol === "USDC" ? 2 : 4
    return `${amount.toFixed(decimals)} ${tokenSymbol}`
  }

  const formatAmount = (amount: number, tokenSymbol = "SOL"): string => {
    if (currency === "TOKEN") {
      return formatTokenAmount(amount, tokenSymbol)
    } else {
      const rate = exchangeRates[tokenSymbol] || 1
      const usd = amount * rate
      return `$${usd.toFixed(2)}`
    }
  }

  return (
    <CurrencyContext.Provider
      value={{
        currency,
        setCurrency,
        formatAmount,
        formatTokenAmount,
        exchangeRates,
        isLoading,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  )
}

export function useCurrency() {
  const context = useContext(CurrencyContext)
  if (context === undefined) {
    throw new Error("useCurrency must be used within a CurrencyProvider")
  }
  return context
}
