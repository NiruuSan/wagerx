-- Add player status tracking to prevent replays in the same match
alter table public.matches
add column if not exists player1_has_played boolean default false,
add column if not exists player2_has_played boolean default false;

-- Create index for better performance when checking player status
create index if not exists idx_matches_player_status on public.matches(player1_has_played, player2_has_played);
