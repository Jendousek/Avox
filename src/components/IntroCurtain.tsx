import React from 'react';
import { AvoxLogo } from './AvoxLogo';
import { Preloader } from './Preloader';

export const AvoxLogoMark: React.FC<{
  className?: string;
  variant?: 'light' | 'dark';
  mood?: 'neutral' | 'happy' | 'oops';
}> = ({ className = 'h-7 w-7', variant = 'dark', mood = 'neutral' }) => (
  <AvoxLogo variant={variant} mood={mood} className={className} />
);

export const IntroCurtain: React.FC<{
  visible: boolean;
  onFinish: () => void;
}> = ({ visible, onFinish }) => (
  <Preloader visible={visible} onFinish={onFinish} />
);
