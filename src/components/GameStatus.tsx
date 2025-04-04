import React from 'react';
import { useGameContext } from '../context/GameContext';
import ShopButton from './ShopButton';
import '../styles/GameStatus.css';

const GameStatus: React.FC = () => {
  const { gameState, playerResources, enemyShips, ports, playerHp, playerMaxHp, endTurn } = useGameContext();
  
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

  return (
    <div className="game-status">
      <div className="status-container">
        <div className="time-info">
          <div className="day-display">
            {getTimeOfDayIcon()} Day {dayCount} - Turn {turnInDay}/10
          </div>
          <div className="turn-display">
            Turn #{currentTurn} - {isPlayerTurn ? "Your Turn" : "Enemy Turn"}
          </div>
        </div>
        
        <div className="health-display">
          <div className="health-label">Ship Health</div>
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
            <span className="progress-label">Enemy Ships:</span>
            <span className="progress-value">{gameProgress.enemyShips}</span>
          </div>
          <div className="progress-item">
            <span className="progress-label">Ports:</span>
            <span className="progress-value">{gameProgress.playerPorts} / {gameProgress.playerPorts + gameProgress.enemyPorts}</span>
          </div>
          {gameProgress.portsBeingConquered > 0 && (
            <div className="progress-item conquering">
              <span className="progress-label">Conquering:</span>
              <span className="progress-value">{gameProgress.portsBeingConquered}</span>
            </div>
          )}
        </div>
        
        <button 
          className="end-turn-button" 
          onClick={handleEndTurn}
          disabled={!isPlayerTurn}
        >
          End Turn
        </button>
      <ShopButton />
      </div>
      
    </div>
  );
};

export default GameStatus; 