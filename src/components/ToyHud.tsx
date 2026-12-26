import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Pause, Play, FastForward, Trash2, Move, X, RotateCcw, HelpCircle, ArrowUpCircle, Lock, Zap } from 'lucide-react';
import {
  ARMORY_BY_TIER,
  BUILDING_DEFS,
  BuildingType,
  MatchPhase,
  MatchSnapshot,
  Stance,
  TEAM_PALETTES,
  TeamId,
} from '../game/types';
import { BuildingIcon, CoinIcon, CrownIcon, GateIcon, PopIcon, ShieldIcon, SwordsIcon, TitanIcon } from './Icons';
import { TutorialAnchor } from './TutorialOverlay';

interface ToyHudProps {
  snapshot: MatchSnapshot;
  selectedTool: BuildingType | null;
  muted: boolean;
  toast: string | null;
  tutorialHighlight: TutorialAnchor | null;
  onSelectTool: (type: BuildingType | null) => void;
  onClickBuildingCard: (type: BuildingType) => void;
  onReady: () => void;
  onSetStance: (stance: Stance, target?: TeamId) => void;
  onToggleGate: () => void;
  onToggleSpeed: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleTutorial: () => void;
  onResetCamera: () => void;
  onMoveSelected: () => void;
  onRefundSelected: () => void;
  onUpgradeSelected: () => void;
  onSummonBoss: () => void;
  onClearSelection: () => void;
  onPlayAgain: () => void;
}

