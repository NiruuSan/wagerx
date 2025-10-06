-- Fix treasury trigger to only count completed blockchain transactions
-- This ensures total_deposits and total_withdrawals match the visible transaction history

-- Drop the old trigger and function
DROP TRIGGER IF EXISTS treasury_transaction_trigger ON treasury_transactions;
DROP FUNCTION IF EXISTS update_treasury_balance();

-- Create improved function that only counts completed blockchain transactions
CREATE OR REPLACE FUNCTION update_treasury_balance()
RETURNS TRIGGER AS $$
BEGIN
    -- Only update treasury totals for completed transactions with blockchain signatures
    IF NEW.status = 'completed' AND NEW.transaction_hash IS NOT NULL THEN
        UPDATE treasury
        SET 
            balance = balance + NEW.amount,
            total_deposits = CASE 
                WHEN NEW.type IN ('deposit', 'fee_collection') AND NEW.amount > 0 
                THEN total_deposits + NEW.amount 
                ELSE total_deposits 
            END,
            total_withdrawals = CASE 
                WHEN NEW.type IN ('withdrawal', 'payout') AND NEW.amount < 0 
                THEN total_withdrawals + ABS(NEW.amount) 
                ELSE total_withdrawals 
            END,
            updated_at = NOW()
        WHERE id = (SELECT id FROM treasury LIMIT 1);
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Recreate trigger
CREATE TRIGGER treasury_transaction_trigger
    AFTER INSERT ON treasury_transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_treasury_balance();

-- Recalculate treasury totals based on actual completed blockchain transactions
DO $$
DECLARE
    treasury_id UUID;
    calculated_deposits NUMERIC(20, 9);
    calculated_withdrawals NUMERIC(20, 9);
    calculated_balance NUMERIC(20, 9);
BEGIN
    -- Get treasury ID
    SELECT id INTO treasury_id FROM treasury LIMIT 1;
    
    -- Calculate total deposits from completed blockchain transactions
    SELECT COALESCE(SUM(amount), 0)
    INTO calculated_deposits
    FROM treasury_transactions
    WHERE status = 'completed'
        AND transaction_hash IS NOT NULL
        AND type IN ('deposit', 'fee_collection')
        AND amount > 0;
    
    -- Calculate total withdrawals from completed blockchain transactions
    SELECT COALESCE(SUM(ABS(amount)), 0)
    INTO calculated_withdrawals
    FROM treasury_transactions
    WHERE status = 'completed'
        AND transaction_hash IS NOT NULL
        AND type IN ('withdrawal', 'payout')
        AND amount < 0;
    
    -- Calculate balance (deposits - withdrawals)
    calculated_balance := calculated_deposits - calculated_withdrawals;
    
    -- Update treasury with recalculated values
    UPDATE treasury
    SET 
        balance = calculated_balance,
        total_deposits = calculated_deposits,
        total_withdrawals = calculated_withdrawals,
        updated_at = NOW()
    WHERE id = treasury_id;
    
    -- Log the recalculation
    RAISE NOTICE 'Treasury totals recalculated:';
    RAISE NOTICE '  Balance: %', calculated_balance;
    RAISE NOTICE '  Total Deposits: %', calculated_deposits;
    RAISE NOTICE '  Total Withdrawals: %', calculated_withdrawals;
END $$;
