import { useGameContext } from "../context/GameContext";
import "../styles/MapCell.css";

interface MapCellProps {
	x: number;
	y: number;
}

const MapCell: React.FC<MapCellProps> = ({ x, y }) => {
	const { 
		mapCells, 
		playerPosition, 
		movePlayer, 
		isDragging, 
		isShipMoving, 
		ports,
		gameState
	} = useGameContext();

	// Find the current cell data
	const cellData = mapCells.find((cell) => cell.x === x && cell.y === y);

	// Calculate CSS classes for the cell
	const getCellClasses = () => {
		const classes = ["cell"];

		if (cellData?.isDeadZone) {
			classes.push("deadzone");
		}

		if (cellData?.isMolo) {
			classes.push("Molo");

			if (cellData.isAmichevole) {
				classes.push("amichevole");
			}

			if (cellData.isNemico) {
				classes.push("nemico");
			}
		}

		// Aggiungi classi per la cella corrente del giocatore e le celle raggiungibili
		if (playerPosition.x === x && playerPosition.y === y) {
			classes.push("current");
		} else if (cellData?.isReachable) {
			classes.push("reachable");
		}
		
		// Aggiungi classe per celle attaccabili
		if (cellData?.isAttackable) {
			classes.push("attackable");
		}
		
		// Check if this cell is in a port being conquered
		if (cellData?.isNemico && cellData.isMolo) {
			const port = ports.find(p => 
				p.owner === 'bot' && 
				p.interactionCells.some(ic => ic.x === x && ic.y === y)
			);
			
			if (port && gameState.portsBeingConquered[port.id]) {
				classes.push("conquering");
				classes.push(`conquest-${gameState.portsBeingConquered[port.id]}`);
			}
		}

		// Aggiungi classe se la nave è in movimento
		if (isShipMoving) {
			classes.push("disabled");
		}
		
		// Aggiungi classe per indicare la fase del giorno
		classes.push(gameState.dayTime);

		return classes.join(" ");
	};

	// Determina se questa è la cella dove dovrebbe essere mostrata l'immagine del molo
	const isPrimaryDeadZoneCell = () => {
		if (!cellData?.isDeadZone || !cellData.direction) return false;
		
		// Cerca il porto corrispondente
		const port = ports.find(p => 
			p.deadZones.some(dz => dz.x === x && dz.y === y) && 
			p.direction === cellData.direction
		);
		
		if (!port) return false;
		
		// Identifica la cella principale per ogni direzione
		// In base alla direzione, scegli la cella appropriata tra le deadzone
		if (cellData.direction === "nord") {
			// Per direzione nord, la cella principale è quella in alto a sinistra
			const targetCell = port.deadZones.find(dz => 
				dz.x === Math.min(...port.deadZones.map(z => z.x)) && 
				dz.y === Math.min(...port.deadZones.map(z => z.y))
			);
			return targetCell?.x === x && targetCell?.y === y;
		} 
		else if (cellData.direction === "sud") {
			// Per direzione sud, la cella principale è quella in basso a sinistra
			const targetCell = port.deadZones.find(dz => 
				dz.x === Math.min(...port.deadZones.map(z => z.x)) && 
				dz.y === Math.max(...port.deadZones.map(z => z.y))
			);
			return targetCell?.x === x && targetCell?.y === y;
		} 
		else if (cellData.direction === "est") {
			// Per direzione est, la cella principale è quella in alto a destra
			const targetCell = port.deadZones.find(dz => 
				dz.x === Math.max(...port.deadZones.map(z => z.x)) && 
				dz.y === Math.min(...port.deadZones.map(z => z.y))
			);
			return targetCell?.x === x && targetCell?.y === y;
		} 
		else if (cellData.direction === "ovest") {
			// Per direzione ovest, la cella principale è quella in alto a sinistra
			const targetCell = port.deadZones.find(dz => 
				dz.x === Math.min(...port.deadZones.map(z => z.x)) && 
				dz.y === Math.min(...port.deadZones.map(z => z.y))
			);
			return targetCell?.x === x && targetCell?.y === y;
		}
		
		return false;
	};

	const isMovementPossible = () => {
		return cellData?.isReachable ?? false;
	};

	const handleCellClick = () => {
		// Se la mappa è in fase di trascinamento attivo o la nave è in movimento, non fare nulla
		if (isDragging || isShipMoving) return;
		
		// Solo le celle raggiungibili possono essere cliccate per movimento
		if (isMovementPossible()) {
			movePlayer(x, y);
		}
	};

	// Accessibilità per i click handlers
	const handleKeyPress = (event: React.KeyboardEvent) => {
		if (event.key === 'Enter' || event.key === ' ') {
			handleCellClick();
		}
	};

	// Verifica se questa cella contiene un barile
	const hasBarrel = cellData?.hasBarrel;

	return (
		<div
			className={getCellClasses()}
			data-row={y}
			data-col={x}
			onClick={handleCellClick}
			onKeyDown={handleKeyPress}
			tabIndex={0}
			role="button"
			aria-label={`Cell at position ${x},${y}`}
			aria-disabled={isShipMoving}
		>
			{/* Mostra l'immagine del porto SOLO nelle celle principali (deadzone) */}
			{isPrimaryDeadZoneCell() && cellData?.direction && (
				<div className={`Porto espanso ${cellData.direction}`}>
					<img src="/sprites/shore.png" alt="shore" />
				</div>
			)}
			
			{/* Visualizza i barili con le risorse */}
			{hasBarrel && (
				<div className="barrel">
					<img src="/icons/barrel.svg" alt="Barrel with resources" />
				</div>
			)}
			
			{/* Visualizza l'indicatore di progressione della conquista */}
			{cellData?.isMolo && cellData?.isNemico && (
				<div className="conquest-progress">
					<div className="conquest-value">
						{(() => {
							const port = ports.find(p => 
								p.owner === 'bot' && 
								p.interactionCells.some(ic => ic.x === x && ic.y === y)
							);
							
							if (port && gameState.portsBeingConquered[port.id]) {
								return `${gameState.portsBeingConquered[port.id]}/5`;
							}
							return '';
						})()}
					</div>
				</div>
			)}
		</div>
	);
};

export default MapCell;
