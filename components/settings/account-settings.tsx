"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useToast } from "@/hooks/use-toast"
import { deleteUserAccount } from "@/lib/settings/actions"
import { resetUserStats } from "@/lib/stats/actions"
import { Trash2, AlertTriangle, Shield, Ban, RotateCcw } from "lucide-react"
import { Badge } from "@/components/ui/badge"

interface AccountSettingsProps {
  profile: any
  stats: any
  onStatsReset?: () => void
}

export function AccountSettings({ profile, stats, onStatsReset }: AccountSettingsProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [isDeleting, setIsDeleting] = useState(false)
  const [isResetting, setIsResetting] = useState(false)

  const handleDeleteAccount = async () => {
    setIsDeleting(true)

    const { error } = await deleteUserAccount()

    if (error) {
      toast({
        title: "Error",
        description: error,
        variant: "destructive",
      })
      setIsDeleting(false)
    } else {
      toast({
        title: "Account Deleted",
        description: "Your account has been permanently deleted",
      })
      router.push("/")
    }
  }

  const handleResetStats = async () => {
    setIsResetting(true)

    const { error } = await resetUserStats()

    if (error) {
      toast({
        title: "Error",
        description: error,
        variant: "destructive",
      })
    } else {
      toast({
        title: "Stats Reset",
        description: "Your game statistics have been reset successfully",
      })
      // Refresh stats display
      if (onStatsReset) {
        onStatsReset()
      }
    }

    setIsResetting(false)
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Account Status</CardTitle>
          <CardDescription>View your account status and permissions</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium">Account Type</p>
              <p className="text-sm text-muted-foreground">{profile?.is_admin ? "Administrator" : "Standard User"}</p>
            </div>
            {profile?.is_admin && (
              <Badge variant="secondary">
                <Shield className="h-3 w-3 mr-1" />
                Admin
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium">Account Status</p>
              <p className="text-sm text-muted-foreground">{profile?.is_banned ? "Banned" : "Active"}</p>
            </div>
            {profile?.is_banned ? (
              <Badge variant="destructive">
                <Ban className="h-3 w-3 mr-1" />
                Banned
              </Badge>
            ) : (
              <Badge variant="default">Active</Badge>
            )}
          </div>

          {profile?.is_banned && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                <p className="font-medium">Your account has been banned</p>
                {profile.banned_reason && <p className="text-sm mt-1">Reason: {profile.banned_reason}</p>}
                {profile.banned_at && (
                  <p className="text-sm mt-1">Date: {new Date(profile.banned_at).toLocaleDateString()}</p>
                )}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Account Overview</CardTitle>
          <CardDescription>Summary of your account activity</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-sm text-muted-foreground">Total Games Played</span>
              <span className="text-sm font-medium">{stats?.totalGames || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-muted-foreground">Win Rate</span>
              <span className="text-sm font-medium">{stats?.winRate || 0}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-muted-foreground">Highest Score</span>
              <span className="text-sm font-medium">{stats?.highestScore || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-muted-foreground">Highest Round</span>
              <span className="text-sm font-medium">{stats?.highestRound || 0}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-orange-500/50">
        <CardHeader>
          <CardTitle className="text-orange-600">Reset Statistics</CardTitle>
          <CardDescription>Clear your game statistics and start fresh</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              This will reset all your game statistics including games played, wins, total wagered, and net profit. Your
              wallet balance will NOT be affected.
            </AlertDescription>
          </Alert>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                className="border-orange-500 text-orange-600 hover:bg-orange-50 bg-transparent"
                disabled={isResetting}
              >
                <RotateCcw className="h-4 w-4 mr-2" />
                Reset Stats
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reset your statistics?</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div>
                    <span className="text-sm text-muted-foreground">
                      This will permanently reset all your game statistics: total games, wins, win rate, wagered amount,
                      net profit, highest score, and highest round. Your wallet balance will remain unchanged.
                    </span>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleResetStats} className="bg-orange-600 text-white hover:bg-orange-700">
                  Yes, Reset Stats
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>

      <Card className="border-destructive/50">
        <CardHeader>
          <CardTitle className="text-destructive">Danger Zone</CardTitle>
          <CardDescription>Irreversible actions that affect your account</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              Deleting your account is permanent and cannot be undone. All your data, including game history, stats, and
              wallet information will be permanently deleted.
            </AlertDescription>
          </Alert>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" disabled={isDeleting}>
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Account
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div>
                    <span className="text-sm text-muted-foreground">
                      This action cannot be undone. This will permanently delete your account and remove all your data
                      including your profile, game history, statistics, wallet, and any remaining balance. Make sure to
                      withdraw your funds first!
                    </span>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDeleteAccount}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Yes, Delete My Account
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  )
}
