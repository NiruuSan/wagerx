"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"

export interface GameConfig {
  id: number
  ball_speed: number
  ball_launch_delay_frames: number
  ball_gather_speed: number
  min_bricks_per_round: number
  max_bricks_per_round: number
  brick_spawn_row: number
  fast_forward_threshold_seconds: number
  fast_forward_multiplier: number
  physics_timestep: number
  max_frame_time: number
  updated_at: string
  updated_by: string | null
}

export async function getGameConfig(): Promise<{ data: GameConfig | null; error: string | null }> {
  try {
    const supabase = await createClient()

    const { data, error } = await supabase.from("game_config").select("*").eq("id", 1).single()

    if (error) {
      console.error("Error fetching game config:", error)
      return { data: null, error: error.message }
    }

    return { data, error: null }
  } catch (error) {
    console.error("Error in getGameConfig:", error)
    return { data: null, error: "Failed to fetch game config" }
  }
}

export async function updateGameConfig(
  config: Partial<Omit<GameConfig, "id" | "updated_at" | "updated_by">>,
): Promise<{ success: boolean; error: string | null }> {
  try {
    const supabase = await createClient()

    // Check if user is admin
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return { success: false, error: "Not authenticated" }
    }

    const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single()

    if (!profile?.is_admin) {
      return { success: false, error: "Not authorized" }
    }

    // Update config
    const { error } = await supabase
      .from("game_config")
      .update({
        ...config,
        updated_at: new Date().toISOString(),
        updated_by: user.id,
      })
      .eq("id", 1)

    if (error) {
      console.error("Error updating game config:", error)
      return { success: false, error: error.message }
    }

    // Revalidate all game-related pages
    revalidatePath("/", "layout")

    return { success: true, error: null }
  } catch (error) {
    console.error("Error in updateGameConfig:", error)
    return { success: false, error: "Failed to update game config" }
  }
}

export async function resetGameConfig(): Promise<{ success: boolean; error: string | null }> {
  return updateGameConfig({
    ball_speed: 240, // 4 pixels/frame * 60fps = 240 pixels/second
    ball_launch_delay_frames: 10,
    ball_gather_speed: 180, // 3 pixels/frame * 60fps = 180 pixels/second
    min_bricks_per_round: 1,
    max_bricks_per_round: 7,
    brick_spawn_row: 8,
    fast_forward_threshold_seconds: 30,
    fast_forward_multiplier: 2.5,
    physics_timestep: 16.67, // 60 TPS (ticks per second)
    max_frame_time: 250, // Maximum ms to process per frame
  })
}
