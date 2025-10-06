import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { SettingsContent } from "@/components/settings/settings-content"
import { getUserProfile } from "@/lib/settings/actions"
import { getUserStats } from "@/lib/stats/actions"

export default async function SettingsPage() {
  const supabase = await createClient()

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    redirect("/auth/login")
  }

  const [profileResult, statsResult] = await Promise.all([getUserProfile(), getUserStats()])

  return (
    <SettingsContent
      user={user}
      initialData={{
        profile: profileResult.data || null,
        stats: statsResult.data || null,
      }}
    />
  )
}
