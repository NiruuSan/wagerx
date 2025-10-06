-- Add timestamp to track when stats were last updated
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS stats_updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_profiles_stats_updated ON profiles(stats_updated_at);

-- Update existing profiles to have current timestamp
UPDATE profiles SET stats_updated_at = NOW() WHERE stats_updated_at IS NULL;
