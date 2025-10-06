-- Add wallet information to matches table for easier payouts

ALTER TABLE public.matches
ADD COLUMN IF NOT EXISTS player1_wallet_address TEXT,
ADD COLUMN IF NOT EXISTS player1_wallet_encrypted_key TEXT,
ADD COLUMN IF NOT EXISTS player2_wallet_address TEXT,
ADD COLUMN IF NOT EXISTS player2_wallet_encrypted_key TEXT;

-- Add indexes for wallet lookups
CREATE INDEX IF NOT EXISTS idx_matches_player1_wallet ON public.matches(player1_wallet_address);
CREATE INDEX IF NOT EXISTS idx_matches_player2_wallet ON public.matches(player2_wallet_address);

-- Add comment explaining the purpose
COMMENT ON COLUMN public.matches.player1_wallet_address IS 'Player 1 custodial wallet public key for direct payouts';
COMMENT ON COLUMN public.matches.player1_wallet_encrypted_key IS 'Player 1 custodial wallet encrypted private key for signing payout transactions';
COMMENT ON COLUMN public.matches.player2_wallet_address IS 'Player 2 custodial wallet public key for direct payouts';
COMMENT ON COLUMN public.matches.player2_wallet_encrypted_key IS 'Player 2 custodial wallet encrypted private key for signing payout transactions';
