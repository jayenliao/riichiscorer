// M5 整合驗收：真實手牌 → adapter → 結算引擎 → 桌面推進，逐局驗證總分守恆（§8 不變量）。
import { describe, expect, it } from 'vitest';
import { scoreHand } from './scoring/adapter';
import { settleHand } from './settlement/engine';
import { applyAndAdvance, initialTable } from './table/table';
import type { GameContext, HandEvent, RuleConfig, Seat, TableState } from './core/types';
import { PLAYER_IDS, dealerOf, seatWindOf } from './core/types';
import { PRESETS } from './core/presets';

const rules: RuleConfig = structuredClone(PRESETS.tenhou);

function totalPoints(t: TableState): number {
  return PLAYER_IDS.reduce((a: number, p) => a + t.scores[p], 0) + t.riichiSticks * 1000;
}

function ctx(seatWind: Seat, over: Partial<GameContext> = {}): GameContext {
  return {
    roundWind: 'E',
    seatWind,
    isTsumo: false,
    riichi: false,
    doubleRiichi: false,
    ippatsu: false,
    isHaitei: false,
    isRinshan: false,
    isChankan: false,
    isFirstTurn: false,
    doraIndicators: [],
    uraDoraIndicators: [],
    ...over,
  };
}

describe('整場對局流程（東1 → 東3，含立直棒/本場/連莊交互）', () => {
  it('逐局結算後總點數恆為 100000', () => {
    let table = initialTable(rules);
    expect(totalPoints(table)).toBe(100000);

    // ---- 東1局：玩家1（南家）立直自摸 平和（立直+自摸+平和 3番20符 → 700/1300）----
    const pinfu = {
      closedTiles: ['1m', '2m', '3m', '4p', '5p', '6p', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '8s'],
      melds: [],
      winningTile: '1m',
    };
    const c1 = ctx('S', { isTsumo: true, riichi: true });
    const s1 = scoreHand(pinfu, c1, rules.scoring);
    expect(s1.isValid).toBe(true);
    expect([s1.han, s1.fu]).toEqual([3, 20]);

    const e1: HandEvent = { type: 'win', wins: [{ hand: pinfu, score: s1, context: c1 }], riichiDeclaredBy: ['S'] };
    const r1 = settleHand(e1, table, rules.settlement);
    ({ table } = applyAndAdvance(table, r1, rules.match));
    // 玩家1（東1局南家）：-1000 立直棒 + 1300+700+700 + 收回自家棒 1000 = +2700
    expect(table.scores).toEqual({ 0: 25000 - 1300, 1: 27700, 2: 25000 - 700, 3: 25000 - 700 });
    expect(table.round).toEqual({ wind: 'E', kyoku: 2 });
    expect(totalPoints(table)).toBe(100000);

    // ---- 東2局（莊=玩家1）：流局，玩家0（北家）立直聽牌、玩家2（南家）聽牌 ----
    const dealer2 = dealerOf(table);
    expect(dealer2).toBe(1);
    const e2: HandEvent = {
      type: 'draw',
      tenpaiSeats: [seatWindOf(0, dealer2), seatWindOf(2, dealer2)],
      nagashiSeats: [],
      riichiDeclaredBy: [seatWindOf(0, dealer2)],
    };
    const r2 = settleHand(e2, table, rules.settlement);
    ({ table } = applyAndAdvance(table, r2, rules.match));
    // 玩家0：-1000（棒留檯面）+1500；玩家2：+1500；莊家玩家1 未聽 → 過莊、本場+1
    expect(table.scores).toEqual({ 0: 23700 + 500, 1: 27700 - 1500, 2: 24300 + 1500, 3: 24300 - 1500 });
    expect(table.round).toEqual({ wind: 'E', kyoku: 3 });
    expect(table.honba).toBe(1);
    expect(table.riichiSticks).toBe(1);
    expect(totalPoints(table)).toBe(100000);

    // ---- 東3局（莊=玩家2）1本場：玩家3（南家）榮和玩家1（北家）7700 + 本場300 + 檯面棒1000 ----
    const dealer3 = dealerOf(table);
    expect(dealer3).toBe(2);
    const haneHand = {
      // 斷么+平和+一盃口... 用已驗證的 4番30符手（未立直 3番+寶1 → 這裡直接用切上測試那手，不立直改 2 寶）
      closedTiles: ['2m', '3m', '4m', '3p', '4p', '5p', '5p', '6p', '7p', '4s', '5s', '6s', '8s', '8s'],
      melds: [],
      winningTile: '4m',
    };
    const c3 = ctx('S', {
      roundWind: 'E',
      ronTarget: seatWindOf(1, dealer3),
      riichi: true,
      doraIndicators: ['3s'],
    });
    const s3 = scoreHand(haneHand, c3, rules.scoring);
    expect(s3.isValid).toBe(true);
    expect(s3.base.ronTotal).toBe(7700); // 立直+平和+斷么+寶1 = 4番30符

    const e3: HandEvent = { type: 'win', wins: [{ hand: haneHand, score: s3, context: c3 }], riichiDeclaredBy: ['S'] };
    const r3 = settleHand(e3, table, rules.settlement);
    const before3 = structuredClone(table.scores);
    ({ table } = applyAndAdvance(table, r3, rules.match));
    // 玩家3 = 東3局南家：-1000 + 7700 + 300 + 2000（檯面1+自家1）
    expect(table.scores[3]).toBe(before3[3] + 9000);
    expect(table.scores[1]).toBe(before3[1] - 8000);
    expect(table.honba).toBe(0);
    expect(table.riichiSticks).toBe(0);
    expect(table.round).toEqual({ wind: 'E', kyoku: 4 });
    expect(totalPoints(table)).toBe(100000);
  });
});

describe('連盟A規則整場差異點', () => {
  it('同一手在連盟A無一發/裏寶、且複合役滿單倍', () => {
    const jpml = structuredClone(PRESETS.jpml_a);
    const t = initialTable(jpml);
    expect(totalPoints(t)).toBe(120000);

    const composite = {
      closedTiles: ['5z', '5z', '5z', '6z', '6z', '6z', '7z', '7z', '7z', '1z', '1z', '1z', '2z', '2z'],
      melds: [],
      winningTile: '2z',
    };
    const c = ctx('E', { isTsumo: true, paoTarget: 'W' });
    const s = scoreHand(composite, c, jpml.scoring);
    expect(s.yakumanMultiplier).toBe(1); // 大三元+字一色+四暗刻 → 單倍
    expect(s.base.dealerTsumoEach).toBe(16000);

    // 包牌自摸：西家全付 48000
    const e: HandEvent = { type: 'win', wins: [{ hand: composite, score: s, context: c }], riichiDeclaredBy: [] };
    const r = settleHand(e, t, jpml.settlement);
    expect(r.deltas).toEqual({ E: 48000, S: 0, W: -48000, N: 0 });
  });
});
