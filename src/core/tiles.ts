// 牌記號工具：'1m'..'9m' / '1p'..'9p' / '1s'..'9s' / '1z'..'7z'，'0m/0p/0s' = 赤5
import type { Tile } from './types';

export type SuitChar = 'm' | 'p' | 's' | 'z';

const SUIT_ORDER: Record<SuitChar, number> = { m: 0, p: 1, s: 2, z: 3 };

export function isAka(tile: Tile): boolean {
  return tile[0] === '0';
}

export function suitOf(tile: Tile): SuitChar {
  return tile[1] as SuitChar;
}

// 赤5 視為 5 的「數字面值」
export function rankOf(tile: Tile): number {
  const n = Number(tile[0]);
  return n === 0 ? 5 : n;
}

export function isValidTile(tile: Tile): boolean {
  if (tile.length !== 2) return false;
  const [n, s] = [tile[0], tile[1]];
  if (!'mpsz'.includes(s)) return false;
  if (s === 'z') return n >= '1' && n <= '7';
  return n >= '0' && n <= '9';
}

// 排序 key：花色 → 面值（赤5 排在一般 5 前）
export function tileSortKey(tile: Tile): number {
  return SUIT_ORDER[suitOf(tile)] * 100 + rankOf(tile) * 2 + (isAka(tile) ? 0 : 1);
}

export function sortTiles(tiles: Tile[]): Tile[] {
  return [...tiles].sort((a, b) => tileSortKey(a) - tileSortKey(b));
}

// ---- riichi-rs-bundlers 整數編碼（M1=1..M9=9, P1=10..P9=18, S1=19..S9=27, 東=28..北=31, 白=32 發=33 中=34）----
const SUIT_BASE: Record<SuitChar, number> = { m: 0, p: 9, s: 18, z: 27 };

export function tileToLib(tile: Tile): number {
  return SUIT_BASE[suitOf(tile)] + rankOf(tile);
}

export function libToTile(n: number): Tile {
  if (n >= 28) return `${n - 27}z`;
  if (n >= 19) return `${n - 18}s`;
  if (n >= 10) return `${n - 9}p`;
  return `${n}m`;
}

// 指示牌 → 實際寶牌（9→1 wrap；北→東；中→白）
export function doraFromIndicator(indicator: Tile): Tile {
  const s = suitOf(indicator);
  const r = rankOf(indicator);
  if (s === 'z') {
    if (r <= 4) return `${(r % 4) + 1}z`; // 東南西北循環
    return `${((r - 5 + 1) % 3) + 5}z`;   // 白發中循環
  }
  return `${(r % 9) + 1}${s}`;
}

// ---- UI 顯示（台灣慣用術語）----
const NUM_CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const SUIT_CN: Record<SuitChar, string> = { m: '萬', p: '筒', s: '索', z: '' };
const HONOR_CN = ['', '東', '南', '西', '北', '白', '發', '中'];

export function tileLabel(tile: Tile): string {
  const s = suitOf(tile);
  if (s === 'z') return HONOR_CN[rankOf(tile)];
  if (isAka(tile)) return `赤5${SUIT_CN[s]}`;
  return `${NUM_CN[rankOf(tile)]}${SUIT_CN[s]}`;
}

// 短標籤（picker 格子用）：數字 + 花色字
export function tileShortLabel(tile: Tile): string {
  const s = suitOf(tile);
  if (s === 'z') return HONOR_CN[rankOf(tile)];
  return `${tile[0] === '0' ? '赤5' : tile[0]}${SUIT_CN[s]}`;
}

// 34 種牌 + 3 種赤5 的完整清單（picker 用）
export function allTiles(withAka: boolean): Tile[] {
  const out: Tile[] = [];
  for (const s of ['m', 'p', 's'] as const) {
    for (let n = 1; n <= 9; n++) {
      out.push(`${n}${s}`);
      if (withAka && n === 5) out.push(`0${s}`);
    }
  }
  for (let n = 1; n <= 7; n++) out.push(`${n}z`);
  return out;
}
