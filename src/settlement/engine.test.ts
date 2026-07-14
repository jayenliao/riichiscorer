import { describe, expect, it } from 'vitest';
import { settleHand, settlementInvariant } from './engine';
import type {
  GameContext,
  HandEvent,
  ScoreResult,
  SettlementRules,
  Seat,
  TableState,
  WinDeclaration,
} from '../core/types';
import { PRESETS } from '../core/presets';

const rules = (over: Partial<SettlementRules> = {}): SettlementRules => ({
  ...structuredClone(PRESETS.tenhou.settlement),
  ...over,
});

const table = (over: Partial<TableState> = {}): TableState => ({
  scores: { 0: 25000, 1: 25000, 2: 25000, 3: 25000 },
  round: { wind: 'E', kyoku: 1 },
  honba: 0,
  riichiSticks: 0,
  ...over,
});

const dummyHand = { closedTiles: [], melds: [], winningTile: '1m' };

function score(over: Partial<ScoreResult> = {}): ScoreResult {
  return {
    isValid: true,
    han: 5,
    fu: 30,
    yaku: [],
    isYakuman: false,
    yakumanMultiplier: 0,
    base: {},
    ...over,
  };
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

function win(seatWind: Seat, s: Partial<ScoreResult>, c: Partial<GameContext> = {}): WinDeclaration {
  return { hand: dummyHand, score: score(s), context: ctx(seatWind, c) };
}

function settleChecked(event: HandEvent, t: TableState, r: SettlementRules) {
  const result = settleHand(event, t, r);
  expect(settlementInvariant(result, t)).toBe(0); // §5.8 總分守恆
  return result;
}

describe('§5.1 榮和', () => {
  it('基本榮和：放槍者付 ronTotal + 本場，胡者收檯面與自家立直棒', () => {
    const t = table({ honba: 2, riichiSticks: 1 });
    const event: HandEvent = {
      type: 'win',
      wins: [win('S', { base: { ronTotal: 8000 } }, { ronTarget: 'W', riichi: true })],
      riichiDeclaredBy: ['S'],
    };
    const r = settleChecked(event, t, rules());
    expect(r.deltas).toEqual({ E: 0, S: 9600, W: -8600, N: 0 }); // -1000+8000+600+2000
    expect(r.nextHonba).toBe(0);
    expect(r.dealerRepeats).toBe(false);
    expect(r.riichiSticksCarried).toBe(0);
  });

  it('未胡者的立直棒也被胡者收走（B3）', () => {
    const event: HandEvent = {
      type: 'win',
      wins: [win('S', { base: { ronTotal: 1000 } }, { ronTarget: 'W' })],
      riichiDeclaredBy: ['N'], // N 立直後 W 放槍給 S
    };
    const r = settleChecked(event, table(), rules());
    expect(r.deltas).toEqual({ E: 0, S: 2000, W: -1000, N: -1000 });
  });
});

describe('§5.2 / §5.3 自摸', () => {
  it('閒家自摸：莊付 tsumoOya、兩閒各付 tsumoKo，各加本場', () => {
    const t = table({ honba: 1 });
    const event: HandEvent = {
      type: 'win',
      wins: [win('W', { base: { tsumoOya: 4000, tsumoKo: 2000 } }, { isTsumo: true })],
      riichiDeclaredBy: [],
    };
    const r = settleChecked(event, t, rules());
    expect(r.deltas).toEqual({ E: -4100, S: -2100, W: 8300, N: -2100 });
    expect(r.nextHonba).toBe(0);
  });

  it('莊家自摸：三家各付 dealerTsumoEach + 本場；連莊本場+1', () => {
    const t = table({ honba: 1 });
    const event: HandEvent = {
      type: 'win',
      wins: [win('E', { base: { dealerTsumoEach: 4000 } }, { isTsumo: true })],
      riichiDeclaredBy: [],
    };
    const r = settleChecked(event, t, rules());
    expect(r.deltas).toEqual({ E: 12300, S: -4100, W: -4100, N: -4100 });
    expect(r.nextHonba).toBe(2);
    expect(r.dealerRepeats).toBe(true);
  });

  it('自摸收走檯面立直棒', () => {
    const t = table({ riichiSticks: 2 });
    const event: HandEvent = {
      type: 'win',
      wins: [win('S', { base: { tsumoOya: 700, tsumoKo: 400 } }, { isTsumo: true })],
      riichiDeclaredBy: [],
    };
    const r = settleChecked(event, t, rules());
    expect(r.deltas.S).toBe(700 + 400 + 400 + 2000);
    expect(r.riichiSticksCarried).toBe(0);
  });
});

describe('§5.5 本場與連莊', () => {
  it('莊家榮和：連莊、本場+1', () => {
    const t = table({ honba: 3 });
    const event: HandEvent = {
      type: 'win',
      wins: [win('E', { base: { ronTotal: 12000 } }, { ronTarget: 'S' })],
      riichiDeclaredBy: [],
    };
    const r = settleChecked(event, t, rules());
    expect(r.deltas).toEqual({ E: 12900, S: -12900, W: 0, N: 0 });
    expect(r.nextHonba).toBe(4);
    expect(r.dealerRepeats).toBe(true);
  });
});

describe('§5.6 包牌', () => {
  const yakumanWin = (over: Partial<GameContext>) =>
    win(
      'S',
      {
        isYakuman: true,
        yakumanMultiplier: 1,
        base: over.isTsumo ? { tsumoOya: 16000, tsumoKo: 8000 } : { ronTotal: 32000 },
        paoYaku: 'daisangen',
        paoRatio: 1,
      },
      over,
    );

  it('自摸：包牌者付全額（含本場棒）', () => {
    const t = table({ honba: 1 });
    const event: HandEvent = {
      type: 'win',
      wins: [yakumanWin({ isTsumo: true, paoTarget: 'W' })],
      riichiDeclaredBy: [],
    };
    const r = settleChecked(event, t, rules());
    expect(r.deltas).toEqual({ E: 0, S: 32300, W: -32300, N: 0 });
  });

  it('榮和 split（預設）：包牌者與放槍者各半，本場棒由放槍者出', () => {
    const t = table({ honba: 1 });
    const event: HandEvent = {
      type: 'win',
      wins: [yakumanWin({ ronTarget: 'E', paoTarget: 'W' })],
      riichiDeclaredBy: [],
    };
    const r = settleChecked(event, t, rules());
    expect(r.deltas).toEqual({ E: -16300, S: 32300, W: -16000, N: 0 });
  });

  it('榮和 discarder_full：放槍者全付', () => {
    const event: HandEvent = {
      type: 'win',
      wins: [yakumanWin({ ronTarget: 'E', paoTarget: 'W' })],
      riichiDeclaredBy: [],
    };
    const r = settleChecked(event, table(), rules({ paoRonPayment: 'discarder_full' }));
    expect(r.deltas).toEqual({ E: -32000, S: 32000, W: 0, N: 0 });
  });

  it('榮和 pao_full：包牌者全付（本場棒仍由放槍者出）', () => {
    const t = table({ honba: 2 });
    const event: HandEvent = {
      type: 'win',
      wins: [yakumanWin({ ronTarget: 'E', paoTarget: 'W' })],
      riichiDeclaredBy: [],
    };
    const r = settleChecked(event, t, rules({ paoRonPayment: 'pao_full' }));
    expect(r.deltas).toEqual({ E: -600, S: 32600, W: -32000, N: 0 });
  });

  it('包牌者即放槍者：全額自付', () => {
    const event: HandEvent = {
      type: 'win',
      wins: [yakumanWin({ ronTarget: 'W', paoTarget: 'W' })],
      riichiDeclaredBy: [],
    };
    const r = settleChecked(event, table(), rules());
    expect(r.deltas).toEqual({ E: 0, S: 32000, W: -32000, N: 0 });
  });

  it('複合役滿僅包牌部分責任支付（3 倍役滿、大三元佔 1/3、榮和 split）', () => {
    const event: HandEvent = {
      type: 'win',
      wins: [
        win(
          'S',
          {
            isYakuman: true,
            yakumanMultiplier: 3,
            base: { ronTotal: 96000 },
            paoYaku: 'daisangen',
            paoRatio: 1 / 3,
          },
          { ronTarget: 'E', paoTarget: 'W' },
        ),
      ],
      riichiDeclaredBy: [],
    };
    const r = settleChecked(event, table(), rules());
    // 包牌部分 32000 → 折半 16000；放槍者付其餘 80000
    expect(r.deltas).toEqual({ E: -80000, S: 96000, W: -16000, N: 0 });
  });

  it('pao 房規關閉或役不在 paoTargets：正常精算', () => {
    const event: HandEvent = {
      type: 'win',
      wins: [yakumanWin({ ronTarget: 'E', paoTarget: 'W' })],
      riichiDeclaredBy: [],
    };
    const off = settleChecked(event, table(), rules({ pao: false }));
    expect(off.deltas).toEqual({ E: -32000, S: 32000, W: 0, N: 0 });
    const notTarget = settleChecked(event, table(), rules({ paoTargets: ['suukantsu'] }));
    expect(notTarget.deltas).toEqual({ E: -32000, S: 32000, W: 0, N: 0 });
  });
});

describe('§5.7 多家榮和', () => {
  // E 放槍，S（下家，最近）與 N 同時榮和
  const doubleRonWins = [
    win('N', { base: { ronTotal: 12000 } }, { ronTarget: 'E' }),
    win('S', { base: { ronTotal: 3900 } }, { ronTarget: 'E', riichi: true }),
  ];

  it('atamahane：只有最近下家（S）算胡', () => {
    const t = table({ honba: 1, riichiSticks: 1 });
    const event: HandEvent = { type: 'win', wins: doubleRonWins, riichiDeclaredBy: ['S'] };
    const r = settleChecked(event, t, rules({ multiRon: 'atamahane' }));
    // S: -1000 + 3900 + 300(本場) + 2000(檯面1+自家1) = 5200
    expect(r.deltas).toEqual({ E: -4200, S: 5200, W: 0, N: 0 });
    expect(r.dealerRepeats).toBe(false);
  });

  it('all + closest：各收各的，本場與立直棒全歸最近者', () => {
    const t = table({ honba: 1, riichiSticks: 1 });
    const event: HandEvent = { type: 'win', wins: doubleRonWins, riichiDeclaredBy: ['S'] };
    const r = settleChecked(event, t, rules({ multiRon: 'all', multiRonPot: 'closest' }));
    // E 付 12000 + 3900 + 300；S 收 3900+300+2000-1000；N 收 12000
    expect(r.deltas).toEqual({ E: -16200, S: 5200, W: 0, N: 12000 });
  });

  it('all + split：本場與立直棒均分，餘數歸最近者', () => {
    const t = table({ honba: 1, riichiSticks: 1 });
    const event: HandEvent = { type: 'win', wins: doubleRonWins, riichiDeclaredBy: ['S'] };
    const r = settleChecked(event, t, rules({ multiRon: 'all', multiRonPot: 'split' }));
    // pot = 2000(棒) + 300(本場) = 2300 → 各 1100、餘 100 歸最近者 S
    expect(r.deltas).toEqual({ E: -16200, S: 3900 + 1100 + 100 - 1000, W: 0, N: 12000 + 1100 });
  });

  it('莊家在多家榮和之中：連莊', () => {
    const wins = [
      win('E', { base: { ronTotal: 12000 } }, { ronTarget: 'W' }),
      win('S', { base: { ronTotal: 2000 } }, { ronTarget: 'W' }),
    ];
    const event: HandEvent = { type: 'win', wins, riichiDeclaredBy: [] };
    const r = settleChecked(event, table(), rules({ multiRon: 'all' }));
    expect(r.dealerRepeats).toBe(true);
    expect(r.nextHonba).toBe(1);
  });
});

describe('§5.4 / B4 流局', () => {
  it('聽牌罰符：1 家聽牌 +3000', () => {
    const event: HandEvent = { type: 'draw', tenpaiSeats: ['E'], nagashiSeats: [], riichiDeclaredBy: [] };
    const r = settleChecked(event, table(), rules());
    expect(r.deltas).toEqual({ E: 3000, S: -1000, W: -1000, N: -1000 });
    expect(r.nextHonba).toBe(1);
    expect(r.dealerRepeats).toBe(true);
  });

  it('聽牌罰符：2 家聽牌各 +1500', () => {
    const event: HandEvent = { type: 'draw', tenpaiSeats: ['S', 'W'], nagashiSeats: [], riichiDeclaredBy: [] };
    const r = settleChecked(event, table(), rules());
    expect(r.deltas).toEqual({ E: -1500, S: 1500, W: 1500, N: -1500 });
    expect(r.dealerRepeats).toBe(false);
  });

  it('聽牌罰符：3 家聽牌，未聽者付 3000', () => {
    const event: HandEvent = { type: 'draw', tenpaiSeats: ['E', 'S', 'N'], nagashiSeats: [], riichiDeclaredBy: [] };
    const r = settleChecked(event, table(), rules());
    expect(r.deltas).toEqual({ E: 1000, S: 1000, W: -3000, N: 1000 });
  });

  it('全員聽牌 / 全員未聽：無罰符', () => {
    const all: HandEvent = { type: 'draw', tenpaiSeats: ['E', 'S', 'W', 'N'], nagashiSeats: [], riichiDeclaredBy: [] };
    expect(settleChecked(all, table(), rules()).deltas).toEqual({ E: 0, S: 0, W: 0, N: 0 });
    const none: HandEvent = { type: 'draw', tenpaiSeats: [], nagashiSeats: [], riichiDeclaredBy: [] };
    expect(settleChecked(none, table(), rules()).deltas).toEqual({ E: 0, S: 0, W: 0, N: 0 });
  });

  it('罰符關閉（tenpaiPayment=false）：無授受', () => {
    const event: HandEvent = { type: 'draw', tenpaiSeats: ['E'], nagashiSeats: [], riichiDeclaredBy: [] };
    const r = settleChecked(event, table(), rules({ tenpaiPayment: false }));
    expect(r.deltas).toEqual({ E: 0, S: 0, W: 0, N: 0 });
  });

  it('立直棒流局留在檯面', () => {
    const t = table({ riichiSticks: 1 });
    const event: HandEvent = { type: 'draw', tenpaiSeats: ['S'], nagashiSeats: [], riichiDeclaredBy: ['S', 'W'] };
    const r = settleChecked(event, t, rules());
    expect(r.deltas.S).toBe(-1000 + 3000);
    expect(r.deltas.W).toBe(-1000 - 1000);
    expect(r.riichiSticksCarried).toBe(3);
  });

  it('流局滿貫：閒家達成，比照滿貫自摸（莊 4000 / 閒 2000），無聽牌罰符', () => {
    const event: HandEvent = { type: 'draw', tenpaiSeats: ['W'], nagashiSeats: ['S'], riichiDeclaredBy: [] };
    const r = settleChecked(event, table(), rules());
    expect(r.deltas).toEqual({ E: -4000, S: 8000, W: -2000, N: -2000 });
    expect(r.dealerRepeats).toBe(false); // 親流れ仍看莊家聽牌
  });

  it('流局滿貫：莊家達成 4000 all，莊家聽牌 → 連莊', () => {
    const event: HandEvent = { type: 'draw', tenpaiSeats: ['E'], nagashiSeats: ['E'], riichiDeclaredBy: [] };
    const r = settleChecked(event, table(), rules());
    expect(r.deltas).toEqual({ E: 12000, S: -4000, W: -4000, N: -4000 });
    expect(r.dealerRepeats).toBe(true);
  });

  it('流局滿貫房規關閉：退回聽牌罰符', () => {
    const event: HandEvent = { type: 'draw', tenpaiSeats: ['S'], nagashiSeats: ['S'], riichiDeclaredBy: [] };
    const r = settleChecked(event, table(), rules({ nagashiMangan: false }));
    expect(r.deltas).toEqual({ E: -1000, S: 3000, W: -1000, N: -1000 });
  });
});
