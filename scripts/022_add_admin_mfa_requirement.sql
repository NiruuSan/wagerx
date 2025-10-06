-- Add column to track if admin has verified MFA for sensitive operations
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS last_mfa_verification TIMESTAMP WITH TIME ZONE;

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_profiles_last_mfa_verification 
ON profiles(last_mfa_verification) 
WHERE is_admin = TRUE;

-- Add comment
COMMENT ON COLUMN profiles.last_mfa_verification IS 'Timestamp of last MFA verification for sensitive admin operations';
