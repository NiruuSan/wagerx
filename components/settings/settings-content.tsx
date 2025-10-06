"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ProfileSettings } from "./profile-settings"
import { SecuritySettings } from "./security-settings"
import { AccountSettings } from "./account-settings"
import { getUserProfile } from "@/lib/settings/actions"
import { getUserStats } from "@/lib/stats/actions"
import { Navbar } from "@/components/navbar/navbar"

interface SettingsContentProps {
  user: {
    id: string
    email?: string
  }
  initialData?: {
    profile: any | null
    stats: any | null
  }
}

export function SettingsContent({ user, initialData }: SettingsContentProps) {
  const router = useRouter()
  const [profile, setProfile] = useState<any>(initialData?.profile || null)
  const [stats, setStats] = useState<any>(initialData?.stats || null)
  const [isLoading, setIsLoading] = useState(!initialData)

  useEffect(() => {
    if (!initialData) {
      loadData()
    }
  }, [])

  const loadData = async () => {
    setIsLoading(true)

    const [profileResult, statsResult] = await Promise.all([getUserProfile(), getUserStats()])

    if (profileResult.data) {
      setProfile(profileResult.data)
    }

    if (statsResult.data) {
      setStats(statsResult.data)
    }

    setIsLoading(false)
  }

  const handleStatsReset = async () => {
    const { data: statsData } = await getUserStats()
    if (statsData) {
      setStats(statsData)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar
        user={user}
        title="Settings"
        subtitle="Manage your account settings and preferences"
        showBackButton
        backHref="/dashboard"
      />

      <main className="container mx-auto px-4 py-8 max-w-4xl">
        <Tabs defaultValue="profile" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="profile">Profile</TabsTrigger>
            <TabsTrigger value="security">Security</TabsTrigger>
            <TabsTrigger value="account">Account</TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="space-y-6">
            <ProfileSettings profile={profile} onUpdate={loadData} />
          </TabsContent>

          <TabsContent value="security" className="space-y-6">
            <SecuritySettings email={profile?.email} />
          </TabsContent>

          <TabsContent value="account" className="space-y-6">
            <AccountSettings profile={profile} stats={stats} onStatsReset={handleStatsReset} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}
