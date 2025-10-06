"use server"

import { Connection, PublicKey } from "@solana/web3.js"
import "server-only"

const RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com"

/**
 * Get SPL token balance for a wallet address using only @solana/web3.js
 * This avoids the bigint_buffer native module dependency from @solana/spl-token
 */
export async function getTokenBalance(
  ownerPublicKey: string,
  tokenMint: string,
): Promise<{ balance: number; decimals: number; error?: string }> {
  try {
    const connection = new Connection(RPC_URL, "confirmed")
    const ownerPubkey = new PublicKey(ownerPublicKey)
    const mintPubkey = new PublicKey(tokenMint)

    const tokenAccounts = await connection.getParsedTokenAccountsByOwner(ownerPubkey, {
      mint: mintPubkey,
    })

    if (tokenAccounts.value.length === 0) {
      console.log(`[v0] Token account doesn't exist for ${tokenMint}, balance is 0`)
      return { balance: 0, decimals: 9 }
    }

    // Get the first token account (there should only be one associated token account per mint)
    const tokenAccount = tokenAccounts.value[0]
    const parsedInfo = tokenAccount.account.data.parsed.info

    const balance = parsedInfo.tokenAmount.uiAmount || 0
    const decimals = parsedInfo.tokenAmount.decimals

    console.log(`[v0] Token balance for ${tokenMint}: ${balance}`)
    return { balance, decimals }
  } catch (error) {
    console.error("[v0] Error getting token balance:", error)
    return { balance: 0, decimals: 9, error: error instanceof Error ? error.message : "Unknown error" }
  }
}
