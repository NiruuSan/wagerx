-- Create matches table for player vs player matchmaking
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  bet_amount numeric(20, 9) not null,
  player1_id uuid references public.profiles(id) on delete cascade not null,
  player2_id uuid references public.profiles(id) on delete cascade,
  player1_game_id uuid references public.games(id) on delete set null,
  player2_game_id uuid references public.games(id) on delete set null,
  player1_score integer default 0,
  player2_score integer default 0,
  status text not null check (status in ('waiting', 'in_progress', 'completed', 'cancelled')),
  winner_id uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

-- Enable RLS on matches
alter table public.matches enable row level security;

-- RLS policies for matches - allow users to see all matches for browsing
create policy "matches_select_all"
  on public.matches for select
  using (true);

-- Only allow users to create matches as player1
create policy "matches_insert_as_player1"
  on public.matches for insert
  with check (auth.uid() = player1_id);

-- Allow players to update their own matches
create policy "matches_update_own"
  on public.matches for update
  using (auth.uid() = player1_id or auth.uid() = player2_id);

-- Create indexes for better performance
create index if not exists idx_matches_status on public.matches(status);
create index if not exists idx_matches_player1_id on public.matches(player1_id);
create index if not exists idx_matches_player2_id on public.matches(player2_id);
create index if not exists idx_matches_bet_amount on public.matches(bet_amount);
create index if not exists idx_matches_created_at on public.matches(created_at desc);

-- Create function to update updated_at timestamp
create or replace function update_matches_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- Create trigger to automatically update updated_at
create trigger update_matches_updated_at_trigger
  before update on public.matches
  for each row
  execute function update_matches_updated_at();
