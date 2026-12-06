import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface Tilt3DProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  maxTilt?: number;
  liftY?: number;
  baseRotateDeg?: number;
  disabled?: boolean;
}

export const Tilt3D: React.FC<Tilt3DProps> = ({
  children,
  className = '',
  innerClassName = '',
  maxTilt = 5,
  liftY = -3,
  baseRotateDeg = 0,
  disabled = false,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const [finePointer, setFinePointer] = useState(false);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, hovered: false });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setFinePointer(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const canTilt = finePointer && !prefersReducedMotion && !disabled;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canTilt || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    const nextRotateY = Number((relX * maxTilt * 2).toFixed(2));
    const nextRotateX = Number((-relY * maxTilt * 2).toFixed(2));
    setTilt({ rotateX: nextRotateX, rotateY: nextRotateY, hovered: true });
  };

  const handleMouseLeave = () => {
    if (!canTilt) return;
    setTilt({ rotateX: 0, rotateY: 0, hovered: false });
  };

  if (prefersReducedMotion || disabled) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`perspective-900 ${className}`}
    >
      <motion.div
        animate={{
          rotateX: canTilt ? tilt.rotateX : 0,
          rotateY: canTilt ? tilt.rotateY : 0,
          rotateZ: baseRotateDeg,
          y: canTilt && tilt.hovered ? liftY : 0,
          scale: canTilt && tilt.hovered ? 1.008 : 1,
        }}
        transition={{
          type: 'spring',
          stiffness: 320,
          damping: 26,
          mass: 0.6,
        }}
        className={`preserve-3d ${innerClassName}`}
      >
        {children}
      </motion.div>
    </div>
  );
};
