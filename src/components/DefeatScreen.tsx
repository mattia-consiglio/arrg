import React, { useEffect, useState } from 'react';
import { useGameContext } from '../context/GameContext';
import '../styles/GameOverScreens.css';

interface DefeatScreenProps {
  onRestart: () => void;
}

const DefeatScreen: React.FC<DefeatScreenProps> = ({ onRestart }) => {
  const { ports, enemyShips, gameState } = useGameContext();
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
  
  // Statistiche per la sconfitta
  const conqueredPorts = ports.filter(port => port.owner === 'player').length;
  const totalPorts = ports.length;
  const enemyShipsRemaining = enemyShips.length;
  const daysSurvived = gameState.dayCount;
  
  // Statistiche di gioco
  const stats = [
    { label: 'Giorni sopravvissuti', value: daysSurvived },
    { label: 'Porti conquistati', value: `${conqueredPorts}/${totalPorts}` },
    { label: 'Navi nemiche rimaste', value: enemyShipsRemaining },
  ];

  return (
    <div className="game-over-screen defeat">
      <div className="overlay defeat-overlay"></div>
      
      <div className="content-container">
        <div className={`title-section ${animationStep >= 1 ? 'animate' : ''}`}>
          <h1 className="title defeat-title">SCONFITTA</h1>
          <div className="defeat-effects">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="smoke" style={{ 
                animationDelay: `${i * 0.3}s`,
                left: `${20 + (i * 15)}%` 
              }}></div>
            ))}
          </div>
        </div>
        
        <div className={`message-section ${animationStep >= 2 ? 'animate' : ''}`}>
          <p className="message">La tua nave è stata distrutta e il tuo equipaggio disperso!</p>
          <div className="ship-animation defeat-ship-container">
            <img src="/sprites/Left_playership.png" alt="Destroyed Ship" className="defeat-ship" />
            <div className="ship-fire"></div>
            <div className="ship-fire second"></div>
          </div>
        </div>
        
        <div className={`stats-section ${animationStep >= 3 ? 'animate' : ''}`}>
          <h2>Il tuo viaggio</h2>
          <div className="stats-grid">
            {stats.map((stat, index) => (
              <div key={index} className="stat-item defeat-stat" style={{ animationDelay: `${index * 0.2}s` }}>
                <div className="stat-label">{stat.label}</div>
                <div className="stat-value">{stat.value}</div>
              </div>
            ))}
          </div>
        </div>
        
        <div className={`actions-section ${animationStep >= 4 ? 'animate' : ''}`}>
          <button className="restart-button defeat-button" onClick={onRestart}>
            <span className="button-text">Ritenta</span>
            <div className="button-shine"></div>
          </button>
        </div>
        
        <div className={`defeat-particles-container ${animationStep >= 1 ? 'active' : ''}`}>
          {[...Array(30)].map((_, i) => (
            <div
              key={i}
              className="debris-particle"
              style={{
                left: `${Math.random() * 100}%`,
                animationDelay: `${Math.random() * 3}s`,
                animationDuration: `${3 + Math.random() * 4}s`
              }}
            ></div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default DefeatScreen; 