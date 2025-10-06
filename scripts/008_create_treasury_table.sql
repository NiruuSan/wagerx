-- Create treasury table to track platform funds
CREATE TABLE IF NOT EXISTS treasury (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    balance NUMERIC(20, 9) DEFAULT 0 NOT NULL,
    total_deposits NUMERIC(20, 9) DEFAULT 0 NOT NULL,
    total_withdrawals NUMERIC(20, 9) DEFAULT 0 NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert initial treasury record
INSERT INTO treasury (balance, total_deposits, total_withdrawals)
VALUES (0, 0, 0)
ON CONFLICT DO NOTHING;

-- Create treasury transactions table for audit trail
CREATE TABLE IF NOT EXISTS treasury_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type TEXT NOT NULL CHECK (type IN ('deposit', 'withdrawal', 'fee_collection', 'payout')),
    amount NUMERIC(20, 9) NOT NULL,
    balance_after NUMERIC(20, 9) NOT NULL,
    description TEXT,
    admin_id UUID REFERENCES profiles(id),
    transaction_hash TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for treasury transactions
CREATE INDEX IF NOT EXISTS idx_treasury_transactions_type ON treasury_transactions(type);
CREATE INDEX IF NOT EXISTS idx_treasury_transactions_created_at ON treasury_transactions(created_at DESC);

-- Function to update treasury balance
CREATE OR REPLACE FUNCTION update_treasury_balance()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE treasury
    SET 
        balance = balance + NEW.amount,
        total_deposits = CASE WHEN NEW.type IN ('deposit', 'fee_collection') THEN total_deposits + NEW.amount ELSE total_deposits END,
        total_withdrawals = CASE WHEN NEW.type IN ('withdrawal', 'payout') THEN total_withdrawals + ABS(NEW.amount) ELSE total_withdrawals END,
        updated_at = NOW()
    WHERE id = (SELECT id FROM treasury LIMIT 1);
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically update treasury on new transactions
DROP TRIGGER IF EXISTS treasury_transaction_trigger ON treasury_transactions;
CREATE TRIGGER treasury_transaction_trigger
    AFTER INSERT ON treasury_transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_treasury_balance();
