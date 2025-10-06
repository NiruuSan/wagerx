"use client"

import { useState, useEffect } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Plus, Coins, AlertCircle } from "lucide-react"
import {
  getAllTokens,
  addToken,
  updateTokenStatus,
  isTokenSystemInitialized,
  type SupportedToken,
} from "@/lib/tokens/actions"
import { useToast } from "@/hooks/use-toast"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

export function TokenManagement() {
  const [tokens, setTokens] = useState<SupportedToken[]>([])
  const [loading, setLoading] = useState(true)
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isInitialized, setIsInitialized] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    checkInitialization()
  }, [])

  async function checkInitialization() {
    try {
      const initialized = await isTokenSystemInitialized()
      setIsInitialized(initialized)
      if (initialized) {
        loadTokens()
      } else {
        setLoading(false)
      }
    } catch (error) {
      setLoading(false)
    }
  }

  async function loadTokens() {
    try {
      const data = await getAllTokens()
      setTokens(data)
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load tokens",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleAddToken(formData: FormData) {
    try {
      const newToken = {
        mint_address: formData.get("mint_address") as string,
        symbol: formData.get("symbol") as string,
        name: formData.get("name") as string,
        decimals: Number.parseInt(formData.get("decimals") as string),
        logo_url: formData.get("logo_url") as string,
        coingecko_id: formData.get("coingecko_id") as string,
      }

      await addToken(newToken)
      toast({
        title: "Success",
        description: "Token added successfully",
      })
      setIsAddDialogOpen(false)
      loadTokens()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to add token",
        variant: "destructive",
      })
    }
  }

  async function handleToggleStatus(mintAddress: string, currentStatus: boolean) {
    try {
      await updateTokenStatus(mintAddress, !currentStatus)
      toast({
        title: "Success",
        description: `Token ${!currentStatus ? "enabled" : "disabled"}`,
      })
      loadTokens()
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update token status",
        variant: "destructive",
      })
    }
  }

  if (loading) {
    return <div className="text-center py-8">Loading tokens...</div>
  }

  if (!isInitialized) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold">Token Management</h2>
          <p className="text-muted-foreground">Manage supported tokens for betting</p>
        </div>
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Token System Not Initialized</AlertTitle>
          <AlertDescription>
            The multi-token system requires database tables that haven't been created yet.
            <br />
            <br />
            Please run the migration script:{" "}
            <code className="bg-muted px-2 py-1 rounded">023_add_multi_token_support.sql</code>
            <br />
            <br />
            You can run it from the Scripts section in the admin panel or by clicking the "Run Script" button in the v0
            interface.
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Token Management</h2>
          <p className="text-muted-foreground">Manage supported tokens for betting</p>
        </div>
        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Add Token
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Token</DialogTitle>
              <DialogDescription>Add a new token to support for betting on the platform</DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleAddToken(new FormData(e.currentTarget))
              }}
              className="space-y-4"
            >
              <div>
                <Label htmlFor="mint_address">Mint Address</Label>
                <Input
                  id="mint_address"
                  name="mint_address"
                  placeholder="Token mint address or 'SOL' for native SOL"
                  required
                />
              </div>
              <div>
                <Label htmlFor="symbol">Symbol</Label>
                <Input id="symbol" name="symbol" placeholder="e.g., USDC, BONK" required />
              </div>
              <div>
                <Label htmlFor="name">Name</Label>
                <Input id="name" name="name" placeholder="e.g., USD Coin" required />
              </div>
              <div>
                <Label htmlFor="decimals">Decimals</Label>
                <Input id="decimals" name="decimals" type="number" placeholder="e.g., 9 for SOL, 6 for USDC" required />
              </div>
              <div>
                <Label htmlFor="logo_url">Logo URL (optional)</Label>
                <Input id="logo_url" name="logo_url" placeholder="https://..." />
              </div>
              <div>
                <Label htmlFor="coingecko_id">CoinGecko ID (optional)</Label>
                <Input id="coingecko_id" name="coingecko_id" placeholder="e.g., solana, usd-coin" />
              </div>
              <Button type="submit" className="w-full">
                Add Token
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4">
        {tokens.map((token) => (
          <Card key={token.id} className="p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                {token.logo_url ? (
                  <img
                    src={token.logo_url || "/placeholder.svg"}
                    alt={token.symbol}
                    className="h-10 w-10 rounded-full"
                  />
                ) : (
                  <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                    <Coins className="h-5 w-5" />
                  </div>
                )}
                <div>
                  <h3 className="font-semibold">
                    {token.name} ({token.symbol})
                  </h3>
                  <p className="text-sm text-muted-foreground">{token.mint_address}</p>
                  <p className="text-xs text-muted-foreground">Decimals: {token.decimals}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <Label htmlFor={`status-${token.id}`}>Active</Label>
                  <Switch
                    id={`status-${token.id}`}
                    checked={token.is_active}
                    onCheckedChange={() => handleToggleStatus(token.mint_address, token.is_active)}
                  />
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
