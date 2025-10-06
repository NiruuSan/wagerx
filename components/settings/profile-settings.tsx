"use client"

import type React from "react"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import { updateUsername } from "@/lib/settings/actions"
import { User, Hash, Calendar } from "lucide-react"

interface ProfileSettingsProps {
  profile: any
  onUpdate: () => void
}

export function ProfileSettings({ profile, onUpdate }: ProfileSettingsProps) {
  const { toast } = useToast()
  const [username, setUsername] = useState(profile?.username || "")
  const [isUpdating, setIsUpdating] = useState(false)

  const handleUpdateUsername = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsUpdating(true)

    const { error } = await updateUsername(username)

    if (error) {
      toast({
        title: "Error",
        description: error,
        variant: "destructive",
      })
    } else {
      toast({
        title: "Success",
        description: "Username updated successfully",
      })
      onUpdate()
    }

    setIsUpdating(false)
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Profile Information</CardTitle>
          <CardDescription>Update your profile details and public information</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <form onSubmit={handleUpdateUsername} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="pl-9"
                    placeholder="Enter username"
                  />
                </div>
                <Button type="submit" disabled={isUpdating || username === profile?.username}>
                  {isUpdating ? "Updating..." : "Update"}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Your username is visible to other players. Must be 3-20 characters.
              </p>
            </div>
          </form>

          <div className="space-y-2">
            <Label>Display ID</Label>
            <div className="relative">
              <Hash className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input value={profile?.display_id || "Not set"} disabled className="pl-9" />
            </div>
            <p className="text-xs text-muted-foreground">
              Your unique display ID based on your wallet address. This cannot be changed.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Member Since</Label>
            <div className="relative">
              <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : "Unknown"}
                disabled
                className="pl-9"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Account Statistics</CardTitle>
          <CardDescription>Your gaming performance and activity</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Total Games</p>
              <p className="text-2xl font-bold">{profile?.total_games || 0}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Total Wins</p>
              <p className="text-2xl font-bold">{profile?.total_wins || 0}</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Total Wagered</p>
              <p className="text-2xl font-bold">{Number(profile?.total_wagered || 0).toFixed(4)} SOL</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Net Profit</p>
              <p
                className={`text-2xl font-bold ${Number(profile?.net_profit || 0) >= 0 ? "text-green-500" : "text-red-500"}`}
              >
                {Number(profile?.net_profit || 0).toFixed(4)} SOL
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
