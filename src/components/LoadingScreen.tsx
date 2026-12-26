import React, { useEffect, useState } from 'react';
import { CrownIcon } from './Icons';
import { TinyKingdomsIcon } from './BrandLogo';

interface LoadingScreenProps {
  ready: boolean;
}

export function LoadingScreen({ ready }: LoadingScreenProps) {
  const [progress, setProgress] = useState(14);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (ready) {
      setProgress(100);
      const t = window.setTimeout(() => setHidden(true), 420);
      return () => clearTimeout(t);
    }
    const id = window.setInterval(() => {
      setProgress((prev) => (prev >= 88 ? prev : prev + Math.max(2, (90 - prev) * 0.18)));
    }, 80);
    return () => clearInterval(id);
  }, [ready]);

  if (hidden) return null;

  return (
    <div
      data-testid="loading-screen"
      aria-label="Loading Tiny Kingdoms"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center px-6 transition-opacity duration-400 ${
        ready ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background: 'radial-gradient(circle at 50% 32%, #4f9cf9 0%, #2563eb 52%, #1d4ed8 100%)',
      }}
    >
      <div className="relative flex flex-col items-center gap-5 animate-card-pop">
        <div className="w-28 h-28 sm:w-32 sm:h-32 drop-shadow-[0_10px_0_rgba(15,23,42,0.42)]">
          <TinyKingdomsIcon className="w-full h-full" />
        </div>

        <div className="flex flex-col items-center gap-1">
          <h1 className="font-display font-bold text-4xl sm:text-5xl text-white tracking-tight toy-text-outline text-center">
            Tiny Kingdoms
          </h1>
          <p className="font-display font-bold text-xs sm:text-sm uppercase tracking-[0.22em] text-[#fef08a] toy-text-outline-sm">
            Preparing your realm...
          </p>
        </div>

        {/* Glossy toy progress bar */}
        <div className="w-64 sm:w-72 h-6 rounded-full bg-[#1e3a8a] border-[3px] border-[#2B3440] p-0.5 shadow-[0_4px_0_rgba(15,23,42,0.45)] relative overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#eab308] transition-all duration-200 ease-out relative overflow-hidden"
            style={{ width: `${Math.min(100, progress)}%` }}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/55 to-transparent animate-loading-sheen" />
          </div>
          <CrownIcon
            className="w-4 h-4 absolute top-1/2 -translate-y-1/2 right-1.5 pointer-events-none"
            color={progress >= 95 ? '#FFFFFF' : '#FACC15'}
          />
        </div>
      </div>
    </div>
  );
}
