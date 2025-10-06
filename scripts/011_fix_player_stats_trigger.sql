-- Fix player stats trigger to ensure it fires correctly and handles all edge cases

-- Drop existing trigger and function
DROP TRIGGER IF EXISTS update_player_stats_trigger ON public.matches;
DROP FUNCTION IF EXISTS update_player_stats();

-- Recreate the function with better error handling and logging
CREATE OR REPLACE FUNCTION update_player_stats()
RETURNS TRIGGER AS $$
DECLARE
  player1_exists BOOLEAN;
  player2_exists BOOLEAN;
BEGIN
  -- Only update stats when match is completed
  IF NEW.status = 'completed' AND (OLD.status IS NULL OR OLD.status != 'completed') THEN
    
    -- Check if player profiles exist
    SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id = NEW.player1_id) INTO player1_exists;
    SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id = NEW.player2_id) INTO player2_exists;
    
    -- Update player1 stats if profile exists
    IF player1_exists THEN
      UPDATE public.profiles
      SET 
        total_games = total_games + 1,
        total_wins = CASE WHEN NEW.winner_id = NEW.player1_id THEN total_wins + 1 ELSE total_wins END,
        total_wagered = total_wagered + NEW.bet_amount,
        net_profit = CASE 
          WHEN NEW.winner_id = NEW.player1_id THEN net_profit + (NEW.payout_amount - NEW.bet_amount)
          WHEN NEW.winner_id IS NULL THEN net_profit -- Tie, no change (refunded)
          ELSE net_profit - NEW.bet_amount -- Lost
        END
      WHERE id = NEW.player1_id;
      
      RAISE NOTICE 'Updated stats for player1: %', NEW.player1_id;
    ELSE
      RAISE WARNING 'Player1 profile not found: %', NEW.player1_id;
    END IF;
    
    -- Update player2 stats if player2 exists and profile exists
    IF NEW.player2_id IS NOT NULL AND player2_exists THEN
      UPDATE public.profiles
      SET 
        total_games = total_games + 1,
        total_wins = CASE WHEN NEW.winner_id = NEW.player2_id THEN total_wins + 1 ELSE total_wins END,
        total_wagered = total_wagered + NEW.bet_amount,
        net_profit = CASE 
          WHEN NEW.winner_id = NEW.player2_id THEN net_profit + (NEW.payout_amount - NEW.bet_amount)
          WHEN NEW.winner_id IS NULL THEN net_profit -- Tie, no change (refunded)
          ELSE net_profit - NEW.bet_amount -- Lost
        END
      WHERE id = NEW.player2_id;
      
      RAISE NOTICE 'Updated stats for player2: %', NEW.player2_id;
    ELSIF NEW.player2_id IS NOT NULL THEN
      RAISE WARNING 'Player2 profile not found: %', NEW.player2_id;
    END IF;
    
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Recreate the trigger
CREATE TRIGGER update_player_stats_trigger
  AFTER UPDATE ON public.matches
  FOR EACH ROW
  EXECUTE FUNCTION update_player_stats();

-- Add comment explaining the trigger
COMMENT ON TRIGGER update_player_stats_trigger ON public.matches IS 
  'Automatically updates player statistics (total_games, total_wins, total_wagered, net_profit) when a match is completed';

COMMENT ON FUNCTION update_player_stats() IS 
  'Updates player statistics in the profiles table when a match is completed. Handles wins, losses, and ties correctly.';
