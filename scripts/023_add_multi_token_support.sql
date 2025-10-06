-- Add support for multiple tokens (SOL, USDC, custom tokens)
-- Matches are USD-denominated, players can use different tokens

-- Create supported_tokens table
CREATE TABLE IF NOT EXISTS supported_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mint_address TEXT UNIQUE NOT NULL, -- Solana token mint address (use 'SOL' for native SOL)
  symbol TEXT NOT NULL, -- e.g., 'SOL', 'USDC', 'CUSTOM'
  name TEXT NOT NULL, -- e.g., 'Solana', 'USD Coin'
  decimals INTEGER NOT NULL, -- Token decimals (9 for SOL, 6 for USDC)
  logo_url TEXT, -- Token logo image URL
  is_active BOOLEAN DEFAULT true, -- Whether token is currently available for betting
  coingecko_id TEXT, -- For price fetching (e.g., 'solana', 'usd-coin')
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add token tracking to matches table
ALTER TABLE matches 
  ADD COLUMN IF NOT EXISTS player1_token_mint TEXT REFERENCES supported_tokens(mint_address),
  ADD COLUMN IF NOT EXISTS player2_token_mint TEXT REFERENCES supported_tokens(mint_address),
  ADD COLUMN IF NOT EXISTS bet_amount_usd NUMERIC, -- USD value of the bet
  ADD COLUMN IF NOT EXISTS player1_token_amount NUMERIC, -- Actual token amount player1 bet
  ADD COLUMN IF NOT EXISTS player2_token_amount NUMERIC, -- Actual token amount player2 bet
  ADD COLUMN IF NOT EXISTS payout_token_amount NUMERIC; -- Actual token amount paid to winner

-- Add treasury token accounts table (one account per supported token)
CREATE TABLE IF NOT EXISTS treasury_token_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_mint TEXT REFERENCES supported_tokens(mint_address) UNIQUE NOT NULL,
  public_key TEXT NOT NULL, -- Associated Token Account address
  balance NUMERIC DEFAULT 0,
  total_deposits NUMERIC DEFAULT 0,
  total_withdrawals NUMERIC DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add user token accounts table (track user balances for each token)
CREATE TABLE IF NOT EXISTS user_token_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  token_mint TEXT REFERENCES supported_tokens(mint_address) NOT NULL,
  public_key TEXT NOT NULL, -- Associated Token Account address
  balance NUMERIC DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, token_mint)
);

-- Insert default tokens (SOL and placeholder for future custom token)
INSERT INTO supported_tokens (mint_address, symbol, name, decimals, coingecko_id, is_active)
VALUES 
  ('SOL', 'SOL', 'Solana', 9, 'solana', true),
  ('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'USDC', 'USD Coin', 6, 'usd-coin', true)
ON CONFLICT (mint_address) DO NOTHING;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_matches_player1_token ON matches(player1_token_mint);
CREATE INDEX IF NOT EXISTS idx_matches_player2_token ON matches(player2_token_mint);
CREATE INDEX IF NOT EXISTS idx_user_token_accounts_user_token ON user_token_accounts(user_id, token_mint);
CREATE INDEX IF NOT EXISTS idx_supported_tokens_active ON supported_tokens(is_active);

-- Add RLS policies for supported_tokens (public read, admin write)
ALTER TABLE supported_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active tokens"
  ON supported_tokens FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admins can manage tokens"
  ON supported_tokens FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

-- Add RLS policies for treasury_token_accounts (admin only)
ALTER TABLE treasury_token_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view treasury token accounts"
  ON treasury_token_accounts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

CREATE POLICY "Admins can manage treasury token accounts"
  ON treasury_token_accounts FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );

-- Add RLS policies for user_token_accounts (users can view their own)
ALTER TABLE user_token_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own token accounts"
  ON user_token_accounts FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own token accounts"
  ON user_token_accounts FOR UPDATE
  USING (auth.uid() = user_id);

-- Add audit logging trigger for token management
CREATE OR REPLACE FUNCTION log_token_changes()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO audit_logs (user_id, action, severity, details)
    VALUES (
      auth.uid(),
      'token_added',
      'medium',
      jsonb_build_object(
        'token_mint', NEW.mint_address,
        'symbol', NEW.symbol,
        'name', NEW.name
      )
    );
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO audit_logs (user_id, action, severity, details)
    VALUES (
      auth.uid(),
      'token_updated',
      'medium',
      jsonb_build_object(
        'token_mint', NEW.mint_address,
        'changes', jsonb_build_object(
          'is_active', NEW.is_active
        )
      )
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER token_changes_audit
  AFTER INSERT OR UPDATE ON supported_tokens
  FOR EACH ROW
  EXECUTE FUNCTION log_token_changes();