export function ToyHud({
  snapshot,
  selectedTool,
  muted,
  toast,
  tutorialHighlight,
  onSelectTool,
  onClickBuildingCard,
  onReady,
  onSetStance,
  onToggleGate,
  onToggleSpeed,
  onTogglePause,
  onToggleMute,
  onToggleTutorial,
  onResetCamera,
  onMoveSelected,
  onRefundSelected,
  onUpgradeSelected,
  onSummonBoss,
  onClearSelection,
  onPlayAgain,
}: ToyHudProps) {
  const [activeTier, setActiveTier] = useState<1 | 2 | 3>(1);
  const [showAttackTargets, setShowAttackTargets] = useState(false);
  const [coinBounce, setCoinBounce] = useState(false);
  const prevGoldRef = useRef<number>(snapshot.players[snapshot.humanTeam].gold);

  const me = snapshot.players[snapshot.humanTeam];
  const myPalette = TEAM_PALETTES[snapshot.humanTeam];
  const aliveEnemies = snapshot.activeTeams.filter(
    (t) => t !== snapshot.humanTeam && snapshot.players[t].alive,
  );

  // Coin bounce micro-animation on gain
  useEffect(() => {
    if (me.gold > prevGoldRef.current + 3) {
      setCoinBounce(true);
      const t = window.setTimeout(() => setCoinBounce(false), 290);
      prevGoldRef.current = me.gold;
      return () => clearTimeout(t);
    }
    prevGoldRef.current = me.gold;
  }, [me.gold]);

  const tierItems = ARMORY_BY_TIER[activeTier];
  const isPrep = snapshot.phase === MatchPhase.Prep;
  const crownTeam = snapshot.crownHolder;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2 sm:p-3">
      {/* ===== TOP BAR ===== */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-2 w-full">
        {/* Top-Left: Single compact horizontal row on mobile (Gold, Pop, Crown/Prep) */}
        <div className="flex flex-col items-start gap-1.5 min-w-0">
          <div className="flex items-center flex-nowrap gap-1 sm:gap-2 pointer-events-auto min-w-0">
            {/* Keep HP badge on larger viewports */}
            <div className="hidden lg:flex items-center pointer-events-none shrink-0">
              <div
                className="toy-tray-compact px-3 py-1.5 flex items-center gap-2"
                style={{ borderColor: myPalette.dark }}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full border-2 border-[#3a2415] shrink-0"
                  style={{ backgroundColor: myPalette.primary }}
                />
                <div className="flex flex-col gap-0.5">
                  <span className="font-display font-bold text-xs text-[#3a2415] leading-none whitespace-nowrap">
                    {myPalette.name} Keep
                  </span>
                  <div className="w-20 h-2 rounded-full bg-[#d8c3a0] border border-[#3a2415] overflow-hidden">
                    <div
                      className="h-full transition-transform duration-150 origin-left"
                      style={{
                        backgroundColor: me.keepHp / me.keepMaxHp > 0.5 ? '#27AE60' : me.keepHp / me.keepMaxHp > 0.25 ? '#F59E0B' : '#EB5757',
                        transform: `scaleX(${Math.max(0, Math.min(1, me.keepHp / Math.max(1, me.keepMaxHp)))})`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Gold Counter */}
            <div
              className={`toy-tray-compact px-1.5 sm:px-3.5 py-1 sm:py-1.5 flex items-center gap-1 sm:gap-1.5 shrink-0 ${
                coinBounce ? 'animate-coin-bounce' : ''
              }`}
              style={{ borderTopColor: myPalette.primary, borderTopWidth: '3px' }}
            >
              <CoinIcon className="w-3.5 h-3.5 sm:w-6 sm:h-6 shrink-0" />
              <span
                className="font-display font-bold text-[11px] sm:text-xl text-[#3a2415] tabular-nums leading-none whitespace-nowrap"
                data-testid="hud-gold"
              >
                {me.gold}g
              </span>
            </div>

            {/* Population Cap */}
            <div className="toy-tray-compact px-1.5 sm:px-3.5 py-1 sm:py-1.5 flex items-center gap-1 sm:gap-1.5 shrink-0">
              <PopIcon className="w-3.5 h-3.5 sm:w-5.5 sm:h-5.5 shrink-0" />
              <span
                className="font-display font-bold text-[11px] sm:text-xl text-[#3a2415] tabular-nums leading-none whitespace-nowrap"
                data-testid="hud-pop"
              >
                {me.popUsed}/{me.popCap}
              </span>
            </div>

            {/* Crown Holder Badge (War phase) — compact on mobile so all 3 fit on one line */}
            {!isPrep && (
              <div
                className="toy-tray-compact px-1.5 sm:px-3.5 py-1 sm:py-1.5 flex items-center gap-1 sm:gap-1.5 shrink-0"
                data-testid="hud-crown"
                style={
                  crownTeam
                    ? { borderColor: TEAM_PALETTES[crownTeam].primary, borderWidth: '2.5px' }
                    : undefined
                }
              >
                <CrownIcon
                  className="w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0"
                  color={crownTeam ? TEAM_PALETTES[crownTeam].primary : '#D4B982'}
                />
                <span className="font-display font-bold text-[11px] sm:text-sm text-[#3a2415] whitespace-nowrap leading-none">
                  <span className="sm:hidden">{crownTeam ? '2x' : 'Hill'}</span>
                  <span className="hidden sm:inline">{crownTeam ? `${TEAM_PALETTES[crownTeam].name} 2x` : 'Open Hill'}</span>
                </span>
              </div>
            )}

            {/* Practice Badge or Sudden Death Escalation Timer (War phase) */}
            {!isPrep && snapshot.isPractice ? (
              <div
                data-testid="hud-practice-badge"
                className="toy-tray-compact px-1.5 sm:px-2.5 py-1 sm:py-1.5 flex items-center gap-1 shrink-0 bg-[#dbeafe] border-[#2563EB]"
              >
                <span className="font-display font-bold text-[10px] sm:text-xs text-[#1D4ED8] uppercase tracking-wide whitespace-nowrap leading-none">
                  Practice
                </span>
              </div>
            ) : !isPrep && (() => {
              const sdActive = snapshot.suddenDeathActive;
              const secs = Math.max(0, Math.ceil(sdActive ? snapshot.siegeStrikeTimer : snapshot.suddenDeathCountdown));
              const mm = Math.floor(secs / 60);
              const ss = (secs % 60).toString().padStart(2, '0');
              return (
                <div
                  data-testid="sudden-death-timer"
                  title={sdActive ? 'Golden Hill Siege Strike fires every 15s' : 'Time until Sudden Death Siege Strikes'}
                  className={`toy-tray-compact px-1.5 sm:px-3 py-1 sm:py-1.5 flex items-center gap-0.5 sm:gap-1 shrink-0 ${
                    sdActive ? 'border-[#dc2626] bg-[#fee2e2]' : ''
                  }`}
                >
                  <Zap className={`w-3 h-3 sm:w-4 sm:h-4 shrink-0 ${sdActive ? 'text-[#dc2626]' : 'text-[#b45309]'}`} />
                  <span className={`font-display font-bold text-[10px] sm:text-sm tabular-nums whitespace-nowrap leading-none ${sdActive ? 'text-[#b91c1c]' : 'text-[#59402b]'}`}>
                    {sdActive ? `${secs}s` : `${mm}:${ss}`}
                  </span>
                </div>
              );
            })()}

            {/* Prep Timer + Ready inline on sm+ */}
            {isPrep && (
              <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                <div className="toy-tray-compact px-3 py-1.5 flex items-center gap-1.5">
                  <span className="font-display font-bold text-lg text-[#b45309] tabular-nums leading-none whitespace-nowrap">
                    Prep {snapshot.prepTimer}s
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onReady();
                  }}
                  style={{ '--btn-shadow': '#166E3B' } as React.CSSProperties}
                  className="toy-btn font-display font-bold bg-[#27AE60] hover:bg-[#2fc36d] text-white text-base px-4 py-2 rounded-2xl whitespace-nowrap cursor-pointer toy-text-outline-sm"
                >
                  Ready
                </button>
              </div>
            )}
          </div>

          {/* Mobile Prep Timer + Ready neatly tucked beneath top-left badges */}
          {isPrep && (
            <div className="flex sm:hidden items-center flex-nowrap gap-1 pointer-events-auto">
              <div className="toy-tray-compact px-2 py-1 flex items-center">
                <span className="font-display font-bold text-[11px] text-[#b45309] tabular-nums leading-none whitespace-nowrap">
                  Prep {snapshot.prepTimer}s
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReady();
                }}
                style={{ '--btn-shadow': '#166E3B' } as React.CSSProperties}
                className="toy-btn font-display font-bold bg-[#27AE60] hover:bg-[#2fc36d] text-white text-[11px] px-2.5 py-1 rounded-xl whitespace-nowrap cursor-pointer toy-text-outline-sm"
              >
                Ready
              </button>
            </div>
          )}
        </div>

        {/* Top-Right: Minimal Utility Icons (1x/2x, Help ?, Mute, Pause) */}
        <div className="flex items-center flex-nowrap gap-1 sm:gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            aria-label={snapshot.timeScale === 2 ? 'Switch to 1x speed' : 'Switch to 2x speed'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSpeed();
            }}
            style={{ '--btn-shadow': snapshot.timeScale === 2 ? '#b45309' : '#9c7f56' } as React.CSSProperties}
            className={`toy-btn font-display font-bold w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center text-[11px] sm:text-sm cursor-pointer ${
              snapshot.timeScale === 2
                ? 'bg-[#F59E0B] text-white toy-text-outline-sm'
                : 'bg-[#fff7e8] text-[#3a2415]'
            }`}
          >
            {snapshot.timeScale === 2 ? (
              '2x'
            ) : (
              <FastForward className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Reset camera view"
            onClick={(e) => {
              e.currentTarget.blur();
              onResetCamera();
            }}
            style={{ '--btn-shadow': '#9c7f56' } as React.CSSProperties}
            className="toy-btn hidden sm:flex w-11 h-11 rounded-2xl bg-[#fff7e8] text-[#3a2415] items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="tutorial-btn"
            aria-label="How to play"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTutorial();
            }}
            style={{ '--btn-shadow': '#9c7f56' } as React.CSSProperties}
            className="toy-btn w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#fff7e8] text-[#3a2415] flex items-center justify-center cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            style={{ '--btn-shadow': '#9c7f56' } as React.CSSProperties}
            className="toy-btn w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#fff7e8] text-[#3a2415] flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 sm:w-5 sm:h-5" /> : <Volume2 className="w-3.5 h-3.5 sm:w-5 sm:h-5" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={snapshot.paused ? 'Resume game' : 'Pause game'}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            style={{ '--btn-shadow': '#9c7f56' } as React.CSSProperties}
            className="toy-btn w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#fff7e8] text-[#3a2415] flex items-center justify-center cursor-pointer"
          >
            {snapshot.paused ? <Play className="w-3.5 h-3.5 sm:w-5 sm:h-5" /> : <Pause className="w-3.5 h-3.5 sm:w-5 sm:h-5" />}
          </button>
        </div>
      </div>

      {/* Chunky Sudden Death Alert Banner */}
      {snapshot.suddenDeathBannerTimer > 0 && (
        <div
          data-testid="sudden-death-banner"
          className="fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-30 pointer-events-none animate-banner-drop"
        >
          <div className="bg-gradient-to-b from-[#ef4444] to-[#b91c1c] border-4 border-[#3a2415] rounded-2xl px-5 py-2.5 shadow-[0_6px_0_rgba(58,36,21,0.45)] flex items-center gap-2.5">
            <Zap className="w-6 h-6 text-[#fde047] shrink-0" />
            <div className="flex flex-col leading-tight">
              <span className="font-display font-bold text-lg sm:text-2xl text-white toy-text-outline-sm whitespace-nowrap">
                SUDDEN DEATH!
              </span>
              <span className="font-display font-bold text-[11px] sm:text-xs text-[#fef08a] whitespace-nowrap">
                Crown Hill fires Golden Strikes every 15s
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Transient Toast Notice */}
      {toast && (
        <div className="mx-auto mt-2 toy-tray-compact px-4 py-1.5 font-display font-bold text-sm text-[#7c2d12] bg-[#fef3c7] pointer-events-none">
          {toast}
        </div>
      )}

      {/* Spectator Banner when Player's Keep falls */}
      {snapshot.spectating && (
        <div className="mx-auto my-auto pointer-events-auto toy-tray px-5 py-3 flex items-center gap-4">
          <span className="font-display font-bold text-lg text-[#3a2415]">
            Spectating Match
          </span>
          <button
            type="button"
            onClick={onPlayAgain}
            style={{ '--btn-shadow': '#1A4E99' } as React.CSSProperties}
            className="toy-btn font-display font-bold bg-[#2F80ED] text-white px-4 py-2 rounded-xl text-sm cursor-pointer"
          >
            New Match
          </button>
        </div>
      )}

      {/* ===== BOTTOM HUD: Armory Tray + Selected Inspector + Stance/Gate ===== */}
      {!snapshot.spectating && (
        <div className="flex flex-col sm:flex-row items-end justify-between gap-2 w-full mt-auto">
          {/* Selected Building Inspector + Armory Tray hugging content */}
          <div className="flex flex-col gap-2 w-full sm:w-fit sm:max-w-[66vw] pointer-events-auto">
            {snapshot.selectedBuilding && (() => {
              const sb = snapshot.selectedBuilding;
              const lvBadge =
                sb.level === 3
                  ? 'bg-[#facc15] text-[#3a2415] border-[#a16207]'
                  : sb.level === 2
                    ? 'bg-[#e2e8f0] text-[#1e293b] border-[#64748b]'
                    : 'bg-[#ede0c4] text-[#59402b] border-[#b79c73]';
              const isOwned = sb.team === snapshot.humanTeam;
              return (
                <div className="toy-tray-compact px-3 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 animate-card-pop max-w-lg">
                  <div className="flex items-center gap-2 min-w-0">
                    <BuildingIcon type={sb.type} className="w-8 h-8 sm:w-9 sm:h-9 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display font-bold text-sm text-[#3a2415] truncate">
                          {BUILDING_DEFS[sb.type].name}
                        </span>
                        <span className={`font-display font-bold text-[10px] px-1.5 py-0.5 rounded-md border leading-none shrink-0 ${lvBadge}`}>
                          Lv{sb.level}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[#6e5238] tabular-nums whitespace-nowrap">
                        HP {sb.hp}/{sb.maxHp}
                        {sb.maxUnits > 0 && ` · ${sb.activeUnits}/${sb.maxUnits} ready`}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    {isOwned && sb.level < 3 && sb.upgradeCost !== null && (
                      <button
                        type="button"
                        data-testid="upgrade-selected"
                        disabled={!sb.canUpgrade}
                        onClick={onUpgradeSelected}
                        style={{ '--btn-shadow': sb.canUpgrade ? '#b45309' : '#9c7f56' } as React.CSSProperties}
                        className="toy-btn bg-[#f59e0b] hover:bg-[#fbbf24] text-white px-2.5 py-1.5 rounded-xl font-display font-bold text-xs flex items-center gap-1 cursor-pointer toy-text-outline-sm tabular-nums whitespace-nowrap"
                      >
                        <ArrowUpCircle className="w-3.5 h-3.5" />
                        Lv{sb.level + 1} · {sb.upgradeCost}g
                      </button>
                    )}
                    {isOwned && sb.level === 3 && (
                      <span className="font-display font-bold text-[11px] px-2 py-1 rounded-lg bg-[#fef08a] text-[#854d0e] border border-[#ca8a04]">
                        MAX
                      </span>
                    )}
                    {sb.canMove && (
                      <button
                        type="button"
                        onClick={onMoveSelected}
                        style={{ '--btn-shadow': '#1A4E99' } as React.CSSProperties}
                        className="toy-btn bg-[#2F80ED] text-white px-2.5 py-1.5 rounded-xl font-display font-bold text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Move className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Move</span>
                      </button>
                    )}
                    {sb.canModify && (
                      <button
                        type="button"
                        onClick={onRefundSelected}
                        style={{ '--btn-shadow': '#991B1B' } as React.CSSProperties}
                        className="toy-btn bg-[#EB5757] text-white px-2.5 py-1.5 rounded-xl font-display font-bold text-xs flex items-center gap-1 cursor-pointer tabular-nums"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        +{sb.refundAmount}g
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Close selection"
                      onClick={onClearSelection}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[#6e5238] hover:bg-[#e5d2b3] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Slim Armory Tray with Tier 1 / 2 / 3 tabs */}
            <div
              className={`toy-tray px-2.5 py-2 sm:px-3 sm:py-2.5 flex flex-col gap-1.5 overflow-hidden ${
                tutorialHighlight === 'armory' || tutorialHighlight === 'wall' ? 'tutorial-spotlight' : ''
              }`}
              style={{ borderColor: '#c4a678' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {([1, 2, 3] as const).map((tier) => {
                    const active = activeTier === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setActiveTier(tier)}
                        style={
                          {
                            '--btn-shadow': active ? myPalette.dark : '#9c7f56',
                            ...(active ? { backgroundColor: myPalette.primary } : {}),
                          } as React.CSSProperties
                        }
                        className={`toy-btn font-display font-bold text-xs px-2.5 py-1 rounded-xl whitespace-nowrap cursor-pointer ${
                          active ? 'text-white' : 'bg-[#fff7e8] text-[#59402b]'
                        }`}
                      >
                        Tier {tier}
                      </button>
                    );
                  })}
                </div>
                {selectedTool ? (
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#3a2415] truncate">
                    <span className="truncate">
                      {BUILDING_DEFS[selectedTool].placement === 'wall'
                        ? 'Tap front wall slot'
                        : BUILDING_DEFS[selectedTool].placement === 'trap'
                          ? 'Tap gate trap slot'
                          : BUILDING_DEFS[selectedTool].role}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectTool(null)}
                      className="text-[#b91c1c] font-display font-bold underline cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] sm:text-xs font-bold text-[#7c5f43] hidden sm:inline whitespace-nowrap">
                    {isPrep ? 'Tap pad card to snap · 100% refund' : '50% scrap refund'}
                  </span>
                )}
              </div>

              <div className="flex items-stretch gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {tierItems.map((bType) => {
                  const def = BUILDING_DEFS[bType];
                  const affordable = me.gold >= def.cost;
                  const active = selectedTool === bType;
                  const slotLabel =
                    def.placement === 'wall' ? 'Wall' : def.placement === 'trap' ? 'Trap' : 'Pad';
                  const slotColor =
                    def.placement === 'wall'
                      ? 'text-[#0f766e]'
                      : def.placement === 'trap'
                        ? 'text-[#b45309]'
                        : 'text-[#1d4ed8]';
                  return (
                    <button
                      key={bType}
                      type="button"
                      data-testid={`build-${bType}`}
                      title={`${def.name}: ${def.role}`}
                      disabled={!affordable && !active}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onClickBuildingCard(bType);
                      }}
                      style={
                        {
                          '--btn-shadow': active ? myPalette.dark : '#9c7f56',
                          '--ring-color': `${myPalette.primary}88`,
                        } as React.CSSProperties
                      }
                      className={`toy-btn relative shrink-0 w-[64px] sm:w-[78px] py-1.5 px-1 rounded-2xl flex flex-col items-center justify-between gap-0.5 cursor-pointer ${
                        active
                          ? 'bg-[#fff3c4] toy-active-ring'
                          : tutorialHighlight === 'wall' && def.placement === 'wall'
                            ? 'bg-[#fef9c3] tutorial-spotlight'
                            : 'bg-[#fff9ee] hover:bg-white'
                      }`}
                    >
                      <BuildingIcon type={bType} className="w-7 h-7 sm:w-8 sm:h-8" />
                      <span className="font-display font-bold text-[10px] sm:text-[11px] text-[#3a2415] leading-tight whitespace-nowrap truncate max-w-full">
                        {def.shortName}
                      </span>
                      <div className="flex items-center gap-1 leading-none">
                        <span
                          className={`font-display font-bold text-[10px] sm:text-[11px] tabular-nums ${
                            affordable ? 'text-[#b45309]' : 'text-[#b91c1c]'
                          }`}
                        >
                          {def.cost}g
                        </span>
                        <span className={`font-bold text-[9px] uppercase ${slotColor}`}>
                          {slotLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom-Right: Gate OPEN/CLOSE + Stance Buttons (DEFEND | CLAIM | ATTACK) */}
          <div className="pointer-events-auto relative flex sm:flex-col items-stretch gap-1.5 w-full sm:w-auto sm:min-w-[248px]">
            {/* Target picker popover when Attack clicked */}
            {showAttackTargets && aliveEnemies.length > 0 && (
              <div className="absolute bottom-full right-0 mb-2 toy-tray-compact p-2 flex items-center gap-1.5 z-30 animate-card-pop">
                <span className="font-display font-bold text-xs text-[#59402b] px-1 whitespace-nowrap">
                  Target:
                </span>
                {aliveEnemies.map((t) => {
                  const pal = TEAM_PALETTES[t];
                  const isTarget = me.attackTarget === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        onSetStance(Stance.Attack, t);
                        setShowAttackTargets(false);
                      }}
                      style={
                        {
                          backgroundColor: pal.primary,
                          '--btn-shadow': pal.dark,
                        } as React.CSSProperties
                      }
                      className={`toy-btn font-display font-bold text-xs text-white px-2.5 py-1.5 rounded-xl cursor-pointer toy-text-outline-sm whitespace-nowrap ${
                        isTarget ? 'toy-active-ring' : ''
                      }`}
                    >
                      {pal.name}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Golden Titan Boss Toy Call-In (unlocks at Keep Lv3) + Gate Lever */}
            <div className="flex flex-col items-stretch gap-1 sm:gap-1.5 flex-1 sm:flex-none justify-between">
              {(() => {
                const cd = Math.ceil(me.bossCooldown);
                const bossReady = me.bossUnlocked && cd <= 0 && me.gold >= me.bossCost && !isPrep;
                return (
                  <button
                    type="button"
                    data-testid="summon-boss"
                    disabled={!bossReady}
                    title={
                      !me.bossUnlocked
                        ? 'Upgrade your Main Keep to Lv3 to unlock the Golden Titan'
                        : isPrep
                          ? 'Available when War starts'
                          : cd > 0
                            ? `Recharging (${cd}s)`
                            : `Call Golden Titan (${me.bossCost}g)`
                    }
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSummonBoss();
                    }}
                    style={{ '--btn-shadow': bossReady ? '#b45309' : '#a88c66' } as React.CSSProperties}
                    className={`toy-btn font-display font-bold flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-2 rounded-xl sm:rounded-2xl text-[10px] sm:text-xs whitespace-nowrap ${
                      bossReady
                        ? 'bg-gradient-to-b from-[#fde047] to-[#f59e0b] text-[#3a2415] cursor-pointer animate-boss-ready'
                        : 'bg-[#efe2c9] border-2 border-[#c9ae84] text-[#5c432d] !opacity-95'
                    }`}
                  >
                    {me.bossUnlocked ? <TitanIcon className="w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0" /> : <Lock className="w-3 h-3 sm:w-4 sm:h-4 shrink-0 text-[#8b6b43]" />}
                    <span className="tabular-nums">
                      {!me.bossUnlocked
                        ? 'Titan · Lv3'
                        : cd > 0
                          ? `Titan ${cd}s`
                          : `Titan ${me.bossCost}g`}
                    </span>
                  </button>
                );
              })()}

              {/* Gate OPEN / CLOSE Toggle Lever */}
              <button
                type="button"
                data-testid="gate-toggle"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleGate();
                }}
                style={
                  {
                    '--btn-shadow': me.gateOpen ? '#166E3B' : '#7f1d1d',
                    '--ring-color': me.gateOpen ? 'rgba(39,174,96,0.55)' : 'rgba(235,87,87,0.5)',
                  } as React.CSSProperties
                }
                className={`toy-btn font-display font-bold flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 sm:py-2.5 rounded-xl sm:rounded-2xl text-white text-xs sm:text-sm cursor-pointer toy-text-outline-sm whitespace-nowrap ${
                  me.gateOpen ? 'bg-[#27AE60]' : 'bg-[#C0392B]'
                } ${tutorialHighlight === 'gate' ? 'tutorial-spotlight' : ''}`}
              >
                <GateIcon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" open={me.gateOpen} />
                <span className="sm:hidden">{me.gateOpen ? 'Open' : 'Closed'}</span>
                <span className="hidden sm:inline">{me.gateOpen ? 'Gate Open' : 'Gate Closed'}</span>
                <kbd className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold rounded bg-black/25 leading-none">
                  G
                </kbd>
              </button>
            </div>

            {/* Stance Triad */}
            <div
              className={`toy-tray p-1.5 flex items-center gap-1.5 flex-[2] sm:flex-none ${
                tutorialHighlight === 'stance' ? 'tutorial-spotlight' : ''
              }`}
            >
              <button
                type="button"
                data-testid="stance-defend"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowAttackTargets(false);
                  onSetStance(Stance.Defend);
                }}
                style={
                  {
                    '--btn-shadow': '#1A4E99',
                    '--ring-color': 'rgba(47,128,237,0.55)',
                  } as React.CSSProperties
                }
                className={`toy-btn relative flex-1 font-display font-bold flex flex-col items-center justify-center py-1.5 px-2 rounded-xl text-white text-[11px] cursor-pointer toy-text-outline-sm ${
                  me.stance === Stance.Defend ? 'bg-[#2F80ED] toy-active-ring' : 'bg-[#6b9ed9]'
                }`}
              >
                <span className="hidden sm:inline absolute top-0.5 right-1 text-[9px] opacity-80">1</span>
                <ShieldIcon className="w-5 h-5" color="#FFFFFF" />
                <span>Defend</span>
              </button>

              <button
                type="button"
                data-testid="stance-claim"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowAttackTargets(false);
                  onSetStance(Stance.Claim);
                }}
                style={
                  {
                    '--btn-shadow': '#B5850B',
                    '--ring-color': 'rgba(242,201,76,0.65)',
                  } as React.CSSProperties
                }
                className={`toy-btn relative flex-1 font-display font-bold flex flex-col items-center justify-center py-1.5 px-2 rounded-xl text-white text-[11px] cursor-pointer toy-text-outline-sm ${
                  me.stance === Stance.Claim ? 'bg-[#F2C94C] toy-active-ring' : 'bg-[#d6be76]'
                }`}
              >
                <span className="hidden sm:inline absolute top-0.5 right-1 text-[9px] opacity-85">2</span>
                <CrownIcon className="w-5 h-5" color="#FFFFFF" />
                <span>Claim</span>
              </button>

              <button
                type="button"
                data-testid="stance-attack"
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (aliveEnemies.length > 1) {
                    setShowAttackTargets((prev) => !prev);
                  }
                  onSetStance(Stance.Attack);
                }}
                style={
                  {
                    '--btn-shadow': '#A32A2A',
                    '--ring-color': 'rgba(235,87,87,0.6)',
                  } as React.CSSProperties
                }
                className={`toy-btn relative flex-1 font-display font-bold flex flex-col items-center justify-center py-1.5 px-2 rounded-xl text-white text-[11px] cursor-pointer toy-text-outline-sm ${
                  me.stance === Stance.Attack ? 'bg-[#EB5757] toy-active-ring' : 'bg-[#d68989]'
                }`}
              >
                <span className="hidden sm:inline absolute top-0.5 right-1 text-[9px] opacity-80">3</span>
                <SwordsIcon className="w-5 h-5" />
                <span>Attack</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
