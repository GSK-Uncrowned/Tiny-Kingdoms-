import React from 'react';
import { BuildingType } from '../game/types';

interface IconProps {
  className?: string;
}

export function CoinIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none">
      <circle cx="14" cy="15" r="11" fill="#C4880D" stroke="#3A2415" strokeWidth="2.4" />
      <circle cx="14" cy="12.5" r="10.5" fill="#F9CE3C" stroke="#3A2415" strokeWidth="2.4" />
      <circle cx="14" cy="12.5" r="6.8" fill="#F0B31A" stroke="#C4880D" strokeWidth="1.5" />
      <path d="M14 8.2v8.6M11.6 10.6c0-1.1 1.1-1.7 2.4-1.7s2.4.6 2.4 1.6c0 1-1.1 1.4-2.4 1.7-1.3.3-2.4.8-2.4 1.8s1.1 1.7 2.4 1.7 2.4-.7 2.4-1.7" stroke="#FFF6CC" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function CrownIcon({ className = 'w-5 h-5', color = '#FACC15' }: IconProps & { color?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none">
      <path
        d="M4 20L3 9l6.5 4.5L14 5.5l4.5 8L25 9l-1 11H4z"
        fill={color}
        stroke="#3A2415"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <rect x="4" y="20" width="20" height="4" rx="2" fill="#D99B16" stroke="#3A2415" strokeWidth="2.2" />
      <circle cx="14" cy="15.5" r="2" fill="#EF4444" stroke="#3A2415" strokeWidth="1.2" />
    </svg>
  );
}

export function ShieldIcon({ className = 'w-5 h-5', color = '#60A5FA' }: IconProps & { color?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none">
      <path
        d="M14 3L24 6.8V13c0 6.2-4.3 10.2-10 12-5.7-1.8-10-5.8-10-12V6.8L14 3z"
        fill={color}
        stroke="#3A2415"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M14 5.8v16.4c3.9-1.4 7-4.5 7.2-9.2V8.6L14 5.8z" fill="rgba(255,255,255,0.28)" />
    </svg>
  );
}

