-- Create games table to track game sessions
create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  round_reached integer not null default 1,
  score integer not null default 0,
  balls_used integer not null default 1,
  status text not null check (status in ('active', 'completed', 'failed')),
  started_at timestamp with time zone default now() not null,
  ended_at timestamp with time zone,
  created_at timestamp with time zone default now() not null
);

-- Create bets table to track betting history
create table if not exists public.bets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  game_id uuid references public.games(id) on delete cascade not null,
  amount numeric(20, 9) not null,
  multiplier numeric(10, 2) not null default 1.0,
  payout numeric(20, 9),
  status text not null check (status in ('pending', 'won', 'lost')),
  created_at timestamp with time zone default now() not null,
  settled_at timestamp with time zone
);

-- Create transactions table for wallet operations
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  wallet_id uuid references public.wallets(id) on delete cascade not null,
  type text not null check (type in ('deposit', 'withdrawal', 'bet', 'payout')),
  amount numeric(20, 9) not null,
  status text not null check (status in ('pending', 'completed', 'failed')),
  transaction_hash text,
  created_at timestamp with time zone default now() not null,
  completed_at timestamp with time zone
);

-- Enable RLS on games
alter table public.games enable row level security;

-- RLS policies for games
create policy "games_select_own"
  on public.games for select
  using (auth.uid() = user_id);

create policy "games_insert_own"
  on public.games for insert
  with check (auth.uid() = user_id);

create policy "games_update_own"
  on public.games for update
  using (auth.uid() = user_id);

-- Enable RLS on bets
alter table public.bets enable row level security;

-- RLS policies for bets
create policy "bets_select_own"
  on public.bets for select
  using (auth.uid() = user_id);

create policy "bets_insert_own"
  on public.bets for insert
  with check (auth.uid() = user_id);

create policy "bets_update_own"
  on public.bets for update
  using (auth.uid() = user_id);

-- Enable RLS on transactions
alter table public.transactions enable row level security;

-- RLS policies for transactions
create policy "transactions_select_own"
  on public.transactions for select
  using (auth.uid() = user_id);

create policy "transactions_insert_own"
  on public.transactions for insert
  with check (auth.uid() = user_id);

-- Create indexes for better performance
create index if not exists idx_games_user_id on public.games(user_id);
create index if not exists idx_games_status on public.games(status);
create index if not exists idx_bets_user_id on public.bets(user_id);
create index if not exists idx_bets_game_id on public.bets(game_id);
create index if not exists idx_transactions_user_id on public.transactions(user_id);
create index if not exists idx_transactions_wallet_id on public.transactions(wallet_id);
