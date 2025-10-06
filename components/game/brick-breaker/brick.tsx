import type React from "react"
import { SQUARE_SIZE, BRICK_STROKE_WIDTH, BRICK_STROKE_COLOR } from "@/lib/game/brick-breaker/constants"

interface BrickProps {
  top: number
  left: number
  lives: number
}

const Brick: React.FC<BrickProps> = ({ top, left, lives }) => {
  return (
    <div
      className="absolute box-border flex items-center justify-center"
      style={{
        width: `${SQUARE_SIZE}px`,
        height: `${SQUARE_SIZE}px`,
        top: `${top}px`,
        left: `${left}px`,
        backgroundColor: "transparent",
        boxShadow: `inset 0 0 0 ${BRICK_STROKE_WIDTH}px ${BRICK_STROKE_COLOR}`,
        pointerEvents: "none", // Bricks themselves don't need to capture mouse events
      }}
      aria-label={`Brick with ${lives} lives`}
    >
      {lives > 0 && (
        <span className="text-black font-bold text-xl select-none" aria-hidden="true">
          {lives}
        </span>
      )}
    </div>
  )
}

export default Brick
