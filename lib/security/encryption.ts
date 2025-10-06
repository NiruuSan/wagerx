"use server"

import "server-only"
import crypto from "crypto"

const ALGORITHM = "aes-256-gcm"
const IV_LENGTH = 16
const SALT_LENGTH = 64
const TAG_LENGTH = 16
const ITERATIONS = 100000

// Derive encryption key from user ID using PBKDF2
function deriveKey(userId: string, salt: Buffer): Buffer {
  return crypto.pbkdf2Sync(userId, salt, ITERATIONS, 32, "sha512")
}

export async function encryptPrivateKey(privateKey: string, userId: string): Promise<string> {
  // Generate random salt and IV
  const salt = crypto.randomBytes(SALT_LENGTH)
  const iv = crypto.randomBytes(IV_LENGTH)

  // Derive key from userId
  const key = deriveKey(userId, salt)

  // Create cipher
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)

  // Encrypt
  let encrypted = cipher.update(privateKey, "utf8", "hex")
  encrypted += cipher.final("hex")

  // Get auth tag
  const tag = cipher.getAuthTag()

  // Combine salt + iv + tag + encrypted data
  const combined = Buffer.concat([salt, iv, tag, Buffer.from(encrypted, "hex")])

  return combined.toString("base64")
}

export async function decryptPrivateKey(encryptedData: string, userId: string): Promise<string> {
  // Decode from base64
  const combined = Buffer.from(encryptedData, "base64")

  // Extract components
  const salt = combined.subarray(0, SALT_LENGTH)
  const iv = combined.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH)
  const tag = combined.subarray(SALT_LENGTH + IV_LENGTH, SALT_LENGTH + IV_LENGTH + TAG_LENGTH)
  const encrypted = combined.subarray(SALT_LENGTH + IV_LENGTH + TAG_LENGTH)

  // Derive key
  const key = deriveKey(userId, salt)

  // Create decipher
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)

  // Decrypt
  let decrypted = decipher.update(encrypted.toString("hex"), "hex", "utf8")
  decrypted += decipher.final("utf8")

  return decrypted
}
