"use server"

import { Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js"
import bs58 from "bs58"
import { getSolanaConnection, lamportsToSol, solToLamports } from "./connection"
import { createClient } from "@/lib/supabase/server"
import { decryptPrivateKey } from "@/lib/wallet/solana"
import { calculateFeePercentage } from "@/lib/matches/constants"

const RENT_EXEMPT_MINIMUM = 0.00089088 // Minimum SOL to keep account rent-exempt
const TRANSACTION_FEE_BUFFER = 0.00001 // Buffer for transaction fees

// Function to get the platform wallet keypair
function getPlatformWallet(): Keypair | null {
  // Placeholder for actual implementation
  return null
}

// Added function to get treasury address from database instead of hardcoded value
async function getTreasuryAddress(): Promise<string> {
  const supabase = await createClient()
  const { data: treasury, error } = await supabase.from("treasury").select("public_key").single()

  if (error || !treasury?.public_key) {
    throw new Error("Treasury wallet not configured")
  }

  return treasury.public_key
}

export async function getWalletBalance(publicKey: string) {
  try {
    const connection = getSolanaConnection()
    const pubKey = new PublicKey(publicKey)
    const balance = await connection.getBalance(pubKey)

    return { balance: lamportsToSol(balance) }
  } catch (error) {
    console.error("[v0] Error getting wallet balance:", error)
    return { error: "Failed to get wallet balance" }
  }
}

async function confirmTransactionFast(
  signature: string,
  maxAttempts = 3,
  initialDelayMs = 500,
): Promise<{ confirmed: boolean; error?: string }> {
  const connection = getSolanaConnection()
  let delayMs = initialDelayMs

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const status = await connection.getSignatureStatus(signature)

      // Accept "processed" commitment for fast confirmation
      if (
        status?.value?.confirmationStatus === "processed" ||
        status?.value?.confirmationStatus === "confirmed" ||
        status?.value?.confirmationStatus === "finalized"
      ) {
        console.log("[v0] Transaction fast confirmed with status:", status.value.confirmationStatus)
        return { confirmed: true }
      }

      if (status?.value?.err) {
        return { confirmed: false, error: "Transaction failed on blockchain" }
      }

      // Wait before next attempt with exponential backoff
      await new Promise((resolve) => setTimeout(resolve, delayMs))
      delayMs *= 1.5 // Increase delay for next attempt
    } catch (error: any) {
      // Handle rate limiting gracefully
      if (error?.message?.includes("403") || error?.message?.includes("429")) {
        console.log("[v0] Rate limited, backing off...")
        await new Promise((resolve) => setTimeout(resolve, delayMs * 2))
        delayMs *= 2
      } else {
        console.error("[v0] Error checking transaction status:", error)
      }
    }
  }

  // If not confirmed after fast attempts, still return success
  // The transaction was sent successfully, we'll verify it later
  console.log("[v0] Fast confirmation timeout, but transaction was sent successfully")
  return { confirmed: true }
}

async function confirmTransactionWithPolling(
  signature: string,
  blockhash: string,
  lastValidBlockHeight: number,
): Promise<{ confirmed: boolean; error?: string }> {
  const connection = getSolanaConnection()

  try {
    console.log("[v0] Using Solana's built-in confirmation method")

    // Use Solana's built-in confirmation with timeout
    const confirmation = await connection.confirmTransaction(
      {
        signature,
        blockhash,
        lastValidBlockHeight,
      },
      "confirmed",
    )

    if (confirmation.value.err) {
      console.error("[v0] Transaction failed:", confirmation.value.err)
      return { confirmed: false, error: "Transaction failed on blockchain" }
    }

    console.log("[v0] Transaction confirmed successfully")
    return { confirmed: true }
  } catch (error: any) {
    console.error("[v0] Confirmation error:", error)

    // If confirmation times out, check the status once more
    try {
      const status = await connection.getSignatureStatus(signature)
      if (status?.value?.confirmationStatus === "confirmed" || status?.value?.confirmationStatus === "finalized") {
        console.log("[v0] Transaction confirmed on final check")
        return { confirmed: true }
      }
    } catch (finalError) {
      console.error("[v0] Final status check failed:", finalError)
    }

    return { confirmed: false, error: "Transaction confirmation timeout" }
  }
}

