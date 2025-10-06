import { Button } from "@/components/ui/button"
import Link from "next/link"
import { createClient } from "@/lib/supabase/server"

export default async function Home() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return (
    <main className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      <div className="text-center space-y-6 max-w-2xl">
        <h1 className="text-5xl font-bold mb-4">Brick Breaker Pro</h1>
        <p className="text-xl text-muted-foreground mb-8">
          Test your skills in this challenging brick breaker game. Play with Solana and win big!
        </p>

        <div className="flex gap-4 justify-center">
          {user ? (
            <>
              <Button asChild size="lg">
                <Link href="/dashboard">Dashboard</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/matches">Play Now</Link>
              </Button>
            </>
          ) : (
            <>
              <Button asChild size="lg">
                <Link href="/auth/sign-up">Get Started</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/auth/login">Login</Link>
              </Button>
            </>
          )}
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
          <div className="p-6 border rounded-lg">
            <h3 className="font-semibold mb-2">Play to Earn</h3>
            <p className="text-sm text-muted-foreground">Bet Solana on your games and win based on your performance</p>
          </div>
          <div className="p-6 border rounded-lg">
            <h3 className="font-semibold mb-2">Skill-Based</h3>
            <p className="text-sm text-muted-foreground">Your success depends on your skill, not luck</p>
          </div>
          <div className="p-6 border rounded-lg">
            <h3 className="font-semibold mb-2">Instant Payouts</h3>
            <p className="text-sm text-muted-foreground">Win and get paid instantly to your wallet</p>
          </div>
        </div>
      </div>
    </main>
  )
}
