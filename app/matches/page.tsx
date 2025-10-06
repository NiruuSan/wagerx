import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { MatchesContent } from "@/components/matches/matches-content"
import { getMyMatches, getMatchById } from "@/lib/matches/actions"

export default async function MatchesPage({
  searchParams,
}: {
  searchParams: Promise<{ matchId?: string }>
}) {
  const supabase = await createClient()

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    redirect("/auth/login")
  }

  const params = await searchParams
  const matchId = params.matchId

  const initialData: { match?: any; matches?: any[] } = {}

  if (matchId) {
    const { data: matchData } = await getMatchById(matchId)
    if (matchData) {
      initialData.match = matchData
    }
  } else {
    const { data: matchesData } = await getMyMatches()
    if (matchesData) {
      initialData.matches = matchesData
    }
  }

  return <MatchesContent user={user} matchId={matchId} initialData={initialData} />
}
