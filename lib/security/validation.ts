import { z } from "zod"

export const usernameSchema = z
  .string()
  .min(3, "Username must be at least 3 characters")
  .max(20, "Username must be less than 20 characters")
  .regex(/^[a-zA-Z0-9_-]+$/, "Username can only contain letters, numbers, underscores, and hyphens")

export const emailSchema = z.string().email("Invalid email address")

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number")

export const betAmountSchema = z
  .number()
  .positive("Bet amount must be positive")
  .max(1000, "Bet amount cannot exceed 1000 SOL")
  .refine((val) => val >= 0.001, "Minimum bet is 0.001 SOL")

export const solanaAddressSchema = z
  .string()
  .length(44, "Invalid Solana address length")
  .regex(/^[1-9A-HJ-NP-Za-km-z]{44}$/, "Invalid Solana address format")

export const matchIdSchema = z.string().uuid("Invalid match ID")

export const scoreSchema = z.number().int().min(0, "Score must be non-negative").max(1000000, "Score too high")

export const roundSchema = z.number().int().min(1, "Round must be at least 1").max(1000, "Round too high")

// Sanitize user input to prevent XSS
export function sanitizeInput(input: string): string {
  return input
    .replace(/[<>]/g, "") // Remove < and >
    .replace(/javascript:/gi, "") // Remove javascript: protocol
    .replace(/on\w+=/gi, "") // Remove event handlers
    .trim()
}

// Validate and sanitize username
export function validateUsername(username: string): { valid: boolean; error?: string; sanitized?: string } {
  try {
    const sanitized = sanitizeInput(username)
    usernameSchema.parse(sanitized)
    return { valid: true, sanitized }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { valid: false, error: error.errors[0].message }
    }
    return { valid: false, error: "Invalid username" }
  }
}

// Validate email
export function validateEmail(email: string): { valid: boolean; error?: string } {
  try {
    emailSchema.parse(email)
    return { valid: true }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { valid: false, error: error.errors[0].message }
    }
    return { valid: false, error: "Invalid email" }
  }
}

// Validate password
export function validatePassword(password: string): { valid: boolean; error?: string } {
  try {
    passwordSchema.parse(password)
    return { valid: true }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { valid: false, error: error.errors[0].message }
    }
    return { valid: false, error: "Invalid password" }
  }
}
