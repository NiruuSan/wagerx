"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { StatsCards } from "@/components/stats/stats-cards"
import { RecentGames } from "@/components/stats/recent-games"
import { Wallet } from "lucide-react"
import { createUserWallet, getUserWallet } from "@/lib/wallet/actions"
import { getUserStats, getRecentGames } from "@/lib/stats/actions"
import { useToast } from "@/hooks/use-toast"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Navbar } from "@/components/navbar/navbar"

interface DashboardContentProps {
  user: {
    id: string
    email?: string
  }
  isAdmin: boolean
  initialData?: {
    wallet: any | null
    stats: any | null
    recentGames: any[]
  }
}

export function DashboardContent({ user, isAdmin, initialData }: DashboardContentProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [wallet, setWallet] = useState<any>(initialData?.wallet || null)
  const [stats, setStats] = useState<any>(initialData?.stats || null)
  const [recentGames, setRecentGames] = useState<any[]>(initialData?.recentGames || [])
  const [loading, setLoading] = useState(!initialData)
  const [error, setError] = useState<string | null>(null)
  const [isGeneratingWallet, setIsGeneratingWallet] = useState(false)
  const [isDeletingWallet, setIsDeletingWallet] = useState(false)

  useEffect(() => {
    if (!initialData) {
      loadAllData()
    }
  }, [])

  const loadAllData = async () => {
    setLoading(true)
    setError(null)

    const { data: walletData, error: walletError } = await getUserWallet()

    if (walletError) {
      setError(walletError)
      setLoading(false)
      return
    }

    setWallet(walletData)

    if (walletData) {
      await Promise.all([loadStats(), loadRecentGames()])
    }

    setLoading(false)
  }

  const loadStats = async () => {
    const { data, error } = await getUserStats()
    if (!error && data) {
      setStats(data)
    }
  }

  const loadRecentGames = async () => {
    const { data, error } = await getRecentGames(5)
    if (!error && data) {
      setRecentGames(data)
    }
  }

  const handleGenerateWallet = async () => {
    setIsGeneratingWallet(true)
    setError(null)

    const { data: newWallet, error: createError } = await createUserWallet()

    if (createError) {
      setError(createError)
      toast({
        title: "Error",
        description: createError,
        variant: "destructive",
      })
      setIsGeneratingWallet(false)
      return
    }

    setWallet(newWallet)
    toast({
      title: "Success",
      description: "Your wallet has been generated successfully!",
    })
    setIsGeneratingWallet(false)
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/auth/login")
  }

  const handleDeleteWallet = async () => {
    setIsDeletingWallet(true)
    setError(null)

    const supabase = createClient()
    const { error: deleteError } = await supabase.from("wallets").delete().eq("user_id", user.id)

    if (deleteError) {
      setError(deleteError.message)
      toast({
        title: "Error",
        description: deleteError.message,
        variant: "destructive",
      })
      setIsDeletingWallet(false)
      return
    }

    setWallet(null)
    toast({
      title: "Success",
      description: "Your wallet has been deleted. You can now generate a new one.",
    })
    setIsDeletingWallet(false)
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="text-muted-foreground">Loading your dashboard...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center space-y-4">
          <p className="text-destructive">Failed to load wallet: {error}</p>
          <Button onClick={loadAllData}>Retry</Button>
        </div>
      </div>
    )
  }

  if (!wallet) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar
          user={user}
          isAdmin={isAdmin}
          title="Brick Breaker Pro"
          subtitle={user.email}
          showPlayButton
          showAdminButton
        />

        <main className="container mx-auto px-4 py-8">
          <Card>
            <CardHeader className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                <Wallet className="h-8 w-8 text-primary" />
              </div>
              <CardTitle>No Wallet Yet</CardTitle>
              <CardDescription>Generate your Solana wallet to start playing and earning rewards</CardDescription>
            </CardHeader>
            <CardContent className="flex justify-center">
              <Button size="lg" onClick={handleGenerateWallet} disabled={isGeneratingWallet}>
                {isGeneratingWallet ? "Generating..." : "Generate Wallet"}
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar
        user={user}
        isAdmin={isAdmin}
        title="Brick Breaker Pro"
        subtitle={user.email}
        showPlayButton
        showAdminButton
      />

      <main className="container mx-auto px-4 py-8">
        <div className="space-y-6">
          {stats && <StatsCards stats={stats} />}
          {recentGames && <RecentGames games={recentGames} />}
        </div>
      </main>
    </div>
  )
}
