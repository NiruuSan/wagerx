-- Clear all match data
DELETE FROM matches;

-- Clear player data but keep wallet addresses
UPDATE players
SET 
  total_matches = 0,
  wins = 0,
  losses = 0,
  total_wagered = 0,
  total_winnings = 0,
  updated_at = NOW()
WHERE true;

-- Reset any other player-related data if needed
-- Note: This preserves the public_key (Solana wallet) for each player
