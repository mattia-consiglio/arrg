import { useEffect, useState } from "react";
import type { ShipType } from "../types";
import { useGameContext } from "../context/GameContext";
import { SHIPS_TEMPLATE } from "../config/gameConfig";
import "../styles/Ship.css";

interface ShipProps {
	type: ShipType;
	x: number;
	y: number;
	level?: number;
	hp?: number;
	maxHp?: number;
	id?: number;
}

type ShipDirection = "left" | "right" | "up" | "down";

const Ship: React.FC<ShipProps> = ({ type, x, y, level = 1, hp, maxHp, id }) => {
	const { 
		playerLevel, 
		playerHp, 
		setIsShipMoving, 
		gameState, 
		attackEnemy, 
		targetEnemy,
		isAnimatingEnemyShips,
		currentAnimatingShipIndex
	} = useGameContext();
	
	const [prevPosition, setPrevPosition] = useState({ x, y });
	const [animating, setAnimating] = useState(false);
	
	// Per l'animazione di transizione
	const [displayPosition, setDisplayPosition] = useState({ x, y });
	
	// For bot ships we'll randomize the direction
	const [direction, setDirection] = useState<ShipDirection>(
		type === "bot" ? ["left", "right", "up", "down"][Math.floor(Math.random() * 4)] as ShipDirection : "left"
	);
	const [inMotion, setInMotion] = useState(false);

	// Get actual level, hp and maxHp based on ship type
	const actualLevel = type === "player" ? playerLevel : level;
	const actualHp = type === "player" ? playerHp : hp ?? 100;
	const shipTemplate = SHIPS_TEMPLATE.find(
		(ship) => ship.level === actualLevel,
	);
	const actualMaxHp =
		type === "player" ? shipTemplate?.maxHp ?? 100 : maxHp ?? 100;

	// Calculate HP percentage for the HP bar
	const hpPercentage = (actualHp / actualMaxHp) * 100;

	// Check if this enemy ship is targeted
	const isTargeted = type === 'bot' && id === gameState.targetedEnemyId;

	// Determine HP bar color
	const getHpBarClass = () => {
		if (hpPercentage > 50) return "green";
		if (hpPercentage > 20) return "yellow";
		return "red";
	};

	// Get the correct sprite based on direction
	const getSprite = () => {
		if (!shipTemplate) return "";

		const sprites = shipTemplate.sprites[type];

		switch (direction) {
			case "left":
				return sprites[0];
			case "right":
				return sprites[1];
			case "up":
				return sprites[2];
			case "down":
				return sprites[3];
			default:
				return sprites[0];
		}
	};

	// Handle click on enemy ship
	const handleEnemyClick = () => {
		if (type === 'bot' && id) {
			// Toggle target selection
			if (isTargeted) {
				// If already targeted, attack
				attackEnemy(id);
			} else {
				// Target this enemy
				targetEnemy(id);
			}
		}
	};

	// Effetto casuale di oscillazione per le navi nemiche
	useEffect(() => {
		if (type === "bot") {
			// Cambia direzione casuale ogni 5-10 secondi per le navi nemiche
			const interval = Math.random() * 5000 + 5000;
			const directionTimer = setInterval(() => {
				const directions: ShipDirection[] = ["left", "right", "up", "down"];
				const newDirection = directions[Math.floor(Math.random() * directions.length)];
				setDirection(newDirection);
				
				// Aggiungi un piccolo effetto di movimento
				setInMotion(true);
				setTimeout(() => setInMotion(false), 600);
			}, interval);
			
			return () => clearInterval(directionTimer);
		}
	}, [type]);

	// Aggiornare l'effetto che gestisce le animazioni di movimento delle navi
	useEffect(() => {
		if (x !== prevPosition.x || y !== prevPosition.y) {
			// Per la nave del giocatore
			if (type === "player") {
				// Avvia immediatamente lo stato di movimento
				setIsShipMoving(true);
				setAnimating(true);
				setInMotion(true);
				
				// Determina la direzione in base a dove sta andando la nave
				if (x > prevPosition.x) {
					setDirection("right");
				} else if (x < prevPosition.x) {
					setDirection("left");
				} else if (y > prevPosition.y) {
					setDirection("down");
				} else if (y < prevPosition.y) {
					setDirection("up");
				}

				// Animazione di movimento tra celle - ridotta durata per maggiore reattività
				const animationDuration = 300; // ms - ridotto da 500ms per maggiore reattività
				const steps = 15; // ridotto da 20 per maggiore performance
				const interval = animationDuration / steps;
				
				// Avvio immediato dell'animazione con primo frame
				setDisplayPosition({
					x: prevPosition.x + (x - prevPosition.x) * 0.1, // avvio immediato con 10% di movimento
					y: prevPosition.y + (y - prevPosition.y) * 0.1
				});
				
				let step = 1;
				const animate = setInterval(() => {
					step++;
					const progress = step / steps;
					
					// Animazione con piccolo effetto ease-out per rallentare alla fine
					const easeOutProgress = 1 - Math.pow(1 - progress, 2);
					
					setDisplayPosition({
						x: prevPosition.x + (x - prevPosition.x) * easeOutProgress,
						y: prevPosition.y + (y - prevPosition.y) * easeOutProgress
					});
					
					if (step >= steps) {
						clearInterval(animate);
						// Assicuriamoci che la posizione finale sia esattamente quella desiderata
						setDisplayPosition({ x, y });
						setAnimating(false);
						setPrevPosition({ x, y });
						// Dopo che il movimento è terminato, riabilita l'interazione
						setTimeout(() => {
							setIsShipMoving(false);
						}, 50); // piccolo ritardo per assicurarsi che l'UI sia aggiornata
					}
				}, interval);
				
				// Dopo che il movimento è completo, mantieni l'effetto di oscillazione per un po'
				const timer = setTimeout(() => {
					setInMotion(false);
				}, animationDuration + 100);

				return () => {
					clearInterval(animate);
					clearTimeout(timer);
					// Assicurati che isShipMoving sia impostato a false se il componente viene smontato
					setIsShipMoving(false);
				};
			} else {
				// Per le navi nemiche, implementa l'animazione
				// Determina la direzione in base a dove sta andando la nave
				if (x > prevPosition.x) {
					setDirection("right");
				} else if (x < prevPosition.x) {
					setDirection("left");
				} else if (y > prevPosition.y) {
					setDirection("down");
				} else if (y < prevPosition.y) {
					setDirection("up");
				}
				
				// Avvia l'animazione solo se questa nave è quella attualmente animata
				if (type === "bot" && id !== undefined && 
					isAnimatingEnemyShips && currentAnimatingShipIndex === id) {
					
					setAnimating(true);
					setInMotion(true);
					
					// Durata dell'animazione uguale a quella del giocatore
					const animationDuration = 400;
					const steps = 15;
					const interval = animationDuration / steps;
					
					// Avvio dell'animazione con primo frame
					setDisplayPosition({
						x: prevPosition.x + (x - prevPosition.x) * 0.1,
						y: prevPosition.y + (y - prevPosition.y) * 0.1
					});
					
					let step = 1;
					const animate = setInterval(() => {
						// Verifico se l'animazione dovrebbe continuare
						if (!animating || !isAnimatingEnemyShips || currentAnimatingShipIndex !== id) {
							clearInterval(animate);
							setDisplayPosition({ x, y });
							return;
						}
						
						step++;
						const progress = step / steps;
						
						// Animazione con effetto ease-out
						const easeOutProgress = 1 - Math.pow(1 - progress, 2);
						
						// Calcolo la nuova posizione intermedia
						const newX = prevPosition.x + (x - prevPosition.x) * easeOutProgress;
						const newY = prevPosition.y + (y - prevPosition.y) * easeOutProgress;
						
						setDisplayPosition({
							x: newX,
							y: newY
						});
						
						// Controllo se è l'ultimo step dell'animazione
						if (step >= steps) {
							clearInterval(animate);
							// Assicuriamo che la posizione finale sia esattamente quella richiesta
							setDisplayPosition({ x, y });
							setAnimating(false);
							setPrevPosition({ x, y });
						}
					}, interval);
					
					const timer = setTimeout(() => {
						setInMotion(false);
						// Verifica finale dopo che l'animazione è completata
						if (displayPosition.x !== x || displayPosition.y !== y) {
							setDisplayPosition({ x, y });
						}
						
						// Verifica aggiuntiva con ulteriore timeout
						setTimeout(() => {
							if (displayPosition.x !== x || displayPosition.y !== y) {
								setDisplayPosition({ x, y });
							}
						}, 100);
					}, animationDuration + 100);
					
					return () => {
						clearInterval(animate);
						clearTimeout(timer);
					};
				} else {
					// Per le altre navi nemiche, aggiorna la posizione senza animazione
					setDisplayPosition({ x, y });
					setPrevPosition({ x, y });
				}
			}
		}
	}, [x, y, prevPosition, setIsShipMoving, type, id, isAnimatingEnemyShips, currentAnimatingShipIndex]);

	// Hook per garantire che l'animazione sia completata
	useEffect(() => {
		// Non fare nulla se non è una nave nemica o se non è in fase di animazione
		if (type !== "bot" || id === undefined || !isAnimatingEnemyShips || currentAnimatingShipIndex !== id) {
			return;
		}
		
		// Set up a safety mechanism to ensure animation completes
		const safetyTimer = setTimeout(() => {
			// Se dopo 800ms (più dell'animazione normale) la nave è ancora animating, forza la posizione finale
			if (animating) {
				setAnimating(false);
				setInMotion(false);
				setDisplayPosition({ x, y });
				setPrevPosition({ x, y });
			}
		}, 800);
		
		// Cleanup function
		return () => {
			clearTimeout(safetyTimer);
		};
	}, [type, id, isAnimatingEnemyShips, currentAnimatingShipIndex, animating, x, y]);

	// Al primo render, inizializza la posizione precedente
	useEffect(() => {
		setPrevPosition({ x, y });
		setDisplayPosition({ x, y });
	}, []);

	return (
		<div
			className={`ship ${type} ${animating ? "moving" : ""} ${isTargeted ? "targeted" : ""}`}
			style={{
				left: `${displayPosition.x * 100}px`,
				top: `${displayPosition.y * 100}px`,
				animation: inMotion ? "ship-motion 0.6s" : "none", // durata ridotta per maggiore reattività
				transition: "none",
				cursor: type === 'bot' ? 'pointer' : 'default'
			}}
			onClick={type === 'bot' ? handleEnemyClick : undefined}
		>
			<h2 className="level-text">{`LVL ${actualLevel}`}</h2>

			<div
				className={`hpBar ${getHpBarClass()}`}
				style={{ "--hp": `${hpPercentage}%` } as React.CSSProperties}
			/>

			<img className="shipImg" src={getSprite()} alt={`${type} ship`} />
			
			{/* Attack button for enemy ships */}
			{isTargeted && (
				<button 
					className="attack-button" 
					onClick={(e) => {
						e.stopPropagation();
						if (id) attackEnemy(id);
					}}
				>
					<img src="/icons/target.svg" alt="Attack" />
				</button>
			)}
		</div>
	);
};

export default Ship;
