-- Clean up all existing wallets to allow users to generate new ones
-- This removes all wallets so users can use the new "Generate Wallet" button

DELETE FROM public.wallets;

-- Note: This will delete all wallet data. Users will need to generate new wallets.
