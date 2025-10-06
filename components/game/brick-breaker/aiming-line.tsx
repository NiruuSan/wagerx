import type React from "react"
import { AIMING_LINE_COLOR, AIMING_LINE_WIDTH } from "@/lib/game/brick-breaker/constants"

interface AimingLineProps {
  startX: number
  startY: number
  endX: number
  endY: number
  isVisible: boolean
}

const AimingLine: React.FC<AimingLineProps> = ({ startX, startY, endX, endY, isVisible }) => {
  if (!isVisible) {
    return null
  }

  return (
    <svg className="absolute top-0 left-0 w-full h-full pointer-events-none" aria-hidden="true">
      <line x1={startX} y1={startY} x2={endX} y2={endY} stroke={AIMING_LINE_COLOR} strokeWidth={AIMING_LINE_WIDTH} />
    </svg>
  )
}

export default AimingLine
