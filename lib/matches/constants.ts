// Predefined bet amounts in SOL
export const BET_AMOUNTS = [100, 75, 50, 25, 20, 15, 10, 5, 1, 0.1, 0.05, 0.01, 0.005, 0.001] as const

/**
 * Calculate platform fee based on bet amount
 * - Below 20 SOL: 15% fee
 * - 20-100 SOL: Progressive decrease from 15% to 5%
 * - 100 SOL and above: 5% fee
 */
export function calculateFeePercentage(betAmount: number): number {
  if (betAmount < 20) {
    return 0.15 // 15% for bets below 20 SOL
  } else if (betAmount >= 100) {
    return 0.05 // 5% for bets 100 SOL and above
  } else {
    // Linear interpolation between 20 SOL (15%) and 100 SOL (5%)
    const progress = (betAmount - 20) / (100 - 20)
    return 0.15 - progress * 0.1 // Decrease from 15% to 5%
  }
}

// Legacy constant for backwards compatibility (uses 15% as default)
export const FEE_PERCENTAGE = 0.15
