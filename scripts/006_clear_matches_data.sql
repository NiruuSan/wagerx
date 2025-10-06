-- Clear all match-related data
DELETE FROM matches;

-- Reset any games that were part of matches
UPDATE games SET status = 'completed' WHERE status IN ('pending', 'active');

-- Clear any bets related to matches (if needed)
-- DELETE FROM bets WHERE game_id IN (SELECT id FROM games WHERE ...);

-- Note: This script clears all match data but preserves user profiles, wallets, and transaction history
