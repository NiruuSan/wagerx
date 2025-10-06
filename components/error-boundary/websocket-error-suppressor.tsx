"use client"

import { useEffect } from "react"

export function WebSocketErrorSuppressor() {
  useEffect(() => {
    // These errors don't affect functionality since we use HTTP-only polling
    const originalConsoleError = console.error

    console.error = (...args: any[]) => {
      // Filter out WebSocket-related errors from Solana
      const errorMessage = args[0]?.toString() || ""

      if (
        errorMessage.includes("ws error") ||
        errorMessage.includes("WebSocket") ||
        errorMessage.includes("rpc-websockets")
      ) {
        // Silently ignore WebSocket errors
        return
      }

      // Pass through all other errors
      originalConsoleError.apply(console, args)
    }

    // Also suppress unhandled promise rejections related to WebSocket
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason?.toString() || ""

      if (reason.includes("ws error") || reason.includes("WebSocket") || reason.includes("rpc-websockets")) {
        event.preventDefault()
        return
      }
    }

    window.addEventListener("unhandledrejection", handleUnhandledRejection)

    return () => {
      console.error = originalConsoleError
      window.removeEventListener("unhandledrejection", handleUnhandledRejection)
    }
  }, [])

  return null
}
