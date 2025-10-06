-- Add user_id column to treasury table for encryption key
ALTER TABLE treasury
ADD COLUMN IF NOT EXISTS user_id TEXT DEFAULT 'treasury-system-key';

-- Update existing treasury record to have the system user_id
UPDATE treasury
SET user_id = 'treasury-system-key'
WHERE user_id IS NULL;
