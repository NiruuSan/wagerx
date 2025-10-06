"use server"

import { createClient } from "@/lib/supabase/server"
import { BET_AMOUNTS, calculateFeePercentage } from "./constants"
import { sendSolana, syncWalletBalanceForUser } from "@/lib/solana/transactions"

export async function getMyMatches() {
  const supabase = await createClient()

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    return { data: null, error: "Not authenticated" }
  }

  const { data: matches, error } = await supabase
    .from("matches")
    .select(`
      *,
      player1:profiles!matches_player1_id_fkey(username),
      player2:profiles!matches_player2_id_fkey(username),
      winner:profiles!matches_winner_id_fkey(username)
    `)
    .or(`player1_id.eq.${user.id},player2_id.eq.${user.id}`)
    .order("created_at", { ascending: false })

  if (error) {
    return { data: null, error: error.message }
  }

  const transformedMatches = matches.map((match) => ({
    ...match,
    player1_username: match.player1?.username,
    player2_username: match.player2?.username,
    winner_username: match.winner?.username,
  }))

  return { data: transformedMatches, error: null }
}

export async function getMatchById(matchId: string) {
  const supabase = await createClient()

  const { data: match, error } = await supabase
    .from("matches")
    .select(`
      *,
      player1:profiles!matches_player1_id_fkey(username),
      player2:profiles!matches_player2_id_fkey(username),
      winner:profiles!matches_winner_id_fkey(username)
    `)
    .eq("id", matchId)
    .single()

  if (error) {
    return { data: null, error: error.message }
  }

  const transformedMatch = {
    ...match,
    player1_username: match.player1?.username,
    player2_username: match.player2?.username,
    winner_username: match.winner?.username,
  }

  return { data: transformedMatch, error: null }
}

