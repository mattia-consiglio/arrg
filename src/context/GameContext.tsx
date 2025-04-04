import {
	createContext,
	useState,
	useContext,
	ReactNode,
	useEffect,
} from "react";
import { 
	MapCell, 
	Port, 
	Position, 
	Resources, 
	EnemyShip, 
	GameState, 
	Barrel,
	GameContextType as GameContextTypeFromTypes 
} from "../types";
import { 
	COL_COUNT, 
	ROW_COUNT, 
	TEMPLATE_RESOURCES, 
	SHIPS_TEMPLATE 
} from "../config/gameConfig";
import { randomInt, calculateDistance } from "../utils/gameUtils";

// Move to types/index.ts later
// interface GameContextType {
// 	mapCells: MapCell[];
// 	ports: Port[];
// 	playerPosition: Position;
// 	playerResources: Resources;
// 	playerLevel: number;
// 	playerHp: number;
// 	playerMaxHp: number;
// 	enemyShips: EnemyShip[];
// 	isDragging: boolean;
// 	isShipMoving: boolean;
// 	setIsDragging: (isDragging: boolean) => void;
// 	setIsShipMoving: (isMoving: boolean) => void;
// 	movePlayer: (x: number, y: number) => void;
// 	updatePlayerResources: (resources: Partial<Resources>) => void;
// 	spawnPort: (
// 		x: number,
// 		y: number,
// 		direction: Port["direction"],
// 		ownedByPlayer: boolean,
// 	) => void;
// 	initGame: () => void;
// 	updatePlayerLevel: (level: number) => void;
// 	updatePlayerHp: (hp: number) => void;
// 	updatePlayerMaxHp: (maxHp: number) => void;
// 	placePlayerInFriendlyPort: () => void;
// }

const GameContext = createContext<GameContextTypeFromTypes | undefined>(undefined);

export const useGameContext = () => {
	const context = useContext(GameContext);
	if (!context) {
		throw new Error("useGameContext must be used within a GameProvider");
	}
	return context;
};

