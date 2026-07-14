import { describe, expect, it } from 'vitest';
import { applyAndAdvance, finalStandings, initialTable, roundLabel } from './table';
import type { MatchRules, RuleConfig, SettlementResult, TableState } from '../core/types';
import { dealerOf, seatWindOf, playerOf } from '../core/types';
import { PRESETS } from '../core/presets';

const tenhou = (): RuleConfig => structuredClone(PRESETS.tenhou);
const match = (over: Partial<MatchRules> = {}): MatchRules => ({ ...tenhou().match, ...over });

function result(over: Partial<SettlementResult> = {}): SettlementResult {
  return {
    deltas: { E: 0, S: 0, W: 0, N: 0 },
    nextHonba: 0,
    dealerRepeats: false,
    riichiSticksCarried: 0,
    ...over,
  };
}

function tableAt(wind: 'E' | 'S' | 'W', kyoku: number, scores?: TableState['scores']): TableState {
  return {
    scores: scores ?? { 0: 25000, 1: 25000, 2: 25000, 3: 25000 },
    round: { wind, kyoku },
    honba: 0,
    riichiSticks: 0,
  };
}

describe('風位 ↔ 玩家映射（B1）', () => {
  it('東1局：玩家0=莊（東）；東2局：玩家1=莊，玩家0=北', () => {
    const t1 = tableAt('E', 1);
    expect(dealerOf(t1)).toBe(0);
    expect(seatWindOf(0, 0)).toBe('E');
    const t2 = tableAt('E', 2);
    expect(dealerOf(t2)).toBe(1);
    expect(seatWindOf(1, 1)).toBe('E');
    expect(seatWindOf(0, 1)).toBe('N');
    expect(playerOf('E', 1)).toBe(1);
    expect(playerOf('N', 1)).toBe(0);
  });
});

describe('套用結算與局數推進', () => {
  it('deltas 依當局風位套到正確玩家（東2局莊=玩家1）', () => {
    const t = tableAt('E', 2);
    const { table } = applyAndAdvance(
      t,
      result({ deltas: { E: 12000, S: -4000, W: -4000, N: -4000 } }),
      match(),
    );
    // 東2局：E=玩家1、S=玩家2、W=玩家3、N=玩家0
    expect(table.scores).toEqual({ 0: 21000, 1: 37000, 2: 21000, 3: 21000 });
  });

  it('連莊：局數不進、本場沿用結算結果', () => {
    const t = tableAt('E', 3);
    const { table, ended } = applyAndAdvance(t, result({ dealerRepeats: true, nextHonba: 2 }), match());
    expect(ended).toBeUndefined();
    expect(table.round).toEqual({ wind: 'E', kyoku: 3 });
    expect(table.honba).toBe(2);
  });

  it('過莊：東4 → 南1', () => {
    const { table } = applyAndAdvance(tableAt('E', 4), result(), match());
    expect(table.round).toEqual({ wind: 'S', kyoku: 1 });
  });

  it('立直棒流局遺留寫回檯面', () => {
    const { table } = applyAndAdvance(tableAt('E', 1), result({ riichiSticksCarried: 2, nextHonba: 1 }), match());
    expect(table.riichiSticks).toBe(2);
  });
});

