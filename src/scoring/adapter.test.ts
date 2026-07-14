import { describe, expect, it } from 'vitest';
import { scoreHand } from './adapter';
import type { GameContext, HandInput, ScoringRules } from '../core/types';
import { PRESETS } from '../core/presets';

const baseRules = (): ScoringRules => structuredClone(PRESETS.tenhou.scoring);
const jpmlRules = (): ScoringRules => structuredClone(PRESETS.jpml_a.scoring);

function ctx(overrides: Partial<GameContext> = {}): GameContext {
  return {
    roundWind: 'E',
    seatWind: 'S',
    isTsumo: false,
    ronTarget: 'W',
    riichi: false,
    doubleRiichi: false,
    ippatsu: false,
    isHaitei: false,
    isRinshan: false,
    isChankan: false,
    isFirstTurn: false,
    doraIndicators: [],
    uraDoraIndicators: [],
    ...overrides,
  };
}

function hand(closedTiles: string[], winningTile: string, melds: HandInput['melds'] = []): HandInput {
  return { closedTiles, melds, winningTile };
}

describe('平和 / 符數邊界（§8）', () => {
  // 123m 456p 234s 567s 88s，兩面聽 1m/4m 和 1m —— 含么九、無斷么，純平和
  const pinfuTiles = ['1m', '2m', '3m', '4p', '5p', '6p', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '8s'];

  it('平和自摸 20 符（平和+自摸 2 番 → 閒家 400/700）', () => {
    const r = scoreHand(hand(pinfuTiles, '1m'), ctx({ isTsumo: true, ronTarget: undefined }), baseRules());
    expect(r.isValid).toBe(true);
    expect(r.fu).toBe(20);
    expect(r.han).toBe(2);
    expect(r.base).toEqual({ tsumoOya: 700, tsumoKo: 400 });
  });

  it('平和榮和 30 符（1 番 → 1000）', () => {
    const r = scoreHand(hand(pinfuTiles, '1m'), ctx(), baseRules());
    expect(r.fu).toBe(30);
    expect(r.han).toBe(1);
    expect(r.base).toEqual({ ronTotal: 1000 });
  });

  it('七對子固定 25 符（2 番 → 1600）', () => {
    const tiles = ['1m', '1m', '3m', '3m', '5p', '5p', '7p', '7p', '2s', '2s', '4s', '4s', '7z', '7z'];
    const r = scoreHand(hand(tiles, '7z'), ctx(), baseRules());
    expect(r.fu).toBe(25);
    expect(r.han).toBe(2);
    expect(r.base).toEqual({ ronTotal: 1600 });
  });

  it('40 符進位（役牌暗刻 38→40 符，1 番 → 1300）', () => {
    const tiles = ['7z', '7z', '7z', '2m', '3m', '4m', '4p', '5p', '6p', '6s', '7s', '8s', '9s', '9s'];
    const r = scoreHand(hand(tiles, '4p'), ctx(), baseRules());
    expect(r.fu).toBe(40);
    expect(r.han).toBe(1);
    expect(r.base).toEqual({ ronTotal: 1300 });
  });
});

describe('切上滿貫（§8）', () => {
  const tiles = ['2m', '3m', '4m', '3p', '4p', '5p', '5p', '6p', '7p', '4s', '5s', '6s', '8s', '8s'];
  const c = ctx({ riichi: true, doraIndicators: ['3s'] }); // 寶牌 4s ×1 → 立直+平和+斷么+寶1 = 4番30符

  it('關閉：4番30符 = 7700', () => {
    const rules = baseRules();
    rules.kiriageMangan = false;
    const r = scoreHand(hand(tiles, '4m'), c, rules);
    expect([r.han, r.fu]).toEqual([4, 30]);
    expect(r.base.ronTotal).toBe(7700);
    expect(r.limitName).toBeUndefined();
  });

  it('開啟：4番30符 進位滿貫 8000', () => {
    const rules = baseRules();
    rules.kiriageMangan = true;
    const r = scoreHand(hand(tiles, '4m'), c, rules);
    expect(r.base.ronTotal).toBe(8000);
    expect(r.limitName).toContain('滿貫');
  });
});

