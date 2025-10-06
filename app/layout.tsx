import type React from "react"
import type { Metadata } from "next"
import { Inter, JetBrains_Mono } from "next/font/google"
import "./globals.css"
import { Toaster } from "@/components/ui/toaster"
import { WebSocketErrorSuppressor } from "@/components/error-boundary/websocket-error-suppressor"
import { ThemeProvider } from "@/lib/theme/theme-context"
import { CurrencyProvider } from "@/lib/currency/context"

const inter = Inter({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: "Brick Breaker Pro - Skilled Gaming",
  description: "Play brick breaker and win real money",
    generator: 'v0.app'
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body className="antialiased">
        <WebSocketErrorSuppressor />
        <ThemeProvider>
          <CurrencyProvider>{children}</CurrencyProvider>
        </ThemeProvider>
        <Toaster />
      </body>
    </html>
  )
}
