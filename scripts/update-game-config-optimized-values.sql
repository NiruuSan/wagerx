-- Update game_config with optimized values for faster gameplay
-- Ball speed increased from 240 to 1200 px/s
-- Physics timestep reduced from 16.67ms to 8ms for better collision detection
-- Ball gather speed increased from 300 to 800 px/s

UPDATE game_config
SET 
  ball_speed = 1200,
  physics_timestep = 8,
  ball_gather_speed = 800,
  updated_at = NOW()
WHERE id = 1;

-- Verify the update
SELECT 
  ball_speed,
  physics_timestep,
  ball_gather_speed,
  ball_launch_delay_frames,
  fast_forward_threshold_seconds,
  fast_forward_multiplier
FROM game_config
WHERE id = 1;
