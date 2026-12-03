import React from 'react';

export const LuxuryBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#ffffff]"
    />
  );
};