export async function createOrJoinMatch(betAmount: number, tokenMint = "SOL") {
  console.log("[v0] createOrJoinMatch called with bet:", betAmount, "token:", tokenMint)

  const supabase = await createClient()

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    return { data: null, error: "Not authenticated" }
  }

  // Validate bet amount is in predefined list
  if (!BET_AMOUNTS.includes(betAmount as any)) {
    return { data: null, error: "Invalid bet amount. Please select from predefined amounts." }
  }

  const feePercentage = calculateFeePercentage(betAmount)
  const feeAmount = betAmount * feePercentage
  const totalAmount = betAmount + feeAmount

  console.log("[v0] SOL Bet:", betAmount, "Fee %:", feePercentage, "Fee:", feeAmount, "Total:", totalAmount)

  // Check if user has sufficient balance
  const { data: wallet } = await supabase.from("wallets").select("*").eq("user_id", user.id).single()

  if (!wallet) {
    return { data: null, error: "Wallet not found" }
  }

  if (Number(wallet.balance) < totalAmount) {
    return {
      data: null,
      error: `Insufficient balance. You need ${totalAmount.toFixed(4)} SOL (${betAmount.toFixed(4)} bet + ${feeAmount.toFixed(4)} fee)`,
    }
  }

  // Get treasury wallet
  const { data: treasury } = await supabase.from("treasury").select("*").single()

  if (!treasury?.public_key) {
    return { data: null, error: "Treasury wallet not configured" }
  }

  console.log("[v0] Searching for existing waiting matches with bet:", betAmount, "SOL")

  const { data: waitingMatches, error: searchError } = await supabase
    .from("matches")
    .select("*")
    .eq("bet_amount", betAmount) // Match by SOL amount
    .eq("status", "waiting")
    .is("player2_id", null)
    .neq("player1_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)

  console.log("[v0] Found waiting matches:", JSON.stringify(waitingMatches))

  if (waitingMatches && waitingMatches.length > 0) {
    // Found an existing match! Join as player2
    const existingMatch = waitingMatches[0]
    console.log("[v0] Joining existing match:", existingMatch.id, "as player2")

    const { signature, error: transferError } = await sendSolana(
      wallet.public_key,
      treasury.public_key,
      totalAmount,
      user.id,
      wallet.encrypted_private_key,
      true,
    )

    if (transferError || !signature) {
      console.error("[v0] Blockchain transfer failed:", transferError)
      return { data: null, error: `Blockchain transfer failed: ${transferError}` }
    }

    console.log("[v0] Blockchain transfer successful, signature:", signature)

    // Update SOL balance
    await supabase
      .from("wallets")
      .update({ balance: Number(wallet.balance) - totalAmount })
      .eq("user_id", user.id)

    // Update treasury balance
    await supabase
      .from("treasury")
      .update({
        balance: Number(treasury.balance) + totalAmount,
        total_deposits: Number(treasury.total_deposits) + totalAmount,
      })
      .eq("id", treasury.id)

    const { data: updatedMatch, error: updateError } = await supabase
      .from("matches")
      .update({
        player2_id: user.id,
        player2_wallet_address: wallet.public_key,
        player2_wallet_encrypted_key: wallet.encrypted_private_key,
        fee_amount: Number(existingMatch.fee_amount) + feeAmount,
      })
      .eq("id", existingMatch.id)
      .select()
      .single()

    if (updateError) {
      console.error("[v0] Match update error:", updateError)
      return { data: null, error: updateError.message }
    }

    console.log("[v0] Joined match as player2:", updatedMatch.id)

    await supabase.from("transactions").insert({
      user_id: user.id,
      wallet_id: wallet.id,
      type: "bet",
      amount: -totalAmount,
      status: "completed",
      transaction_hash: signature,
      completed_at: new Date().toISOString(),
    })

    await syncWalletBalanceForUser(user.id)

    return { data: { ...updatedMatch, isPlayer2: true }, error: null }
  }

  // No existing match found, create a new one as player1
  console.log("[v0] No waiting match found, creating new match as player1")

  const { signature, error: transferError } = await sendSolana(
    wallet.public_key,
    treasury.public_key,
    totalAmount,
    user.id,
    wallet.encrypted_private_key,
    true,
  )

  if (transferError || !signature) {
    console.error("[v0] Blockchain transfer failed:", transferError)
    return { data: null, error: `Blockchain transfer failed: ${transferError}` }
  }

  console.log("[v0] Blockchain transfer successful, signature:", signature)

  // Update SOL balance
  await supabase
    .from("wallets")
    .update({ balance: Number(wallet.balance) - totalAmount })
    .eq("user_id", user.id)

  // Update treasury balance
  await supabase
    .from("treasury")
    .update({
      balance: Number(treasury.balance) + totalAmount,
      total_deposits: Number(treasury.total_deposits) + totalAmount,
    })
    .eq("id", treasury.id)

  const { data: matchData, error: matchError } = await supabase
    .from("matches")
    .insert({
      bet_amount: betAmount, // SOL amount
      fee_amount: feeAmount,
      player1_id: user.id,
      player1_wallet_address: wallet.public_key,
      player1_wallet_encrypted_key: wallet.encrypted_private_key,
      status: "waiting",
    })
    .select()
    .single()

  if (matchError) {
    console.error("[v0] Match creation error:", matchError)
    return { data: null, error: matchError.message }
  }

  console.log("[v0] Match created:", matchData.id)

  await supabase.from("transactions").insert({
    user_id: user.id,
    wallet_id: wallet.id,
    type: "bet",
    amount: -totalAmount,
    status: "completed",
    transaction_hash: signature,
    completed_at: new Date().toISOString(),
  })

  await syncWalletBalanceForUser(user.id)

  return { data: { ...matchData, isPlayer2: false }, error: null }
}

export async function createMatchSubmission(betAmount: number) {
  // This function is now deprecated, use createOrJoinMatch instead
  return createOrJoinMatch(betAmount)
}

