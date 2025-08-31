import React, { useState, useEffect } from 'react';
import './App.css';
import axios from 'axios';
import { useToast } from './hooks/use-toast';
import { Toaster } from './components/ui/toaster';
import pokerCardsBg from './poker-cards-bg.jpg';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const PokerApp = () => {
  const [currentView, setCurrentView] = useState('login');
  const [userRole, setUserRole] = useState('viewer');
  const [players, setPlayers] = useState([]);
  const [blindTimer, setBlindTimer] = useState(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  // Set poker background with robust loading
  useEffect(() => {
    const setPokerBackground = () => {
      // Create style element for poker background
      const existingStyle = document.getElementById('poker-bg-style');
      if (existingStyle) {
        existingStyle.remove();
      }

      const style = document.createElement('style');
      style.id = 'poker-bg-style';
      style.textContent = `
        body {
          background-image: url(${pokerCardsBg}) !important;
          background-size: cover !important;
          background-position: center !important;
          background-repeat: no-repeat !important;
          background-attachment: fixed !important;
        }
        
        body::after {
          content: "" !important;
          position: fixed !important;
          top: 0 !important;
          left: 0 !important;
          right: 0 !important;
          bottom: 0 !important;
          background: linear-gradient(135deg, rgba(0,82,204,0.7) 0%, rgba(10,61,38,0.8) 100%) !important;
          pointer-events: none !important;
          z-index: -1 !important;
        }
      `;
      
      document.head.appendChild(style);
      console.log('🃏 Poker cards background applied successfully!');
    };

    // Apply background after component mounts
    setTimeout(setPokerBackground, 100);
    
    return () => {
      const style = document.getElementById('poker-bg-style');
      if (style) {
        style.remove();
      }
    };
  }, []);

  // Login Component
  const LoginScreen = () => {
    const [code, setCode] = useState('');

    const handleLogin = async () => {
      try {
        const response = await axios.post(`${API}/auth/admin`, { code });
        setUserRole(response.data.status);
        
        if (response.data.status === 'admin') {
          toast({
            title: "Admin-Zugang gewährt",
            description: "Willkommen im Admin-Bereich!",
            className: "bg-green-600 text-white border-green-700"
          });
        } else {
          toast({
            title: "Viewer-Modus",
            description: "Nur Ansicht möglich",
            className: "bg-blue-600 text-white border-blue-700"
          });
        }
        
        setCurrentView('ranking');
        await initializeData();
      } catch (error) {
        toast({
          title: "Anmeldung fehlgeschlagen",
          description: "Bitte versuchen Sie es erneut.",
          variant: "destructive"
        });
      }
    };

    return (
      <div className="poker-login">
        <div className="login-card">
          <h1 className="poker-title">🃏 Poker Ranking</h1>
          <div className="login-form">
            <input
              type="password"
              placeholder="Admin-Code eingeben (oder leer lassen)"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="login-input"
              onKeyPress={(e) => e.key === 'Enter' && handleLogin()}
            />
            <button onClick={handleLogin} className="login-button">
              {code === '2112' ? '👑 Admin-Zugang' : '👁️ Nur Ansehen'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Players Ranking Component
  const PlayerRanking = () => {
    const updatePlayerScore = async (playerId, newScore) => {
      if (userRole !== 'admin') return;
      
      try {
        await axios.put(`${API}/players/${playerId}`, { 
          score: parseFloat(newScore) 
        });
        await loadPlayers();
        
        toast({
          title: "Punktestand aktualisiert",
          description: "Erfolgreich gespeichert!",
          className: "bg-green-600 text-white border-green-700"
        });
      } catch (error) {
        toast({
          title: "Fehler beim Speichern",
          description: "Bitte versuchen Sie es erneut.",
          variant: "destructive"
        });
      }
    };

    // Sort players by score (descending)
    const sortedPlayers = [...players].sort((a, b) => b.score - a.score);

    return (
      <div className="ranking-container">
        <h2 className="section-title">🏆 Poker Ranking</h2>
        <div className="players-grid">
          {sortedPlayers.map((player, index) => (
            <div key={player.id} className="player-card">
              <div className="player-rank">#{index + 1}</div>
              <div className="player-name">{player.name}</div>
              <div className="player-score-container">
                {userRole === 'admin' ? (
                  <input
                    type="number"
                    step="0.01"
                    value={player.score}
                    onChange={(e) => updatePlayerScore(player.id, e.target.value)}
                    className={`score-input ${player.score < 0 ? 'negative' : 'positive'}`}
                  />
                ) : (
                  <div className={`player-score ${player.score < 0 ? 'negative' : 'positive'}`}>
                    €{player.score.toFixed(2)}
                  </div>
                )}
              </div>
              <div className="player-games">Spiele: {player.games_played}</div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // Blind Timer Component
  const BlindTimerComponent = () => {
    const [isEditing, setIsEditing] = useState(false);
    const [editedTimer, setEditedTimer] = useState(null);
    const [currentLevel, setCurrentLevel] = useState(0);
    const [timeLeft, setTimeLeft] = useState(0);
    const [isRunning, setIsRunning] = useState(false);

    useEffect(() => {
      if (blindTimer) {
        setEditedTimer({ ...blindTimer });
        setCurrentLevel(blindTimer.current_level || 0);
        setTimeLeft(blindTimer.levels[blindTimer.current_level || 0]?.duration_minutes * 60 || 0);
      }
    }, [blindTimer]);

    useEffect(() => {
      let interval = null;
      if (isRunning && timeLeft > 0) {
        interval = setInterval(() => {
          setTimeLeft(time => time - 1);
        }, 1000);
      } else if (timeLeft === 0 && isRunning) {
        setIsRunning(false);
        toast({
          title: "Level beendet!",
          description: "Zeit für das nächste Blind-Level",
          className: "bg-orange-600 text-white border-orange-700"
        });
      }
      return () => clearInterval(interval);
    }, [isRunning, timeLeft, toast]);

    const formatTime = (seconds) => {
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const saveBlindTimer = async () => {
      if (userRole !== 'admin') return;
      
      setLoading(true);
      try {
        const response = await axios.post(`${API}/blindtimer/save`, {
          tournament_name: editedTimer.tournament_name,
          levels: editedTimer.levels,
          current_level: currentLevel,
          is_active: isRunning
        });
        
        setBlindTimer(response.data);
        setIsEditing(false);
        
        // SUCCESS Toast - this was the missing piece!
        toast({
          title: "✅ Blind-Timer gespeichert",
          description: "Alle Änderungen wurden erfolgreich gespeichert!",
          className: "bg-green-600 text-white border-green-700"
        });
        
      } catch (error) {
        console.error('Save error:', error);
        toast({
          title: "❌ Speichern fehlgeschlagen",
          description: `Fehler: ${error.response?.data?.detail || error.message}`,
          variant: "destructive"
        });
      } finally {
        setLoading(false);
      }
    };

    const addBlindLevel = () => {
      if (userRole !== 'admin') return;
      
      const newLevel = {
        level: editedTimer.levels.length + 1,
        small_blind: 100,
        big_blind: 200,
        duration_minutes: 12
      };
      
      setEditedTimer({
        ...editedTimer,
        levels: [...editedTimer.levels, newLevel]
      });
    };

    const updateBlindLevel = (index, field, value) => {
      if (userRole !== 'admin') return;
      
      const updatedLevels = [...editedTimer.levels];
      updatedLevels[index] = {
        ...updatedLevels[index],
        [field]: field === 'duration_minutes' ? parseInt(value) : parseInt(value)
      };
      
      setEditedTimer({
        ...editedTimer,
        levels: updatedLevels
      });
    };

    const nextLevel = () => {
      if (currentLevel < blindTimer.levels.length - 1) {
        const newLevel = currentLevel + 1;
        setCurrentLevel(newLevel);
        setTimeLeft(blindTimer.levels[newLevel].duration_minutes * 60);
        setIsRunning(false);
      }
    };

    if (!blindTimer) return <div className="loading">Blindtimer wird geladen...</div>;

    const currentBlindLevel = blindTimer.levels[currentLevel];

    return (
      <div className="blindtimer-container">
        <h2 className="section-title">⏰ Blind Timer</h2>
        
        <div className="timer-display">
          <div className="tournament-name">{blindTimer.tournament_name}</div>
          
          <div className="current-level">
            <div className="level-info">
              <span className="level-number">Level {currentLevel + 1}</span>
              <div className="blinds">
                <span className="small-blind">SB: €{currentBlindLevel?.small_blind}</span>
                <span className="big-blind">BB: €{currentBlindLevel?.big_blind}</span>
              </div>
            </div>
            
            <div className="timer-clock">{formatTime(timeLeft)}</div>
            
            <div className="timer-controls">
              <button 
                onClick={() => setIsRunning(!isRunning)}
                className={`timer-button ${isRunning ? 'pause' : 'play'}`}
              >
                {isRunning ? '⏸️ Pause' : '▶️ Start'}
              </button>
              <button onClick={nextLevel} className="timer-button next">
                ⏭️ Nächstes Level
              </button>
            </div>
          </div>
        </div>

        {userRole === 'admin' && (
          <div className="admin-controls">
            <button 
              onClick={() => setIsEditing(!isEditing)}
              className="edit-button"
            >
              {isEditing ? '❌ Abbrechen' : '✏️ Bearbeiten'}
            </button>
            
            {isEditing && (
              <div className="edit-panel">
                <div className="tournament-name-edit">
                  <label>Turnier Name:</label>
                  <input
                    type="text"
                    value={editedTimer.tournament_name}
                    onChange={(e) => setEditedTimer({
                      ...editedTimer,
                      tournament_name: e.target.value
                    })}
                    className="tournament-input"
                  />
                </div>
                
                <div className="levels-edit">
                  <h4>Blind-Levels:</h4>
                  {editedTimer.levels.map((level, index) => (
                    <div key={index} className="level-edit-row">
                      <span>Level {index + 1}:</span>
                      <input
                        type="number"
                        placeholder="Small Blind"
                        value={level.small_blind}
                        onChange={(e) => updateBlindLevel(index, 'small_blind', e.target.value)}
                        className="level-input"
                      />
                      <span>/</span>
                      <input
                        type="number"
                        placeholder="Big Blind"
                        value={level.big_blind}
                        onChange={(e) => updateBlindLevel(index, 'big_blind', e.target.value)}
                        className="level-input"
                      />
                      <input
                        type="number"
                        placeholder="Minuten"
                        value={level.duration_minutes}
                        onChange={(e) => updateBlindLevel(index, 'duration_minutes', e.target.value)}
                        className="level-input"
                      />
                      <span>min</span>
                    </div>
                  ))}
                  
                  <button onClick={addBlindLevel} className="add-level-button">
                    ➕ Level hinzufügen
                  </button>
                </div>
                
                <button 
                  onClick={saveBlindTimer} 
                  disabled={loading}
                  className="save-button"
                >
                  {loading ? '💾 Speichert...' : '💾 SPEICHERN'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // Navigation
  const Navigation = () => (
    <nav className="poker-nav">
      <button 
        onClick={() => setCurrentView('ranking')}
        className={`nav-button ${currentView === 'ranking' ? 'active' : ''}`}
      >
        🏆 Ranking
      </button>
      <button 
        onClick={() => setCurrentView('blindtimer')}
        className={`nav-button ${currentView === 'blindtimer' ? 'active' : ''}`}
      >
        ⏰ Blindtimer
      </button>
      <div className="user-status">
        {userRole === 'admin' ? '👑 Admin' : '👁️ Viewer'}
      </div>
    </nav>
  );

  // Data loading functions
  const initializeData = async () => {
    await Promise.all([
      loadPlayers(),
      loadBlindTimer(),
      initDefaultData()
    ]);
  };

  const loadPlayers = async () => {
    try {
      const response = await axios.get(`${API}/players`);
      setPlayers(response.data);
    } catch (error) {
      console.error('Failed to load players:', error);
    }
  };

  const loadBlindTimer = async () => {
    try {
      const response = await axios.get(`${API}/blindtimer`);
      setBlindTimer(response.data);
    } catch (error) {
      console.error('Failed to load blind timer:', error);
    }
  };

  const initDefaultData = async () => {
    try {
      await axios.post(`${API}/init-default-data`);
    } catch (error) {
      console.error('Failed to initialize default data:', error);
    }
  };

  // Main render logic
  if (currentView === 'login') {
    return (
      <>
        <LoginScreen />
        <Toaster />
      </>
    );
  }

  return (
    <div className="poker-app">
      <Navigation />
      <main className="main-content">
        {currentView === 'ranking' && <PlayerRanking />}
        {currentView === 'blindtimer' && <BlindTimerComponent />}
      </main>
      <Toaster />
    </div>
  );
};

export default PokerApp;