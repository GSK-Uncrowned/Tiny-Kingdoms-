import React from 'react';
import { CrownIcon, SwordsIcon } from './Icons';
import { PWAInstallButton } from './PWAInstallButton';
import { TinyKingdomsBanner, TinyKingdomsIcon } from './BrandLogo';

interface TitleOverlayProps {
  playerCount: number;
  onChangePlayerCount: (count: number) => void;
  onStart: () => void;
  onStartPractice: () => void;
}

export function TitleOverlay({ playerCount, onChangePlayerCount, onStart, onStartPractice }: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-between pointer-events-none px-4 py-5 sm:py-7">
      {/* Upper Hand-Crafted Crest Lockup floating over calm sunlit negative space */}
      <div className="flex flex-col items-center gap-2 pointer-events-auto mt-1 sm:mt-2 animate-card-pop">
        <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3">
          <div className="w-16 h-16 sm:w-22 sm:h-22 shrink-0 drop-shadow-[0_6px_0_rgba(30,41,59,0.42)]">
            <TinyKingdomsIcon className="w-full h-full" />
          </div>
          <TinyKingdomsBanner className="w-[300px] sm:w-[440px] h-auto" />
        </div>
      </div>

      {/* Compact Lower Play Tray */}
      <div className="flex flex-col items-center gap-2.5 pointer-events-auto mb-1">
        <div className="toy-tray px-4 py-3.5 sm:px-6 sm:py-4 flex flex-col sm:flex-row items-center gap-2.5 sm:gap-3.5">
          <div className="flex items-center gap-1.5 bg-[#e6d2b1] p-1.5 rounded-2xl border-2 border-[#c2a173]">
            {[2, 3, 4].map((count) => {
              const active = playerCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => onChangePlayerCount(count)}
                  style={{ '--btn-shadow': active ? '#1A4E99' : '#9c7f56' } as React.CSSProperties}
                  className={`toy-btn font-display font-bold px-3 sm:px-3.5 py-2 rounded-xl text-sm sm:text-base whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#2F80ED] text-white'
                      : 'bg-[#fff7e8] text-[#4b3523] hover:bg-white'
                  }`}
                >
                  {count} Players
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              style={{ '--btn-shadow': '#166E3B' } as React.CSSProperties}
              className="toy-btn font-display font-bold bg-[#27AE60] hover:bg-[#2fc36d] text-white text-xl px-7 py-2.5 rounded-2xl flex items-center gap-2 whitespace-nowrap cursor-pointer toy-text-outline-sm"
            >
              <SwordsIcon className="w-6 h-6" />
              Play
            </button>

            <button
              type="button"
              data-testid="start-practice"
              onClick={onStartPractice}
              style={{ '--btn-shadow': '#b45309' } as React.CSSProperties}
              className="toy-btn font-display font-bold bg-[#FACC15] hover:bg-[#fde047] text-[#2B3440] text-sm sm:text-base px-4 py-2.5 rounded-2xl whitespace-nowrap cursor-pointer"
            >
              Practice
            </button>
          </div>

          <PWAInstallButton />
        </div>

        {/* Single flat bottom control hint */}
        <p className="font-display text-xs sm:text-sm font-bold text-white flex items-center justify-center gap-1.5 toy-text-outline-sm text-center max-w-[340px] sm:max-w-none">
          <CrownIcon className="w-4 h-4 shrink-0" />
          <span>
            <span className="sm:hidden">Pan & Zoom · Keep Lv3 unlocks Golden Titan</span>
            <span className="hidden sm:inline">Drag to Pan · Scroll to Zoom · Upgrade Keep to Lv3 for Golden Titan</span>
          </span>
        </p>
      </div>
    </div>
  );
}