export async function createGameForMatch(matchId: string) {
  const supabase = await createClient()

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    return { data: null, error: "Not authenticated" }
  }

  // Get match details
  const { data: match, error: matchError } = await supabase.from("matches").select("*").eq("id", matchId).single()

  if (matchError || !match) {
    return { data: null, error: "Match not found" }
  }

  // Check if user is player1 or player2
  const isPlayer1 = match.player1_id === user.id
  const isPlayer2 = match.player2_id === user.id

  if (!isPlayer1 && !isPlayer2) {
    return { data: null, error: "You are not part of this match" }
  }

  // Create game
  const { data: game, error: gameError } = await supabase
    .from("games")
    .insert({
      user_id: user.id,
      status: "active",
      score: 0,
      round_reached: 1,
      balls_used: 1,
    })
    .select()
    .single()

  if (gameError) {
    return { data: null, error: gameError.message }
  }

  // Update match with game ID for the appropriate player
  if (isPlayer1) {
    await supabase.from("matches").update({ player1_game_id: game.id }).eq("id", matchId)
  } else {
    await supabase.from("matches").update({ player2_game_id: game.id }).eq("id", matchId)
  }

  return { data: game, error: null }
}

async function findAndPairMatch(
  supabase: any,
  currentMatchId: string,
  betAmount: number,
  currentUserId: string,
  currentScore: number,
  currentGameId: string,
) {
  console.log("[v0] Finding match to pair with bet amount:", betAmount)
  console.log("[v0] Current user ID:", currentUserId)
  console.log("[v0] Current match ID:", currentMatchId)

  // First, let's see ALL waiting matches
  const { data: allWaitingMatches, error: debugError } = await supabase
    .from("matches")
    .select("*")
    .eq("status", "waiting")
    .is("player2_id", null)

  console.log("[v0] All waiting matches:", JSON.stringify(allWaitingMatches))

  const { data: availableMatches, error } = await supabase
    .from("matches")
    .select("*")
    .eq("bet_amount", betAmount) // Match by SOL amount
    .eq("status", "waiting")
    .is("player2_id", null)
    .neq("player1_id", currentUserId)
    .neq("id", currentMatchId)
    .order("created_at", { ascending: true })
    .limit(1)

  console.log("[v0] Query filters - bet:", betAmount, "status: waiting, player2_id: null, player1_id !=", currentUserId)
  console.log("[v0] Available matches found:", JSON.stringify(availableMatches))

  if (error || !availableMatches || availableMatches.length === 0) {
    console.log("[v0] No waiting match found, current match will wait for opponent")
    console.log("[v0] Error:", error)
    return null
  }

  const opponentMatch = availableMatches[0]
  console.log("[v0] Found opponent match:", opponentMatch.id)

  // Determine winner
  const opponentScore = opponentMatch.player1_score
  let winnerId = null
  let isTie = false

  if (currentScore > opponentScore) {
    winnerId = currentUserId
  } else if (opponentScore > currentScore) {
    winnerId = opponentMatch.player1_id
  } else {
    isTie = true
  }

  console.log(
    "[v0] Match result - Current:",
    currentScore,
    "Opponent:",
    opponentScore,
    "Winner:",
    winnerId,
    "Tie:",
    isTie,
  )

  const payoutAmount = betAmount * 2

  // Update opponent's match to completed with player2 info
  await supabase
    .from("matches")
    .update({
      player2_id: currentUserId,
      player2_score: currentScore,
      player2_game_id: currentGameId,
      status: "completed",
      winner_id: winnerId,
      payout_amount: isTie ? betAmount : payoutAmount,
      completed_at: new Date().toISOString(),
    })
    .eq("id", opponentMatch.id)

  // Update current match to completed (mark as duplicate/paired)
  await supabase
    .from("matches")
    .update({
      player2_id: opponentMatch.player1_id,
      player2_score: opponentScore,
      player2_game_id: opponentMatch.player1_game_id,
      status: "completed",
      winner_id: winnerId,
      payout_amount: isTie ? betAmount : payoutAmount,
      completed_at: new Date().toISOString(),
    })
    .eq("id", currentMatchId)

  // Award payout
  if (isTie) {
    // Refund both players their bet amount (not including fee)
    const { data: currentWallet } = await supabase.from("wallets").select("*").eq("user_id", currentUserId).single()

    const { data: opponentWallet } = await supabase
      .from("wallets")
      .select("*")
      .eq("user_id", opponentMatch.player1_id)
      .single()

    if (currentWallet) {
      await supabase
        .from("wallets")
        .update({ balance: Number(currentWallet.balance) + betAmount })
        .eq("user_id", currentUserId)

      await supabase.from("transactions").insert({
        user_id: currentUserId,
        wallet_id: currentWallet.id,
        type: "payout",
        amount: betAmount,
        status: "completed",
        completed_at: new Date().toISOString(),
      })
    }

    if (opponentWallet) {
      await supabase
        .from("wallets")
        .update({ balance: Number(opponentWallet.balance) + betAmount })
        .eq("user_id", opponentMatch.player1_id)

      await supabase.from("transactions").insert({
        user_id: opponentMatch.player1_id,
        wallet_id: opponentWallet.id,
        type: "payout",
        amount: betAmount,
        status: "completed",
        completed_at: new Date().toISOString(),
      })
    }

    console.log("[v0] Tie - both players refunded:", betAmount)
    return { isTie: true, isWinner: false, payout: betAmount }
  } else if (winnerId) {
    // Award full payout to winner
    const { data: winnerWallet } = await supabase.from("wallets").select("*").eq("user_id", winnerId).single()

    if (winnerWallet) {
      await supabase
        .from("wallets")
        .update({ balance: Number(winnerWallet.balance) + payoutAmount })
        .eq("user_id", winnerId)

      await supabase.from("transactions").insert({
        user_id: winnerId,
        wallet_id: winnerWallet.id,
        type: "payout",
        amount: payoutAmount,
        status: "completed",
        completed_at: new Date().toISOString(),
      })
    }

    console.log("[v0] Winner paid:", winnerId, "Amount:", payoutAmount)
    return {
      isTie: false,
      isWinner: winnerId === currentUserId,
      payout: winnerId === currentUserId ? payoutAmount : 0,
    }
  }

  return null
}

