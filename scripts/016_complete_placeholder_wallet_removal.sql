-- ============================================================================
-- COMPREHENSIVE PLACEHOLDER WALLET REMOVAL SCRIPT
-- ============================================================================
-- This script completely removes the placeholder wallet feature from the database
-- Run this script to clean up all placeholder wallets and prevent new ones from being created

-- ============================================================================
-- STEP 1: Drop ALL triggers that might auto-create wallets
-- ============================================================================

DO $$ 
DECLARE
    r RECORD;
BEGIN
    -- Drop all triggers on profiles table that might create wallets
    FOR r IN (
        SELECT trigger_name 
        FROM information_schema.triggers 
        WHERE event_object_table = 'profiles' 
        AND event_object_schema = 'public'
    ) LOOP
        EXECUTE 'DROP TRIGGER IF EXISTS ' || r.trigger_name || ' ON public.profiles CASCADE';
        RAISE NOTICE 'Dropped trigger: %', r.trigger_name;
    END LOOP;

    -- Drop all triggers on auth.users table that might create wallets
    FOR r IN (
        SELECT trigger_name 
        FROM information_schema.triggers 
        WHERE event_object_table = 'users' 
        AND event_object_schema = 'auth'
    ) LOOP
        EXECUTE 'DROP TRIGGER IF EXISTS ' || r.trigger_name || ' ON auth.users CASCADE';
        RAISE NOTICE 'Dropped trigger: %', r.trigger_name;
    END LOOP;
END $$;

