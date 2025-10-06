-- Add display_id column to profiles table
-- This will store the last 8 characters of the user's wallet public key
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS display_id TEXT UNIQUE;

-- Create index for faster lookups by display_id
CREATE INDEX IF NOT EXISTS idx_profiles_display_id ON profiles(display_id);

-- Populate display_id for existing users based on their wallet public keys
UPDATE profiles
SET display_id = RIGHT(wallets.public_key, 8)
FROM wallets
WHERE profiles.id = wallets.user_id
AND profiles.display_id IS NULL;

-- Add comment to explain the column
COMMENT ON COLUMN profiles.display_id IS 'Last 8 characters of user wallet public key, used as display identifier';
