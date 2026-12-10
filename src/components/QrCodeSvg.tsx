import React, { useMemo } from 'react';
import QRCode from 'qrcode';

interface QrCodeSvgProps {
  value: string;
  label: string;
  sizeClassName?: string;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({
  value,
  label,
  sizeClassName = 'h-44 w-44',
}) => {
  const matrix = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
      const size = qr.modules.size;
      const cells: Array<{ x: number; y: number }> = [];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (qr.modules.get(x, y)) {
            cells.push({ x, y });
          }
        }
      }
      return { size, cells };
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) {
    return null;
  }

  const quiet = 2;
  const viewSize = matrix.size + quiet * 2;

  return (
    <div
      className={`inline-flex items-center justify-center rounded-2xl border border-[#e2e6e3] bg-[#ffffff] p-3 shadow-xs ${sizeClassName}`}
    >
      <svg
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        className="h-full w-full"
        role="img"
        aria-label={label}
        shapeRendering="crispEdges"
      >
        <rect x={0} y={0} width={viewSize} height={viewSize} fill="#ffffff" />
        {matrix.cells.map((cell) => (
          <rect
            key={`${cell.x}-${cell.y}`}
            x={cell.x + quiet}
            y={cell.y + quiet}
            width={1}
            height={1}
            fill="#0e3b2c"
          />
        ))}
      </svg>
    </div>
  );
};
