-- Add indexes for anti-cheat performance
create index if not exists idx_games_user_created on public.games(user_id, created_at desc);
create index if not exists idx_games_seed_validation on public.games(game_seed, validation_status);
create index if not exists idx_game_events_timestamp on public.game_events(game_id, timestamp_ms);
create index if not exists idx_game_rounds_validation on public.game_rounds(game_id, validation_status);

-- Add audit logging for suspicious games
create table if not exists public.anti_cheat_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  game_id uuid references public.games(id) on delete cascade,
  violation_type text not null check (violation_type in ('impossible_score', 'invalid_timing', 'brick_mismatch', 'rate_limit', 'behavioral_anomaly')),
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  details jsonb not null,
  created_at timestamp with time zone default now() not null
);

-- Enable RLS
alter table public.anti_cheat_logs enable row level security;

-- Only admins can view anti-cheat logs
create policy "anti_cheat_logs_admin_only"
  on public.anti_cheat_logs for select
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
      and profiles.role = 'admin'
    )
  );

-- Create index
create index if not exists idx_anti_cheat_logs_user on public.anti_cheat_logs(user_id, created_at desc);
create index if not exists idx_anti_cheat_logs_severity on public.anti_cheat_logs(severity, created_at desc);

-- Add comment
comment on table public.anti_cheat_logs is 'Logs all anti-cheat violations for admin review and pattern detection';
