import { Keypair } from "@solana/web3.js"
import bs58 from "bs58"

// Generate a new Solana wallet keypair
export function generateWallet(): { publicKey: string; privateKey: string } {
  const keypair = Keypair.generate()

  return {
    publicKey: keypair.publicKey.toBase58(),
    privateKey: bs58.encode(keypair.secretKey),
  }
}

// Encrypt private key (simple encryption - in production use proper encryption)
export function encryptPrivateKey(privateKey: string, userId: string): string {
  // In production, use a proper encryption library like crypto-js or similar
  // This is a simplified version for demonstration
  const buffer = Buffer.from(privateKey)
  const userBuffer = Buffer.from(userId)

  const encrypted = Buffer.from(buffer.map((byte, i) => byte ^ userBuffer[i % userBuffer.length]))

  return encrypted.toString("base64")
}

// Decrypt private key
export function decryptPrivateKey(encryptedKey: string, userId: string): string {
  // In production, use a proper decryption library
  const buffer = Buffer.from(encryptedKey, "base64")
  const userBuffer = Buffer.from(userId)

  const decrypted = Buffer.from(buffer.map((byte, i) => byte ^ userBuffer[i % userBuffer.length]))

  return decrypted.toString()
}

// Validate Solana address
export function isValidSolanaAddress(address: string): boolean {
  try {
    const decoded = bs58.decode(address)
    return decoded.length === 32
  } catch {
    return false
  }
}
