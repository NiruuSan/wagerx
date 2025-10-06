"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Shield, ShieldCheck, Trash2, Copy, Check } from "lucide-react"
import { enrollMFA, verifyMFAEnrollment, unenrollMFA, listMFAFactors } from "@/lib/auth/mfa-actions"
import { useToast } from "@/hooks/use-toast"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

interface Factor {
  id: string
  friendly_name: string
  factor_type: string
  status: string
  created_at: string
}

export function MFASettings() {
  const [factors, setFactors] = useState<Factor[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [showEnrollDialog, setShowEnrollDialog] = useState(false)
  const [enrollmentData, setEnrollmentData] = useState<{
    factorId: string
    qrCode: string
    secret: string
    uri: string
  } | null>(null)
  const [verificationCode, setVerificationCode] = useState("")
  const [isVerifying, setIsVerifying] = useState(false)
  const [factorToDelete, setFactorToDelete] = useState<string | null>(null)
  const [copiedSecret, setCopiedSecret] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    loadFactors()
  }, [])

  const loadFactors = async () => {
    setIsLoading(true)
    const result = await listMFAFactors()
    if (result.error) {
      toast({
        title: "Error",
        description: result.error,
        variant: "destructive",
      })
    } else {
      setFactors(result.factors)
    }
    setIsLoading(false)
  }

  const handleStartEnrollment = async () => {
    const result = await enrollMFA()
    if (result.error) {
      toast({
        title: "Error",
        description: result.error,
        variant: "destructive",
      })
    } else {
      setEnrollmentData({
        factorId: result.factorId!,
        qrCode: result.qrCode!,
        secret: result.secret!,
        uri: result.uri!,
      })
      setShowEnrollDialog(true)
    }
  }

  const handleVerifyEnrollment = async () => {
    if (!enrollmentData || !verificationCode) return

    setIsVerifying(true)
    const result = await verifyMFAEnrollment(enrollmentData.factorId, verificationCode)

    if (result.error) {
      toast({
        title: "Verification Failed",
        description: result.error,
        variant: "destructive",
      })
    } else {
      toast({
        title: "2FA Enabled",
        description: "Two-factor authentication has been successfully enabled.",
      })
      setShowEnrollDialog(false)
      setEnrollmentData(null)
      setVerificationCode("")
      loadFactors()
    }
    setIsVerifying(false)
  }

  const handleUnenroll = async (factorId: string) => {
    const result = await unenrollMFA(factorId)
    if (result.error) {
      toast({
        title: "Error",
        description: result.error,
        variant: "destructive",
      })
    } else {
      toast({
        title: "2FA Disabled",
        description: "Two-factor authentication has been disabled.",
      })
      loadFactors()
    }
    setFactorToDelete(null)
  }

  const copySecret = () => {
    if (enrollmentData) {
      navigator.clipboard.writeText(enrollmentData.secret)
      setCopiedSecret(true)
      setTimeout(() => setCopiedSecret(false), 2000)
      toast({
        title: "Copied",
        description: "Secret key copied to clipboard",
      })
    }
  }

  const hasMFA = factors.some((f) => f.status === "verified")

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {hasMFA ? (
                <ShieldCheck className="h-5 w-5 text-green-600" />
              ) : (
                <Shield className="h-5 w-5 text-muted-foreground" />
              )}
              <CardTitle>Two-Factor Authentication</CardTitle>
            </div>
            {hasMFA && <Badge variant="secondary">Enabled</Badge>}
          </div>
          <CardDescription>
            Add an extra layer of security to your account by requiring a verification code from your authenticator app
            when signing in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : factors.length === 0 ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Two-factor authentication is not enabled. Enable it to secure your account with an authenticator app
                like Google Authenticator, Authy, or 1Password.
              </p>
              <Button onClick={handleStartEnrollment}>
                <Shield className="mr-2 h-4 w-4" />
                Enable 2FA
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Active Authenticators</Label>
                {factors.map((factor) => (
                  <div key={factor.id} className="flex items-center justify-between rounded-lg border p-3">
                    <div className="flex items-center gap-3">
                      <ShieldCheck className="h-4 w-4 text-green-600" />
                      <div>
                        <p className="text-sm font-medium">{factor.friendly_name}</p>
                        <p className="text-xs text-muted-foreground">
                          Added {new Date(factor.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setFactorToDelete(factor.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Enrollment Dialog */}
      <Dialog open={showEnrollDialog} onOpenChange={setShowEnrollDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set Up Two-Factor Authentication</DialogTitle>
            <DialogDescription>
              Scan the QR code with your authenticator app, then enter the verification code below.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {enrollmentData && (
              <>
                <div className="flex justify-center p-4 bg-white rounded-lg">
                  <img src={enrollmentData.qrCode || "/placeholder.svg"} alt="QR Code" className="w-48 h-48" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Can't scan? Enter this code manually:</Label>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 rounded bg-muted px-3 py-2 text-xs font-mono">{enrollmentData.secret}</code>
                    <Button variant="outline" size="sm" onClick={copySecret}>
                      {copiedSecret ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="verification-code">Verification Code</Label>
                  <Input
                    id="verification-code"
                    placeholder="000000"
                    value={verificationCode}
                    onChange={(e) => setVerificationCode(e.target.value)}
                    maxLength={6}
                  />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowEnrollDialog(false)
                setEnrollmentData(null)
                setVerificationCode("")
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleVerifyEnrollment} disabled={isVerifying || verificationCode.length !== 6}>
              {isVerifying ? "Verifying..." : "Enable 2FA"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!factorToDelete} onOpenChange={() => setFactorToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disable Two-Factor Authentication?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove two-factor authentication from your account. You will only need your password to sign in.
              You can enable it again at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => factorToDelete && handleUnenroll(factorToDelete)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Disable 2FA
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