export function SwordsIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none">
      <path d="M5 23l13-13M18 10l4-6-6 4M8.5 16.5l3 3" stroke="#3A2415" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 23l13-13M18 10l4-6-6 4" stroke="#E2E8F0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M23 23L10 10M10 10L6 4l6 4M19.5 16.5l-3 3" stroke="#3A2415" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M23 23L10 10M10 10L6 4l6 4" stroke="#F8FAFC" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.5 16.5l3 3M19.5 16.5l-3 3" stroke="#F2C94C" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function GateIcon({ className = 'w-5 h-5', open = false }: IconProps & { open?: boolean }) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none">
      <rect x="3" y="6" width="5" height="19" rx="1.5" fill="#D9CFC0" stroke="#3A2415" strokeWidth="2.2" />
      <rect x="20" y="6" width="5" height="19" rx="1.5" fill="#D9CFC0" stroke="#3A2415" strokeWidth="2.2" />
      <rect x="2" y="4" width="24" height="5" rx="1.5" fill="#B8AA96" stroke="#3A2415" strokeWidth="2.2" />
      <rect
        x="8"
        y={open ? '5' : '11'}
        width="12"
        height={open ? '6' : '13'}
        rx="1"
        fill="#A46B39"
        stroke="#3A2415"
        strokeWidth="2.2"
      />
      {!open && (
        <>
          <path d="M8 15h12M8 19.5h12" stroke="#475569" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

export function PopIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none">
      <circle cx="14" cy="9" r="4.5" fill="#FFD2A6" stroke="#3A2415" strokeWidth="2.2" />
      <path d="M6 23c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5H6z" fill="#60A5FA" stroke="#3A2415" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}

export function BuildingIcon({ type, className = 'w-8 h-8' }: IconProps & { type: BuildingType }) {
  switch (type) {
    case 'wall':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <rect x="5" y="13" width="26" height="16" rx="2" fill="#E6DAC5" stroke="#3A2415" strokeWidth="2.4" />
          <rect x="5" y="9" width="6" height="6" rx="1" fill="#E6DAC5" stroke="#3A2415" strokeWidth="2.2" />
          <rect x="15" y="9" width="6" height="6" rx="1" fill="#E6DAC5" stroke="#3A2415" strokeWidth="2.2" />
          <rect x="25" y="9" width="6" height="6" rx="1" fill="#E6DAC5" stroke="#3A2415" strokeWidth="2.2" />
          <rect x="5" y="19" width="26" height="3.5" fill="#3B82F6" />
        </svg>
      );
    case 'gate':
      return <GateIcon className={className} open={false} />;
    case 'barracks':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <rect x="7" y="16" width="22" height="13" rx="2" fill="#FFF3DC" stroke="#3A2415" strokeWidth="2.4" />
          <path d="M4 17L18 6l14 11H4z" fill="#2F80ED" stroke="#3A2415" strokeWidth="2.4" strokeLinejoin="round" />
          <rect x="14" y="21" width="8" height="8" rx="1.5" fill="#7B4C28" stroke="#3A2415" strokeWidth="2" />
        </svg>
      );
    case 'archery':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <circle cx="18" cy="18" r="12" fill="#FFF6E3" stroke="#3A2415" strokeWidth="2.4" />
          <circle cx="18" cy="18" r="7.5" fill="#EB5757" stroke="#3A2415" strokeWidth="2" />
          <circle cx="18" cy="18" r="3" fill="#F2C94C" stroke="#3A2415" strokeWidth="1.5" />
          <path d="M22 14L30 6M22 14l1.5-5M22 14l5-1.5" stroke="#3A2415" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'spike':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <rect x="4" y="24" width="28" height="5" rx="1.5" fill="#8D5A32" stroke="#3A2415" strokeWidth="2.2" />
          <path d="M9 24l3.5-14L16 24H9z" fill="#CBD5E1" stroke="#3A2415" strokeWidth="2.1" strokeLinejoin="round" />
          <path d="M15 24l3-16 3 16h-6z" fill="#94A3B8" stroke="#3A2415" strokeWidth="2.1" strokeLinejoin="round" />
          <path d="M20 24l3.5-14L27 24h-7z" fill="#CBD5E1" stroke="#3A2415" strokeWidth="2.1" strokeLinejoin="round" />
        </svg>
      );
    case 'knight_hall':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <path d="M18 5l11 4.2V17c0 6.8-4.7 11.4-11 13.5C11.7 28.4 7 23.8 7 17V9.2L18 5z" fill="#94A3B8" stroke="#3A2415" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M18 9.5v16M12 16h12" stroke="#F4C430" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'stable':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <rect x="6" y="17" width="24" height="12" rx="2" fill="#B97C46" stroke="#3A2415" strokeWidth="2.4" />
          <path d="M5 17C5 10.5 11 7 18 7s13 3.5 13 10H5z" fill="#2F80ED" stroke="#3A2415" strokeWidth="2.4" strokeLinejoin="round" />
          <circle cx="18" cy="22" r="4" fill="#F4C430" stroke="#3A2415" strokeWidth="2" />
        </svg>
      );
    case 'wall_archer':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <rect x="6" y="18" width="24" height="11" rx="2" fill="#E6DAC5" stroke="#3A2415" strokeWidth="2.4" />
          <circle cx="18" cy="11" r="4" fill="#FFD2A6" stroke="#3A2415" strokeWidth="2" />
          <path d="M13 18c0-3 2.2-5 5-5s5 2 5 5" fill="#2F80ED" stroke="#3A2415" strokeWidth="2" />
          <path d="M24 8c3 3 3 8 0 11" stroke="#7B4C28" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'watchtower':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <rect x="12" y="14" width="12" height="15" rx="1.5" fill="#E6DAC5" stroke="#3A2415" strokeWidth="2.4" />
          <rect x="9" y="12" width="18" height="4" rx="1" fill="#7B4C28" stroke="#3A2415" strokeWidth="2.2" />
          <path d="M8 12L18 4l10 8H8z" fill="#2F80ED" stroke="#3A2415" strokeWidth="2.4" strokeLinejoin="round" />
        </svg>
      );
    case 'repair_hut':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <rect x="8" y="15" width="20" height="14" rx="2" fill="#FFF6E3" stroke="#3A2415" strokeWidth="2.4" />
          <path d="M5 16L18 6l13 10H5z" fill="#27AE60" stroke="#3A2415" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M18 18v8M14 22h8" stroke="#27AE60" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'mage_tower':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <path d="M12 29l2-13h8l2 13H12z" fill="#E6DAC5" stroke="#3A2415" strokeWidth="2.3" />
          <path d="M9 17l9-12 9 12H9z" fill="#2F80ED" stroke="#3A2415" strokeWidth="2.3" strokeLinejoin="round" />
          <circle cx="18" cy="6" r="3.4" fill="#C084FC" stroke="#3A2415" strokeWidth="1.8" />
        </svg>
      );
    case 'workshop':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <circle cx="17" cy="21" r="8.5" fill="#475569" stroke="#3A2415" strokeWidth="2.4" />
          <path d="M21 13c2-4 5-4 7-2" stroke="#7B4C28" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="28" cy="11" r="3.4" fill="#F97316" stroke="#3A2415" strokeWidth="1.8" />
        </svg>
      );
    case 'siege_yard':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <rect x="6" y="14" width="21" height="10" rx="5" fill="#A46B39" stroke="#3A2415" strokeWidth="2.4" />
          <path d="M26 13l5 6-5 6V13z" fill="#F4C430" stroke="#3A2415" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="12" cy="26" r="3.5" fill="#475569" stroke="#3A2415" strokeWidth="2" />
          <circle cx="22" cy="26" r="3.5" fill="#475569" stroke="#3A2415" strokeWidth="2" />
        </svg>
      );
    case 'cannon':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <rect x="6" y="14" width="18" height="9" rx="3" transform="rotate(-18 6 14)" fill="#475569" stroke="#3A2415" strokeWidth="2.4" />
          <circle cx="14" cy="24" r="5" fill="#7B4C28" stroke="#3A2415" strokeWidth="2.2" />
          <circle cx="28" cy="10" r="3" fill="#F97316" />
        </svg>
      );
    case 'catapult':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <rect x="6" y="21" width="24" height="5" rx="2" fill="#8D5A32" stroke="#3A2415" strokeWidth="2.2" />
          <path d="M18 21L10 9" stroke="#A46B39" strokeWidth="4" strokeLinecap="round" />
          <circle cx="9.5" cy="9.5" r="4" fill="#94A3B8" stroke="#3A2415" strokeWidth="2" />
          <circle cx="12" cy="27" r="3.2" fill="#475569" stroke="#3A2415" strokeWidth="2" />
          <circle cx="24" cy="27" r="3.2" fill="#475569" stroke="#3A2415" strokeWidth="2" />
        </svg>
      );
    case 'ballista':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none">
          <path d="M8 14c4-4 16-4 20 0" stroke="#2F80ED" strokeWidth="4" strokeLinecap="round" />
          <path d="M18 6v23M18 6l-4 5M18 6l4 5" stroke="#3A2415" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M18 7v21" stroke="#F4C430" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    default:
      return <ShieldIcon className={className} />;
  }
}

