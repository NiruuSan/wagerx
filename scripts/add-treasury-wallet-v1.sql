-- Add wallet fields to treasury table
ALTER TABLE treasury
ADD COLUMN IF NOT EXISTS public_key TEXT,
ADD COLUMN IF NOT EXISTS encrypted_private_key TEXT;
