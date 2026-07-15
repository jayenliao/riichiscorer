// 胡牌者輸入表單的資料模型與「互斥選項」規則（純函式，供 UI 與測試共用）。
// 原則：不可能成立的組合在 UI 上禁用；因相依欄位變動而失效的旗標自動清除，
// 不留到結算時才 throw。
import type { Meld, PlayerId, Tile } from '../core/types';

export interface WinForm {
  player: PlayerId;
  closedTiles: Tile[];
  melds: Meld[];
  winningTile: Tile | null;
  riichi: boolean;
  doubleRiichi: boolean;
  ippatsu: boolean;
  isHaitei: boolean;
  isRinshan: boolean;
  isChankan: boolean;
  isFirstTurn: boolean;
  paoTarget: PlayerId | null;
}

export function emptyWinForm(player: PlayerId): WinForm {
  return {
    player,
    closedTiles: [],
    melds: [],
    winningTile: null,
    riichi: false,
    doubleRiichi: false,
    ippatsu: false,
    isHaitei: false,
    isRinshan: false,
    isChankan: false,
    isFirstTurn: false,
    paoTarget: null,
  };
}

// 門前（暗槓不破門清）
export function isMenzen(form: WinForm): boolean {
  return form.melds.every((m) => m.type === 'kan_closed');
}

export interface FormEnv {
  isTsumo: boolean;
  ippatsuAllowed: boolean; // 房規層一發開關
}

// 互斥規則正規化：任何欄位（含副露、自摸/榮和切換）變更後呼叫，
// 清掉因相依關係而不再合法的旗標。
export function normalizeWinForm(form: WinForm, env: FormEnv): WinForm {
  const f = { ...form };
  if (!isMenzen(f)) f.riichi = false;              // 副露（暗槓除外）不能立直
  if (f.melds.length > 0) f.isFirstTurn = false;   // 第一巡不可能已有副露
  if (f.isFirstTurn) f.riichi = false;             // 天和/地和 之前不可能已立直
  if (env.isTsumo) f.isChankan = false;            // 搶槓必為榮和
  else f.isRinshan = false;                        // 嶺上開花必為自摸
  if (!f.riichi) {
    f.doubleRiichi = false;                        // 雙立直依附於立直
    f.ippatsu = false;                             // 一發依附於立直
  }
  if (!env.ippatsuAllowed || f.isRinshan || f.isChankan) f.ippatsu = false; // 槓後和了無一發
  return f;
}

// 各旗標的「禁用」條件（不可能由目前狀態合法開啟）
export function flagDisabled(form: WinForm, env: FormEnv): Record<string, boolean> {
  const menzen = isMenzen(form);
  return {
    riichi: !menzen || form.isFirstTurn,
    doubleRiichi: !form.riichi,
    ippatsu: !form.riichi || !env.ippatsuAllowed || form.isRinshan || form.isChankan,
    isRinshan: !env.isTsumo,
    isChankan: env.isTsumo,
    isFirstTurn: form.melds.length > 0 || form.riichi,
  };
}

// 試算前的必填缺漏清單（供禁用試算鈕 + 顯示提示）
export function formMissing(form: WinForm, playerName: string): string[] {
  const missing: string[] = [];
  const capacity = 14 - form.melds.length * 3;
  if (form.closedTiles.length !== capacity) {
    missing.push(`${playerName}：門前牌 ${form.closedTiles.length}/${capacity} 張`);
  }
  if (form.winningTile === null) {
    missing.push(`${playerName}：未指定和了牌`);
  }
  return missing;
}
