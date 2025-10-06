"use client"

import { useRouter, usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { LogOut, Shield, Settings } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import Link from "next/link"
import { BalanceDisplay } from "./balance-display"
import { ThemeToggle } from "./theme-toggle"

interface NavbarProps {
  user: {
    id: string
    email?: string
  }
  isAdmin?: boolean
  title: string
  subtitle?: string
  showPlayButton?: boolean
  showAdminButton?: boolean
  showBackButton?: boolean
  backHref?: string
}

export function Navbar({
  user,
  isAdmin = false,
  title,
  subtitle,
  showPlayButton = false,
  showAdminButton = false,
  showBackButton = false,
  backHref = "/dashboard",
}: NavbarProps) {
  const router = useRouter()
  const pathname = usePathname()

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/auth/login")
  }

  return (
    <header className="border-b-4">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between gap-4">
          {/* Left: Title and subtitle */}
          <div className="flex-1">
            <h1 className="text-2xl font-bold">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>

          {/* Center: Balance Display */}
          <div className="flex-shrink-0">
            <BalanceDisplay />
          </div>

          {/* Right: Action buttons */}
          <div className="flex items-center gap-2 flex-1 justify-end">
            {showBackButton && (
              <Button variant="outline" asChild>
                <Link href={backHref}>Back</Link>
              </Button>
            )}

            {showPlayButton && (
              <Button asChild size="lg">
                <Link href="/matches">Play Game</Link>
              </Button>
            )}

            {showAdminButton && isAdmin && (
              <Button asChild size="lg" variant="secondary">
                <Link href="/admin">
                  <Shield className="h-4 w-4 mr-2" />
                  Admin Panel
                </Link>
              </Button>
            )}

            <ThemeToggle />

            <Button variant="ghost" size="icon" asChild>
              <Link href="/settings">
                <Settings className="h-5 w-5" />
              </Link>
            </Button>

            {pathname !== "/matches" && (
              <Button variant="outline" onClick={handleLogout}>
                <LogOut className="h-4 w-4 mr-2" />
                Logout
              </Button>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
