-- Add DELETE policy for games table so users can delete their own games
create policy "games_delete_own"
  on public.games for delete
  using (auth.uid() = user_id);
