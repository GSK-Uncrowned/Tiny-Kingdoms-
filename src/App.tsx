import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppScreenMode, ToyBoxSceneController } from './game/scene';
import { BUILDING_DEFS, BuildingType, MatchPhase, MatchSnapshot, Stance, TeamId } from './game/types';
import { toyAudio } from './game/audio';
import { TitleOverlay } from './components/TitleOverlay';
import { ToyHud } from './components/ToyHud';
import { StatusModal } from './components/StatusModal';
import { TutorialAnchor, TutorialOverlay } from './components/TutorialOverlay';
import { LoadingScreen } from './components/LoadingScreen';
import {
  PracticeProgress,
  advancePractice,
  createPracticeProgress,
  getPracticeStepMeta,
} from './game/practice';

const TUTORIAL_STORAGE_KEY = 'tiny_kingdoms_practice_v1';

interface PopupItem {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  opacity: number;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ToyBoxSceneController | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [mode, setMode] = useState<AppScreenMode>('title');
  const [playerCount, setPlayerCount] = useState(4);
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [selectedTool, setSelectedTool] = useState<BuildingType | null>(null);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [popups, setPopups] = useState<PopupItem[]>([]);
  const [practiceMode, setPracticeMode] = useState(false);
  const [practiceProgress, setPracticeProgress] = useState<PracticeProgress>(createPracticeProgress);
  const [sceneReady, setSceneReady] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 1800);
  }, []);

  // Mirror state to document.body.dataset.state for testability
  useEffect(() => {
    document.body.dataset.state = mode;
  }, [mode]);

  // Mount Three.js scene exactly once
  useEffect(() => {
    if (!mountRef.current) return;
    const controller = new ToyBoxSceneController(mountRef.current, {
      onSnapshot: (snap) => {
        setSnapshot(snap);
        if (snap.phase === MatchPhase.Ended && document.body.dataset.state !== 'gameover') {
          setMode('gameover');
        }
      },
      onPopupOverlay: (items) => {
        setPopups(items);
      },
      onToast: showToast,
      onBuildToolChange: (type) => {
        setSelectedTool(type);
      },
      onSceneReady: () => {
        setSceneReady(true);
      },
      onPracticeAction: (action) => {
        setPracticeProgress((prev) => advancePractice(prev, action));
      },
    });
    controllerRef.current = controller;

    // Support ?autostart=1 for instant real match or ?practice=1 / ?tutorial=1 for hands-on practice
    const params = new URLSearchParams(window.location.search);
    if (params.get('practice') === '1' || params.get('tutorial') === '1') {
      setPracticeProgress(createPracticeProgress());
      setPracticeMode(true);
      controller.startPracticeMatch();
      setMode('playing');
    } else if (params.get('autostart') === '1') {
      controller.startNewMatch(4);
      setPracticeMode(false);
      setMode('playing');
    }

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      controller.dispose();
      controllerRef.current = null;
    };
  }, [showToast]);

  const startRealMatch = useCallback(() => {
    toyAudio.unlock();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setPracticeMode(false);
    setSelectedTool(null);
    controllerRef.current?.startNewMatch(playerCount);
    setMode('playing');
  }, [playerCount]);

  const handleStartPractice = useCallback(() => {
    toyAudio.unlock();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setPracticeProgress(createPracticeProgress());
    setPracticeMode(true);
    setSelectedTool(null);
    controllerRef.current?.startPracticeMatch();
    setMode('playing');
  }, []);

  const handleStart = useCallback(() => {
    let seen = false;
    try {
      seen = Boolean(localStorage.getItem(TUTORIAL_STORAGE_KEY));
    } catch {
      seen = true;
    }
    if (!seen) {
      handleStartPractice();
    } else {
      startRealMatch();
    }
  }, [handleStartPractice, startRealMatch]);

  const handleFinishPractice = useCallback(() => {
    try {
      localStorage.setItem(TUTORIAL_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    startRealMatch();
  }, [startRealMatch]);

  const handleToggleTutorial = useCallback(() => {
    if (practiceMode) {
      handleFinishPractice();
    } else {
      handleStartPractice();
    }
  }, [practiceMode, handleFinishPractice, handleStartPractice]);

  const handleSelectTool = useCallback((type: BuildingType | null) => {
    setSelectedTool(type);
    controllerRef.current?.setBuildTool(type);
  }, []);

  const handleClickBuildingCard = useCallback((type: BuildingType) => {
    toyAudio.unlock();
    const def = BUILDING_DEFS[type];
    if (def.placement === 'pad') {
      // Snap pad buildings straight onto the next open foundation pad!
      controllerRef.current?.autoBuild(type);
      return;
    }
    // Wall turrets and gate traps arm placement preview with green/red slot highlights
    if (selectedTool === type) {
      setSelectedTool(null);
      controllerRef.current?.setBuildTool(null);
    } else {
      setSelectedTool(type);
      controllerRef.current?.setBuildTool(type);
    }
  }, [selectedTool]);

  const handleToggleMute = useCallback(() => {
    toyAudio.unlock();
    setMuted((prev) => {
      const next = !prev;
      toyAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleTogglePause = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    setMode((prev) => {
      if (prev === 'playing') {
        ctrl.setPaused(true);
        return 'paused';
      }
      if (prev === 'paused') {
        ctrl.setPaused(false);
        return 'playing';
      }
      return prev;
    });
  }, []);

  const handleReturnTitle = useCallback(() => {
    setSelectedTool(null);
    controllerRef.current?.setPaused(false);
    controllerRef.current?.setMode('title');
    setMode('title');
  }, []);

  const handleToggleGate = useCallback(() => {
    toyAudio.unlock();
    controllerRef.current?.toggleGate();
  }, []);

  const handleSetStance = useCallback((stance: Stance, target?: TeamId) => {
    toyAudio.unlock();
    controllerRef.current?.setStance(stance, target);
  }, []);

  const handleToggleSpeed = useCallback(() => {
    const next: 1 | 2 = snapshot?.timeScale === 2 ? 1 : 2;
    controllerRef.current?.setTimeScale(next);
  }, [snapshot?.timeScale]);

  const handleReady = useCallback(() => {
    toyAudio.unlock();
    setSelectedTool(null);
    controllerRef.current?.readyUp();
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (mode === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStart();
        }
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (selectedTool && e.code === 'Escape') {
          handleSelectTool(null);
          return;
        }
        if (mode === 'playing' || mode === 'paused') {
          handleTogglePause();
        }
      } else if (e.code === 'KeyM') {
        handleToggleMute();
      } else if (mode === 'playing') {
        if (e.code === 'KeyG') handleToggleGate();
        else if (e.code === 'Digit1') handleSetStance(Stance.Defend);
        else if (e.code === 'Digit2') handleSetStance(Stance.Claim);
        else if (e.code === 'Digit3') handleSetStance(Stance.Attack);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, selectedTool, handleStart, handleSelectTool, handleTogglePause, handleToggleMute, handleToggleGate, handleSetStance]);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#f4e6cf]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={mountRef}
        data-testid="game-canvas"
        className="w-full h-full"
      />

      {/* Floating World-Space Gold / Crown Badges */}
      {mode === 'playing' && popups.length > 0 && (
        <div className="fixed inset-0 z-[5] pointer-events-none overflow-hidden">
          {popups.map((p) => (
            <div
              key={p.id}
              className="absolute font-display font-bold text-sm sm:text-base whitespace-nowrap toy-text-outline-sm"
              style={{
                left: 0,
                top: 0,
                color: p.color,
                opacity: p.opacity,
                transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`,
              }}
            >
              {p.text}
            </div>
          ))}
        </div>
      )}

      {/* Title Screen */}
      {mode === 'title' && (
        <TitleOverlay
          playerCount={playerCount}
          onChangePlayerCount={setPlayerCount}
          onStart={startRealMatch}
          onStartPractice={handleStartPractice}
        />
      )}

      {/* Active Match HUD */}
      {mode !== 'title' && snapshot && (
        <ToyHud
          snapshot={snapshot}
          selectedTool={selectedTool}
          muted={muted}
          toast={toast}
          tutorialHighlight={
            practiceMode
              ? (getPracticeStepMeta(practiceProgress.step).anchor as TutorialAnchor)
              : null
          }
          onSelectTool={handleSelectTool}
          onClickBuildingCard={handleClickBuildingCard}
          onReady={handleReady}
          onSetStance={handleSetStance}
          onToggleGate={handleToggleGate}
          onToggleSpeed={handleToggleSpeed}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
          onToggleTutorial={handleToggleTutorial}
          onResetCamera={() => controllerRef.current?.focusOverviewCamera()}
          onMoveSelected={() => controllerRef.current?.startMoveSelected()}
          onRefundSelected={() => controllerRef.current?.refundSelected()}
          onUpgradeSelected={() => controllerRef.current?.upgradeSelected()}
          onSummonBoss={() => controllerRef.current?.summonBoss()}
          onClearSelection={() => controllerRef.current?.clearSelection()}
          onPlayAgain={startRealMatch}
        />
      )}

      {/* Action-Gated Hands-On Practice Match Prompt */}
      {mode === 'playing' && practiceMode && snapshot && (
        <TutorialOverlay
          progress={practiceProgress}
          keepLevel={snapshot.players[snapshot.humanTeam].keepLevel}
          onSkipToReal={handleFinishPractice}
          onPreviewStrike={() => controllerRef.current?.previewSuddenDeath()}
        />
      )}

      {/* Pause / Victory / Defeat Modal */}
      {(mode === 'paused' || mode === 'gameover') && snapshot && (
        <StatusModal
          mode={mode}
          snapshot={snapshot}
          onResume={() => {
            controllerRef.current?.setPaused(false);
            setMode('playing');
          }}
          onRestart={startRealMatch}
          onTitle={handleReturnTitle}
        />
      )}

      {/* Smooth Fade-Out Branded Loading Screen */}
      <LoadingScreen ready={sceneReady} />
    </main>
  );
}
