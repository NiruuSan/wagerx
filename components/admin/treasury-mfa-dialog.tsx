"use client"

import type React from "react"

import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Shield, AlertTriangle } from "lucide-react"
import { verifyAdminMFA } from "@/lib/admin/mfa-verification-actions"
import { useToast } from "@/hooks/use-toast"

interface TreasuryMFADialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onVerified: () => void
  hasMFA: boolean
}

export function TreasuryMFADialog({ open, onOpenChange, onVerified, hasMFA }: TreasuryMFADialogProps) {
  const [code, setCode] = useState("")
  const [isVerifying, setIsVerifying] = useState(false)
  const { toast } = useToast()

  const handleVerify = async () => {
    if (code.length !== 6) return

    setIsVerifying(true)
    const result = await verifyAdminMFA(code)

    if (result.success) {
      toast({
        title: "Verification Successful",
        description: "You can now view the treasury private key.",
      })
      setCode("")
      onVerified()
      onOpenChange(false)
    } else {
      toast({
        title: "Verification Failed",
        description: result.error || "Invalid verification code",
        variant: "destructive",
      })
    }
    setIsVerifying(false)
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && code.length === 6) {
      handleVerify()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            2FA Verification Required
          </DialogTitle>
          <DialogDescription>
            {hasMFA
              ? "Enter your 2FA code to view the treasury private key."
              : "You must enable 2FA before viewing the treasury private key."}
          </DialogDescription>
        </DialogHeader>

        {hasMFA ? (
          <div className="space-y-4 py-4">
            <Alert>
              <Shield className="h-4 w-4" />
              <AlertTitle>Security Check</AlertTitle>
              <AlertDescription>
                This is a sensitive operation. Please enter your authenticator code to continue.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label htmlFor="mfa-code">Verification Code</Label>
              <Input
                id="mfa-code"
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                onKeyPress={handleKeyPress}
                maxLength={6}
                className="text-center text-2xl tracking-widest font-mono"
                autoFocus
              />
              <p className="text-xs text-muted-foreground">Enter the 6-digit code from your authenticator app</p>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-4">
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>2FA Not Enabled</AlertTitle>
              <AlertDescription>
                You must enable two-factor authentication in your account settings before you can view the treasury
                private key. This is a security requirement for all admins.
              </AlertDescription>
            </Alert>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {hasMFA ? (
            <Button onClick={handleVerify} disabled={code.length !== 6 || isVerifying}>
              {isVerifying ? "Verifying..." : "Verify"}
            </Button>
          ) : (
            <Button onClick={() => (window.location.href = "/settings")}>Go to Settings</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
