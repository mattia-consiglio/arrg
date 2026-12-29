export interface Resources {
	xp: number
	gold: number
	rhum: number
	water: number
	food: number
}

// Game state interfaces
export interface GameState {
	currentTurn: number
	dayTime: 'day' | 'night'
	dayCount: number
	turnInDay: number
	isPlayerTurn: boolean
	targetedEnemyId: number | null
	portsBeingConquered: Record<string, number> // portId -> turnsOccupied
}

export interface ShipTemplate {
	level: number
	hp: number
	maxHp: number
	cannonPower: number
	cannonAmount: number
	maxStorage: number
	crew: number
	motionRange: number
	attackRange: number
	speed: number
	xpNeeded: number
	sprites: {
		player: string[]
		bot: string[]
	}
}

export interface Port {
	id: string
	direction: 'nord' | 'sud' | 'est' | 'ovest'
	owner: 'player' | 'bot'
	interactionCells: { x: number; y: number }[]
	deadZones: { x: number; y: number }[]
	position: Position
}

export interface MapCell {
	x: number
	y: number
	type?: string
	direction?: 'nord' | 'sud' | 'est' | 'ovest'
	hasShip?: boolean
	hasBarrel?: boolean
	interactive?: boolean
	isDeadZone?: boolean
	isMolo?: boolean
	isAmichevole?: boolean
	isNemico?: boolean
	isReachable?: boolean
	isAttackable?: boolean
}

export interface Position {
	x: number
	y: number
}

export type ShipType = 'player' | 'bot'
export type Direction = 'up' | 'down' | 'left' | 'right'

export interface Barrel {
	id: string
	position: Position
	resources: Resources
}

export interface EnemyShip {
	id: number
	position: Position
	level: number
	hp: number
	maxHp: number
	type: 'bot'
	resources: Resources
	attackRange: number
	motionRange: number
	cannonPower: number
	isTargeted: boolean
	isReturningToPort: boolean
}

export interface GameContextType {
	mapCells: MapCell[]
	ports: Port[]
	playerPosition: Position
	playerResources: Resources
	playerLevel: number
	playerHp: number
	playerMaxHp: number
	playerAttackRange: number
	playerMotionRange: number
	playerCannonPower: number
	enemyShips: EnemyShip[]
	barrels: Barrel[]
	gameState: GameState
	isDragging: boolean
	isShipMoving: boolean
	reachableCells: Position[]
	attackableCells: Position[]
	isGameOver: boolean
	isVictory: boolean
	isBotTurn: boolean
	isAnimatingEnemyShips: boolean
	currentAnimatingShipIndex: number

	// Methods
	setIsDragging: (isDragging: boolean) => void
	setIsShipMoving: (isMoving: boolean) => void
	movePlayer: (x: number, y: number) => void
	updatePlayerResources: (resources: Partial<Resources>) => void
	spawnPort: (x: number, y: number, direction: Port['direction'], ownedByPlayer: boolean) => void
	initGame: () => void
	updatePlayerLevel: (level: number) => void
	updatePlayerHp: (hp: number) => void
	updatePlayerMaxHp: (maxHp: number) => void
	placePlayerInFriendlyPort: () => void
	attackEnemy: (enemyId: number) => void
	targetEnemy: (enemyId: number) => void
	endTurn: () => void
	collectBarrel: (barrelId: string) => void
	calculateReachableCells: () => void
	calculateAttackableCells: () => void
	restartGame: () => void
}