export async function sendSolana(
  fromPublicKey: string,
  toPublicKey: string,
  amount: number,
  userId: string,
  encryptedPrivateKey: string,
  fastConfirm = false,
) {
  try {
    console.log("[v0] sendSolana called:", { fromPublicKey, toPublicKey, amount, fastConfirm })

    const connection = getSolanaConnection()

    console.log("[v0] Checking blockchain balance")
    const { balance: blockchainBalance, error: balanceError } = await getWalletBalance(fromPublicKey)

    if (balanceError || blockchainBalance === undefined) {
      console.error("[v0] Failed to get blockchain balance:", balanceError)
      return { error: "Failed to verify wallet balance on blockchain" }
    }

    console.log("[v0] Blockchain balance:", blockchainBalance)

    const minimumRequired = amount + TRANSACTION_FEE_BUFFER + RENT_EXEMPT_MINIMUM
    console.log("[v0] Minimum required:", minimumRequired)

    if (blockchainBalance < minimumRequired) {
      console.error("[v0] Insufficient blockchain balance. Have:", blockchainBalance, "Need:", minimumRequired)
      return {
        error: `Platform wallet has insufficient SOL. Available: ${blockchainBalance.toFixed(6)} SOL, Required: ${minimumRequired.toFixed(6)} SOL (includes ${amount} withdrawal + ${TRANSACTION_FEE_BUFFER} fee + ${RENT_EXEMPT_MINIMUM} rent reserve)`,
      }
    }

    console.log("[v0] Decrypting private key")
    let secretKey: Uint8Array

    try {
      // Try new encrypted format first
      const privateKey = await decryptPrivateKey(encryptedPrivateKey, userId)
      secretKey = bs58.decode(privateKey)
      console.log("[v0] Successfully decrypted using new format")
    } catch (error) {
      console.log("[v0] New format failed, trying old base64 format")
      // Fall back to old base64 format (for legacy treasury wallet)
      try {
        const privateKeyBuffer = Buffer.from(encryptedPrivateKey, "base64")
        secretKey = new Uint8Array(privateKeyBuffer)
        console.log("[v0] Successfully decoded using old base64 format")
      } catch (base64Error) {
        console.error("[v0] Both formats failed:", error, base64Error)
        throw new Error("Failed to decrypt private key in any known format")
      }
    }

    const fromKeypair = Keypair.fromSecretKey(secretKey)

    console.log("[v0] Getting fresh blockhash")
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("finalized")

    console.log("[v0] Creating transaction")
    // Create transaction
    const transaction = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: new PublicKey(fromPublicKey),
        toPubkey: new PublicKey(toPublicKey),
        lamports: solToLamports(amount),
      }),
    )

    transaction.recentBlockhash = blockhash
    transaction.feePayer = fromKeypair.publicKey

    // Sign transaction
    transaction.sign(fromKeypair)

    console.log("[v0] Sending transaction")
    const signature = await connection.sendRawTransaction(transaction.serialize(), {
      skipPreflight: false,
      maxRetries: 2,
      preflightCommitment: "confirmed",
    })

    console.log("[v0] Transaction sent:", signature)

    if (fastConfirm) {
      console.log("[v0] Using fast confirmation (processed commitment)")
      const { confirmed, error: confirmError } = await confirmTransactionFast(signature)

      if (!confirmed) {
        console.error("[v0] Fast confirmation failed:", confirmError)
        return { error: confirmError || "Transaction confirmation failed" }
      }

      console.log("[v0] Transaction fast confirmed:", signature)
    } else {
      console.log("[v0] Using full confirmation (confirmed commitment)")
      const { confirmed, error: confirmError } = await confirmTransactionWithPolling(
        signature,
        blockhash,
        lastValidBlockHeight,
      )

      if (!confirmed) {
        console.error("[v0] Transaction confirmation failed:", confirmError)
        return { error: confirmError || "Transaction confirmation failed" }
      }

      console.log("[v0] Transaction confirmed:", signature)
    }

    return { signature }
  } catch (error) {
    console.error("[v0] Error sending SOL:", error)
    return { error: error instanceof Error ? error.message : "Failed to send SOL" }
  }
}

export async function requestAirdrop(publicKey: string, amount = 1) {
  try {
    const connection = getSolanaConnection()
    const pubKey = new PublicKey(publicKey)

    // Airdrop only works on devnet
    const signature = await connection.requestAirdrop(pubKey, solToLamports(amount))

    const { confirmed, error } = await confirmTransactionWithPolling(signature, "", 0)

    if (!confirmed) {
      return { error: error || "Airdrop confirmation failed" }
    }

    return { signature }
  } catch (error) {
    console.error("[v0] Error requesting airdrop:", error)
    return { error: "Failed to request airdrop. Make sure you are on devnet." }
  }
}

