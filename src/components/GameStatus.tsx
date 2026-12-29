import React from 'react';
import { useGameContext } from '../context/GameContext';
import ShopButton from './ShopButton';
import '../styles/GameStatus.css';

const GameStatus: React.FC = () => {
  const { 
    gameState, 
    playerResources, 
    enemyShips, 
    ports, 
    playerHp, 
    playerMaxHp, 
    endTurn,
    isBotTurn,
    isAnimatingEnemyShips,
    currentAnimatingShipIndex
  } = useGameContext();
  
  // Calcolo delle risorse
  const { gold, water, food, rhum, xp } = playerResources;
  
  // Informazioni sul gioco
  const { currentTurn, dayTime, dayCount, turnInDay, isPlayerTurn } = gameState;
  
  // Calcola il numero di porti nemici rimanenti
  const enemyPortsCount = ports.filter(port => port.owner === 'bot').length;
  const playerPortsCount = ports.filter(port => port.owner === 'player').length;
  
  // Stato del gioco
  const gameProgress = {
    enemyShips: enemyShips.length,
    enemyPorts: enemyPortsCount,
    playerPorts: playerPortsCount,
    portsBeingConquered: Object.keys(gameState.portsBeingConquered).length,
  };
  
  // Stato salute giocatore
  const healthPercentage = (playerHp / playerMaxHp) * 100;
  
  // Funzione per l'indicatore del tempo
  const getTimeOfDayIcon = () => {
    return dayTime === 'day' 
      ? <span className="day-icon">☀️</span> 
      : <span className="night-icon">🌙</span>;
  };
  
  // Funzione per terminare il turno
  const handleEndTurn = () => {
    endTurn();
  };

  // Funzione per ottenere lo stato dettagliato del turno
  const getTurnStatusMessage = () => {
    if (isAnimatingEnemyShips) {
      if (currentAnimatingShipIndex !== -1) {
        return `Animazione nave nemica #${currentAnimatingShipIndex}`;
      }
      return "Animazione navi nemiche in corso...";
    }
    
    if (isBotTurn) {
      return "Turno del nemico in corso...";
    }
    
    if (isPlayerTurn) {
      return "È il tuo turno";
    }
    
    return "Cambio turno...";
  };

  // Determina il colore dello stato del turno
  const getTurnStatusColor = () => {
    if (isAnimatingEnemyShips) return "#e74c3c"; // rosso per animazioni
    if (isBotTurn) return "#e67e22";            // arancione per turno del bot
    if (isPlayerTurn) return "#2ecc71";          // verde per turno del giocatore
    return "#95a5a6";                           // grigio per stati indeterminati
  };

  return (
    <div className="game-status">
      <div className="status-container">
        <div className="time-info">
          <div className="day-display">
            {getTimeOfDayIcon()} Giorno {dayCount} - Turno {turnInDay}/5
          </div>
          <div className="turn-display">
            Turno #{currentTurn}
          </div>
        </div>
        
        <div className="turn-status" style={{ backgroundColor: getTurnStatusColor() }}>
          <div className="turn-status-message">
            {getTurnStatusMessage()}
          </div>
          {isAnimatingEnemyShips && currentAnimatingShipIndex !== -1 && (
            <div className="animation-progress">
              Nave {currentAnimatingShipIndex} in movimento...
            </div>
          )}
        </div>
        
        <div className="health-display">
          <div className="health-label">Salute Nave</div>
          <div className="health-bar-container">
            <div 
              className="health-bar" 
              style={{ width: `${healthPercentage}%`, 
                backgroundColor: 
                  healthPercentage > 50 ? '#2ecc71' : 
                  healthPercentage > 20 ? '#f1c40f' : '#e74c3c' 
              }}
            />
          </div>
          <div className="health-value">{playerHp}/{playerMaxHp}</div>
        </div>
        
        <div className="resources">
          <div className="resource gold">
            <span className="resource-icon">💰</span>
            <span className="resource-value">{gold}</span>
          </div>
          <div className="resource water">
            <span className="resource-icon">💧</span>
            <span className="resource-value">{water}</span>
          </div>
          <div className="resource food">
            <span className="resource-icon">🍖</span>
            <span className="resource-value">{food}</span>
          </div>
          <div className="resource rhum">
            <span className="resource-icon">🍾</span>
            <span className="resource-value">{rhum}</span>
          </div>
          <div className="resource xp">
            <span className="resource-icon">⭐</span>
            <span className="resource-value">{xp}</span>
          </div>
        </div>
        
        <div className="game-progress">
          <div className="progress-item">
            <span className="progress-label">Navi Nemiche:</span>
            <span className="progress-value">{gameProgress.enemyShips}</span>
          </div>
          <div className="progress-item">
            <span className="progress-label">Porti:</span>
            <span className="progress-value">{gameProgress.playerPorts} / {gameProgress.playerPorts + gameProgress.enemyPorts}</span>
          </div>
          {gameProgress.portsBeingConquered > 0 && (
            <div className="progress-item conquering">
              <span className="progress-label">Conquista:</span>
              <span className="progress-value">{gameProgress.portsBeingConquered}</span>
            </div>
          )}
        </div>
        
        <button 
          className="end-turn-button" 
          onClick={handleEndTurn}
          disabled={!isPlayerTurn || isBotTurn || isAnimatingEnemyShips}
        >
          Termina Turno
        </button>
        <ShopButton />
      </div>
    </div>
  );
};

export default GameStatus; 