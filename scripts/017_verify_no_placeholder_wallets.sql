-- ============================================================================
-- VERIFICATION SCRIPT - Check for Placeholder Wallets
-- ============================================================================
-- Run this script AFTER running 016_complete_placeholder_wallet_removal.sql
-- to verify that all placeholder wallets have been removed

-- ============================================================================
-- Check 1: Count all wallets
-- ============================================================================
SELECT 
    'Total Wallets' as check_name,
    COUNT(*) as count
FROM public.wallets;

-- ============================================================================
-- Check 2: Find any wallets with placeholder patterns
-- ============================================================================
SELECT 
    'Placeholder Pattern Wallets' as check_name,
    COUNT(*) as count
FROM public.wallets
WHERE 
    public_key LIKE 'PLACEHOL%' 
    OR public_key LIKE 'PLACEHOLDER%'
    OR public_key LIKE '%975700%'
    OR public_key LIKE 'TEMP%'
    OR public_key LIKE 'DEFAULT%'
    OR encrypted_private_key LIKE 'ENCRYPTED_PLACEHOLDER%'
    OR encrypted_private_key LIKE 'PLACEHOL%'
    OR encrypted_private_key LIKE 'PLACEHOLDER%';

-- ============================================================================
-- Check 3: Find wallets with invalid Solana address format
-- ============================================================================
SELECT 
    'Invalid Solana Format' as check_name,
    COUNT(*) as count
FROM public.wallets
WHERE 
    LENGTH(public_key) < 32
    OR LENGTH(public_key) > 44
    OR public_key NOT SIMILAR TO '[1-9A-HJ-NP-Za-km-z]{32,44}';

-- ============================================================================
-- Check 4: List any suspicious wallets (if found)
-- ============================================================================
SELECT 
    id,
    user_id,
    public_key,
    LENGTH(public_key) as key_length,
    created_at,
    CASE 
        WHEN public_key LIKE 'PLACEHOL%' THEN 'Placeholder pattern'
        WHEN LENGTH(public_key) < 32 THEN 'Too short'
        WHEN LENGTH(public_key) > 44 THEN 'Too long'
        WHEN public_key NOT SIMILAR TO '[1-9A-HJ-NP-Za-km-z]{32,44}' THEN 'Invalid characters'
        ELSE 'Unknown issue'
    END as issue_type
FROM public.wallets
WHERE 
    public_key LIKE 'PLACEHOL%' 
    OR public_key LIKE 'PLACEHOLDER%'
    OR public_key LIKE '%975700%'
    OR public_key LIKE 'TEMP%'
    OR public_key LIKE 'DEFAULT%'
    OR LENGTH(public_key) < 32
    OR LENGTH(public_key) > 44
    OR public_key NOT SIMILAR TO '[1-9A-HJ-NP-Za-km-z]{32,44}'
ORDER BY created_at DESC;

-- ============================================================================
-- Check 5: Verify no wallet-creating triggers exist
-- ============================================================================
SELECT 
    trigger_name,
    event_object_table,
    action_statement
FROM information_schema.triggers
WHERE 
    (event_object_table = 'profiles' AND event_object_schema = 'public')
    OR (event_object_table = 'users' AND event_object_schema = 'auth')
ORDER BY trigger_name;

-- ============================================================================
-- Check 6: Verify no wallet-creating functions exist
-- ============================================================================
SELECT 
    routine_name,
    routine_type
FROM information_schema.routines
WHERE 
    routine_schema = 'public'
    AND (
        routine_name LIKE '%wallet%'
        OR routine_name LIKE '%placeholder%'
    )
ORDER BY routine_name;

-- ============================================================================
-- EXPECTED RESULTS:
-- ============================================================================
-- Check 1: Should show total number of valid wallets
-- Check 2: Should return 0 (no placeholder pattern wallets)
-- Check 3: Should return 0 (no invalid format wallets)
-- Check 4: Should return no rows (no suspicious wallets)
-- Check 5: Should only show 'on_auth_user_created' trigger (profile creation only)
-- Check 6: Should only show 'handle_new_user' function (profile creation only)
-- ============================================================================
