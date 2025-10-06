"use server"

import { getToken } from "./actions"

// Cache for token prices (in-memory, resets on server restart)
const priceCache = new Map<
  string,
  {
    price: number
    timestamp: number
  }
>()

// Track rate limit state
let rateLimitedUntil = 0

const CACHE_DURATION = 30 * 60 * 1000 // 30 minutes cache
const RATE_LIMIT_BACKOFF = 60 * 60 * 1000 // 1 hour backoff when rate limited

// Fallback prices for common tokens
const FALLBACK_PRICES: Record<string, number> = {
  solana: 200,
  "usd-coin": 1.0,
  usdc: 1.0,
}

/**
 * Get the current USD price for a token
 * Uses CoinGecko API for price data
 */
export async function getTokenPrice(tokenMint: string): Promise<number> {
  // Check cache first
  const cached = priceCache.get(tokenMint)
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.price
  }

  if (Date.now() < rateLimitedUntil) {
    console.log(`[v0] Rate limited, using cached/fallback price for ${tokenMint}`)
    // Return cached price if available, otherwise fallback
    if (cached) return cached.price
    if (tokenMint === "SOL") return FALLBACK_PRICES.solana
    return 1.0 // Default to $1 for unknown tokens
  }

  // Special case for SOL
  if (tokenMint === "SOL") {
    const price = await fetchCoinGeckoPrice("solana")
    priceCache.set(tokenMint, { price, timestamp: Date.now() })
    return price
  }

  // Get token info from database
  const token = await getToken(tokenMint)
  if (!token) {
    throw new Error(`Token not found: ${tokenMint}`)
  }

  // If no CoinGecko ID, assume stablecoin at $1
  if (!token.coingecko_id) {
    console.log(`[v0] No CoinGecko ID for ${token.symbol}, assuming $1`)
    return 1.0
  }

  const price = await fetchCoinGeckoPrice(token.coingecko_id)
  priceCache.set(tokenMint, { price, timestamp: Date.now() })
  return price
}

/**
 * Fetch price from CoinGecko API
 */
async function fetchCoinGeckoPrice(coingeckoId: string): Promise<number> {
  try {
    const response = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${coingeckoId}&vs_currencies=usd`, {
      next: { revalidate: 1800 }, // Cache for 30 minutes
    })

    if (response.status === 429) {
      console.warn(`[v0] Rate limited by CoinGecko API for ${coingeckoId}, using fallback price`)
      rateLimitedUntil = Date.now() + RATE_LIMIT_BACKOFF

      // Return fallback price
      const fallbackPrice = FALLBACK_PRICES[coingeckoId]
      if (fallbackPrice) return fallbackPrice

      // If no fallback, throw error
      throw new Error(`Rate limited and no fallback price for ${coingeckoId}`)
    }

    if (!response.ok) {
      throw new Error(`CoinGecko API error: ${response.status}`)
    }

    const data = await response.json()
    const price = data[coingeckoId]?.usd

    if (!price) {
      throw new Error(`Price not found for ${coingeckoId}`)
    }

    return price
  } catch (error) {
    console.error(`[v0] Error fetching price for ${coingeckoId}:`, error)
    const fallbackPrice = FALLBACK_PRICES[coingeckoId]
    if (fallbackPrice) {
      console.log(`[v0] Using fallback price for ${coingeckoId}: $${fallbackPrice}`)
      return fallbackPrice
    }
    throw error
  }
}

/**
 * Convert USD amount to token amount
 */
export async function usdToTokenAmount(usdAmount: number, tokenMint: string, decimals: number): Promise<number> {
  const price = await getTokenPrice(tokenMint)
  const tokenAmount = usdAmount / price
  return tokenAmount
}

/**
 * Convert token amount to USD
 */
export async function tokenToUsdAmount(tokenAmount: number, tokenMint: string): Promise<number> {
  const price = await getTokenPrice(tokenMint)
  return tokenAmount * price
}

/**
 * Convert SOL amount to token amount
 */
export async function solToTokenAmount(solAmount: number, tokenMint: string, decimals: number): Promise<number> {
  // If already SOL, return as-is
  if (tokenMint === "SOL") {
    return solAmount
  }

  // Get both prices
  const solPrice = await getTokenPrice("SOL")
  const tokenPrice = await getTokenPrice(tokenMint)

  // Convert: SOL amount * SOL price = USD value, then USD value / token price = token amount
  const usdValue = solAmount * solPrice
  const tokenAmount = usdValue / tokenPrice

  return tokenAmount
}

/**
 * Convert token amount to SOL amount
 */
export async function tokenToSolAmount(tokenAmount: number, tokenMint: string): Promise<number> {
  // If already SOL, return as-is
  if (tokenMint === "SOL") {
    return tokenAmount
  }

  // Get both prices
  const solPrice = await getTokenPrice("SOL")
  const tokenPrice = await getTokenPrice(tokenMint)

  // Convert: token amount * token price = USD value, then USD value / SOL price = SOL amount
  const usdValue = tokenAmount * tokenPrice
  const solAmount = usdValue / solPrice

  return solAmount
}

/**
 * Get prices for multiple tokens at once
 */
export async function getMultipleTokenPrices(tokenMints: string[]): Promise<Record<string, number>> {
  const prices: Record<string, number> = {}

  await Promise.all(
    tokenMints.map(async (mint) => {
      try {
        prices[mint] = await getTokenPrice(mint)
      } catch (error) {
        console.error(`[v0] Error fetching price for ${mint}:`, error)
        prices[mint] = 0
      }
    }),
  )

  return prices
}
