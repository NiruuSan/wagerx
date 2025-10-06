-- Add game seed and validation fields to games table
alter table public.games
add column if not exists game_seed bigint,
add column if not exists total_balls_earned integer default 1,
add column if not exists board_clears integer default 0,
add column if not exists game_duration_ms integer,
add column if not exists validation_status text check (validation_status in ('pending', 'valid', 'suspicious', 'invalid')) default 'pending',
add column if not exists validation_notes text;

-- Create game_events table to log all game actions for replay validation
create table if not exists public.game_events (
  id uuid primary key default gen_random_uuid(),
  game_id uuid references public.games(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  event_type text not null check (event_type in ('round_start', 'round_end', 'brick_hit', 'ball_landed', 'board_clear')),
  round_number integer not null,
  event_data jsonb not null,
  timestamp_ms bigint not null,
  created_at timestamp with time zone default now() not null
);

-- Create game_rounds table to track each round's state
create table if not exists public.game_rounds (
  id uuid primary key default gen_random_uuid(),
  game_id uuid references public.games(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  round_number integer not null,
  bricks_spawned integer not null,
  bricks_destroyed integer not null,
  score_gained integer not null,
  balls_used integer not null,
  board_cleared boolean default false,
  expected_brick_positions jsonb not null, -- Server-calculated brick positions
  actual_brick_hits jsonb, -- Client-reported brick hits
  validation_status text check (validation_status in ('pending', 'valid', 'suspicious', 'invalid')) default 'pending',
  created_at timestamp with time zone default now() not null,
  unique(game_id, round_number)
);

-- Enable RLS
alter table public.game_events enable row level security;
alter table public.game_rounds enable row level security;

-- RLS policies for game_events
create policy "game_events_select_own"
  on public.game_events for select
  using (auth.uid() = user_id);

create policy "game_events_insert_own"
  on public.game_events for insert
  with check (auth.uid() = user_id);

-- RLS policies for game_rounds
create policy "game_rounds_select_own"
  on public.game_rounds for select
  using (auth.uid() = user_id);

create policy "game_rounds_insert_own"
  on public.game_rounds for insert
  with check (auth.uid() = user_id);

create policy "game_rounds_update_own"
  on public.game_rounds for update
  using (auth.uid() = user_id);

-- Create indexes
create index if not exists idx_game_events_game_id on public.game_events(game_id);
create index if not exists idx_game_events_user_id on public.game_events(user_id);
create index if not exists idx_game_rounds_game_id on public.game_rounds(game_id);
create index if not exists idx_game_rounds_user_id on public.game_rounds(user_id);
create index if not exists idx_games_validation_status on public.games(validation_status);

-- Add comment explaining the anti-cheat system
comment on table public.game_events is 'Logs all game events for replay validation and cheat detection';
comment on table public.game_rounds is 'Tracks each round state for server-side validation against expected outcomes';
comment on column public.games.game_seed is 'Seed used for deterministic brick generation - enables server-side validation';
comment on column public.games.validation_status is 'Server validation result: pending (not checked), valid (passed), suspicious (unusual patterns), invalid (cheating detected)';