describe('數え役滿封頂（§8）', () => {
  // 清一色+二盃口+門清自摸+立直+寶8 = 19 番
  const tiles = ['1m', '1m', '2m', '2m', '3m', '3m', '4m', '4m', '5m', '5m', '6m', '6m', '9m', '9m'];
  const c = ctx({
    isTsumo: true,
    ronTarget: undefined,
    riichi: true,
    doraIndicators: ['9m', '1m', '2m', '3m'], // 寶牌 1m 2m 3m 4m 各×2 = 8
  });

  it('kazoe 開啟：13+ 番 = 累計役滿（閒家自摸 8000/16000）', () => {
    const r = scoreHand(hand(tiles, '9m'), c, baseRules());
    expect(r.han).toBeGreaterThanOrEqual(13);
    expect(r.isYakuman).toBe(false);
    expect(r.base).toEqual({ tsumoOya: 16000, tsumoKo: 8000 });
    expect(r.limitName).toBe('累計役滿');
  });

  it('kazoe 關閉（連盟A）：封頂三倍滿（6000/12000）', () => {
    const rules = baseRules();
    rules.kazoeYakuman = false;
    rules.uraDora = false; // 不影響此手（無裏指示牌）
    const r = scoreHand(hand(tiles, '9m'), c, rules);
    expect(r.base).toEqual({ tsumoOya: 12000, tsumoKo: 6000 });
    expect(r.limitName).toBe('三倍滿（封頂）');
  });
});

describe('食斷與門清限定（§8）', () => {
  const closedPart = ['2m', '3m', '4m', '6s', '7s', '8s', '2s', '2s', '6m', '7m', '8m'];
  const melds: HandInput['melds'] = [{ type: 'pon', tiles: ['5p', '5p', '5p'] }];

  it('食斷開啟：副露斷么九成立', () => {
    const r = scoreHand(hand(closedPart, '8m', melds), ctx(), baseRules());
    expect(r.isValid).toBe(true);
    expect(r.yaku.map((y) => y.name)).toContain('斷么九');
  });

  it('食斷關閉：副露斷么九無役', () => {
    const rules = baseRules();
    rules.kuitan = false;
    const r = scoreHand(hand(closedPart, '8m', melds), ctx(), rules);
    expect(r.isValid).toBe(false);
    expect(r.error).toContain('無役');
  });

  it('門清自摸：門前成立、副露時消失（無其他役則無役）', () => {
    const closed = ['2m', '3m', '4m', '6s', '7s', '8s', '2s', '2s', '6m', '7m', '1p', '1p', '1p', '8m'];
    const rOpen = scoreHand(
      hand(['2m', '3m', '4m', '6s', '7s', '8s', '2s', '2s', '6m', '7m', '8m'], '8m', [
        { type: 'pon', tiles: ['1p', '1p', '1p'] },
      ]),
      ctx({ isTsumo: true, ronTarget: undefined }),
      baseRules(),
    );
    expect(rOpen.isValid).toBe(false); // 副露 + 1p 破斷么 → 無役
    const rClosed = scoreHand(hand(closed, '8m'), ctx({ isTsumo: true, ronTarget: undefined }), baseRules());
    expect(rClosed.isValid).toBe(true);
    expect(rClosed.yaku.map((y) => y.name)).toContain('門前清自摸和');
  });
});