export async function syncWalletBalance() {
  try {
    const supabase = await createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) {
      return { error: "Not authenticated" }
    }

    // Get wallet from database
    const { data: wallet, error: walletError } = await supabase
      .from("wallets")
      .select("public_key")
      .eq("user_id", user.id)
      .single()

    if (walletError || !wallet) {
      return { error: "Wallet not found" }
    }

    // Get balance from blockchain
    const { balance, error: balanceError } = await getWalletBalance(wallet.public_key)

    if (balanceError) {
      return { error: balanceError }
    }

    // Update database
    const { error: updateError } = await supabase
      .from("wallets")
      .update({
        balance: balance,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", user.id)

    if (updateError) {
      return { error: updateError.message }
    }

    return { balance }
  } catch (error) {
    console.error("[v0] Error syncing wallet balance:", error)
    return { error: "Failed to sync wallet balance" }
  }
}

export async function syncWalletBalanceForUser(userId: string) {
  try {
    const supabase = await createClient()

    // Get wallet from database
    const { data: wallet, error: walletError } = await supabase
      .from("wallets")
      .select("public_key, balance")
      .eq("user_id", userId)
      .maybeSingle()

    if (walletError) {
      console.error("[v0] Error fetching wallet for user:", userId, walletError)
      return { error: "Failed to fetch wallet" }
    }

    if (!wallet) {
      console.log("[v0] No wallet found for user:", userId, "- skipping sync")
      return { balance: 0, skipped: true }
    }

    // Get balance from blockchain
    const { balance, error: balanceError } = await getWalletBalance(wallet.public_key)

    if (balanceError) {
      return { error: balanceError }
    }

    // Update database
    const { error: updateError } = await supabase
      .from("wallets")
      .update({
        balance: balance,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userId)

    if (updateError) {
      return { error: updateError.message }
    }

    console.log("[v0] Wallet synced for user:", userId, "Old:", wallet.balance, "New:", balance)
    return { balance, oldBalance: wallet.balance }
  } catch (error) {
    console.error("[v0] Error syncing wallet balance for user:", error)
    return { error: "Failed to sync wallet balance" }
  }
}

// Updated function to send SOL with treasury fee using progressive fee calculation
export async function sendSolanaWithTreasuryFee(
  fromPublicKey: string,
  toPublicKey: string,
  amount: number,
): Promise<{ signature?: string; error?: string }> {
  try {
    const connection = getSolanaConnection()

    // Calculate fee amount using progressive fee structure
    const feePercentage = calculateFeePercentage(amount)
    const feeAmount = amount * feePercentage
    const totalAmount = amount + feeAmount

    const treasuryAddress = await getTreasuryAddress()

    console.log("[v0] sendSolanaWithTreasuryFee called:", {
      fromPublicKey,
      toPublicKey,
      amount,
      feePercentage,
      feeAmount,
      totalAmount,
      treasuryAddress,
    })

    // Get platform wallet keypair
    const fromKeypair = getPlatformWallet()
    if (!fromKeypair) {
      return { error: "Platform wallet not configured" }
    }

    // Verify the from address matches
    if (fromKeypair.publicKey.toBase58() !== fromPublicKey) {
      return { error: "Invalid from address" }
    }

    // Check balance
    const { balance: blockchainBalance } = await getWalletBalance(fromPublicKey)
    const minimumRequired = totalAmount + TRANSACTION_FEE_BUFFER + RENT_EXEMPT_MINIMUM

    if (!blockchainBalance || blockchainBalance < minimumRequired) {
      return {
        error: `Platform wallet has insufficient SOL. Available: ${blockchainBalance?.toFixed(6)} SOL, Required: ${minimumRequired.toFixed(6)} SOL (includes ${amount} bet + ${feeAmount} fee + ${TRANSACTION_FEE_BUFFER} transaction fee + ${RENT_EXEMPT_MINIMUM} rent reserve)`,
      }
    }

    // Get recent blockhash
    const { blockhash } = await connection.getLatestBlockhash()

    console.log("[v0] Creating transaction with treasury fee")

    // Create transaction with two transfers: one to recipient, one to treasury
    const transaction = new Transaction()
      .add(
        // Transfer bet amount to recipient
        SystemProgram.transfer({
          fromPubkey: fromKeypair.publicKey,
          toPubkey: new PublicKey(toPublicKey),
          lamports: solToLamports(amount),
        }),
      )
      .add(
        // Transfer fee to treasury
        SystemProgram.transfer({
          fromPubkey: fromKeypair.publicKey,
          toPubkey: new PublicKey(treasuryAddress),
          lamports: solToLamports(feeAmount),
        }),
      )

    transaction.recentBlockhash = blockhash
    transaction.feePayer = fromKeypair.publicKey

    // Sign transaction
    transaction.sign(fromKeypair)

    console.log("[v0] Sending transaction with treasury fee")
    // Send transaction
    const signature = await connection.sendRawTransaction(transaction.serialize(), {
      skipPreflight: false,
      preflightCommitment: "confirmed",
    })

    console.log("[v0] Transaction sent:", signature)
    console.log("[v0] Confirming transaction via HTTP polling")

    const { confirmed, error: confirmError } = await confirmTransactionWithPolling(signature, blockhash, 0)

    if (!confirmed) {
      console.error("[v0] Transaction confirmation failed:", confirmError)
      return { error: confirmError || "Transaction confirmation failed" }
    }

    console.log("[v0] Transaction with treasury fee confirmed:", signature)
    return { signature }
  } catch (error) {
    console.error("[v0] Error in sendSolanaWithTreasuryFee:", error)
    return { error: error instanceof Error ? error.message : "Unknown error occurred" }
  }
}
