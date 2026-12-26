import React from 'react';
import { CheckCircle2, Circle, FastForward, Play, Sparkles, Zap } from 'lucide-react';
import {
  PRACTICE_STEP_ORDER,
  PracticeProgress,
  getPracticeStepMeta,
} from '../game/practice';
import { CrownIcon, GateIcon, ShieldIcon, SwordsIcon, TitanIcon } from './Icons';

interface TutorialOverlayProps {
  progress: PracticeProgress;
  keepLevel: 1 | 2 | 3;
  onSkipToReal: () => void;
  onPreviewStrike: () => void;
}

export function TutorialOverlay({
  progress,
  keepLevel,
  onSkipToReal,
  onPreviewStrike,
}: TutorialOverlayProps) {
  const meta = getPracticeStepMeta(progress.step);
  const isComplete = progress.step === 'complete';
  const currentIdx = isComplete ? PRACTICE_STEP_ORDER.length : PRACTICE_STEP_ORDER.indexOf(progress.step);

  const renderBadge = () => {
    if (isComplete) return <Sparkles className="w-5 h-5 text-[#ca8a04]" />;
    if (progress.step === 'gate_push') return <GateIcon className="w-6 h-6" open={progress.gateOpened} />;
    if (progress.step === 'stances') return <ShieldIcon className="w-5 h-5" color="#2F80ED" />;
    if (progress.step === 'boss_sudden_death') return <TitanIcon className="w-6 h-6" />;
    if (progress.step === 'build_upgrade') return <SwordsIcon className="w-5 h-5" />;
    return <CrownIcon className="w-5 h-5" color="#F59E0B" />;
  };

  const checklist: Array<{ label: string; done: boolean }> = (() => {
    switch (progress.step) {
      case 'pan_pad':
        return [
          { label: 'Pan / Zoom', done: progress.cameraMoved },
          { label: 'Select Town Pad', done: progress.padSelected },
        ];
      case 'build_upgrade':
        return [
          { label: 'Build structure', done: progress.builtCount >= 1 },
          { label: 'Upgrade to Lv2', done: progress.upgradedCount >= 1 },
        ];
      case 'gate_push':
        return [
          { label: 'Open Gate to push', done: progress.gateOpened },
        ];
      case 'stances':
        return [
          { label: 'Defend', done: progress.usedDefend },
          { label: 'Claim Hill', done: progress.usedClaim },
          { label: 'Attack Keep', done: progress.usedAttack },
        ];
      case 'boss_sudden_death':
        return [
          { label: `Keep Lv3 (${keepLevel}/3) & Titan`, done: progress.bossSummoned },
          { label: 'Preview Siege Strike', done: progress.suddenDeathPreviewed },
        ];
      default:
        return [];
    }
  })();

  return (
    <div
      className="fixed top-14 sm:top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none w-[min(94vw,430px)]"
      role="dialog"
      aria-label="Hands-on practice match"
      data-testid="practice-prompt"
    >
      <div className="toy-tray px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-2 pointer-events-auto animate-card-pop">
        {/* Header Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#fff3c4] border-2 border-[#c2a173] flex items-center justify-center shrink-0">
              {renderBadge()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 leading-none mb-0.5">
                <span className="font-display font-bold text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#2F80ED] text-white">
                  Practice
                </span>
                <span className="font-display font-bold text-[10px] uppercase tracking-wider text-[#b45309]">
                  {isComplete ? 'All done' : `Step ${meta.index} of ${meta.total}`}
                </span>
              </div>
              <h2 className="font-display font-bold text-sm sm:text-base text-[#2B3440] leading-tight truncate">
                {meta.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            data-testid="skip-practice"
            onClick={onSkipToReal}
            style={{ '--btn-shadow': '#9c7f56' } as React.CSSProperties}
            className="toy-btn bg-[#fff7e8] hover:bg-white text-[#59402b] px-2 py-1 rounded-xl font-display font-bold text-[11px] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FastForward className="w-3 h-3" />
            Skip
          </button>
        </div>

        {/* Concise actionable copy */}
        <p className="text-[11px] sm:text-xs font-bold text-[#4e3824] leading-snug">
          {meta.body}
        </p>

        {/* Action-Gated Check Chips */}
        {!isComplete && (
          <div className="flex flex-wrap items-center gap-1.5">
            {checklist.map((item) => (
              <span
                key={item.label}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-display font-bold leading-tight ${
                  item.done
                    ? 'bg-[#dcfce7] border-[#16a34a] text-[#166534]'
                    : 'bg-[#fff9ec] border-[#cbb082] text-[#5c432d]'
                }`}
              >
                {item.done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a] shrink-0" />
                ) : (
                  <Circle className="w-3.5 h-3.5 text-[#b59463] shrink-0" />
                )}
                {item.label}
              </span>
            ))}

            {progress.step === 'boss_sudden_death' && !progress.suddenDeathPreviewed && (
              <button
                type="button"
                data-testid="preview-strike"
                onClick={onPreviewStrike}
                style={{ '--btn-shadow': '#b45309' } as React.CSSProperties}
                className="toy-btn bg-[#f59e0b] hover:bg-[#fbbf24] text-white px-2.5 py-1 rounded-lg font-display font-bold text-[11px] flex items-center gap-1 cursor-pointer toy-text-outline-sm ml-auto"
              >
                <Zap className="w-3.5 h-3.5" />
                Preview Strike
              </button>
            )}
          </div>
        )}

        {/* Step progress bar + Finish button */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1">
            {PRACTICE_STEP_ORDER.map((sid, i) => (
              <span
                key={sid}
                className={`h-2 rounded-full transition-all ${
                  i < currentIdx
                    ? 'w-5 bg-[#27AE60]'
                    : i === currentIdx
                      ? 'w-6 bg-[#2F80ED]'
                      : 'w-2.5 bg-[#d6be96]'
                }`}
              />
            ))}
          </div>

          {isComplete && (
            <button
              type="button"
              data-testid="finish-practice"
              onClick={onSkipToReal}
              style={{ '--btn-shadow': '#166E3B' } as React.CSSProperties}
              className="toy-btn bg-[#27AE60] hover:bg-[#2fc36d] text-white px-3.5 py-1.5 rounded-xl font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer toy-text-outline-sm"
            >
              <Play className="w-3.5 h-3.5" />
              Play Real Match
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export type TutorialAnchor = 'armory' | 'wall' | 'gate' | 'stance' | 'boss' | 'canvas';