export const GameProvider = ({ children }: { children: ReactNode }) => {
	const [mapCells, setMapCells] = useState<MapCell[]>([]);
	const [ports, setPorts] = useState<Port[]>([]);
	const [playerPosition, setPlayerPosition] = useState<Position>({
		x: 0,
		y: 0,
	});
	const [playerResources, setPlayerResources] = useState<Resources>({
		...TEMPLATE_RESOURCES,
		gold: 100,
		water: 5,
		food: 5,
	});
	const [playerLevel, setPlayerLevel] = useState(1);
	const [playerHp, setPlayerHp] = useState(100);
	const [playerMaxHp, setPlayerMaxHp] = useState(100);
	const [isDragging, setIsDragging] = useState(false);
	const [isShipMoving, setIsShipMoving] = useState(false);
	const [enemyShips, setEnemyShips] = useState<EnemyShip[]>([]);
	const [barrels, setBarrels] = useState<Barrel[]>([]);
	const [reachableCells, setReachableCells] = useState<Position[]>([]);
	const [attackableCells, setAttackableCells] = useState<Position[]>([]);
	
	// Game state tracking
	const [gameState, setGameState] = useState<GameState>({
		currentTurn: 1,
		dayTime: 'day',
		dayCount: 1,
		turnInDay: 1,
		isPlayerTurn: true,
		targetedEnemyId: null,
		portsBeingConquered: {}
	});

	// Aggiungiamo due nuovi stati al GameContext
	const [isGameOver, setIsGameOver] = useState(false);
	const [isVictory, setIsVictory] = useState(false);
	const [isBotTurn, setIsBotTurn] = useState(false);
	const [isAnimatingEnemyShips, setIsAnimatingEnemyShips] = useState(false);
	const [currentAnimatingShipIndex, setCurrentAnimatingShipIndex] = useState(-1);

	// Getter for player stats based on level
	const getPlayerShipTemplate = () => {
		return SHIPS_TEMPLATE.find(ship => ship.level === playerLevel) || SHIPS_TEMPLATE[0];
	};
	
	const playerAttackRange = getPlayerShipTemplate().attackRange;
	const playerMotionRange = getPlayerShipTemplate().motionRange;
	const playerCannonPower = getPlayerShipTemplate().cannonPower;

	// Funzione per generare una posizione casuale valida (non in deadzone o occupata)
	const generateRandomPosition = (existingPositions: Position[] = []): Position => {
		// Massimi tentativi per evitare loop infiniti
		const maxAttempts = 300; // Aumentato ulteriormente per dare più possibilità
		let attempts = 0;
		
		// Crea un set per tutte le posizioni occupate
		const occupiedPositionsSet = new Set<string>();
		
		// Aggiungi la posizione del giocatore
		occupiedPositionsSet.add(`${playerPosition.x},${playerPosition.y}`);
		
		// Aggiungi le posizioni delle navi nemiche esistenti
		enemyShips.forEach(ship => {
			occupiedPositionsSet.add(`${ship.position.x},${ship.position.y}`);
		});
		
		// Aggiungi le posizioni già generate per le nuove navi
		existingPositions.forEach(pos => {
			occupiedPositionsSet.add(`${pos.x},${pos.y}`);
		});
		
		// Aggiungi tutte le posizioni di zone morte
		mapCells.forEach(cell => {
			if (cell.isDeadZone) {
				occupiedPositionsSet.add(`${cell.x},${cell.y}`);
			}
		});
		
		// Prima strategia: tenta posizioni completamente casuali
		while (attempts < maxAttempts) {
			const x = randomInt(COL_COUNT);
			const y = randomInt(ROW_COUNT);
			const posKey = `${x},${y}`;
			
			if (!occupiedPositionsSet.has(posKey)) {
				// Controlla una volta di più che la cella non sia una deadzone
				const cell = mapCells.find(cell => cell.x === x && cell.y === y);
				if (cell && !cell.isDeadZone) {
					return { x, y };
				}
			}
			
			attempts++;
		}
		
		// Seconda strategia: cerca sistematicamente in tutta la mappa
		for (let y = 0; y < ROW_COUNT; y++) {
			for (let x = 0; x < COL_COUNT; x++) {
				const posKey = `${x},${y}`;
				
				if (!occupiedPositionsSet.has(posKey)) {
					// Controlla una volta di più che la cella non sia una deadzone
					const cell = mapCells.find(cell => cell.x === x && cell.y === y);
					if (cell && !cell.isDeadZone) {
						return { x, y };
					}
				}
			}
		}
		
		// Terza strategia: trova un punto molto distante dalle altre navi
		// Inizializza con la prima cella libera trovata
		let bestPosition: Position | null = null;
		let maxMinDistance = -1;
		
		for (let y = 0; y < ROW_COUNT; y += 2) { // Salta alcune celle per velocizzare
			for (let x = 0; x < COL_COUNT; x += 2) { // Salta alcune celle per velocizzare
				const posKey = `${x},${y}`;
				
				if (!occupiedPositionsSet.has(posKey)) {
					// Calcola la distanza minima da tutte le altre entità
					let minDistance = Infinity;
					
					// Distanza dal giocatore
					const distToPlayer = calculateDistance(x, y, playerPosition.x, playerPosition.y);
					minDistance = Math.min(minDistance, distToPlayer);
					
					// Distanza dalle navi nemiche
					enemyShips.forEach(ship => {
						const dist = calculateDistance(x, y, ship.position.x, ship.position.y);
						minDistance = Math.min(minDistance, dist);
					});
					
					// Distanza dalle posizioni già generate
					existingPositions.forEach(pos => {
						const dist = calculateDistance(x, y, pos.x, pos.y);
						minDistance = Math.min(minDistance, dist);
					});
					
					// Se questa posizione ha una distanza minima maggiore della migliore trovata finora
					if (minDistance > maxMinDistance) {
						const cell = mapCells.find(cell => cell.x === x && cell.y === y);
						if (cell && !cell.isDeadZone) {
							maxMinDistance = minDistance;
							bestPosition = { x, y };
						}
					}
				}
			}
		}
		
		// Se abbiamo trovato una posizione valida, usala
		if (bestPosition) {
			return bestPosition;
		}
		
		// Quarta strategia: posizioni ai bordi della mappa, lontane dagli angoli
		const borderPositions: Position[] = [];
		
		// Bordo superiore
		for (let x = 5; x < COL_COUNT - 5; x++) {
			const posKey = `${x},5`;
			if (!occupiedPositionsSet.has(posKey)) {
				borderPositions.push({ x, y: 5 });
			}
		}
		
		// Bordo inferiore
		for (let x = 5; x < COL_COUNT - 5; x++) {
			const posKey = `${x},${ROW_COUNT - 5}`;
			if (!occupiedPositionsSet.has(posKey)) {
				borderPositions.push({ x, y: ROW_COUNT - 5 });
			}
		}
		
		// Bordo sinistro
		for (let y = 5; y < ROW_COUNT - 5; y++) {
			const posKey = `5,${y}`;
			if (!occupiedPositionsSet.has(posKey)) {
				borderPositions.push({ x: 5, y });
			}
		}
		
		// Bordo destro
		for (let y = 5; y < ROW_COUNT - 5; y++) {
			const posKey = `${COL_COUNT - 5},${y}`;
			if (!occupiedPositionsSet.has(posKey)) {
				borderPositions.push({ x: COL_COUNT - 5, y });
			}
		}
		
		// Se abbiamo trovato posizioni ai bordi, ne scegliamo una casualmente
		if (borderPositions.length > 0) {
			const randomIndex = Math.floor(Math.random() * borderPositions.length);
			return borderPositions[randomIndex];
		}
		
		// Quinta strategia (emergenza): posizioni hardcoded, molto disperse
		const emergencyPositions = [
			{ x: 10, y: 10 },
			{ x: COL_COUNT - 10, y: 10 },
			{ x: 10, y: ROW_COUNT - 10 },
			{ x: COL_COUNT - 10, y: ROW_COUNT - 10 },
			{ x: Math.floor(COL_COUNT / 2), y: Math.floor(ROW_COUNT / 2) },
			{ x: Math.floor(COL_COUNT / 3), y: Math.floor(ROW_COUNT / 3) },
			{ x: Math.floor(COL_COUNT * 2/3), y: Math.floor(ROW_COUNT * 2/3) },
			{ x: Math.floor(COL_COUNT / 4), y: Math.floor(ROW_COUNT * 3/4) },
			{ x: Math.floor(COL_COUNT * 3/4), y: Math.floor(ROW_COUNT / 4) }
		];
		
		// Troviamo la prima posizione di emergenza non occupata
		for (const pos of emergencyPositions) {
			const posKey = `${pos.x},${pos.y}`;
			if (!occupiedPositionsSet.has(posKey)) {
				console.warn("Using emergency position for ship placement:", pos);
				return pos;
			}
		}
		
		// Se anche questo fallisce, genera una posizione completamente casuale, ignorando le occupazioni
		// (ultima risorsa)
		const randomX = randomInt(COL_COUNT - 10) + 5; // Almeno 5 celle dal bordo
		const randomY = randomInt(ROW_COUNT - 10) + 5; // Almeno 5 celle dal bordo
		console.error("Utilizzata posizione di fallback ESTREMO dopo tutti i tentativi");
		return { x: randomX, y: randomY };
	};

	// Funzione per generare risorse casuali per le navi nemiche
	const generateRandomResources = (shipLevel: number): Resources => {
		const multiplier = shipLevel;
		return {
			xp: 0,
			gold: randomInt(20 * multiplier) + 10 * multiplier,
			rhum: randomInt(5 * multiplier),
			water: randomInt(5 * multiplier) + 2,
			food: randomInt(3 * multiplier) + 1
		};
	};

	// Funzione per generare navi nemiche
	const spawnEnemyShips = (count: number) => {
		const newEnemyShips: EnemyShip[] = [];
		const generatedPositions: Position[] = [];
		
		for (let i = 0; i < count; i++) {
			// Passa le posizioni già generate per evitare duplicati
			const position = generateRandomPosition(generatedPositions);
			
			// Verifica finale che la posizione non sia già occupata
			const posKey = `${position.x},${position.y}`;
			const isDuplicate = generatedPositions.some(
				pos => pos.x === position.x && pos.y === position.y
			);
			
			if (isDuplicate) {
				console.error(`Posizione duplicata rilevata: ${posKey}`);
				// Tenta un'ultima volta con una posizione forzata (diversa da tutte le altre)
				let found = false;
				for (let offsetX = 0; offsetX < COL_COUNT && !found; offsetX++) {
					for (let offsetY = 0; offsetY < ROW_COUNT && !found; offsetY++) {
						const newX = (position.x + offsetX) % COL_COUNT;
						const newY = (position.y + offsetY) % ROW_COUNT;
						
						const cellOccupied = 
							generatedPositions.some(pos => pos.x === newX && pos.y === newY) ||
							enemyShips.some(ship => ship.position.x === newX && ship.position.y === newY) ||
							(playerPosition.x === newX && playerPosition.y === newY);
						
						const cell = mapCells.find(cell => cell.x === newX && cell.y === newY);
						const isDeadZone = cell?.isDeadZone || false;
						
						if (!cellOccupied && !isDeadZone) {
							position.x = newX;
							position.y = newY;
							found = true;
						}
					}
				}
			}
			
			// Aggiungi la posizione alle posizioni già utilizzate
			generatedPositions.push({ ...position });
			
			// Genera un livello casuale per le navi nemiche (1, 2 o 3)
			const level = Math.floor(Math.random() * 3) + 1;
			const shipTemplate = SHIPS_TEMPLATE.find(ship => ship.level === level) || SHIPS_TEMPLATE[0];
			
			newEnemyShips.push({
				id: i + 1,
				position: { ...position }, // Clone per sicurezza
				level,
				hp: shipTemplate.hp,
				maxHp: shipTemplate.maxHp,
				type: 'bot',
				resources: generateRandomResources(level),
				attackRange: shipTemplate.attackRange,
				motionRange: shipTemplate.motionRange,
				cannonPower: shipTemplate.cannonPower,
				isTargeted: false,
				isReturningToPort: false
			});
		}
		
		// Verifica finale per rilevare duplicati
		const positionMap = new Map<string, number>();
		let hasDuplicates = false;
		
		newEnemyShips.forEach((ship, index) => {
			const posKey = `${ship.position.x},${ship.position.y}`;
			if (positionMap.has(posKey)) {
				hasDuplicates = true;
				console.error(`Duplicato rilevato dopo la generazione: Nave ${index} e Nave ${positionMap.get(posKey)} in posizione ${posKey}`);
			} else {
				positionMap.set(posKey, index);
			}
		});
		
		if (hasDuplicates) {
			console.warn("Rilevate posizioni duplicate, ricalcolo le posizioni...");
			// Se ci sono ancora duplicati, riprova completamente
			spawnEnemyShips(count);
			return;
		}
		
		console.log(`Generate ${newEnemyShips.length} navi nemiche senza sovrapposizioni`);
		setEnemyShips(newEnemyShips);
	};

	// Funzione per posizionare il giocatore in un porto amico
	const placePlayerInFriendlyPort = () => {
		const friendlyPort = ports.find((port) => port.owner === "player");
		if (friendlyPort && friendlyPort.interactionCells.length > 0) {
			// Prendiamo una cella di interazione in posizione centrale se possibile
			const cellIndex = Math.floor(friendlyPort.interactionCells.length / 2);
			const initialCell = friendlyPort.interactionCells[cellIndex];
			setPlayerPosition({ x: initialCell.x, y: initialCell.y });
			console.log("Nave spawnata nel porto amico alle coordinate:", initialCell);
		} else {
			console.warn("Nessun porto amico trovato per lo spawn della nave");
		}
	};

	// Funzione per calcolare le celle raggiungibili dal giocatore
	const calculateReachableCells = () => {
		console.log("Calculating reachable cells from position:", playerPosition);
		const shipTemplate = getPlayerShipTemplate();
		const range = shipTemplate.motionRange;
		const newReachableCells: Position[] = [];

		// Aggiunta di controlli di sicurezza
		if (isBotTurn || isAnimatingEnemyShips) {
			console.warn("Skipping reachable cells calculation during bot turn or animation");
			return;
		}

		for (let y = 0; y < ROW_COUNT; y++) {
			for (let x = 0; x < COL_COUNT; x++) {
				const distance = calculateDistance(playerPosition.x, playerPosition.y, x, y);
				
				// Check if the cell is within range and not occupied by any entities
				if (distance <= range) {
					const cell = mapCells.find(c => c.x === x && c.y === y);
					
					// Verifica che la cella non sia occupata da navi nemiche
					const isOccupiedByEnemy = enemyShips.some(ship => ship.position.x === x && ship.position.y === y);
					
					// Verifica che la cella non sia una zona morta
					const isDeadZone = cell?.isDeadZone || false;
					
					// La cella è raggiungibile solo se non è occupata e non è una zona morta
					if (!isOccupiedByEnemy && !isDeadZone) {
						newReachableCells.push({ x, y });
					}
				}
			}
		}

		console.log(`Found ${newReachableCells.length} reachable cells`);

		// Prima aggiorniamo le celle raggiungibili nello stato
		setReachableCells(newReachableCells);
		
		// Poi aggiorniamo il flag isReachable nelle celle della mappa
		setMapCells(prev => {
			// Crea una copia profonda per evitare problemi di riferimento
			const updatedCells = prev.map(cell => ({
				...cell,
				isReachable: false // Resettiamo tutti a false
			}));
			
			// Ora aggiorniamo solo le celle che sono effettivamente raggiungibili
			newReachableCells.forEach(pos => {
				const index = updatedCells.findIndex(cell => cell.x === pos.x && cell.y === pos.y);
				if (index !== -1) {
					updatedCells[index].isReachable = true;
				}
			});
			
			return updatedCells;
		});
	};

	// Funzione per calcolare le celle attaccabili dal giocatore
	const calculateAttackableCells = () => {
		const shipTemplate = getPlayerShipTemplate();
		const range = shipTemplate.attackRange;
		const newAttackableCells: Position[] = [];

		enemyShips.forEach(ship => {
			const distance = calculateDistance(playerPosition.x, playerPosition.y, ship.position.x, ship.position.y);
			if (distance <= range) {
				newAttackableCells.push(ship.position);
			}
		});

		setAttackableCells(newAttackableCells);
		
		// Update enemy ships with attackable property
		setEnemyShips(prev => prev.map(ship => ({
			...ship,
			isTargeted: newAttackableCells.some(pos => pos.x === ship.position.x && pos.y === ship.position.y)
		})));
		
		// Update map cells with attackable property
		setMapCells(prev => prev.map(cell => ({
			...cell,
			isAttackable: newAttackableCells.some(pos => pos.x === cell.x && pos.y === cell.y)
		})));
	};

	// Funzione per attaccare una nave nemica
	const attackEnemy = (enemyId: number) => {
		// Find the enemy ship
		const enemyShip = enemyShips.find(ship => ship.id === enemyId);
		if (!enemyShip) return;
		
		// Check if the enemy is in attack range
		const distance = calculateDistance(
			playerPosition.x, playerPosition.y, 
			enemyShip.position.x, enemyShip.position.y
		);
		
		if (distance > playerAttackRange) {
			console.warn("Enemy ship is out of attack range");
			return;
		}
		
		// Calculate damage
		const playerShipTemplate = getPlayerShipTemplate();
		const damage = playerShipTemplate.cannonPower;
		
		// Apply damage to enemy
		const updatedEnemyShips = enemyShips.map(ship => {
			if (ship.id === enemyId) {
				const newHp = Math.max(0, ship.hp - damage);
				return {
					...ship,
					hp: newHp,
					isReturningToPort: newHp <= ship.maxHp * 0.25 // If HP <= 25%, ship will retreat
				};
			}
			return ship;
		});
		
		// If enemy is destroyed, create a barrel with its resources
		const updatedEnemyShip = updatedEnemyShips.find(ship => ship.id === enemyId);
		if (updatedEnemyShip && updatedEnemyShip.hp <= 0) {
			// Create a barrel with enemy resources
			const newBarrel: Barrel = {
				id: `barrel-${Date.now()}`,
				position: { ...updatedEnemyShip.position },
				resources: { ...updatedEnemyShip.resources }
			};
			
			setBarrels(prev => [...prev, newBarrel]);
			
			// Remove the destroyed enemy ship
			setEnemyShips(updatedEnemyShips.filter(ship => ship.id !== enemyId));
			
			// Update the cell to indicate there's a barrel
			setMapCells(prev => prev.map(cell => {
				if (cell.x === newBarrel.position.x && cell.y === newBarrel.position.y) {
					return { ...cell, hasBarrel: true };
				}
				return cell;
			}));
			
			// Award XP to the player (10% of the destroyed enemy's max HP)
			const xpGained = Math.round(updatedEnemyShip.maxHp * 0.1);
			setPlayerResources(prev => ({
				...prev,
				xp: prev.xp + xpGained
			}));
			
			// Show XP gain notification (optional)
			console.log(`Gained ${xpGained} XP from destroying an enemy ship!`);
		} else {
			// Enemy ship counterattacks if not destroyed
			const enemyDamage = updatedEnemyShip?.cannonPower || 0;
			setPlayerHp(prev => Math.max(0, prev - enemyDamage));
			
			// Update the enemy ships state
			setEnemyShips(updatedEnemyShips);
		}
		
		// End player turn after attack
		endTurn();
	};

	// Funzione per selezionare una nave nemica come bersaglio
	const targetEnemy = (enemyId: number) => {
		setGameState(prev => ({
			...prev,
			targetedEnemyId: enemyId
		}));
	};

	// Funzione per raccogliere un barile
	const collectBarrel = (barrelId: string) => {
		const barrel = barrels.find(b => b.id === barrelId);
		if (!barrel) return;
		
		// Add barrel resources to player
		updatePlayerResources(barrel.resources);
		
		// Remove the barrel
		setBarrels(prev => prev.filter(b => b.id !== barrelId));
		
		// Update the cell to indicate there's no longer a barrel
		setMapCells(prev => prev.map(cell => {
			if (cell.x === barrel.position.x && cell.y === barrel.position.y) {
				return { ...cell, hasBarrel: false };
			}
			return cell;
		}));
	};

	// Funzione per terminare il turno
	const endTurn = () => {
		// Imposta il flag del turno dei bot
		setIsBotTurn(true);
		
		// Process AI turns con animazioni sequenziali
		processEnemyTurnsSequentially();
	};

	// Nuova funzione per verificare se una posizione è occupata
	const isPositionOccupied = (position: Position): boolean => {
		// Controlla se la posizione è occupata dalla nave del giocatore
		if (position.x === playerPosition.x && position.y === playerPosition.y) {
			return true;
		}
		
		// Controlla se la posizione è occupata da altre navi nemiche
		if (enemyShips.some(ship => ship.position.x === position.x && ship.position.y === position.y)) {
			return true;
		}
		
		// Controlla se la posizione è una zona morta
		const cell = mapCells.find(cell => cell.x === position.x && cell.y === position.y);
		if (cell?.isDeadZone) {
			return true;
		}
		
		return false;
	};

	// Nuova funzione per processare i turni dei nemici in modo sequenziale
	const processEnemyTurnsSequentially = async () => {
		// Invece di sostituire le funzioni, imposta un flag per disabilitare i calcoli
		// durante l'animazione delle navi nemiche
		setIsAnimatingEnemyShips(true);
		
		// Prepara l'array di navi e posizioni occupate
		const occupiedPositions: Set<string> = new Set();
		occupiedPositions.add(`${playerPosition.x},${playerPosition.y}`);
		
		// Aggiungi tutte le posizioni occupate dalle navi nemiche
		enemyShips.forEach(ship => {
			occupiedPositions.add(`${ship.position.x},${ship.position.y}`);
		});
		
		// Aggiungi tutte le posizioni di zone morte
		mapCells.forEach(cell => {
			if (cell.isDeadZone) {
				occupiedPositions.add(`${cell.x},${cell.y}`);
			}
		});
		
		const updatedShips = [...enemyShips];
		// Array per tenere traccia delle mosse
		const moves: { shipIndex: number, newPosition: Position, shipId: number }[] = [];
		
		// Prima fase: calcola tutte le mosse
		for (let i = 0; i < updatedShips.length; i++) {
			const ship = updatedShips[i];
			
			// Probabilità del 60% di muoversi
			const shouldMove = Math.random() < 0.6;
			if (!shouldMove) {
				continue;
			}
			
			if (ship.isReturningToPort) {
				const enemyPort = findNearestEnemyPort(ship.position);
				if (enemyPort) {
					const newPosition = moveTowardsPort(ship.position, enemyPort, ship.motionRange);
					const positionKey = `${newPosition.x},${newPosition.y}`;
					
					if (!occupiedPositions.has(positionKey)) {
						moves.push({ shipIndex: i, newPosition, shipId: ship.id });
						// Prenota la posizione (la consideriamo occupata per le prossime mosse)
						occupiedPositions.add(positionKey);
						// Libera la posizione precedente per le prossime mosse
						occupiedPositions.delete(`${ship.position.x},${ship.position.y}`);
					}
				}
			} else {
				const distanceToPlayer = calculateDistance(
					ship.position.x, ship.position.y,
					playerPosition.x, playerPosition.y
				);
				
				if (distanceToPlayer <= ship.attackRange) {
					continue;
				}
				
				if (distanceToPlayer <= ship.motionRange * 2) {
					const newPosition = moveTowardsPlayer(ship.position, ship.motionRange);
					const positionKey = `${newPosition.x},${newPosition.y}`;
					
					if (!occupiedPositions.has(positionKey)) {
						moves.push({ shipIndex: i, newPosition, shipId: ship.id });
						// Prenota la posizione (la consideriamo occupata per le prossime mosse)
						occupiedPositions.add(positionKey);
						// Libera la posizione precedente per le prossime mosse
						occupiedPositions.delete(`${ship.position.x},${ship.position.y}`);
					}
				} else {
					let attempts = 0;
					let foundValidMove = false;
					
					while (!foundValidMove && attempts < 5) {
						const randomMove = getRandomMove(ship.position, ship.motionRange);
						const positionKey = `${randomMove.x},${randomMove.y}`;
						
						if (!occupiedPositions.has(positionKey)) {
							moves.push({ shipIndex: i, newPosition: randomMove, shipId: ship.id });
							// Prenota la posizione (la consideriamo occupata per le prossime mosse)
							occupiedPositions.add(positionKey);
							// Libera la posizione precedente per le prossime mosse
							occupiedPositions.delete(`${ship.position.x},${ship.position.y}`);
							foundValidMove = true;
						}
						
						attempts++;
					}
				}
			}
		}
		
		// Se non ci sono mosse da eseguire, termina immediatamente
		if (moves.length === 0) {
			setIsAnimatingEnemyShips(false);
			finishEnemyTurn();
			return;
		}
		
		// Seconda fase: esegui le mosse con animazioni
		setCurrentAnimatingShipIndex(-1);
		
		// Funzione per eseguire le mosse in sequenza
		const animateNextShip = (index: number) => {
			if (index >= moves.length) {
				// Tutte le animazioni sono completate
				setIsAnimatingEnemyShips(false);
				setCurrentAnimatingShipIndex(-1);
				
				finishEnemyTurn();
				return;
			}
			
			const move = moves[index];
			
			// Verifica nuovamente che la posizione non sia occupata in tempo reale
			// (questo è un controllo di sicurezza extra)
			const positionKey = `${move.newPosition.x},${move.newPosition.y}`;
			const realTimeOccupiedPositions = new Set<string>();
			
			// Costruisci nuovamente l'insieme delle posizioni occupate
			realTimeOccupiedPositions.add(`${playerPosition.x},${playerPosition.y}`);
			enemyShips.forEach(ship => {
				if (ship.id !== move.shipId) { // Escludi la nave corrente
					realTimeOccupiedPositions.add(`${ship.position.x},${ship.position.y}`);
				}
			});
			
			if (realTimeOccupiedPositions.has(positionKey)) {
				console.warn(`Position ${positionKey} is now occupied, skipping move for ship ${move.shipId}`);
				// Salta questa mossa e passa alla prossima
				animateNextShip(index + 1);
				return;
			}
			
			setCurrentAnimatingShipIndex(move.shipId);
			
			// Aggiorna la nave con la nuova posizione
			const newShips = [...enemyShips];
			const shipToMoveIndex = newShips.findIndex(ship => ship.id === move.shipId);
			if (shipToMoveIndex !== -1) {
				newShips[shipToMoveIndex] = {
					...newShips[shipToMoveIndex],
					position: move.newPosition
				};
				
				setEnemyShips(newShips);
				
				// Attendi che l'animazione sia completata (stessa durata dell'animazione della nave del giocatore)
				setTimeout(() => {
					animateNextShip(index + 1);
				}, 500); // 500ms per garantire che l'animazione sia completa
			} else {
				// La nave non esiste più (potrebbe essere stata distrutta), passa alla prossima
				animateNextShip(index + 1);
			}
		};
		
		// Avvia la prima animazione
		animateNextShip(0);
	};
	
	// Funzione per completare il turno dei nemici
	const finishEnemyTurn = () => {
		console.log("Completing enemy turn, updating game state...");
		
		// Update game state for next turn
		setGameState(prev => {
			let newTurnInDay = prev.turnInDay + 1;
			let newDayTime = prev.dayTime;
			let newDayCount = prev.dayCount;
			
			// Handle day/night cycle
			if (newTurnInDay > 5) {
				newTurnInDay = 1;
				newDayTime = prev.dayTime === 'day' ? 'night' : 'day';
				
				// New day starts when transitioning from night to day
				if (newDayTime === 'day') {
					newDayCount++;
					// Consume resources for the crew at the start of a new day
					const shipTemplate = getPlayerShipTemplate();
					const waterConsumption = shipTemplate.crew * 2;
					const foodConsumption = shipTemplate.crew;
					
					setPlayerResources(prev => ({
						...prev,
						water: Math.max(0, prev.water - waterConsumption),
						food: Math.max(0, prev.food - foodConsumption)
					}));
				}
			}
			
			return {
				...prev,
				currentTurn: prev.currentTurn + 1,
				turnInDay: newTurnInDay,
				dayTime: newDayTime,
				dayCount: newDayCount,
				isPlayerTurn: true,
				targetedEnemyId: null
			};
		});
		
		// Process port conquests
		processPortConquests();
		
		// Utilizziamo un timeout per assicurarci che lo stato sia aggiornato
		// prima di calcolare le celle raggiungibili
		console.log("Will calculate reachable cells after enemy turn...");
		setTimeout(() => {
			console.log("Now calculating reachable cells after timeout...");
			// Aggiorna lo stato del Bot Turn prima di calcolare le celle
			setIsBotTurn(false);
			
			// Poi calcola le celle raggiungibili
			calculateReachableCells();
			calculateAttackableCells();
		}, 50);
	};

	// Trova il porto nemico più vicino
	const findNearestEnemyPort = (position: Position): Port | undefined => {
		let nearestPort: Port | undefined;
		let minDistance = Infinity;
		
		ports.forEach(port => {
			if (port.owner === 'bot') {
				port.interactionCells.forEach(cell => {
					const distance = calculateDistance(position.x, position.y, cell.x, cell.y);
					if (distance < minDistance) {
						minDistance = distance;
						nearestPort = port;
					}
				});
			}
		});
		
		return nearestPort;
	};

	// Muove verso un porto
	const moveTowardsPort = (position: Position, port: Port, range: number): Position => {
		if (port.interactionCells.length === 0) return position;
		
		// Find the closest interaction cell
		let closestCell = port.interactionCells[0];
		let minDistance = calculateDistance(position.x, position.y, closestCell.x, closestCell.y);
		
		port.interactionCells.forEach(cell => {
			const distance = calculateDistance(position.x, position.y, cell.x, cell.y);
			if (distance < minDistance) {
				minDistance = distance;
				closestCell = cell;
			}
		});
		
		// If we're already at the port, return current position
		if (minDistance === 0) return position;
		
		// Move towards the closest cell
		const deltaX = closestCell.x - position.x;
		const deltaY = closestCell.y - position.y;
		
		// Normalize and scale by range
		const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
		const moveX = Math.round((deltaX / distance) * Math.min(range, distance));
		const moveY = Math.round((deltaY / distance) * Math.min(range, distance));
		
		return {
			x: position.x + moveX,
			y: position.y + moveY
		};
	};

	// Muove verso il giocatore
	const moveTowardsPlayer = (position: Position, range: number): Position => {
		// Calculate direction towards player
		const deltaX = playerPosition.x - position.x;
		const deltaY = playerPosition.y - position.y;
		
		// Normalize and scale by range
		const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
		const moveX = Math.round((deltaX / distance) * Math.min(range, distance));
		const moveY = Math.round((deltaY / distance) * Math.min(range, distance));
		
		// Ensure the new position is valid
		const newX = Math.max(0, Math.min(COL_COUNT - 1, position.x + moveX));
		const newY = Math.max(0, Math.min(ROW_COUNT - 1, position.y + moveY));
		
		// Utilizza la funzione isPositionOccupied
		if (isPositionOccupied({ x: newX, y: newY })) {
			return position; // Se la posizione è occupata, rimani fermo
		}
		
		return { x: newX, y: newY };
	};

	// Genera una mossa casuale
	const getRandomMove = (position: Position, range: number): Position => {
		const maxAttempts = 10;
		let attempts = 0;
		
		while (attempts < maxAttempts) {
			// Generate a random direction and distance
			const angle = Math.random() * Math.PI * 2;
			const distance = Math.random() * range;
			
			const moveX = Math.round(Math.cos(angle) * distance);
			const moveY = Math.round(Math.sin(angle) * distance);
			
			const newX = position.x + moveX;
			const newY = position.y + moveY;
			
			// Utilizza la funzione isPositionOccupied per verificare la validità
			if (newX >= 0 && newX < COL_COUNT && newY >= 0 && newY < ROW_COUNT && 
				!isPositionOccupied({ x: newX, y: newY })) {
				return { x: newX, y: newY };
			}
			
			attempts++;
		}
		
		// If we couldn't find a valid move, return the original position
		return position;
	};

	// Process port conquests
	const processPortConquests = () => {
		// Check if player is at an enemy port
		const currentCell = mapCells.find(cell => cell.x === playerPosition.x && cell.y === playerPosition.y);
		
		if (currentCell?.isMolo && currentCell?.isNemico) {
			// Find the port
			const port = ports.find(p => 
				p.owner === 'bot' && 
				p.interactionCells.some(cell => cell.x === playerPosition.x && cell.y === playerPosition.y)
			);
			
			if (port) {
				// Update conquest progress
				setGameState(prev => {
					const portsBeingConquered = { ...prev.portsBeingConquered };
					if (!portsBeingConquered[port.id]) {
						portsBeingConquered[port.id] = 1;
					} else {
						portsBeingConquered[port.id]++;
					}
					
					// If port has been occupied for 5 turns, conquer it
					if (portsBeingConquered[port.id] >= 5) {
						// Conquer the port
						conquestPort(port.id);
						// Reset conquest count
						delete portsBeingConquered[port.id];
					}
					
					return {
						...prev,
						portsBeingConquered
					};
				});
			}
		} else {
			// Player is not at an enemy port, reset conquest progress for all ports
			setGameState(prev => ({
				...prev,
				portsBeingConquered: {}
			}));
		}
	};

	// Conquer a port
	const conquestPort = (portId: string) => {
		setPorts(prev => prev.map(port => {
			if (port.id === portId) {
				return {
					...port,
					owner: 'player'
				};
			}
			return port;
		}));
		
		// Update map cells to reflect port ownership change
		updateMapCellsWithPorts(mapCells, ports.map(port => {
			if (port.id === portId) {
				return {
					...port,
					owner: 'player'
				};
			}
			return port;
		}));
		
		// Check if all ports are conquered (win condition)
		const updatedPorts = ports.map(port => 
			port.id === portId ? { ...port, owner: 'player' as const } : port
		);
		const remainingEnemyPorts = updatedPorts.filter(port => port.owner === 'bot').length;
		
		if (remainingEnemyPorts === 0) {
			// Player has won!
			console.log("Congratulations! You have conquered all enemy ports!");
			setIsVictory(true);
			setIsGameOver(true);
		}
	};

	const initGame = () => {
		// Initialize map
		const newMapCells: MapCell[] = [];
		for (let y = 0; y < ROW_COUNT; y++) {
			for (let x = 0; x < COL_COUNT; x++) {
				newMapCells.push({ x, y });
			}
		}
		setMapCells(newMapCells);

		// Creiamo un array temporaneo per i porti
		const newPorts: Port[] = [];
		
		// Spawn ports
		const halfWidth = Math.floor(COL_COUNT / 2) - 1;
		const halfHeight = Math.floor(ROW_COUNT / 2) - 1;
		const playerPortDirection = randomInt(4);

		// Assicuriamoci che ci sia sempre un porto amico
		const guaranteedPlayerPort = playerPortDirection === 4 ? 0 : playerPortDirection;
		
		const port1 = spawnPortInternal(halfWidth, 0, "nord", guaranteedPlayerPort === 0);
		const port2 = spawnPortInternal(COL_COUNT - 1, halfHeight, "est", guaranteedPlayerPort === 1);
		const port3 = spawnPortInternal(halfWidth, ROW_COUNT - 1, "sud", guaranteedPlayerPort === 2);
		const port4 = spawnPortInternal(0, halfHeight, "ovest", guaranteedPlayerPort === 3);
		
		newPorts.push(port1, port2, port3, port4);
		
		// Aggiorniamo lo stato con tutti i porti
		setPorts(newPorts);
		
		// Aggiorniamo le celle con le informazioni dei porti
		updateMapCellsWithPorts(newMapCells, newPorts);
		
		// Posiziona il giocatore in un porto amico dopo che i porti sono stati creati
		const friendlyPort = newPorts.find(port => port.owner === "player");
		if (friendlyPort && friendlyPort.interactionCells.length > 0) {
			const cellIndex = Math.floor(friendlyPort.interactionCells.length / 2);
			const initialCell = friendlyPort.interactionCells[cellIndex];
			setPlayerPosition({ x: initialCell.x, y: initialCell.y });
		}

		// Spawn enemy ships - aumentato a 10 navi
		spawnEnemyShips(10);

		// Initialize game state
		setGameState({
			currentTurn: 1,
			dayTime: 'day',
			dayCount: 1,
			turnInDay: 1,
			isPlayerTurn: true,
			targetedEnemyId: null,
			portsBeingConquered: {}
		});

		// Calculate initial reachable and attackable cells
		calculateReachableCells();
		calculateAttackableCells();
	};

	// Crea un porto senza aggiornare lo stato per evitare problemi di sincronizzazione
	const spawnPortInternal = (
		x: number,
		y: number,
		direction: Port["direction"],
		ownedByPlayer: boolean,
	): Port => {
		const portObj: Port = {
			id: `port-${Date.now()}-${x}-${y}`,
			direction,
			owner: ownedByPlayer ? "player" : "bot",
			interactionCells: [],
			deadZones: [],
			position: { x, y }
		};

		let minX = 0, maxX = 0, minY = 0, maxY = 0;
		let deadZones: Position[] = [];

		if (direction === "nord" || direction === "sud") {
			minX = x - 2;
			maxX = x + 1 + 2;
		}
		if (direction === "nord") {
			minY = 0;
			maxY = y + 1 + 2;
			deadZones = [
				{ x: x + 1, y: 0 },
				{ x, y: 1 },
				{ x: x + 1, y: 1 },
			];
		}
		if (direction === "sud") {
			minY = y - 1 - 2;
			maxY = y;
			deadZones = [
				{ x, y: y - 1 },
				{ x: x + 1, y: y - 1 },
				{ x: x + 1, y },
			];
		}

		if (direction === "est" || direction === "ovest") {
			minY = y - 2;
			maxY = y + 1 + 2;
		}

		if (direction === "ovest") {
			minX = 0;
			maxX = x + 1 + 2;
			deadZones = [
				{ x: 1, y },
				{ x, y: y + 1 },
				{ x: 1, y: y + 1 },
			];
		}
		if (direction === "est") {
			minX = x - 1 - 2;
			maxX = x;
			deadZones = [
				{ x: x - 1, y },
				{ x, y: y + 1 },
				{ x: x - 1, y: y + 1 },
			];
		}

		// Add port spawn coordinates
		deadZones.push({ x, y });
		portObj.deadZones = deadZones;

		// Mark cells as interactive
		const interactionCells: Position[] = [];
		for (let cellY = Math.max(0, minY); cellY <= Math.min(ROW_COUNT - 1, maxY); cellY++) {
			for (let cellX = Math.max(0, minX); cellX <= Math.min(COL_COUNT - 1, maxX); cellX++) {
				const isDeadZone = deadZones.some(
					(dz) => dz.x === cellX && dz.y === cellY,
				);
				if (!isDeadZone) {
					interactionCells.push({ x: cellX, y: cellY });
				}
			}
		}
		portObj.interactionCells = interactionCells;

		return portObj;
	};

	const updateMapCellsWithPorts = (mapCells: MapCell[], ports: Port[]) => {
		// Copia delle celle della mappa
		const updatedMapCells = [...mapCells];

		// Itera su tutti i porti per aggiornare le celle corrispondenti
		ports.forEach((port) => {
			// Aggiunge le deadzones
			port.deadZones.forEach((dz) => {
				const cellIndex = updatedMapCells.findIndex(
					(cell) => cell.x === dz.x && cell.y === dz.y,
				);
				if (cellIndex !== -1) {
					updatedMapCells[cellIndex] = {
						...updatedMapCells[cellIndex],
						isDeadZone: true,
						type: "port",
						direction: port.direction,
					};
				}
			});

			// Aggiunge le celle di interazione
			port.interactionCells.forEach((ic) => {
				const cellIndex = updatedMapCells.findIndex(
					(cell) => cell.x === ic.x && cell.y === ic.y,
				);
				if (cellIndex !== -1) {
					updatedMapCells[cellIndex] = {
						...updatedMapCells[cellIndex],
						interactive: true,
						isMolo: true,
						isAmichevole: port.owner === "player",
						isNemico: port.owner === "bot",
						type: "port",
						direction: port.direction,
					};
				}
			});
		});

		// Aggiorna lo stato con le celle aggiornate
		setMapCells(updatedMapCells);
	};

	const spawnPort = (
		x: number,
		y: number,
		direction: Port["direction"],
		ownedByPlayer: boolean,
	) => {
		const port = spawnPortInternal(x, y, direction, ownedByPlayer);
		setPorts((prevPorts) => [...prevPorts, port]);
		updateMapCellsWithPorts(mapCells, [...ports, port]);
	};

	const movePlayer = (x: number, y: number) => {
		// Non permettere il movimento durante il turno dei bot
		if (isBotTurn) {
			console.warn("Cannot move during bot turn");
			return;
		}
		
		// Check if the cell is reachable
		const isReachable = reachableCells.some(cell => cell.x === x && cell.y === y);
		if (!isReachable) {
			console.warn("Cell is not reachable");
			return;
		}
		
		// Verifica nuovamente che la cella non sia occupata da altre navi
		// (doppio controllo di sicurezza)
		const isOccupiedByEnemy = enemyShips.some(ship => ship.position.x === x && ship.position.y === y);
		if (isOccupiedByEnemy) {
			console.warn("Cell is occupied by an enemy ship");
			return;
		}
		
		// Salva la vecchia posizione per il log
		const oldPosition = { ...playerPosition };
		
		// Aggiorna la posizione del giocatore
		setPlayerPosition({ x, y });
		
		console.log(`Player moved from (${oldPosition.x},${oldPosition.y}) to (${x},${y})`);
		
		// Check if there's a barrel at this position
		const barrel = barrels.find(b => b.position.x === x && b.position.y === y);
		if (barrel) {
			collectBarrel(barrel.id);
		}
		
		// End turn after movement
		endTurn();
	};

	const updatePlayerResources = (resources: Partial<Resources>) => {
		setPlayerResources((prev) => ({
			...prev,
			...resources,
		}));
	};

	const updatePlayerLevel = (level: number) => {
		setPlayerLevel(level);
		
		// Update player HP and maxHP based on the new level
		const shipTemplate = SHIPS_TEMPLATE.find(ship => ship.level === level);
		if (shipTemplate) {
			setPlayerMaxHp(shipTemplate.maxHp);
			setPlayerHp(shipTemplate.maxHp); // Also heal the player to full when leveling up
		}
		
		// Recalculate reachable and attackable cells with new level stats
		calculateReachableCells();
		calculateAttackableCells();
	};

	const updatePlayerHp = (hp: number) => {
		setPlayerHp(hp);
	};

	const updatePlayerMaxHp = (maxHp: number) => {
		setPlayerMaxHp(maxHp);
	};

	// Funzione per riavviare il gioco
	const restartGame = () => {
		setIsGameOver(false);
		setIsVictory(false);
		
		// Resetta lo stato del gioco
		setPlayerResources({
			...TEMPLATE_RESOURCES,
			gold: 100,
			water: 5,
			food: 5,
		});
		setPlayerLevel(1);
		setPlayerHp(100);
		setPlayerMaxHp(100);
		setEnemyShips([]);
		setBarrels([]);
		setPorts([]);
		
		// Reinizializza il gioco
		initGame();
	};

	// Effect to initialize the game on mount
	useEffect(() => {
		initGame();
	}, []);

	// Effect to check for game over condition (player HP <= 0)
	useEffect(() => {
		if (playerHp <= 0 && !isGameOver) {
			console.log("Game Over! Your ship has been destroyed!");
			setIsGameOver(true);
			setIsVictory(false);
		}
	}, [playerHp, isGameOver]);

	// Effect to update reachable and attackable cells when player position changes
	useEffect(() => {
		// Ripristiniamo questa logica ma assicuriamoci che non si attivi durante l'animazione
		if ((playerPosition.x !== 0 || playerPosition.y !== 0) && !isAnimatingEnemyShips && !isBotTurn) {
			console.log("Recalculating reachable cells due to player position change", 
				{ 
					position: playerPosition, 
					isAnimating: isAnimatingEnemyShips, 
					isBotTurn: isBotTurn 
				}
			);
			calculateReachableCells();
			calculateAttackableCells();
		}
	}, [playerPosition, playerLevel, isAnimatingEnemyShips, isBotTurn]);

	// Aggiungiamo un effetto per tracciare quando isBotTurn e isAnimatingEnemyShips cambiano
	useEffect(() => {
		console.log("Game state flags changed:", { 
			isBotTurn, 
			isAnimatingEnemyShips,
			currentAnimatingShipIndex
		});
	}, [isBotTurn, isAnimatingEnemyShips, currentAnimatingShipIndex]);

	return (
		<GameContext.Provider
			value={{
				mapCells,
				ports,
				playerPosition,
				playerResources,
				playerLevel,
				playerHp,
				playerMaxHp,
				playerAttackRange,
				playerMotionRange,
				playerCannonPower,
				enemyShips,
				barrels,
				gameState,
				isDragging,
				isShipMoving,
				reachableCells,
				attackableCells,
				isGameOver,
				isVictory,
				isBotTurn,
				isAnimatingEnemyShips,
				currentAnimatingShipIndex,
				setIsDragging,
				setIsShipMoving,
				movePlayer,
				updatePlayerResources,
				spawnPort,
				initGame,
				updatePlayerLevel,
				updatePlayerHp,
				updatePlayerMaxHp,
				placePlayerInFriendlyPort,
				attackEnemy,
				targetEnemy,
				endTurn,
				collectBarrel,
				calculateReachableCells,
				calculateAttackableCells,
				restartGame
			}}
		>
			{children}
		</GameContext.Provider>
	);
};