async function processMatchPayoutInBackground(matchId: string) {
  try {
    console.log("[v0] Background payout processing started for match:", matchId)

    const supabase = await createClient()

    const { data: match, error: matchError } = await supabase.from("matches").select("*").eq("id", matchId).single()

    if (matchError || !match) {
      console.error("[v0] Match not found in background processing:", matchError)
      return
    }

    const { data: treasury, error: treasuryError } = await supabase
      .from("treasury")
      .select("id, public_key, encrypted_private_key, balance, total_withdrawals, user_id")
      .single()

    if (treasuryError || !treasury?.public_key || !treasury?.encrypted_private_key || !treasury?.user_id) {
      console.error("[v0] Treasury wallet not configured:", treasuryError)
      return
    }

    const betAmount = match.bet_amount
    const payoutAmount = betAmount * 2
    const isTie = !match.winner_id
    const winnerId = match.winner_id

    if (isTie) {
      // Refund both players their bet amount on blockchain
      console.log("[v0] Background: Processing tie refunds")

      let player1WalletAddress = match.player1_wallet_address
      let player2WalletAddress = match.player2_wallet_address

      if (!player1WalletAddress) {
        const { data: p1Wallet } = await supabase
          .from("wallets")
          .select("public_key")
          .eq("user_id", match.player1_id)
          .maybeSingle()
        player1WalletAddress = p1Wallet?.public_key
      }

      if (!player2WalletAddress) {
        const { data: p2Wallet } = await supabase
          .from("wallets")
          .select("public_key")
          .eq("user_id", match.player2_id)
          .maybeSingle()
        player2WalletAddress = p2Wallet?.public_key
      }

      if (player1WalletAddress) {
        const { signature, error: err1 } = await sendSolana(
          treasury.public_key,
          player1WalletAddress,
          betAmount,
          treasury.user_id,
          treasury.encrypted_private_key,
        )

        if (!err1 && signature) {
          const { data: p1Wallet } = await supabase
            .from("wallets")
            .select("id, balance")
            .eq("user_id", match.player1_id)
            .maybeSingle()

          if (p1Wallet) {
            await supabase
              .from("wallets")
              .update({ balance: Number(p1Wallet.balance) + betAmount })
              .eq("user_id", match.player1_id)

            await supabase.from("transactions").insert({
              user_id: match.player1_id,
              wallet_id: p1Wallet.id,
              type: "payout",
              amount: betAmount,
              status: "completed",
              transaction_hash: signature,
              completed_at: new Date().toISOString(),
            })
          }
          console.log("[v0] Background: Player1 refunded, signature:", signature)
        }
      }

      if (player2WalletAddress) {
        const { signature, error: err2 } = await sendSolana(
          treasury.public_key,
          player2WalletAddress,
          betAmount,
          treasury.user_id,
          treasury.encrypted_private_key,
        )

        if (!err2 && signature) {
          const { data: p2Wallet } = await supabase
            .from("wallets")
            .select("id, balance")
            .eq("user_id", match.player2_id)
            .maybeSingle()

          if (p2Wallet) {
            await supabase
              .from("wallets")
              .update({ balance: Number(p2Wallet.balance) + betAmount })
              .eq("user_id", match.player2_id)

            await supabase.from("transactions").insert({
              user_id: match.player2_id,
              wallet_id: p2Wallet.id,
              type: "payout",
              amount: betAmount,
              status: "completed",
              transaction_hash: signature,
              completed_at: new Date().toISOString(),
            })
          }
          console.log("[v0] Background: Player2 refunded, signature:", signature)
        }
      }

      await supabase
        .from("treasury")
        .update({
          balance: Number(treasury.balance) - betAmount * 2,
          total_withdrawals: Number(treasury.total_withdrawals) + betAmount * 2,
        })
        .eq("id", treasury.id)

      await Promise.all([syncWalletBalanceForUser(match.player1_id), syncWalletBalanceForUser(match.player2_id)])

      console.log("[v0] Background: Tie refunds completed")
    } else if (winnerId) {
      console.log("[v0] Background: Processing winner payout for:", winnerId)

      const isPlayer1Winner = winnerId === match.player1_id
      let winnerWalletAddress = isPlayer1Winner ? match.player1_wallet_address : match.player2_wallet_address

      if (!winnerWalletAddress) {
        const { data: winnerWallet } = await supabase
          .from("wallets")
          .select("public_key")
          .eq("user_id", winnerId)
          .maybeSingle()
        winnerWalletAddress = winnerWallet?.public_key
      }

      if (!winnerWalletAddress) {
        console.error("[v0] Background: Winner wallet not found for:", winnerId)
        return
      }

      const { signature, error: transferError } = await sendSolana(
        treasury.public_key,
        winnerWalletAddress,
        payoutAmount,
        treasury.user_id,
        treasury.encrypted_private_key,
      )

      if (transferError || !signature) {
        console.error("[v0] Background: Failed to send payout:", transferError)
        return
      }

      const { data: winnerWallet } = await supabase
        .from("wallets")
        .select("id, balance")
        .eq("user_id", winnerId)
        .maybeSingle()

      if (winnerWallet) {
        const newBalance = Number(winnerWallet.balance) + payoutAmount
        await supabase.from("wallets").update({ balance: newBalance }).eq("user_id", winnerId)

        await supabase.from("transactions").insert({
          user_id: winnerId,
          wallet_id: winnerWallet.id,
          type: "payout",
          amount: payoutAmount,
          status: "completed",
          transaction_hash: signature,
          completed_at: new Date().toISOString(),
        })
      }

      const newTreasuryBalance = Number(treasury.balance) - payoutAmount
      await supabase
        .from("treasury")
        .update({
          balance: newTreasuryBalance,
          total_withdrawals: Number(treasury.total_withdrawals) + payoutAmount,
        })
        .eq("id", treasury.id)

      await syncWalletBalanceForUser(winnerId)

      console.log("[v0] Background: Winner payout completed, signature:", signature)
    }
  } catch (error) {
    console.error("[v0] Background payout processing error:", error)
  }
}

