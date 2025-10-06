-- Remove all placeholder wallets that were created by old system
-- This allows users to generate new real wallets

DELETE FROM public.wallets
WHERE public_key LIKE 'PLACEHOL%';

-- Note: Users will need to generate new wallets using the "Generate Wallet" button
