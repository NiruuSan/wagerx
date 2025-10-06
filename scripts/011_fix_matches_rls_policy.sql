-- Fix RLS policy to allow users to see waiting matches for matchmaking

-- Drop existing policy
DROP POLICY IF EXISTS "matches_select_own" ON public.matches;

-- Create new policy that allows:
-- 1. Users to see their own matches (as player1 or player2)
-- 2. Users to see completed matches
-- 3. Users to see waiting matches that need a player2 (for matchmaking)
CREATE POLICY "matches_select_own"
  ON public.matches FOR SELECT
  USING (
    auth.uid() = player1_id 
    OR auth.uid() = player2_id 
    OR status = 'completed'
    OR (status = 'waiting' AND player2_id IS NULL)
  );
