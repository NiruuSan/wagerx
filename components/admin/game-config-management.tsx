"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import { getGameConfig, updateGameConfig, resetGameConfig, type GameConfig } from "@/lib/game/config-actions"
import { Loader2, RotateCcw, Save, Settings2 } from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { BettingGameContainer } from "@/components/game/betting-game-container"

export function GameConfigManagement() {
  const [config, setConfig] = useState<GameConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    loadConfig()
  }, [])

  const loadConfig = async () => {
    setLoading(true)
    const { data, error } = await getGameConfig()
    if (error) {
      toast({
        title: "Error",
        description: error,
        variant: "destructive",
      })
    } else if (data) {
      setConfig(data)
    }
    setLoading(false)
  }

  const handleSave = async () => {
    if (!config) return

    setSaving(true)
    const { success, error } = await updateGameConfig({
      ball_speed: config.ball_speed,
      ball_launch_delay_frames: config.ball_launch_delay_frames,
      ball_gather_speed: config.ball_gather_speed,
      min_bricks_per_round: config.min_bricks_per_round,
      max_bricks_per_round: config.max_bricks_per_round,
      brick_spawn_row: config.brick_spawn_row,
      fast_forward_threshold_seconds: config.fast_forward_threshold_seconds,
      fast_forward_multiplier: config.fast_forward_multiplier,
      physics_timestep: config.physics_timestep,
      max_frame_time: config.max_frame_time,
    })

    if (success) {
      toast({
        title: "Success",
        description: "Game configuration updated successfully",
      })
      await loadConfig()
    } else {
      toast({
        title: "Error",
        description: error || "Failed to update configuration",
        variant: "destructive",
      })
    }
    setSaving(false)
  }

  const handleReset = async () => {
    if (!confirm("Are you sure you want to reset all game configuration to default values?")) {
      return
    }

    setSaving(true)
    const { success, error } = await resetGameConfig()

    if (success) {
      toast({
        title: "Success",
        description: "Game configuration reset to defaults",
      })
      await loadConfig()
    } else {
      toast({
        title: "Error",
        description: error || "Failed to reset configuration",
        variant: "destructive",
      })
    }
    setSaving(false)
  }

  const updateField = (field: keyof GameConfig, value: number) => {
    if (!config) return
    if (Number.isNaN(value)) return
    setConfig({ ...config, [field]: value })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!config) {
    return (
      <Card>
        <CardContent className="p-12 text-center">
          <p className="text-muted-foreground">Failed to load game configuration</p>
          <Button onClick={loadConfig} className="mt-4">
            Retry
          </Button>
        </CardContent>
      </Card>
    )
  }

  const configOverride = {
    ballSpeed: config.ball_speed,
    ballLaunchDelayFrames: config.ball_launch_delay_frames,
    ballGatherSpeed: config.ball_gather_speed,
    minBricksPerRound: config.min_bricks_per_round,
    maxBricksPerRound: config.max_bricks_per_round,
    brickSpawnRow: config.brick_spawn_row,
    fastForwardThresholdSeconds: config.fast_forward_threshold_seconds,
    fastForwardMultiplier: config.fast_forward_multiplier,
    physicsTimestep: config.physics_timestep,
    maxFrameTime: config.max_frame_time,
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Settings2 className="h-6 w-6 text-primary" />
          <div>
            <h2 className="text-2xl font-bold">Game Configuration</h2>
            <p className="text-sm text-muted-foreground">Configure game variables and see changes in real-time</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleReset} disabled={saving}>
            <RotateCcw className="h-4 w-4 mr-2" />
            Reset to Defaults
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Save Changes
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Two-column layout with game preview on the right */}
      <div className="grid gap-6 lg:grid-cols-[1fr,600px]">
        {/* Left column: Configuration forms */}
        <div className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Ball Properties */}
            <Card>
              <CardHeader>
                <CardTitle>Ball Properties</CardTitle>
                <CardDescription>Configure ball movement and behavior</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="ball_speed">Ball Speed (pixels/second)</Label>
                  <Input
                    id="ball_speed"
                    type="number"
                    value={config.ball_speed}
                    onChange={(e) => updateField("ball_speed", Number.parseFloat(e.target.value) || config.ball_speed)}
                    min={50}
                    max={1000}
                    step={10}
                  />
                  <p className="text-xs text-muted-foreground">
                    Default: 240 px/s (4 px/frame at 60fps). Higher = faster balls. Try 360-480 for faster gameplay.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="ball_launch_delay_frames">Ball Launch Delay (frames)</Label>
                  <Input
                    id="ball_launch_delay_frames"
                    type="number"
                    value={config.ball_launch_delay_frames}
                    onChange={(e) =>
                      updateField(
                        "ball_launch_delay_frames",
                        Number.parseInt(e.target.value) || config.ball_launch_delay_frames,
                      )
                    }
                    min={1}
                    max={60}
                  />
                  <p className="text-xs text-muted-foreground">
                    Frames between each ball launch (at 60fps). Default: 10 (~0.17s delay). Lower = faster volleys.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="ball_gather_speed">Ball Gather Speed (pixels/second)</Label>
                  <Input
                    id="ball_gather_speed"
                    type="number"
                    value={config.ball_gather_speed}
                    onChange={(e) =>
                      updateField("ball_gather_speed", Number.parseFloat(e.target.value) || config.ball_gather_speed)
                    }
                    min={50}
                    max={1000}
                    step={10}
                  />
                  <p className="text-xs text-muted-foreground">
                    Default: 180 px/s (3 px/frame). Speed balls slide together after landing. Higher = faster
                    regrouping.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Brick Properties */}
            <Card>
              <CardHeader>
                <CardTitle>Brick Properties</CardTitle>
                <CardDescription>Configure brick spawning behavior</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="min_bricks_per_round">Min Bricks Per Round</Label>
                  <Input
                    id="min_bricks_per_round"
                    type="number"
                    value={config.min_bricks_per_round}
                    onChange={(e) =>
                      updateField(
                        "min_bricks_per_round",
                        Number.parseInt(e.target.value) || config.min_bricks_per_round,
                      )
                    }
                    min={1}
                    max={7}
                  />
                  <p className="text-xs text-muted-foreground">Default: 1</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="max_bricks_per_round">Max Bricks Per Round</Label>
                  <Input
                    id="max_bricks_per_round"
                    type="number"
                    value={config.max_bricks_per_round}
                    onChange={(e) =>
                      updateField(
                        "max_bricks_per_round",
                        Number.parseInt(e.target.value) || config.max_bricks_per_round,
                      )
                    }
                    min={1}
                    max={7}
                  />
                  <p className="text-xs text-muted-foreground">Default: 7</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="brick_spawn_row">Brick Spawn Row</Label>
                  <Input
                    id="brick_spawn_row"
                    type="number"
                    value={config.brick_spawn_row}
                    onChange={(e) =>
                      updateField("brick_spawn_row", Number.parseInt(e.target.value) || config.brick_spawn_row)
                    }
                    min={1}
                    max={9}
                  />
                  <p className="text-xs text-muted-foreground">Row where new bricks spawn. Default: 8</p>
                </div>
              </CardContent>
            </Card>

            {/* Fast Forward Properties */}
            <Card>
              <CardHeader>
                <CardTitle>Fast Forward</CardTitle>
                <CardDescription>Configure fast forward feature</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="fast_forward_threshold_seconds">Threshold (seconds)</Label>
                  <Input
                    id="fast_forward_threshold_seconds"
                    type="number"
                    value={config.fast_forward_threshold_seconds}
                    onChange={(e) =>
                      updateField(
                        "fast_forward_threshold_seconds",
                        Number.parseInt(e.target.value) || config.fast_forward_threshold_seconds,
                      )
                    }
                    min={5}
                    max={120}
                  />
                  <p className="text-xs text-muted-foreground">
                    Seconds before fast-forward button appears. Default: 30s. Lower = button appears sooner.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="fast_forward_multiplier">Speed Multiplier</Label>
                  <Input
                    id="fast_forward_multiplier"
                    type="number"
                    value={config.fast_forward_multiplier}
                    onChange={(e) =>
                      updateField(
                        "fast_forward_multiplier",
                        Number.parseFloat(e.target.value) || config.fast_forward_multiplier,
                      )
                    }
                    min={1}
                    max={10}
                    step={0.1}
                  />
                  <p className="text-xs text-muted-foreground">
                    Default: 2.5x. How much faster the game runs when fast-forward is active. Higher = much faster.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Physics Properties */}
            <Card>
              <CardHeader>
                <CardTitle>Physics Engine</CardTitle>
                <CardDescription>Advanced settings (currently not affecting gameplay)</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="physics_timestep">Physics Timestep (ms)</Label>
                  <Input
                    id="physics_timestep"
                    type="number"
                    value={config.physics_timestep}
                    onChange={(e) =>
                      updateField("physics_timestep", Number.parseFloat(e.target.value) || config.physics_timestep)
                    }
                    min={8}
                    max={33}
                    step={0.01}
                  />
                  <p className="text-xs text-muted-foreground">
                    Default: 16.67ms (60 TPS). Note: Not currently implemented in game engine.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="max_frame_time">Max Frame Time (ms)</Label>
                  <Input
                    id="max_frame_time"
                    type="number"
                    value={config.max_frame_time}
                    onChange={(e) =>
                      updateField("max_frame_time", Number.parseFloat(e.target.value) || config.max_frame_time)
                    }
                    min={100}
                    max={1000}
                    step={10}
                  />
                  <p className="text-xs text-muted-foreground">
                    Default: 250ms. Note: Not currently implemented in game engine.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Configuration Info</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Last Updated:</span>
                  <span>{new Date(config.updated_at).toLocaleString()}</span>
                </div>
                <Separator />
                <p className="text-xs text-muted-foreground">
                  Changes take effect immediately for all new games. Active games will use the configuration from when
                  they started.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Live Game Preview</CardTitle>
              <CardDescription>The exact game players see - test your config changes in real-time</CardDescription>
            </CardHeader>
            <CardContent className="flex justify-center p-2">
              <div className="w-full">
                <BettingGameContainer
                  gameId="preview-game"
                  betAmount={0.1}
                  gameSeed={Date.now()}
                  userId="preview-user"
                  previewMode={true}
                  configOverride={configOverride}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
