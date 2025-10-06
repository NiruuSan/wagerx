export interface Position {
  row: number
  col: number
}

export interface Brick {
  id: string
  position: Position
  hp: number
  maxHp: number
}

export interface Ball {
  id: string
  x: number
  y: number
  vx: number
  vy: number
  active: boolean
  launched: boolean
}

export interface GameState {
  round: number
  score: number
  bricks: Brick[]
  balls: Ball[]
  totalBalls: number
  gameStatus: "idle" | "aiming" | "playing" | "completed" | "failed"
  launchAngle: number
}

export const GAME_CONFIG = {
  width: 472,
  height: 612,
  cols: 7,
  rows: 9,
  cellSize: 68,
  ballRadius: 8,
  ballSpeed: 6,
  groundRow: 0,
  spawnRow: 7,
  failRow: 1,
  ballLaunchDelay: 100, // ms between each ball launch
} as const

export type GameConfig = typeof GAME_CONFIG
