// Game Area Dimensions & Grid Configuration
export const NUM_ROWS = 9
export const NUM_COLS = 7
export const SQUARE_SIZE = 68 // pixels

// Content area dimensions derived from grid configuration
export const GAME_AREA_CONTENT_WIDTH = NUM_COLS * SQUARE_SIZE // 7 * 68 = 476 pixels
export const GAME_AREA_CONTENT_HEIGHT = NUM_ROWS * SQUARE_SIZE // 9 * 68 = 612 pixels

export const GAME_AREA_BORDER_WIDTH = 10 // pixels

// Colors defined in the requirements
export const PAGE_BACKGROUND_COLOR = "#FFFFFF" // White background
export const GAME_AREA_BACKGROUND_COLOR = "#FFFFFF" // White game area
export const GAME_AREA_OUTLINE_COLOR = "#000000" // Black border
export const GROUND_LINE_COLOR = "#000000" // Black ground line

// Ball properties
export const BALL_SIZE = 18 // pixels
export const BALL_COLOR = "#000000" // Black ball
export const BALL_SPEED = 4 // pixels per frame
export const BALL_LAUNCH_DELAY_FRAMES = 10 // Frames between launching each ball in a volley
export const BALL_GATHER_SPEED = 3 // Pixels per frame for balls sliding on the ground

// Aiming Line properties
export const AIMING_LINE_COLOR = "#000000" // Black aiming line
export const AIMING_LINE_WIDTH = 2 // pixels
// AIMING_LINE_MAX_Y_FROM_TOP is the highest Y-coordinate (closest to top of screen) the aiming line can reach.
// This corresponds to the top of Row 3.
export const AIMING_LINE_MAX_Y_FROM_TOP = GAME_AREA_CONTENT_HEIGHT - 3 * SQUARE_SIZE

// MIN_AIM_TARGET_Y_CONSTRAINT is the lowest Y-coordinate (furthest from top of screen) the aiming line can target.
// This corresponds to the top of Row 2. It makes it impossible to launch "below" this line.
export const MIN_AIM_TARGET_Y_CONSTRAINT = GAME_AREA_CONTENT_HEIGHT - 2 * SQUARE_SIZE

// Game states
export const BALL_STATE_READY = "ready"
export const BALL_STATE_AIMING = "aiming"
export const BALL_STATE_IN_FLIGHT = "inFlight" // Represents that a volley is active
export const GAME_STATE_GAME_OVER = "gameOver"

// Ball Instance Statuses (within a volley)
export const BALL_INSTANCE_STATUS_LAUNCHING = "launching"
export const BALL_INSTANCE_STATUS_IN_FLIGHT = "inFlight"
export const BALL_INSTANCE_STATUS_GATHERING = "gathering"
export const BALL_INSTANCE_STATUS_STOPPED = "stoppedOnGround"

// Ground position
export const GROUND_Y_POSITION = GAME_AREA_CONTENT_HEIGHT - SQUARE_SIZE // Top surface of the ground line (Row 1)

// Brick properties
export const BRICK_STROKE_WIDTH = 6 // pixels // Updated as per original spec and previous intent
export const BRICK_STROKE_COLOR = "#000000" // Black brick stroke
export const BRICK_SPAWN_ROW = 8 // Bricks spawn on Row 8
export const MIN_BRICKS_PER_ROUND = 1
export const MAX_BRICKS_PER_ROUND = 7

// Fast Forward properties
export const FAST_FORWARD_THRESHOLD_SECONDS = 30 // Seconds before button appears
export const FAST_FORWARD_MULTIPLIER = 2.5 // Speed multiplier

// Conceptual row/column names (not directly used in rendering yet)
export const FLOOR_ROW_NAME = "floor" // Row 1
export const SKY_ROW_NAME = "sky" // Row 9