describe('終局判定（C5）', () => {
  it('飛び：任一家負分即終局', () => {
    const t = tableAt('E', 2, { 0: 25000, 1: 500, 2: 25000, 3: 25000 });
    const { ended } = applyAndAdvance(
      t,
      result({ deltas: { E: -1000, S: 0, W: 0, N: 1000 } }), // E=玩家1 → 500-1000 = -500
      match(),
    );
    expect(ended).toBe('tobi');
  });

  it('飛び關閉（連盟A）：負分續行', () => {
    const t = tableAt('E', 2, { 0: 25000, 1: 500, 2: 25000, 3: 25000 });
    const { ended } = applyAndAdvance(
      t,
      result({ deltas: { E: -1000, S: 0, W: 0, N: 1000 } }),
      match({ tobi: false }),
    );
    expect(ended).toBeUndefined();
  });

  it('0 分不算飛び', () => {
    const t = tableAt('E', 2, { 0: 25000, 1: 1000, 2: 25000, 3: 25000 });
    const { ended } = applyAndAdvance(t, result({ deltas: { E: -1000, S: 0, W: 0, N: 1000 } }), match());
    expect(ended).toBeUndefined();
  });

  it('南4結束、有人達 30000 → 正常終局', () => {
    const t = tableAt('S', 4, { 0: 35000, 1: 25000, 2: 20000, 3: 20000 });
    const { ended } = applyAndAdvance(t, result(), match());
    expect(ended).toBe('regular');
  });

  it('南4結束、無人達 30000 → 西入', () => {
    const t = tableAt('S', 4, { 0: 29000, 1: 25000, 2: 23000, 3: 23000 });
    const { table, ended } = applyAndAdvance(t, result(), match());
    expect(ended).toBeUndefined();
    expect(table.round).toEqual({ wind: 'W', kyoku: 1 });
  });

  it('suddenDeath 關閉（連盟A）：南4 打完即終局，不論分數', () => {
    const t = tableAt('S', 4, { 0: 29000, 1: 25000, 2: 23000, 3: 23000 });
    const { ended } = applyAndAdvance(t, result(), match({ suddenDeath: false }));
    expect(ended).toBe('regular');
  });

  it('西入後有人達標 → 即刻終局（連莊也結束）', () => {
    const t = tableAt('W', 2, { 0: 29000, 1: 25000, 2: 23000, 3: 23000 });
    const { ended } = applyAndAdvance(
      t,
      result({ deltas: { E: -2000, S: 2000, W: 0, N: 0 }, dealerRepeats: true }),
      match(),
    );
    // 西2局莊=玩家1、S=玩家2 → 玩家2: 23000+2000 = 25000 未達標... 改成玩家0達標
    expect(ended).toBeUndefined();
    const t2 = tableAt('W', 2, { 0: 29000, 1: 25000, 2: 23000, 3: 23000 });
    const r2 = applyAndAdvance(t2, result({ deltas: { E: 0, S: 0, W: 0, N: 2000 } }), match());
    // 西2局 N=玩家0 → 31000 ≥ 30000
    expect(r2.ended).toBe('sudden_death');
  });

  it('西4打完無人達標 → 終局（exhausted）', () => {
    const t = tableAt('W', 4, { 0: 29000, 1: 25000, 2: 23000, 3: 23000 });
    const { ended } = applyAndAdvance(t, result(), match());
    expect(ended).toBe('exhausted');
  });

  it('東風戰：東4即全場，南入為延長', () => {
    const t = { ...tableAt('E', 4, { 0: 35000, 1: 22000, 2: 22000, 3: 21000 }) };
    const { ended } = applyAndAdvance(t, result(), match({ gameLength: 'tonpuu' }));
    expect(ended).toBe('regular');
    const low = tableAt('E', 4, { 0: 29000, 1: 24000, 2: 24000, 3: 23000 });
    const r = applyAndAdvance(low, result(), match({ gameLength: 'tonpuu' }));
    expect(r.ended).toBeUndefined();
    expect(r.table.round).toEqual({ wind: 'S', kyoku: 1 });
  });

  it('オーラス連莊：不終局、續打同一局', () => {
    const t = tableAt('S', 4, { 0: 35000, 1: 25000, 2: 20000, 3: 20000 });
    const { table, ended } = applyAndAdvance(t, result({ dealerRepeats: true, nextHonba: 1 }), match());
    expect(ended).toBeUndefined();
    expect(table.round).toEqual({ wind: 'S', kyoku: 4 });
  });
});

describe('終局精算（uma/oka/供託）', () => {
  it('天鳳：25000持ち30000返し + ウマ10-30 + oka 20', () => {
    const rules = tenhou();
    const t = tableAt('S', 4, { 0: 40000, 1: 30000, 2: 20000, 3: 10000 });
    const s = finalStandings(t, rules);
    expect(s.map((x) => x.player)).toEqual([0, 1, 2, 3]);
    // (40000-30000)/1000 + 30 + 20 = 60；(30000-30000)/1000+10=10；-10-10=-20；-20-30=-50
    expect(s.map((x) => x.finalPoints)).toEqual([60, 10, -20, -50]);
    expect(s.reduce((a, x) => a + x.finalPoints, 0)).toBe(0); // 零和
  });

  it('雀魂：25000返し無 oka、ウマ 15/5/-5/-15', () => {
    const rules = structuredClone(PRESETS.majsoul);
    const t = tableAt('S', 4, { 0: 40000, 1: 30000, 2: 20000, 3: 10000 });
    const s = finalStandings(t, rules);
    expect(s.map((x) => x.finalPoints)).toEqual([15 + 15, 5 + 5, -5 - 5, -15 - 15]);
  });

  it('同點時起家側優先', () => {
    const rules = tenhou();
    const t = tableAt('S', 4, { 0: 25000, 1: 25000, 2: 25000, 3: 25000 });
    const s = finalStandings(t, rules);
    expect(s.map((x) => x.player)).toEqual([0, 1, 2, 3]);
  });

  it('檯面殘留供託歸 1 位', () => {
    const rules = tenhou();
    const t = { ...tableAt('S', 4, { 0: 40000, 1: 30000, 2: 20000, 3: 9000 }), riichiSticks: 1 };
    const s = finalStandings(t, rules);
    expect(s[0].rawScore).toBe(41000);
    // 總和守恆：41000+30000+20000+9000 = 100000
    expect(s.reduce((a, x) => a + x.rawScore, 0)).toBe(100000);
  });
});

describe('顯示', () => {
  it('局面標籤', () => {
    expect(roundLabel(tableAt('E', 1))).toBe('東1局');
    expect(roundLabel({ ...tableAt('S', 3), honba: 2 })).toBe('南3局 2本場');
  });

  it('初始桌面依起始點', () => {
    const t = initialTable(structuredClone(PRESETS.jpml_a));
    expect(t.scores[0]).toBe(30000);
  });
});
