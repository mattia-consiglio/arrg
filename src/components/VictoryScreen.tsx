import React, { useEffect, useState } from 'react';
import { useGameContext } from '../context/GameContext';
import '../styles/GameOverScreens.css';

interface VictoryScreenProps {
  onRestart: () => void;
}

const VictoryScreen: React.FC<VictoryScreenProps> = ({ onRestart }) => {
  const { playerResources, ports } = useGameContext();
  const [animationStep, setAnimationStep] = useState(0);
  
  // Animazione graduale degli elementi
  useEffect(() => {
    const timer = setTimeout(() => {
      if (animationStep < 5) {
        setAnimationStep(prev => prev + 1);
      }
    }, 600);
    
    return () => clearTimeout(timer);
  }, [animationStep]);
  
  // Conteggio dei porti conquistati
  const conqueredPorts = ports.filter(port => port.owner === 'player').length;
  const totalPorts = ports.length;
  
  // Statistiche di gioco
  const stats = [
    { label: 'Porti conquistati', value: `${conqueredPorts}/${totalPorts}` },
    { label: 'Oro accumulato', value: playerResources.gold },
    { label: 'XP guadagnati', value: playerResources.xp },
  ];

  return (
    <div className="game-over-screen victory">
      <div className="overlay"></div>
      
      <div className="content-container">
        <div className={`title-section ${animationStep >= 1 ? 'animate' : ''}`}>
          <h1 className="title">VITTORIA!</h1>
          <div className="victory-fireworks">
            {[...Array(12)].map((_, i) => (
              <div key={i} className="firework" style={{ 
                animationDelay: `${i * 0.2}s`,
                left: `${Math.random() * 100}%` 
              }}></div>
            ))}
          </div>
        </div>
        
        <div className={`message-section ${animationStep >= 2 ? 'animate' : ''}`}>
          <p className="message">Hai conquistato tutti i porti e controllato l'intero arcipelago!</p>
          <div className="ship-animation">
            <img src="/sprites/Right_playership.png" alt="Ship" className="victory-ship" />
            <div className="ship-shadow"></div>
          </div>
        </div>
        
        <div className={`stats-section ${animationStep >= 3 ? 'animate' : ''}`}>
          <h2>Statistiche finali</h2>
          <div className="stats-grid">
            {stats.map((stat, index) => (
              <div key={index} className="stat-item" style={{ animationDelay: `${index * 0.2}s` }}>
                <div className="stat-label">{stat.label}</div>
                <div className="stat-value">{stat.value}</div>
              </div>
            ))}
          </div>
        </div>
        
        <div className={`actions-section ${animationStep >= 4 ? 'animate' : ''}`}>
          <button className="restart-button" onClick={onRestart}>
            <span className="button-text">Nuova Partita</span>
            <div className="button-shine"></div>
          </button>
        </div>
        
        <div className={`confetti-container ${animationStep >= 1 ? 'active' : ''}`}>
          {[...Array(50)].map((_, i) => (
            <div
              key={i}
              className="confetti"
              style={{
                left: `${Math.random() * 100}%`,
                animationDelay: `${Math.random() * 5}s`,
                backgroundColor: `hsl(${Math.random() * 360}, 100%, 50%)`
              }}
            ></div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default VictoryScreen; 