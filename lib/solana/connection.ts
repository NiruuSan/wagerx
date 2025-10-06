import { Connection, clusterApiUrl, LAMPORTS_PER_SOL, type ConnectionConfig } from "@solana/web3.js"

// Use devnet for development, mainnet-beta for production
const NETWORK = process.env.NEXT_PUBLIC_SOLANA_NETWORK || "devnet"

export function getSolanaConnection(): Connection {
  const endpoint =
    NETWORK === "mainnet-beta"
      ? process.env.NEXT_PUBLIC_SOLANA_RPC_URL || clusterApiUrl("mainnet-beta")
      : clusterApiUrl("devnet")

  const config: ConnectionConfig = {
    commitment: "confirmed",
    disableRetryOnRateLimit: true,
    // Don't provide wsEndpoint at all - this prevents WebSocket connection attempts
    httpHeaders: {
      "Content-Type": "application/json",
    },
  }

  const connection = new Connection(endpoint, config)

  // This is a workaround for the Solana web3.js library trying to use WebSockets
  // even when wsEndpoint is not provided
  if (typeof window !== "undefined") {
    // Client-side: suppress WebSocket errors
    const originalOnAccountChange = connection.onAccountChange
    connection.onAccountChange = function (...args: any[]) {
      try {
        return originalOnAccountChange.apply(this, args)
      } catch (error) {
        // Silently fail WebSocket subscriptions
        return 0
      }
    }
  }

  return connection
}

export function lamportsToSol(lamports: number): number {
  return lamports / LAMPORTS_PER_SOL
}

export function solToLamports(sol: number): number {
  return Math.floor(sol * LAMPORTS_PER_SOL)
}
