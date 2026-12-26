import React from 'react';
import { MatchSnapshot, TEAM_PALETTES } from '../game/types';
import { CrownIcon, SwordsIcon } from './Icons';

interface StatusModalProps {
  mode: 'paused' | 'gameover';
  snapshot: MatchSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function StatusModal({ mode, snapshot, onResume, onRestart, onTitle }: StatusModalProps) {
  const me = snapshot.players[snapshot.humanTeam];
  const won = snapshot.winner === snapshot.humanTeam;
  const winnerPal = snapshot.winner ? TEAM_PALETTES[snapshot.winner] : null;
  const mins = Math.floor(snapshot.elapsedWarTime / 60);
  const secs = Math.floor(snapshot.elapsedWarTime % 60);
  const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[rgba(48,30,16,0.48)] p-4">
      <div className="toy-tray w-full max-w-sm p-6 flex flex-col items-center gap-4 animate-card-pop">
        {mode === 'paused' ? (
          <>
            <h2 className="font-display font-bold text-3xl text-[#3a2415]">Paused</h2>
            <div className="grid grid-cols-2 gap-2.5 w-full">
              <div className="bg-[#efe0c4] rounded-2xl p-3 text-center border-2 border-[#d1b78d]">
                <div className="text-xs font-bold text-[#7c5f43]">Gold</div>
                <div className="font-display font-bold text-xl text-[#3a2415] tabular-nums">{me.gold}g</div>
              </div>
              <div className="bg-[#efe0c4] rounded-2xl p-3 text-center border-2 border-[#d1b78d]">
                <div className="text-xs font-bold text-[#7c5f43]">War Time</div>
                <div className="font-display font-bold text-xl text-[#3a2415] tabular-nums">{timeStr}</div>
              </div>
            </div>
            <div className="flex flex-col gap-2 w-full">
              <button
                type="button"
                onClick={onResume}
                style={{ '--btn-shadow': '#166E3B' } as React.CSSProperties}
                className="toy-btn font-display font-bold bg-[#27AE60] text-white text-lg py-2.5 rounded-2xl cursor-pointer toy-text-outline-sm"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={onRestart}
                style={{ '--btn-shadow': '#1A4E99' } as React.CSSProperties}
                className="toy-btn font-display font-bold bg-[#2F80ED] text-white text-base py-2.5 rounded-2xl cursor-pointer toy-text-outline-sm"
              >
                Restart Match
              </button>
              <button
                type="button"
                onClick={onTitle}
                style={{ '--btn-shadow': '#9c7f56' } as React.CSSProperties}
                className="toy-btn font-display font-bold bg-[#fff7e8] text-[#4b3523] text-base py-2 rounded-2xl cursor-pointer"
              >
                Title Screen
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col items-center gap-1">
              {won ? <CrownIcon className="w-12 h-12" /> : <SwordsIcon className="w-12 h-12" />}
              <h2 className="font-display font-bold text-3xl text-[#3a2415]">
                {won ? 'Victory!' : 'Defeat'}
              </h2>
              {winnerPal && (
                <p className="font-display font-semibold text-sm text-[#6e5238]">
                  {winnerPal.name} rules Tiny Kingdoms!
                </p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 w-full">
              <div className="bg-[#efe0c4] rounded-2xl p-2.5 text-center border-2 border-[#d1b78d]">
                <div className="text-[11px] font-bold text-[#7c5f43]">Time</div>
                <div className="font-display font-bold text-lg text-[#3a2415] tabular-nums">{timeStr}</div>
              </div>
              <div className="bg-[#efe0c4] rounded-2xl p-2.5 text-center border-2 border-[#d1b78d]">
                <div className="text-[11px] font-bold text-[#7c5f43]">KOs</div>
                <div className="font-display font-bold text-lg text-[#3a2415] tabular-nums">{me.kills}</div>
              </div>
              <div className="bg-[#efe0c4] rounded-2xl p-2.5 text-center border-2 border-[#d1b78d]">
                <div className="text-[11px] font-bold text-[#7c5f43]">Gold</div>
                <div className="font-display font-bold text-lg text-[#3a2415] tabular-nums">{me.goldEarned}</div>
              </div>
            </div>

            <div className="flex flex-col gap-2 w-full">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                style={{ '--btn-shadow': '#166E3B' } as React.CSSProperties}
                className="toy-btn font-display font-bold bg-[#27AE60] text-white text-lg py-2.5 rounded-2xl cursor-pointer toy-text-outline-sm"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={onTitle}
                style={{ '--btn-shadow': '#9c7f56' } as React.CSSProperties}
                className="toy-btn font-display font-bold bg-[#fff7e8] text-[#4b3523] text-base py-2 rounded-2xl cursor-pointer"
              >
                Title Screen
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
