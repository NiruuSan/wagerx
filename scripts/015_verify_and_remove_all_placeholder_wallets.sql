-- Comprehensive script to find and remove ALL placeholder wallets
-- This ensures a clean state where users must manually generate wallets

-- First, let's see what we're dealing with
-- SELECT * FROM public.wallets WHERE 
--   public_key LIKE 'PLACEHOL%' 
--   OR public_key LIKE 'PLACEHOLDER%'
--   OR public_key LIKE '%975700%'
--   OR encrypted_private_key LIKE 'ENCRYPTED_PLACEHOLDER%'
--   OR encrypted_private_key LIKE 'PLACEHOL%';

-- Delete all placeholder wallets with various patterns
DELETE FROM public.wallets
WHERE 
  public_key LIKE 'PLACEHOL%' 
  OR public_key LIKE 'PLACEHOLDER%'
  OR public_key LIKE '%975700%'
  OR encrypted_private_key LIKE 'ENCRYPTED_PLACEHOLDER%'
  OR encrypted_private_key LIKE 'PLACEHOL%'
  OR encrypted_private_key LIKE 'PLACEHOLDER%';

-- Verify all triggers and functions are removed
DROP TRIGGER IF EXISTS auto_create_wallet_on_profile ON public.profiles CASCADE;
DROP TRIGGER IF EXISTS on_profile_created_create_wallet ON public.profiles CASCADE;
DROP TRIGGER IF EXISTS create_wallet_for_new_user ON public.profiles CASCADE;
DROP TRIGGER IF EXISTS auto_create_wallet ON public.profiles CASCADE;
DROP TRIGGER IF EXISTS create_wallet_on_signup ON auth.users CASCADE;

DROP FUNCTION IF EXISTS public.handle_new_user_wallet() CASCADE;
DROP FUNCTION IF EXISTS public.create_wallet_for_user() CASCADE;
DROP FUNCTION IF EXISTS public.auto_create_user_wallet() CASCADE;
DROP FUNCTION IF EXISTS public.create_wallet_on_profile() CASCADE;
DROP FUNCTION IF EXISTS public.auto_generate_wallet() CASCADE;

-- Show remaining wallets count
SELECT COUNT(*) as total_wallets_remaining FROM public.wallets;

-- Show any wallets that might still look suspicious
SELECT id, user_id, public_key, created_at 
FROM public.wallets 
WHERE LENGTH(public_key) < 32 OR public_key NOT SIMILAR TO '[1-9A-HJ-NP-Za-km-z]{32,44}'
LIMIT 10;