describe('役滿（§8）', () => {
  const daisangenTiles = ['5z', '5z', '5z', '6z', '6z', '6z', '7z', '7z', '1m', '2m', '3m', '9p', '9p', '7z'];

  it('大三元 莊家自摸 16000 all，包牌役偵測', () => {
    const r = scoreHand(
      hand(daisangenTiles, '7z'),
      ctx({ seatWind: 'E', isTsumo: true, ronTarget: undefined }),
      baseRules(),
    );
    expect(r.isYakuman).toBe(true);
    expect(r.yakumanMultiplier).toBe(1);
    expect(r.base).toEqual({ dealerTsumoEach: 16000 });
    expect(r.paoYaku).toBe('daisangen');
    expect(r.paoRatio).toBe(1);
  });

  const tankiTiles = ['1m', '1m', '1m', '5m', '5m', '5m', '9m', '9m', '9m', '2s', '2s', '2s', '8s', '8s'];

  it('四暗刻單騎：雙倍役滿開啟（雀魂）= 2 倍', () => {
    const rules = baseRules();
    rules.doubleYakuman = true;
    const r = scoreHand(hand(tankiTiles, '8s'), ctx({ isTsumo: true, ronTarget: undefined }), rules);
    expect(r.yakumanMultiplier).toBe(2);
    expect(r.base).toEqual({ tsumoOya: 32000, tsumoKo: 16000 });
  });

  it('四暗刻單騎：雙倍役滿關閉（天鳳）= 1 倍', () => {
    const r = scoreHand(hand(tankiTiles, '8s'), ctx({ isTsumo: true, ronTarget: undefined }), baseRules());
    expect(r.yakumanMultiplier).toBe(1);
    expect(r.base).toEqual({ tsumoOya: 16000, tsumoKo: 8000 });
  });

  const compositeTiles = ['5z', '5z', '5z', '6z', '6z', '6z', '7z', '7z', '7z', '1z', '1z', '1z', '2z', '2z'];

  it('役滿複合：stacking 開啟時累加、關閉（連盟A）取單一最大', () => {
    // 大三元 + 字一色 + 四暗刻(單騎)
    const stacked = scoreHand(hand(compositeTiles, '2z'), ctx({ isTsumo: true, ronTarget: undefined }), baseRules());
    expect(stacked.yakumanMultiplier).toBeGreaterThanOrEqual(3);
    // 複合役滿之包牌比例：大三元佔 1/N
    expect(stacked.paoYaku).toBe('daisangen');
    expect(stacked.paoRatio).toBeCloseTo(1 / stacked.yakumanMultiplier);

    const single = scoreHand(hand(compositeTiles, '2z'), ctx({ isTsumo: true, ronTarget: undefined }), jpmlRules());
    expect(single.yakumanMultiplier).toBe(1);
    expect(single.base).toEqual({ tsumoOya: 16000, tsumoKo: 8000 });
  });

  it('國士無雙', () => {
    const kokushi = ['1m', '9m', '1p', '9p', '1s', '9s', '1z', '2z', '3z', '4z', '5z', '6z', '7z', '1z'];
    const r = scoreHand(hand(kokushi, '1z'), ctx(), baseRules());
    expect(r.isYakuman).toBe(true);
    expect(r.base.ronTotal).toBe(32000);
  });
});

describe('寶牌 / 裏寶牌 / 赤寶牌', () => {
  const tiles = ['2m', '3m', '4m', '4p', '0p', '6p', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '8s']; // 含赤5筒

  it('赤寶牌開啟：計 1 番並列明細', () => {
    const r = scoreHand(hand(tiles, '4m'), ctx({ riichi: true }), baseRules());
    expect(r.yaku).toContainEqual({ name: '赤寶牌', han: 1 });
  });

  it('赤寶牌關閉（連盟A）：不計', () => {
    const r = scoreHand(hand(tiles, '4m'), ctx({ riichi: true }), jpmlRules());
    expect(r.yaku.find((y) => y.name === '赤寶牌')).toBeUndefined();
  });

  it('裏寶牌：立直時計入且明細拆分；房規關閉則不計', () => {
    const c = ctx({ riichi: true, doraIndicators: ['3s'], uraDoraIndicators: ['7s'] }); // 表→4s、裏→8s×2
    const on = scoreHand(hand(tiles, '4m'), c, baseRules());
    expect(on.yaku).toContainEqual({ name: '寶牌', han: 1 });
    expect(on.yaku).toContainEqual({ name: '裏寶牌', han: 2 });

    const rules = baseRules();
    rules.uraDora = false;
    const off = scoreHand(hand(tiles, '4m'), c, rules);
    expect(off.yaku.find((y) => y.name === '裏寶牌')).toBeUndefined();
  });

  it('未立直：裏寶牌不計', () => {
    const c = ctx({ riichi: false, uraDoraIndicators: ['7s'] });
    const r = scoreHand(hand(tiles, '4m'), c, baseRules());
    expect(r.yaku.find((y) => y.name === '裏寶牌')).toBeUndefined();
  });
});

describe('輸入驗證', () => {
  it('張數不對', () => {
    const r = scoreHand(hand(['1m', '2m'], '1m'), ctx(), baseRules());
    expect(r.isValid).toBe(false);
    expect(r.error).toContain('張數');
  });

  it('和了牌不在手中', () => {
    const tiles = ['2m', '3m', '4m', '4p', '5p', '6p', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '8s'];
    const r = scoreHand(hand(tiles, '9m'), ctx(), baseRules());
    expect(r.isValid).toBe(false);
  });

  it('未成和的手牌', () => {
    const tiles = ['1m', '2m', '4m', '5p', '6p', '9p', '2s', '3s', '7s', '5s', '6s', '7z', '1z', '1z'];
    const r = scoreHand(hand(tiles, '1z'), ctx(), baseRules());
    expect(r.isValid).toBe(false);
  });
});
