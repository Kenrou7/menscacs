import type { ReactNode } from 'react';
import type { Piece, PieceType } from './geometry';

/*
 * Siluetas propias y simples (sin imágenes ni fuentes externas). El relleno y el
 * trazo salen de variables CSS, así contrastan sobre ambas casillas y ambos temas.
 * Los detalles usan `currentColor`, que es el color del trazo.
 */
const SHAPES: Record<PieceType, ReactNode> = {
  p: (
    <>
      <circle cx="22.5" cy="13" r="5" />
      <path d="M16 35c0-8 3-11 6.5-13 3.5 2 6.5 5 6.5 13z" />
      <rect x="12" y="35" width="21" height="4" rx="1.5" />
    </>
  ),
  r: (
    <>
      <path d="M13 9h4v3h4V9h3v3h4V9h4v10H13z" />
      <path d="M15 19h15v12H15z" />
      <path d="M12 31h21v3H12z" />
      <rect x="11" y="34" width="23" height="5" rx="1.5" />
    </>
  ),
  n: (
    <>
      <path d="M13 38c0-9 2-15 8-20l-1-6 4 3c7 0 12 6 12 15v8z" />
      <circle cx="24" cy="17" r="1.4" fill="currentColor" stroke="none" />
      <path d="M14 38h22" />
    </>
  ),
  b: (
    <>
      <circle cx="22.5" cy="8" r="3" />
      <path d="M22.5 11c7 4 10 10 6 17H16.5c-4-7-1-13 6-17z" />
      <path d="M20 17l5 5" stroke="currentColor" fill="none" />
      <rect x="12" y="28" width="21" height="4" rx="1.5" />
      <rect x="10" y="33" width="25" height="5" rx="1.5" />
    </>
  ),
  q: (
    <>
      <path d="M11 14l5 15h13l5-15-7 8-4-11-4 11z" />
      <circle cx="11" cy="13" r="2.4" />
      <circle cx="22.5" cy="9" r="2.4" />
      <circle cx="34" cy="13" r="2.4" />
      <rect x="13" y="29" width="19" height="4" rx="1.5" />
      <rect x="11" y="34" width="23" height="5" rx="1.5" />
    </>
  ),
  k: (
    <>
      <path d="M21 4h3v4h4v3h-4v4h-3v-4h-4V8h4z" />
      <path d="M11 36c0-9 3-14 11.5-16C31 22 34 27 34 36z" />
      <rect x="10" y="35" width="25" height="4" rx="1.5" />
    </>
  ),
};

export function PieceIcon({ piece }: { piece: Piece }) {
  return (
    <svg
      className="piece"
      data-color={piece.color}
      viewBox="0 0 45 45"
      aria-hidden="true"
      focusable="false"
    >
      <g strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
        {SHAPES[piece.type]}
      </g>
    </svg>
  );
}
