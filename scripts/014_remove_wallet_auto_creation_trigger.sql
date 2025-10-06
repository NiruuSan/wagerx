-- This script removes any database triggers or functions that automatically create wallets
-- This ensures users must manually generate wallets using the "Generate Wallet" button

-- Drop any triggers that might be creating wallets automatically
DROP TRIGGER IF EXISTS auto_create_wallet_on_profile ON public.profiles;
DROP TRIGGER IF EXISTS on_profile_created_create_wallet ON public.profiles;
DROP TRIGGER IF EXISTS create_wallet_for_new_user ON public.profiles;

-- Drop any functions that create wallets automatically
DROP FUNCTION IF EXISTS public.handle_new_user_wallet() CASCADE;
DROP FUNCTION IF EXISTS public.create_wallet_for_user() CASCADE;
DROP FUNCTION IF EXISTS public.auto_create_user_wallet() CASCADE;

-- Clean up any existing placeholder wallets
DELETE FROM public.wallets
WHERE public_key LIKE 'PLACEHOL%' 
   OR public_key LIKE 'PLACEHOLDER%'
   OR encrypted_private_key LIKE 'ENCRYPTED_PLACEHOLDER%';

-- Verify no wallets remain
-- SELECT COUNT(*) as remaining_wallets FROM public.wallets;
