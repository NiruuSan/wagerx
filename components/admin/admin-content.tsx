"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { UsersManagement } from "./users-management"
import { MatchesManagement } from "./matches-management"
import { TreasuryManagement } from "./treasury-management"
import { WalletChecker } from "./wallet-checker"
import { GameConfigManagement } from "./game-config-management"
import { TokenManagement } from "./token-management"
import { useRouter } from "next/navigation"
import { Navbar } from "@/components/navbar/navbar"

interface AdminContentProps {
  user: {
    id: string
    email?: string
  }
}

export function AdminContent({ user }: AdminContentProps) {
  const [activeTab, setActiveTab] = useState("users")
  const router = useRouter()

  return (
    <div className="min-h-screen bg-background">
      <Navbar
        user={user}
        title="Admin Dashboard"
        subtitle="Manage users, matches, and treasury"
        showBackButton
        backHref="/dashboard"
      />

      <div className="container mx-auto p-6 space-y-6">
        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-6">
            <TabsTrigger value="users">Users</TabsTrigger>
            <TabsTrigger value="matches">Matches</TabsTrigger>
            <TabsTrigger value="treasury">Treasury</TabsTrigger>
            <TabsTrigger value="tokens">Tokens</TabsTrigger>
            <TabsTrigger value="wallet-checker">Wallet Checker</TabsTrigger>
            <TabsTrigger value="game-config">Game Config</TabsTrigger>
          </TabsList>

          <TabsContent value="users" className="space-y-4">
            <UsersManagement />
          </TabsContent>

          <TabsContent value="matches" className="space-y-4">
            <MatchesManagement />
          </TabsContent>

          <TabsContent value="treasury" className="space-y-4">
            <TreasuryManagement />
          </TabsContent>

          <TabsContent value="tokens" className="space-y-4">
            <TokenManagement />
          </TabsContent>

          <TabsContent value="wallet-checker" className="space-y-4">
            <WalletChecker />
          </TabsContent>

          <TabsContent value="game-config" className="space-y-4">
            <GameConfigManagement />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
