import React, { useMemo } from 'react';
import { BOARD_THEMES } from '../data/sparringData';
import { ChessPiece } from './ChessPiece';

/** Static board thumbnail. Decorative: the text next to it says what it shows. */
export function MiniBoard({ fen, orientation = 'w', themeId }) {
  const theme = BOARD_THEMES[themeId] || BOARD_THEMES.midnight;
  const squares = useMemo(() => {
    const list = [];
    for (const ch of fen.split(' ')[0].replace(/\//g, '')) {
      if (/\d/.test(ch)) list.push(...Array(Number(ch)).fill(null));
      else list.push({ type: ch.toLowerCase(), color: ch === ch.toLowerCase() ? 'b' : 'w' });
    }
    return orientation === 'w' ? list : list.reverse();
  }, [fen, orientation]);

  return (
    <div aria-hidden="true" className="grid grid-cols-8 aspect-square w-full rounded-[10px] overflow-hidden">
      {squares.map((piece, i) => (
        <div
          key={i}
          className="aspect-square p-[6%]"
          style={{ backgroundColor: (Math.floor(i / 8) + (i % 8)) % 2 === 0 ? theme.light : theme.dark }}
        >
          {piece && <ChessPiece type={piece.type} color={piece.color} />}
        </div>
      ))}
    </div>
  );
}
