// Scoring Adapter：全專案唯一允許 import 'riichi-rs-bundlers' 的檔案。
// 職責：HandInput + GameContext + ScoringRules → ScoreResult。
// 點數（base）一律由 points.ts 重算：kazoe 封頂、役滿倍數裁剪等房規在番符定案後套用，
// 函式庫只做「成和判定 + 役種/番/符偵測」。
import { calc } from 'riichi-rs-bundlers';
import type { RiichiInput } from 'riichi-rs-bundlers';
import type { GameContext, HandInput, PaoYaku, ScoreResult, ScoringRules, Seat, Tile } from '../core/types';
import { doraFromIndicator, isAka, rankOf, suitOf, tileToLib } from '../core/tiles';
import { YAKU_BY_ID, YAKU_BY_KEY, YAKU_ID } from '../core/yakuNames';
import { calcBasePoints } from '../core/points';

const WIND_TILE: Record<Seat, number> = { E: 28, S: 29, W: 30, N: 31 };

const PAO_YAKU_IDS: [number, PaoYaku][] = [
  [YAKU_ID.daisuushii, 'daisuushii'],
  [YAKU_ID.daisangen, 'daisangen'],
  [YAKU_ID.suukantsu, 'suukantsu'],
];

function invalid(error: string): ScoreResult {
  return {
    isValid: false,
    error,
    han: 0,
    fu: 0,
    yaku: [],
    isYakuman: false,
    yakumanMultiplier: 0,
    base: {},
  };
}

// 手牌所有面值牌（含副露；赤5 以面值 5 參與寶牌比對）
function allHandTiles(hand: HandInput): Tile[] {
  return [...hand.closedTiles, ...hand.melds.flatMap((m) => m.tiles)];
}

function countDoraMatches(handTiles: Tile[], doraTiles: Tile[]): number {
  let n = 0;
  for (const t of handTiles) {
    for (const d of doraTiles) {
      if (suitOf(t) === suitOf(d) && rankOf(t) === rankOf(d)) n++;
    }
  }
  return n;
}

