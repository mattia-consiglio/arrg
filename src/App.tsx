import { GameProvider, useGameContext } from "./context/GameContext";
import GameMap from "./components/Map";
import HpBar from "./components/HpBar";
import GameStatus from "./components/GameStatus";
import VictoryScreen from "./components/VictoryScreen";
import DefeatScreen from "./components/DefeatScreen";
import "./App.css";

function GameContent() {
	const { isGameOver, isVictory, restartGame } = useGameContext();

	return (
		<div className="app">
			<HpBar />
			<GameStatus />
			<GameMap />
			{isGameOver && isVictory && <VictoryScreen onRestart={restartGame} />}
			{isGameOver && !isVictory && <DefeatScreen onRestart={restartGame} />}
		</div>
	);
}

function App() {
	return (
		<GameProvider>
			<GameContent />
		</GameProvider>
	);
}

export default App;
