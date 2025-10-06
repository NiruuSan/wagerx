// Utility for managing game seeds
// This is used to track seeds for game reproducibility and validation

export function saveGameSeed(seed: number): void {
  // Store the seed for potential validation or debugging
  // In a production environment, this could be sent to analytics or stored in a database
  if (typeof window !== "undefined") {
    // Store in session storage for debugging purposes
    sessionStorage.setItem("lastGameSeed", seed.toString())
  }
}

export function getLastGameSeed(): number | null {
  if (typeof window !== "undefined") {
    const seed = sessionStorage.getItem("lastGameSeed")
    return seed ? Number.parseInt(seed, 10) : null
  }
  return null
}
