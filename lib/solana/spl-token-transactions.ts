"use server"

import {
  Connection,
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
  Keypair,
  ComputeBudgetProgram,
} from "@solana/web3.js"
import {
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
  createTransferInstruction,
} from "@solana/spl-token"
import { decryptPrivateKey } from "@/lib/security/encryption"
import "server-only"

const RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com"

/**
 * Get SPL token balance for a wallet address using only @solana/web3.js
 * This avoids the bigint_buffer native module dependency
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

/**
 * Send SPL tokens from one account to another
 */
export async function sendSPLToken(
  fromPublicKey: string,
  toPublicKey: string,
  amount: number,
  tokenMint: string,
  userId: string,
  encryptedPrivateKey: string,
  fastConfirmation = false,
): Promise<{ signature: string | null; error: string | null }> {
  try {
    console.log(`[v0] Sending ${amount} tokens (mint: ${tokenMint}) from ${fromPublicKey} to ${toPublicKey}`)

    const connection = new Connection(RPC_URL, fastConfirmation ? "confirmed" : "finalized")

    const privateKeyString = await decryptPrivateKey(encryptedPrivateKey, userId)
    const privateKeyArray = JSON.parse(privateKeyString)
    const fromKeypair = Keypair.fromSecretKey(new Uint8Array(privateKeyArray))

    const fromPubkey = new PublicKey(fromPublicKey)
    const toPubkey = new PublicKey(toPublicKey)
    const mintPubkey = new PublicKey(tokenMint)

    // Get associated token accounts
    const fromTokenAccount = await getAssociatedTokenAddress(mintPubkey, fromPubkey)

    const toTokenAccount = await getAssociatedTokenAddress(mintPubkey, toPubkey)

    // Check if recipient token account exists
    const toAccountInfo = await connection.getAccountInfo(toTokenAccount)

    const transaction = new Transaction()

    // Add compute budget for priority
    transaction.add(
      ComputeBudgetProgram.setComputeUnitPrice({
        microLamports: 50000,
      }),
    )

    // Create recipient token account if it doesn't exist
    if (!toAccountInfo) {
      console.log("[v0] Creating associated token account for recipient")
      transaction.add(
        createAssociatedTokenAccountInstruction(
          fromPubkey, // payer
          toTokenAccount, // associated token account
          toPubkey, // owner
          mintPubkey, // mint
        ),
      )
    }

    // Add transfer instruction
    transaction.add(
      createTransferInstruction(
        fromTokenAccount, // source
        toTokenAccount, // destination
        fromPubkey, // owner
        BigInt(Math.floor(amount * Math.pow(10, 9))), // amount (assuming 9 decimals, adjust based on token)
      ),
    )

    // Get recent blockhash
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash(
      fastConfirmation ? "confirmed" : "finalized",
    )
    transaction.recentBlockhash = blockhash
    transaction.feePayer = fromPubkey

    // Sign and send transaction
    transaction.sign(fromKeypair)

    const signature = await connection.sendRawTransaction(transaction.serialize(), {
      skipPreflight: false,
      maxRetries: 3,
    })

    console.log(`[v0] SPL token transaction sent: ${signature}`)

    // Confirm transaction
    const confirmation = await connection.confirmTransaction(
      {
        signature,
        blockhash,
        lastValidBlockHeight,
      },
      fastConfirmation ? "confirmed" : "finalized",
    )

    if (confirmation.value.err) {
      console.error("[v0] SPL token transaction failed:", confirmation.value.err)
      return { signature: null, error: `Transaction failed: ${confirmation.value.err}` }
    }

    console.log(`[v0] SPL token transaction confirmed: ${signature}`)
    return { signature, error: null }
  } catch (error) {
    console.error("[v0] SPL token transfer error:", error)
    return { signature: null, error: error instanceof Error ? error.message : "Unknown error" }
  }
}

/**
 * Get or create associated token account for a user
 */
export async function getOrCreateTokenAccount(
  userPublicKey: string,
  tokenMint: string,
  payerPrivateKey: string,
  payerUserId: string,
): Promise<{ tokenAccount: string | null; error: string | null }> {
  try {
    const connection = new Connection(RPC_URL, "confirmed")

    const userPubkey = new PublicKey(userPublicKey)
    const mintPubkey = new PublicKey(tokenMint)

    // Get associated token address
    const tokenAccount = await getAssociatedTokenAddress(mintPubkey, userPubkey)

    // Check if account exists
    const accountInfo = await connection.getAccountInfo(tokenAccount)

    if (accountInfo) {
      console.log("[v0] Token account already exists:", tokenAccount.toBase58())
      return { tokenAccount: tokenAccount.toBase58(), error: null }
    }

    // Create the account
    console.log("[v0] Creating token account for user:", userPublicKey)

    const payerKeyString = await decryptPrivateKey(payerPrivateKey, payerUserId)
    const payerKeyArray = JSON.parse(payerKeyString)
    const payerKeypair = Keypair.fromSecretKey(new Uint8Array(payerKeyArray))

    const transaction = new Transaction().add(
      createAssociatedTokenAccountInstruction(
        payerKeypair.publicKey, // payer
        tokenAccount, // associated token account
        userPubkey, // owner
        mintPubkey, // mint
      ),
    )

    const signature = await sendAndConfirmTransaction(connection, transaction, [payerKeypair])

    console.log("[v0] Token account created:", tokenAccount.toBase58(), "Signature:", signature)

    return { tokenAccount: tokenAccount.toBase58(), error: null }
  } catch (error) {
    console.error("[v0] Error creating token account:", error)
    return { tokenAccount: null, error: error instanceof Error ? error.message : "Unknown error" }
  }
}
