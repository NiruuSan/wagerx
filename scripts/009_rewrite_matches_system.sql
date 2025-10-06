-- Complete rewrite of matches system with predefined bet amounts and 15% fee

-- Drop existing matches table and recreate with new structure
DROP TABLE IF EXISTS public.matches CASCADE;

-- Create new matches table with simplified structure
CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bet_amount NUMERIC(20, 9) NOT NULL CHECK (
    bet_amount IN (100, 75, 50, 25, 20, 15, 10, 5, 1, 0.1, 0.05, 0.01, 0.005, 0.001)
  ),
  fee_amount NUMERIC(20, 9) NOT NULL, -- 15% of bet_amount
  
  -- Player 1 (creator)
  player1_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  player1_score INTEGER DEFAULT 0,
  player1_game_id UUID REFERENCES public.games(id) ON DELETE SET NULL,
  
  -- Player 2 (matched player)
  player2_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  player2_score INTEGER DEFAULT 0,
  player2_game_id UUID REFERENCES public.games(id) ON DELETE SET NULL,
  
  -- Match status
  status TEXT NOT NULL CHECK (status IN ('waiting', 'completed')) DEFAULT 'waiting',
  winner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  
  -- Payout tracking
  payout_amount NUMERIC(20, 9), -- Amount paid to winner (bet_amount * 2 * 0.85)
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  completed_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Enable RLS on matches
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;

-- RLS policies - users can see their own matches and completed matches
CREATE POLICY "matches_select_own"
  ON public.matches FOR SELECT
  USING (
    auth.uid() = player1_id 
    OR auth.uid() = player2_id 
    OR status = 'completed'
  );

-- Only allow users to create matches as player1
CREATE POLICY "matches_insert_as_player1"
  ON public.matches FOR INSERT
  WITH CHECK (auth.uid() = player1_id);

-- Allow system to update matches (for pairing)
CREATE POLICY "matches_update_system"
  ON public.matches FOR UPDATE
  USING (true);

-- Create indexes for performance
CREATE INDEX idx_matches_waiting_bet ON public.matches(bet_amount, created_at) WHERE status = 'waiting' AND player2_id IS NULL;
CREATE INDEX idx_matches_player1 ON public.matches(player1_id);
CREATE INDEX idx_matches_player2 ON public.matches(player2_id) WHERE player2_id IS NOT NULL;
CREATE INDEX idx_matches_status ON public.matches(status);
CREATE INDEX idx_matches_created_at ON public.matches(created_at DESC);

-- Add player statistics columns to profiles table
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS total_games INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS total_wins INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS total_wagered NUMERIC(20, 9) DEFAULT 0,
ADD COLUMN IF NOT EXISTS net_profit NUMERIC(20, 9) DEFAULT 0;

-- Function to update player statistics
CREATE OR REPLACE FUNCTION update_player_stats()
RETURNS TRIGGER AS $$
BEGIN
  -- Only update stats when match is completed
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    -- Update player1 stats
    UPDATE public.profiles
    SET 
      total_games = total_games + 1,
      total_wins = CASE WHEN NEW.winner_id = NEW.player1_id THEN total_wins + 1 ELSE total_wins END,
      total_wagered = total_wagered + NEW.bet_amount,
      net_profit = CASE 
        WHEN NEW.winner_id = NEW.player1_id THEN net_profit + (NEW.payout_amount - NEW.bet_amount)
        WHEN NEW.winner_id IS NULL THEN net_profit -- Tie, no change
        ELSE net_profit - NEW.bet_amount -- Lost
      END
    WHERE id = NEW.player1_id;
    
    -- Update player2 stats
    IF NEW.player2_id IS NOT NULL THEN
      UPDATE public.profiles
      SET 
        total_games = total_games + 1,
        total_wins = CASE WHEN NEW.winner_id = NEW.player2_id THEN total_wins + 1 ELSE total_wins END,
        total_wagered = total_wagered + NEW.bet_amount,
        net_profit = CASE 
          WHEN NEW.winner_id = NEW.player2_id THEN net_profit + (NEW.payout_amount - NEW.bet_amount)
          WHEN NEW.winner_id IS NULL THEN net_profit -- Tie, no change
          ELSE net_profit - NEW.bet_amount -- Lost
        END
      WHERE id = NEW.player2_id;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to update player stats
DROP TRIGGER IF EXISTS update_player_stats_trigger ON public.matches;
CREATE TRIGGER update_player_stats_trigger
  AFTER UPDATE ON public.matches
  FOR EACH ROW
  EXECUTE FUNCTION update_player_stats();

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_matches_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updated_at
DROP TRIGGER IF EXISTS update_matches_updated_at_trigger ON public.matches;
CREATE TRIGGER update_matches_updated_at_trigger
  BEFORE UPDATE ON public.matches
  FOR EACH ROW
  EXECUTE FUNCTION update_matches_updated_at();

-- Record treasury fees in treasury_transactions
CREATE OR REPLACE FUNCTION record_match_fee()
RETURNS TRIGGER AS $$
BEGIN
  -- Record fee collection when match is created
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.treasury_transactions (
      type,
      amount,
      balance_after,
      description
    ) VALUES (
      'fee_collection',
      NEW.fee_amount,
      (SELECT balance FROM public.treasury LIMIT 1),
      'Match fee: ' || NEW.bet_amount || ' SOL bet'
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to record fees
DROP TRIGGER IF EXISTS record_match_fee_trigger ON public.matches;
CREATE TRIGGER record_match_fee_trigger
  AFTER INSERT ON public.matches
  FOR EACH ROW
  EXECUTE FUNCTION record_match_fee();
