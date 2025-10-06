import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { DashboardContent } from "@/components/dashboard/dashboard-content"
import { getUserWallet, getTransactionHistory } from "@/lib/wallet/actions"
import { getUserStats, getRecentGames } from "@/lib/stats/actions"

export default async function DashboardPage() {
  const supabase = await createClient()

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    redirect("/auth/login")
  }

  // Check if user is admin
  const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single()

  const [walletResult, transactionsResult, statsResult, recentGamesResult] = await Promise.all([
    getUserWallet(),
    getTransactionHistory(10),
    getUserStats(),
    getRecentGames(5),
  ])

  return (
    <DashboardContent
      user={user}
      isAdmin={profile?.is_admin || false}
      initialData={{
        wallet: walletResult.data || null,
        transactions: transactionsResult.data || [],
        stats: statsResult.data || null,
        recentGames: recentGamesResult.data || [],
      }}
    />
  )
}
