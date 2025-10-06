"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { completeGame } from "@/lib/betting/actions"
import { completeMatchGame } from "@/lib/matches/actions"
import { useToast } from "@/hooks/use-toast"
import { useRouter } from "next/navigation"
import GameArea from "./brick-breaker/game-area"
import { useCurrency } from "@/lib/currency/context"
import { withdrawWinnings, getUserWallet } from "@/lib/wallet/actions"
import { Wallet } from "lucide-react"

interface GameConfigOverride {
  ballSpeed?: number
  ballLaunchDelayFrames?: number
  ballGatherSpeed?: number
  minBricksPerRound?: number
  maxBricksPerRound?: number
  brickSpawnRow?: number
  fastForwardThresholdSeconds?: number
  fastForwardMultiplier?: number
  physicsTimestep?: number
  maxFrameTime?: number
}

interface BettingGameContainerProps {
  gameId: string
  betAmount: number
  matchId?: string
  gameSeed: number
  userId: string
  previewMode?: boolean
  configOverride?: GameConfigOverride
  tokenSymbol?: string
}

export function BettingGameContainer({
  gameId,
  betAmount,
  matchId,
  gameSeed,
  userId,
  previewMode = false,
  configOverride,
  tokenSymbol = "SOL",
}: BettingGameContainerProps) {
  const { toast } = useToast()
  const router = useRouter()
  const { formatTokenAmount } = useCurrency()
  const [isCompleting, setIsCompleting] = useState(false)
  const [gameEnded, setGameEnded] = useState(false)
  const isSubmittingRef = useRef(false)

  const [totalBricksHit, setTotalBricksHit] = useState(0)
  const [isGameOver, setIsGameOver] = useState(false)
  const [walletBalance, setWalletBalance] = useState<number>(0)
  const [isWithdrawing, setIsWithdrawing] = useState(false)

  useEffect(() => {
    const loadWalletBalance = async () => {
      const { data: wallet } = await getUserWallet()
      if (wallet) {
        setWalletBalance(Number(wallet.balance))
      }
    }
    loadWalletBalance()
  }, [])

  const handleBricksHit = useCallback((count: number) => {
    setTotalBricksHit((prev) => prev + count)
  }, [])

  const handleGameRestart = useCallback(() => {
    setTotalBricksHit(0)
    setIsGameOver(false)
    setGameEnded(false)
    isSubmittingRef.current = false
  }, [])

  const handleEndGame = useCallback(async () => {
    if (previewMode) {
      handleGameRestart()
      return
    }

    if (gameEnded || isSubmittingRef.current) return

    isSubmittingRef.current = true
    setGameEnded(true)
    setIsCompleting(true)

    const validationData = (window as any).__gameValidationData || {}

    if (matchId) {
      const { data, error } = await completeMatchGame(matchId, gameId, totalBricksHit, validationData.roundReached || 1)

      if (error) {
        toast({
          title: "Error",
          description: error,
          variant: "destructive",
        })
        setGameEnded(false)
        isSubmittingRef.current = false
      } else if (data) {
        if (data.isPaired) {
          if (data.isWinner) {
            toast({
              title: "You Won!",
              description: `Congratulations! You won ${formatTokenAmount(data.payout || 0, tokenSymbol)}!`,
            })
            const { data: wallet } = await getUserWallet()
            if (wallet) {
              setWalletBalance(Number(wallet.balance))
            }
          } else if (data.isTie) {
            toast({
              title: "It's a Tie!",
              description: "Both players scored the same. Bets have been refunded.",
            })
          } else {
            toast({
              title: "You Lost",
              description: "Better luck next time!",
            })
          }
        } else {
          toast({
            title: "Score Submitted!",
            description: `Your score: ${totalBricksHit}. Waiting for another player to submit their score...`,
          })
        }
        router.push("/matches")
      }
    } else {
      const { data, error } = await completeGame(
        gameId,
        validationData.roundReached || 1,
        totalBricksHit,
        validationData.totalBallsEarned || 1,
        isGameOver ? "failed" : "completed",
        validationData.totalBallsEarned,
        validationData.boardClears,
        validationData.gameDurationMs,
      )

      if (error) {
        toast({
          title: "Error",
          description: error,
          variant: "destructive",
        })
        setGameEnded(false)
        isSubmittingRef.current = false
      } else if (data) {
        const title = data.payout > 0 ? "You Won!" : "Game Over"
        const description =
          data.payout > 0
            ? `You won ${formatTokenAmount(data.payout, tokenSymbol)} (${data.multiplier}x multiplier)!${data.validationMessage ? ` ${data.validationMessage}` : ""}`
            : "Better luck next time!"

        toast({
          title,
          description,
          variant: data.validationStatus === "suspicious" ? "default" : undefined,
        })

        const { data: wallet } = await getUserWallet()
        if (wallet) {
          setWalletBalance(Number(wallet.balance))
        }

        router.push("/dashboard")
      }
    }

    setIsCompleting(false)
  }, [
    gameEnded,
    matchId,
    gameId,
    totalBricksHit,
    isGameOver,
    toast,
    router,
    previewMode,
    handleGameRestart,
    tokenSymbol,
    formatTokenAmount,
  ])

  useEffect(() => {
    if (isGameOver && !gameEnded && !isSubmittingRef.current) {
      if (previewMode) {
        setTimeout(handleGameRestart, 1000)
      } else {
        handleEndGame()
      }
    }
  }, [isGameOver, gameEnded, handleEndGame, previewMode, handleGameRestart])

  const handleWithdraw = async () => {
    if (walletBalance <= 0) {
      toast({
        title: "No Balance",
        description: "You don't have any winnings to withdraw.",
        variant: "destructive",
      })
      return
    }

    setIsWithdrawing(true)

    const { data, error } = await withdrawWinnings(walletBalance)

    if (error) {
      toast({
        title: "Withdrawal Failed",
        description: error,
        variant: "destructive",
      })
      setIsWithdrawing(false)
      return
    }

    if (data) {
      toast({
        title: "Withdrawal Successful!",
        description: `${formatTokenAmount(data.amount, tokenSymbol)} has been withdrawn to ${data.publicKey.slice(0, 4)}...${data.publicKey.slice(-4)}`,
      })
      setWalletBalance(data.newBalance)
    }

    setIsWithdrawing(false)
  }

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start justify-center p-6">
      <div className="flex flex-col gap-4 items-center">
        <GameArea
          onBricksHit={handleBricksHit}
          onGameRestart={handleGameRestart}
          onGameOver={() => setIsGameOver(true)}
          gameId={gameId}
          userId={userId}
          gameSeed={gameSeed}
          configOverride={configOverride}
        />

        {isGameOver && !previewMode && (
          <div className="text-center mt-4">
            <p className="text-lg font-semibold text-destructive mb-2">Game Over!</p>
            <p className="text-sm text-muted-foreground">Calculating results...</p>
          </div>
        )}

        {!previewMode && (
          <Button
            onClick={handleEndGame}
            variant="outline"
            disabled={isCompleting || isGameOver}
            className="w-full max-w-md bg-transparent"
          >
            {isCompleting ? "Submitting Score..." : "Submit Score"}
          </Button>
        )}
      </div>

      <div className="space-y-4 min-w-[280px]">
        <div className="p-4 border rounded-lg bg-card">
          <h3 className="font-semibold mb-3">Game Stats</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Score:</span>
              <span className="font-semibold text-lg">{totalBricksHit}</span>
            </div>
          </div>
        </div>

        {!previewMode && (
          <div className="p-4 border rounded-lg bg-card">
            <h3 className="font-semibold mb-3 flex items-center gap-2">
              <Wallet className="h-4 w-4" />
              Wallet Balance
            </h3>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground text-sm">Available:</span>
                <span className="font-bold text-xl text-green-500">
                  {formatTokenAmount(walletBalance, tokenSymbol)}
                </span>
              </div>
              <Button
                onClick={handleWithdraw}
                disabled={isWithdrawing || walletBalance <= 0}
                className="w-full"
                variant={walletBalance > 0 ? "default" : "outline"}
              >
                {isWithdrawing ? "Processing..." : "Withdraw Winnings"}
              </Button>
              {walletBalance > 0 && (
                <p className="text-xs text-muted-foreground text-center">
                  Withdraw your winnings to your Solana wallet
                </p>
              )}
            </div>
          </div>
        )}

        {previewMode ? (
          <div className="p-4 border rounded-lg bg-card">
            <h3 className="font-semibold mb-3">Preview Mode</h3>
            <div className="text-sm text-muted-foreground">
              This is a live preview of the actual game. Changes to config will affect this game in real-time.
            </div>
          </div>
        ) : (
          <div className="p-4 border rounded-lg bg-card">
            <h3 className="font-semibold mb-3">Bet Info</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Bet Amount:</span>
                <span className="font-semibold">{formatTokenAmount(betAmount, tokenSymbol)}</span>
              </div>
              {matchId && (
                <>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Match Mode:</span>
                    <span className="font-semibold text-blue-500">Active</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Prize Pool:</span>
                    <span className="font-semibold text-green-500">
                      {formatTokenAmount(betAmount * 2, tokenSymbol)}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-2">
                    Submit your score to be matched with another player!
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
