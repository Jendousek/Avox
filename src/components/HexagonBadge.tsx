import React from 'react';
import { Check } from 'lucide-react';
import type { PackageMasteryState } from '../types';

interface HexagonMasteryRowProps {
  state: PackageMasteryState;
}

export const SingleHexagon: React.FC<{
  tone: 'gray' | 'amber' | 'green';
  checked?: boolean;
  size?: 'sm' | 'md';
}> = ({ tone, checked = false, size = 'md' }) => {
  const fill =
    tone === 'green'
      ? '#16a34a'
      : tone === 'amber'
        ? '#eab308'
        : '#cbd5e1';

  const dims = size === 'sm' ? 'h-5 w-5' : 'h-6 w-6';

  return (
    <span className={`relative inline-flex items-center justify-center ${dims}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="h-full w-full">
        <polygon
          points="12,2 21,7 21,17 12,22 3,17 3,7"
          fill={fill}
          stroke={tone === 'gray' ? '#94a3b8' : fill}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
      {checked && (
        <Check className="absolute h-3 w-3 stroke-[3] text-white" />
      )}
    </span>
  );
};

export const HexagonMasteryRow: React.FC<HexagonMasteryRowProps> = ({ state }) => {
  if (state === 'completed') {
    return (
      <div className="inline-flex items-center gap-1" title="Splněno">
        <SingleHexagon tone="green" checked />
        <SingleHexagon tone="green" checked />
        <SingleHexagon tone="green" checked />
      </div>
    );
  }
  if (state === 'in_progress') {
    return (
      <div className="inline-flex items-center gap-1" title="Aktuální úroveň">
        <SingleHexagon tone="amber" checked />
        <SingleHexagon tone="amber" />
        <SingleHexagon tone="gray" />
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-1" title="Nezačaté">
      <SingleHexagon tone="gray" />
      <SingleHexagon tone="gray" />
      <SingleHexagon tone="gray" />
    </div>
  );
};
