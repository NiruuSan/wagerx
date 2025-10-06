-- Create game_config table to store configurable game variables
CREATE TABLE IF NOT EXISTS game_config (
  id INTEGER PRIMARY KEY DEFAULT 1,
  -- Ball properties
  ball_speed NUMERIC NOT NULL DEFAULT 240,
  ball_launch_delay_frames INTEGER NOT NULL DEFAULT 10,
  ball_gather_speed NUMERIC NOT NULL DEFAULT 180,
  
  -- Brick properties
  min_bricks_per_round INTEGER NOT NULL DEFAULT 1,
  max_bricks_per_round INTEGER NOT NULL DEFAULT 7,
  brick_spawn_row INTEGER NOT NULL DEFAULT 8,
  
  -- Fast forward properties
  fast_forward_threshold_seconds INTEGER NOT NULL DEFAULT 30,
  fast_forward_multiplier NUMERIC NOT NULL DEFAULT 2.5,
  
  -- Physics properties
  physics_timestep NUMERIC NOT NULL DEFAULT 16.67,
  max_frame_time NUMERIC NOT NULL DEFAULT 250,
  
  -- Metadata
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_by UUID REFERENCES profiles(id),
  
  -- Ensure only one config row exists
  CONSTRAINT single_config_row CHECK (id = 1)
);

-- Insert default configuration
INSERT INTO game_config (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_game_config_updated_at ON game_config(updated_at);

-- Enable RLS
ALTER TABLE game_config ENABLE ROW LEVEL SECURITY;

-- Allow everyone to read game config
CREATE POLICY "Anyone can read game config"
  ON game_config
  FOR SELECT
  TO authenticated
  USING (true);

-- Only admins can update game config
CREATE POLICY "Only admins can update game config"
  ON game_config
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.is_admin = true
    )
  );
