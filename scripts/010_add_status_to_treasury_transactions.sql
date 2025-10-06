-- Add status column to treasury_transactions if it doesn't exist
ALTER TABLE treasury_transactions 
ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed'));

-- Update existing records to have 'completed' status
UPDATE treasury_transactions 
SET status = 'completed' 
WHERE status IS NULL;

-- Create index for filtering by status
CREATE INDEX IF NOT EXISTS idx_treasury_transactions_status ON treasury_transactions(status);
