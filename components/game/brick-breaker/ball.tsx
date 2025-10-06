import type React from "react"
import { BALL_SIZE, BALL_COLOR } from "@/lib/game/brick-breaker/constants"

interface BallProps {
  top: number // pixels from the top of the game area content
  left: number // pixels from the left of the game area content
}

const Ball: React.FC<BallProps> = ({ top, left }) => {
  return (
    <div
      className="absolute rounded-full"
      style={{
        width: `${BALL_SIZE}px`,
        height: `${BALL_SIZE}px`,
        top: `${top}px`,
        left: `${left}px`,
        backgroundColor: BALL_COLOR,
        transform: "translateZ(0)", // Promotes to its own layer for smoother animation
      }}
      role="img"
      aria-label="Ball"
    />
  )
}

export default Ball
