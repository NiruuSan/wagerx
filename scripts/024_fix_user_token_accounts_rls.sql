-- Fix RLS policies for user_token_accounts to allow INSERT
-- Users need to be able to create their own token account records when syncing balances

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view their own token accounts" ON user_token_accounts;
DROP POLICY IF EXISTS "Users can update their own token accounts" ON user_token_accounts;

-- Recreate policies with INSERT support
CREATE POLICY "Users can view their own token accounts"
  ON user_token_accounts FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own token accounts"
  ON user_token_accounts FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own token accounts"
  ON user_token_accounts FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