-- Drop specific known triggers by name (in case the above doesn't catch them)
DROP TRIGGER IF EXISTS auto_create_wallet_on_profile ON public.profiles CASCADE;
DROP TRIGGER IF EXISTS on_profile_created_create_wallet ON public.profiles CASCADE;
DROP TRIGGER IF EXISTS create_wallet_for_new_user ON public.profiles CASCADE;
DROP TRIGGER IF EXISTS auto_create_wallet ON public.profiles CASCADE;
DROP TRIGGER IF EXISTS create_wallet_on_signup ON auth.users CASCADE;
DROP TRIGGER IF EXISTS on_auth_user_created_wallet ON auth.users CASCADE;
DROP TRIGGER IF EXISTS auto_generate_wallet_trigger ON public.profiles CASCADE;

-- ============================================================================
-- STEP 2: Drop ALL functions that create placeholder wallets
-- ============================================================================

DROP FUNCTION IF EXISTS public.handle_new_user_wallet() CASCADE;
DROP FUNCTION IF EXISTS public.create_wallet_for_user() CASCADE;
DROP FUNCTION IF EXISTS public.auto_create_user_wallet() CASCADE;
DROP FUNCTION IF EXISTS public.create_wallet_on_profile() CASCADE;
DROP FUNCTION IF EXISTS public.auto_generate_wallet() CASCADE;
DROP FUNCTION IF EXISTS public.generate_placeholder_wallet() CASCADE;
DROP FUNCTION IF EXISTS public.create_default_wallet() CASCADE;

-- ============================================================================
-- STEP 3: Delete ALL placeholder wallets with various patterns
-- ============================================================================

-- Count placeholder wallets before deletion
DO $$
DECLARE
    placeholder_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO placeholder_count
    FROM public.wallets
    WHERE 
        public_key LIKE 'PLACEHOL%' 
        OR public_key LIKE 'PLACEHOLDER%'
        OR public_key LIKE '%975700%'
        OR public_key LIKE 'TEMP%'
        OR public_key LIKE 'DEFAULT%'
        OR encrypted_private_key LIKE 'ENCRYPTED_PLACEHOLDER%'
        OR encrypted_private_key LIKE 'PLACEHOL%'
        OR encrypted_private_key LIKE 'PLACEHOLDER%'
        OR encrypted_private_key LIKE 'TEMP%'
        OR encrypted_private_key LIKE 'DEFAULT%'
        OR LENGTH(public_key) < 32
        OR public_key NOT SIMILAR TO '[1-9A-HJ-NP-Za-km-z]{32,44}';
    
    RAISE NOTICE 'Found % placeholder wallets to delete', placeholder_count;
END $$;

-- Delete all placeholder wallets
DELETE FROM public.wallets
WHERE 
    public_key LIKE 'PLACEHOL%' 
    OR public_key LIKE 'PLACEHOLDER%'
    OR public_key LIKE '%975700%'
    OR public_key LIKE 'TEMP%'
    OR public_key LIKE 'DEFAULT%'
    OR encrypted_private_key LIKE 'ENCRYPTED_PLACEHOLDER%'
    OR encrypted_private_key LIKE 'PLACEHOL%'
    OR encrypted_private_key LIKE 'PLACEHOLDER%'
    OR encrypted_private_key LIKE 'TEMP%'
    OR encrypted_private_key LIKE 'DEFAULT%'
    OR LENGTH(public_key) < 32
    OR public_key NOT SIMILAR TO '[1-9A-HJ-NP-Za-km-z]{32,44}';

-- ============================================================================
-- STEP 4: Recreate ONLY the profile trigger (without wallet creation)
-- ============================================================================

-- Create function to auto-create profile on signup (NO WALLET CREATION)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only create profile, DO NOT create wallet
  INSERT INTO public.profiles (id, username)
  VALUES (
    new.id,
    COALESCE(new.raw_user_meta_data ->> 'username', 'player_' || SUBSTR(new.id::text, 1, 8))
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN new;
END;
$$;

-- Create trigger to auto-create profile on user signup (NO WALLET CREATION)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- STEP 5: Verification and reporting
-- ============================================================================

-- Show remaining wallets count
DO $$
DECLARE
    total_wallets INTEGER;
    valid_wallets INTEGER;
    suspicious_wallets INTEGER;
BEGIN
    SELECT COUNT(*) INTO total_wallets FROM public.wallets;
    
    SELECT COUNT(*) INTO valid_wallets 
    FROM public.wallets 
    WHERE LENGTH(public_key) >= 32 
    AND public_key SIMILAR TO '[1-9A-HJ-NP-Za-km-z]{32,44}';
    
    SELECT COUNT(*) INTO suspicious_wallets 
    FROM public.wallets 
    WHERE LENGTH(public_key) < 32 
    OR public_key NOT SIMILAR TO '[1-9A-HJ-NP-Za-km-z]{32,44}';
    
    RAISE NOTICE '============================================';
    RAISE NOTICE 'CLEANUP COMPLETE!';
    RAISE NOTICE '============================================';
    RAISE NOTICE 'Total wallets remaining: %', total_wallets;
    RAISE NOTICE 'Valid Solana wallets: %', valid_wallets;
    RAISE NOTICE 'Suspicious wallets: %', suspicious_wallets;
    RAISE NOTICE '============================================';
    
    IF suspicious_wallets > 0 THEN
        RAISE WARNING 'There are still % suspicious wallets in the database!', suspicious_wallets;
    ELSE
        RAISE NOTICE 'All placeholder wallets have been removed successfully!';
    END IF;
END $$;

-- Show any remaining suspicious wallets (if any)
SELECT 
    id, 
    user_id, 
    public_key, 
    LENGTH(public_key) as key_length,
    created_at 
FROM public.wallets 
WHERE 
    LENGTH(public_key) < 32 
    OR public_key NOT SIMILAR TO '[1-9A-HJ-NP-Za-km-z]{32,44}'
ORDER BY created_at DESC
LIMIT 10;

-- ============================================================================
-- INSTRUCTIONS FOR USE:
-- ============================================================================
-- 1. Run this script in your Supabase SQL Editor
-- 2. Check the output messages to verify all placeholder wallets were removed
-- 3. If any suspicious wallets remain, they will be listed at the end
-- 4. From now on, users MUST manually generate wallets using the "Generate Wallet" button
-- ============================================================================
