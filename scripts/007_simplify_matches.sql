-- Simplify matches table for automatic score-based matchmaking
-- Drop old constraints and add new simpler structure

-- Add new columns for simplified matchmaking
alter table public.matches
add column if not exists is_paired boolean default false,
add column if not exists submitted_at timestamp with time zone;

-- Create index for finding unpaired matches with same bet amount
create index if not exists idx_matches_unpaired_bet on public.matches(bet_amount, is_paired, submitted_at) 
where is_paired = false;

-- Update RLS policies to allow users to see only their own matches and paired matches
drop policy if exists "matches_select_all" on public.matches;

create policy "matches_select_own_and_paired"
  on public.matches for select
  using (
    auth.uid() = player1_id 
    or auth.uid() = player2_id 
    or (is_paired = true and status = 'completed')
  );