export function scoreHand(hand: HandInput, ctx: GameContext, rules: ScoringRules): ScoreResult {
  // ---- 輸入驗證 ----
  if (hand.closedTiles.length + hand.melds.length * 3 !== 14) {
    return invalid(`手牌張數不對：門前 ${hand.closedTiles.length} 張 + 副露 ${hand.melds.length} 組，應合計 14（槓算 3 張）`);
  }
  if (!ctx.isTsumo && !ctx.ronTarget) {
    return invalid('榮和需指定放槍者');
  }

  // ---- 門前牌與和了牌 ----
  const closed = [...hand.closedTiles];
  const winIdx = closed.indexOf(hand.winningTile);
  if (winIdx < 0) return invalid('和了牌不在門前牌之中');

  let closedLib: number[];
  let discarded: number | -1;
  if (ctx.isTsumo) {
    // 自摸牌需放在 closed_part 最後
    closed.splice(winIdx, 1);
    closedLib = [...closed.map(tileToLib), tileToLib(hand.winningTile)];
    discarded = -1;
  } else {
    closed.splice(winIdx, 1);
    closedLib = closed.map(tileToLib);
    discarded = tileToLib(hand.winningTile);
  }

  // ---- 副露 ----
  const openPart = hand.melds.map((m) => {
    const open = m.type !== 'kan_closed';
    return [open, m.tiles.map(tileToLib)] as [boolean, number[]];
  });

  // ---- 寶牌（指示牌 → 實牌；槓寶關閉時只取首張指示牌）----
  const omoteInd = rules.kanDora ? ctx.doraIndicators : ctx.doraIndicators.slice(0, 1);
  const useUra = ctx.riichi && rules.uraDora;
  const uraInd = useUra ? (rules.kanDora ? ctx.uraDoraIndicators : ctx.uraDoraIndicators.slice(0, 1)) : [];
  const omoteDora = omoteInd.map(doraFromIndicator);
  const uraDora = uraInd.map(doraFromIndicator);

  // ---- 赤寶牌 ----
  const akaCount = rules.akaDora ? allHandTiles(hand).filter(isAka).length : 0;

  // ---- 停用役 / 地方役 ----
  const disabled = rules.disabledYaku
    .map((k) => YAKU_BY_KEY.get(k)?.id)
    .filter((id): id is number => id !== undefined);
  const localEnabled = rules.localYaku
    .map((k) => YAKU_BY_KEY.get(k)?.id)
    .filter((id): id is number => id !== undefined);
  // 人和屬地方役：未啟用時明確停用（函式庫可能自動偵測）
  if (!rules.localYaku.includes('renhou') && !disabled.includes(YAKU_ID.renhou)) {
    disabled.push(YAKU_ID.renhou);
  }

  const input = {
    closed_part: closedLib,
    open_part: openPart,
    options: {
      dora: [...omoteDora, ...uraDora].map(tileToLib),
      aka_count: akaCount,
      first_take: ctx.isFirstTurn,
      riichi: ctx.riichi || ctx.doubleRiichi,
      ippatsu: ctx.ippatsu && rules.ippatsu,
      double_riichi: ctx.doubleRiichi,
      after_kan: ctx.isRinshan || ctx.isChankan,
      tile_discarded_by_someone: discarded,
      bakaze: WIND_TILE[ctx.roundWind],
      jikaze: WIND_TILE[ctx.seatWind],
      allow_aka: rules.akaDora,
      allow_kuitan: rules.kuitan,
      with_kiriage: rules.kiriageMangan, // 點數另由 points.ts 重算，此處僅求一致
      disabled_yaku: disabled,
      local_yaku_enabled: localEnabled,
      allow_double_yakuman: rules.doubleYakuman,
      last_tile: ctx.isHaitei,
    },
    calc_hairi: false,
  } as RiichiInput;

  let r;
  try {
    r = calc(input);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return invalid(msg === 'no yaku' ? '無役（不能和牌）' : `無法解析手牌：${msg}`);
  }
  if (!r.is_agari) return invalid('此手牌未成和');

  // ---- 役種明細（役滿：han = 13 × 倍數）----
  const yakuEntries = Object.entries(r.yaku).map(([id, han]) => ({ id: Number(id), han: han as number }));

  // ---- 役滿倍數與裁剪 ----
  let yakumanMultiplier = r.yakuman;
  if (yakumanMultiplier > 0 && !rules.yakumanStacking) {
    // 複合不累加：取單一役的最大倍數
    yakumanMultiplier = Math.max(...yakuEntries.map((y) => Math.round(y.han / 13)));
  }
  const isYakuman = yakumanMultiplier > 0;

  // ---- 寶牌明細拆分（函式庫將表/裏合併回報為 dora）----
  const handTiles = allHandTiles(hand);
  const omoteCount = countDoraMatches(handTiles, omoteDora);
  const uraCount = countDoraMatches(handTiles, uraDora);
  const yaku: { name: string; han: number }[] = [];
  for (const { id, han } of yakuEntries) {
    if (id === YAKU_ID.dora) {
      if (omoteCount + uraCount === han) {
        if (omoteCount > 0) yaku.push({ name: '寶牌', han: omoteCount });
        if (uraCount > 0) yaku.push({ name: '裏寶牌', han: uraCount });
      } else {
        yaku.push({ name: '寶牌', han }); // 比對不一致時以函式庫回報為準
      }
    } else {
      yaku.push({ name: YAKU_BY_ID.get(id)?.zh ?? `未知役(${id})`, han });
    }
  }

  // ---- 包牌役偵測 ----
  let paoYaku: PaoYaku | undefined;
  let paoRatio: number | undefined;
  if (isYakuman) {
    for (const [id, name] of PAO_YAKU_IDS) {
      const entry = yakuEntries.find((y) => y.id === id);
      if (entry) {
        paoYaku = name;
        const paoMult = Math.min(Math.round(entry.han / 13), yakumanMultiplier);
        paoRatio = paoMult / yakumanMultiplier;
        break;
      }
    }
  }

  // ---- 點數：番符定案後由本地表重算 ----
  const han = isYakuman ? 13 * yakumanMultiplier : r.han;
  const base = calcBasePoints({
    han: r.han,
    fu: r.fu,
    yakumanMultiplier,
    isDealer: ctx.seatWind === 'E',
    kiriageMangan: rules.kiriageMangan,
    kazoeYakuman: rules.kazoeYakuman,
  });

  return {
    isValid: true,
    han,
    fu: r.fu,
    yaku,
    isYakuman,
    yakumanMultiplier,
    limitName: base.limitName,
    base: ctx.isTsumo
      ? ctx.seatWind === 'E'
        ? { dealerTsumoEach: base.dealerTsumoEach }
        : { tsumoOya: base.tsumoOya, tsumoKo: base.tsumoKo }
      : { ronTotal: base.ronTotal },
    paoYaku,
    paoRatio,
  };
}
