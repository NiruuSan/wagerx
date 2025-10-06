"use server"

import { PublicKey, SystemProgram, Transaction } from "@solana/web3.js"
import { getSolanaConnection, solToLamports } from "@/lib/solana/connection"
import { createClient } from "@/lib/supabase/server"
import { createTransaction } from "./actions"

// Get the platform's custodial wallet address
export async function getPlatformWalletAddress() {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: "Not authenticated" }
  }

  // Get user's custodial wallet (this is where deposits go)
  const { data: wallet, error: walletError } = await supabase
    .from("wallets")
    .select("public_key")
    .eq("user_id", user.id)
    .maybeSingle()

  if (walletError || !wallet) {
    return { error: "Wallet not found" }
  }

  return { data: wallet.public_key }
}

// Create a deposit transaction (user sends to platform wallet)
export async function createDepositTransaction(fromAddress: string, amount: number) {
  try {
    const connection = getSolanaConnection()

    // Get platform wallet address
    const { data: platformAddress, error } = await getPlatformWalletAddress()
    if (error || !platformAddress) {
      return { error: error || "Failed to get platform wallet" }
    }

    // Create transaction
    const transaction = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: new PublicKey(fromAddress),
        toPubkey: new PublicKey(platformAddress),
        lamports: solToLamports(amount),
      }),
    )

    // Get recent blockhash
    const { blockhash } = await connection.getLatestBlockhash()
    transaction.recentBlockhash = blockhash
    transaction.feePayer = new PublicKey(fromAddress)

    // Serialize transaction
    const serializedTransaction = transaction.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    })

    return {
      data: {
        transaction: Buffer.from(serializedTransaction).toString("base64"),
        platformAddress,
      },
    }
  } catch (error) {
    console.error("[v0] Error creating deposit transaction:", error)
    return { error: "Failed to create deposit transaction" }
  }
}

// Verify and record deposit
export async function verifyDeposit(signature: string, amount: number) {
  try {
    const connection = getSolanaConnection()

    // Verify transaction on blockchain
    const tx = await connection.getTransaction(signature, {
      commitment: "confirmed",
    })

    if (!tx) {
      return { error: "Transaction not found" }
    }

    // Update user's balance
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { error: "Not authenticated" }
    }

    // Get current wallet
    const { data: wallet, error: walletError } = await supabase
      .from("wallets")
      .select("balance")
      .eq("user_id", user.id)
      .maybeSingle()

    if (walletError || !wallet) {
      return { error: "Wallet not found" }
    }

    const newBalance = Number(wallet.balance) + amount

    // Update balance
    const { error: updateError } = await supabase
      .from("wallets")
      .update({
        balance: newBalance,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", user.id)

    if (updateError) {
      return { error: updateError.message }
    }

    // Record transaction
    await createTransaction("deposit", amount, signature)

    const { syncWalletBalance } = await import("@/lib/solana/transactions")
    await syncWalletBalance()

    return { data: { balance: newBalance } }
  } catch (error) {
    console.error("[v0] Error verifying deposit:", error)
    return { error: "Failed to verify deposit" }
  }
}

// Create withdrawal (platform sends to user's browser wallet)
export async function createWithdrawal(toAddress: string, amount: number) {
  try {
    const supabase = await createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { error: "Not authenticated" }
    }

    // Check balance
    const { data: wallet, error: walletError } = await supabase
      .from("wallets")
      .select("balance, public_key, encrypted_private_key")
      .eq("user_id", user.id)
      .maybeSingle()

    if (walletError || !wallet) {
      return { error: "Wallet not found" }
    }

    if (Number(wallet.balance) < amount) {
      return { error: "Insufficient balance" }
    }

    // Import sendSolana function
    const { sendSolana } = await import("@/lib/solana/transactions")

    // Send SOL from platform wallet to user's browser wallet
    const { signature, error: sendError } = await sendSolana(
      wallet.public_key,
      toAddress,
      amount,
      user.id,
      wallet.encrypted_private_key,
    )

    if (sendError || !signature) {
      return { error: sendError || "Failed to send transaction" }
    }

    // Update balance
    const newBalance = Number(wallet.balance) - amount
    const { error: updateError } = await supabase
      .from("wallets")
      .update({
        balance: newBalance,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", user.id)

    if (updateError) {
      return { error: updateError.message }
    }

    // Record transaction
    await createTransaction("withdrawal", amount, signature)

    const { syncWalletBalance } = await import("@/lib/solana/transactions")
    await syncWalletBalance()

    return { data: { signature, balance: newBalance } }
  } catch (error) {
    console.error("[v0] Error creating withdrawal:", error)
    return { error: error instanceof Error ? error.message : "Failed to create withdrawal" }
  }
}