export function TitanIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none">
      {/* Crowned golden helmet */}
      <path d="M9 8l2-4 3 2.5L17 4l2 4H9z" fill="#FACC15" stroke="#3A2415" strokeWidth="1.8" strokeLinejoin="round" />
      {/* Wide golden pauldrons + chest */}
      <circle cx="6.5" cy="13.5" r="3.2" fill="#F4C430" stroke="#3A2415" strokeWidth="2" />
      <circle cx="21.5" cy="13.5" r="3.2" fill="#F4C430" stroke="#3A2415" strokeWidth="2" />
      <rect x="8.5" y="9" width="11" height="10" rx="2.5" fill="#FACC15" stroke="#3A2415" strokeWidth="2.1" />
      {/* Glowing visor & core */}
      <rect x="11" y="10.8" width="6" height="2" rx="1" fill="#38BDF8" />
      <circle cx="14" cy="15.8" r="2.1" fill="#A855F7" stroke="#3A2415" strokeWidth="1.4" />
      {/* Heavy legs */}
      <rect x="9.5" y="19" width="3.8" height="5.5" rx="1.2" fill="#CBD5E1" stroke="#3A2415" strokeWidth="1.9" />
      <rect x="14.7" y="19" width="3.8" height="5.5" rx="1.2" fill="#CBD5E1" stroke="#3A2415" strokeWidth="1.9" />
    </svg>
  );
}

