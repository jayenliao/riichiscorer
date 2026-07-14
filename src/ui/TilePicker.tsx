import type { Tile } from '../core/types';
import { allTiles, isAka, suitOf, tileShortLabel } from '../core/tiles';

// 34 種牌（+ 赤5）的點選面板
export function TilePicker(props: {
  withAka: boolean;
  onPick: (tile: Tile) => void;
  disabled?: (tile: Tile) => boolean;
}) {
  return (
    <div className="tile-grid">
      {allTiles(props.withAka).map((t) => (
        <button
          key={t}
          type="button"
          className={`tile-btn ${suitOf(t)}${isAka(t) ? ' aka' : ''}`}
          disabled={props.disabled?.(t) ?? false}
          onClick={() => props.onPick(t)}
        >
          <span className="num">{tileShortLabel(t)}</span>
        </button>
      ))}
    </div>
  );
}

// 已選牌的顯示 chip：點本體 = 主要動作（例如設和了牌），點 ✕ = 移除
export function TileChip(props: {
  tile: Tile;
  isWinning?: boolean;
  onTap?: () => void;
  onRemove?: () => void;
}) {
  return (
    <span
      className={`tile-chip ${suitOf(props.tile)}${isAka(props.tile) ? ' aka' : ''}${props.isWinning ? ' win' : ''}`}
      onClick={props.onTap}
    >
      {tileShortLabel(props.tile)}
      {props.onRemove && (
        <span
          className="x"
          onClick={(e) => {
            e.stopPropagation();
            props.onRemove!();
          }}
        >
          ✕
        </span>
      )}
    </span>
  );
}
