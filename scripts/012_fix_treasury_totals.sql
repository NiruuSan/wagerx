-- Fix treasury totals to only count blockchain transactions
-- This ensures total_deposits and total_withdrawals match the visible transaction history

-- Drop the old trigger
DROP TRIGGER IF EXISTS treasury_transaction_trigger ON treasury_transactions;

-- Update the function to only count transactions with blockchain signatures
CREATE OR REPLACE FUNCTION update_treasury_balance()
RETURNS TRIGGER AS $$
BEGIN
    -- Only update totals if the transaction has a blockchain signature
    IF NEW.transaction_hash IS NOT NULL AND NEW.status = 'completed' THEN
        UPDATE treasury
        SET 
            balance = balance + NEW.amount,
            total_deposits = CASE 
                WHEN NEW.type IN ('deposit', 'fee_collection') THEN total_deposits + NEW.amount 
                ELSE total_deposits 
            END,
            total_withdrawals = CASE 
                WHEN NEW.type IN ('withdrawal', 'payout') THEN total_withdrawals + ABS(NEW.amount) 
                ELSE total_withdrawals 
            END,
            updated_at = NOW()
        WHERE id = (SELECT id FROM treasury LIMIT 1);
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Recreate the trigger
CREATE TRIGGER treasury_transaction_trigger
    AFTER INSERT ON treasury_transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_treasury_balance();

-- Recalculate totals based on existing blockchain transactions
UPDATE treasury
SET 
    total_deposits = (
        SELECT COALESCE(SUM(amount), 0)
        FROM treasury_transactions
        WHERE type IN ('deposit', 'fee_collection')
        AND transaction_hash IS NOT NULL
        AND status = 'completed'
    ),
    total_withdrawals = (
        SELECT COALESCE(SUM(ABS(amount)), 0)
        FROM treasury_transactions
        WHERE type IN ('withdrawal', 'payout')
        AND transaction_hash IS NOT NULL
        AND status = 'completed'
    ),
    updated_at = NOW()
WHERE id = (SELECT id FROM treasury LIMIT 1);
