// 桌面迴圈（M4）：把單局結算套用到 TableState，處理連莊/局數推進與終局（C5）。
//
// 終局規則（已查證，見 presets.ts）：
// - 飛び：任一家 < 0 即終局（rules.tobi）。
// - 全場打完（半莊 = 南4、東風 = 東4）且莊家未連莊 → 若 suddenDeath 關閉直接終局；
//   開啟則需有人 ≥ suddenDeathPoints，否則延長（南入/西入）。
// - 延長圈為突然死亡制：每局結束只要有人 ≥ suddenDeathPoints 即終局；延長圈打完必終局。
// - オーラス連莊照常繼續（和了止め/聽牌止め不自動判定，UI 提供手動結束）。
import type {
  MatchRules,
  PlayerId,
  RuleConfig,
  SettlementResult,
  TableState,
} from '../core/types';
import { PLAYER_IDS, SEATS, dealerOf, seatWindOf } from '../core/types';

export type EndReason = 'tobi' | 'regular' | 'sudden_death' | 'exhausted';

export interface AdvanceOutcome {
  table: TableState;
  ended?: EndReason;
}

export function initialTable(rules: RuleConfig): TableState {
  const p = rules.settlement.startingPoints;
  return {
    scores: { 0: p, 1: p, 2: p, 3: p },
    round: { wind: 'E', kyoku: 1 },
    honba: 0,
    riichiSticks: 0,
  };
}

const WIND_ORDER = ['E', 'S', 'W', 'N'] as const;

function lastScheduledWindIdx(rules: MatchRules): number {
  return rules.gameLength === 'hanchan' ? 1 : 0; // 南 / 東
}

export function applyAndAdvance(table: TableState, result: SettlementResult, rules: MatchRules): AdvanceOutcome {
  const dealer = dealerOf(table);

  // 1. 套用四家加減（風位 → 固定玩家）
  const scores = { ...table.scores };
  for (const p of PLAYER_IDS) {
    scores[p] += result.deltas[seatWindOf(p, dealer)];
  }

  const settled: TableState = {
    scores,
    round: { ...table.round },
    honba: result.nextHonba,
    riichiSticks: result.riichiSticksCarried,
  };

  // 2. 飛び
  if (rules.tobi && PLAYER_IDS.some((p) => scores[p] < 0)) {
    return { table: settled, ended: 'tobi' };
  }

  const windIdx = WIND_ORDER.indexOf(table.round.wind);
  const lastIdx = lastScheduledWindIdx(rules);
  const inExtension = windIdx > lastIdx;
  const topScore = Math.max(...PLAYER_IDS.map((p) => scores[p]));

  // 3. 延長圈突然死亡：每局結束（含連莊）只要有人達標即終局
  if (inExtension && topScore >= rules.suddenDeathPoints) {
    return { table: settled, ended: 'sudden_death' };
  }

  // 4. 連莊：局數不進
  if (result.dealerRepeats) {
    return { table: settled };
  }

  const isLastKyoku = table.round.kyoku === 4;
  const finishedScheduled = !inExtension && windIdx === lastIdx && isLastKyoku;

  // 5. 全場打完：無延長規則直接終局；有延長規則需有人達標
  if (finishedScheduled && (!rules.suddenDeath || topScore >= rules.suddenDeathPoints)) {
    return { table: settled, ended: 'regular' };
  }

  // 6. 延長圈打完（最多一圈）
  if (inExtension && isLastKyoku) {
    return { table: settled, ended: 'exhausted' };
  }

  // 7. 推進局數
  if (isLastKyoku) {
    settled.round = { wind: WIND_ORDER[windIdx + 1], kyoku: 1 };
  } else {
    settled.round = { wind: table.round.wind, kyoku: table.round.kyoku + 1 };
  }
  return { table: settled };
}

// ---------- 終局精算（uma / oka / 供託歸屬）----------
export interface Standing {
  player: PlayerId;
  rank: number;       // 1..4
  rawScore: number;   // 終局素點（含供託歸屬）
  finalPoints: number;// (素點 - 返し)/1000 + 順位點 + oka（1位）
}

export function finalStandings(table: TableState, rules: RuleConfig): Standing[] {
  // 同點時起家側優先（PlayerId 小者為上位）
  const order = [...PLAYER_IDS].sort((a, b) => table.scores[b] - table.scores[a] || a - b);

  // 檯面殘留供託歸 1 位
  const scores = { ...table.scores };
  scores[order[0]] += table.riichiSticks * 1000;

  const oka = ((rules.match.returnPoints - rules.settlement.startingPoints) * 4) / 1000;
  return order.map((player, i) => ({
    player,
    rank: i + 1,
    rawScore: scores[player],
    finalPoints:
      (scores[player] - rules.match.returnPoints) / 1000 + rules.match.uma[i] + (i === 0 ? oka : 0),
  }));
}

// ---------- UI 顯示 ----------
const WIND_CN: Record<string, string> = { E: '東', S: '南', W: '西', N: '北' };

export function roundLabel(table: TableState): string {
  const base = `${WIND_CN[table.round.wind]}${table.round.kyoku}局`;
  return table.honba > 0 ? `${base} ${table.honba}本場` : base;
}

export function seatLabel(player: PlayerId, table: TableState): string {
  return WIND_CN[seatWindOf(player, dealerOf(table))];
}

export { SEATS };