export async function completeMatchGame(matchId: string, gameId: string, finalScore: number, roundReached: number) {
  console.log("[v0] Completing match game:", matchId, "Score:", finalScore, "Round:", roundReached)

  const supabase = await createClient()

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    return { data: null, error: "Not authenticated" }
  }

  const { data: match, error: matchError } = await supabase.from("matches").select("*").eq("id", matchId).single()

  if (matchError || !match) {
    console.error("[v0] Match not found:", matchError)
    return { data: null, error: "Match not found" }
  }

  const isPlayer1 = match.player1_id === user.id
  const isPlayer2 = match.player2_id === user.id

  if (!isPlayer1 && !isPlayer2) {
    console.error("[v0] User not part of match")
    return { data: null, error: "You are not part of this match" }
  }

  if (match.status === "completed") {
    console.log("[v0] Match already completed, returning existing result")
    const isWinner = match.winner_id === user.id
    const isTie = !match.winner_id
    return {
      data: {
        matchCompleted: true,
        isPaired: true,
        isWinner,
        isTie,
        payout: isWinner ? match.payout_amount : isTie ? match.bet_amount : 0, // Using bet_amount directly (SOL)
      },
      error: null,
    }
  }

  await supabase
    .from("games")
    .update({
      status: "completed",
      score: finalScore,
      round_reached: roundReached,
      ended_at: new Date().toISOString(),
    })
    .eq("id", gameId)

  console.log("[v0] Game status updated to completed with round:", roundReached)

  if (isPlayer1) {
    await supabase.from("matches").update({ player1_score: finalScore }).eq("id", matchId)
    console.log("[v0] Player1 score submitted:", finalScore)
  } else {
    await supabase.from("matches").update({ player2_score: finalScore }).eq("id", matchId)
    console.log("[v0] Player2 score submitted:", finalScore)
  }

  const { data: updatedMatch } = await supabase.from("matches").select("*").eq("id", matchId).single()

  if (!updatedMatch) {
    console.error("[v0] Failed to refresh match data")
    return { data: null, error: "Failed to refresh match data" }
  }

  console.log("[v0] Updated match data:", {
    player1_score: updatedMatch.player1_score,
    player2_score: updatedMatch.player2_score,
    player2_id: updatedMatch.player2_id,
  })

  if (updatedMatch.player2_id && updatedMatch.player1_score !== null && updatedMatch.player2_score !== null) {
    console.log("[v0] Both players have submitted scores, determining winner...")

    let winnerId = null
    let isTie = false

    if (updatedMatch.player1_score > updatedMatch.player2_score) {
      winnerId = updatedMatch.player1_id
    } else if (updatedMatch.player2_score > updatedMatch.player1_score) {
      winnerId = updatedMatch.player2_id
    } else {
      isTie = true
    }

    console.log(
      "[v0] Match result - Player1:",
      updatedMatch.player1_score,
      "Player2:",
      updatedMatch.player2_score,
      "Winner:",
      winnerId,
      "Tie:",
      isTie,
    )

    await supabase
      .from("matches")
      .update({
        status: "completed",
        winner_id: winnerId,
        payout_amount: isTie ? updatedMatch.bet_amount : updatedMatch.bet_amount * 2,
        completed_at: new Date().toISOString(),
      })
      .eq("id", matchId)

    console.log("[v0] Match status updated to completed")

    processMatchPayoutInBackground(matchId).catch((error) => {
      console.error("[v0] Background payout processing failed:", error)
    })

    return {
      data: {
        matchCompleted: true,
        isPaired: true,
        isWinner: winnerId === user.id,
        isTie,
        payout: winnerId === user.id ? updatedMatch.bet_amount * 2 : isTie ? updatedMatch.bet_amount : 0, // Using bet_amount directly (SOL)
      },
      error: null,
    }
  } else {
    console.log("[v0] Waiting for other player to submit their score...")
    console.log("[v0] Player2 exists:", !!updatedMatch.player2_id)
    console.log("[v0] Player1 score:", updatedMatch.player1_score)
    console.log("[v0] Player2 score:", updatedMatch.player2_score)

    return {
      data: {
        matchCompleted: true,
        isPaired: !!updatedMatch.player2_id,
        isWinner: false,
        isTie: false,
        payout: 0,
        waitingForOpponent: true,
      },
      error: null,
    }
  }
}
