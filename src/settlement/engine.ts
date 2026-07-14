// 結算引擎（spec §5，自寫）：ScoreResult + GameContext + TableState + SettlementRules
// → 四家 delta + 本場/連莊/立直棒。單位全部是「點」，立直棒欄位除外（支數）。
//
// 不變量：sum(deltas) + (riichiSticksCarried - table.riichiSticks) * 1000 === 0
// （立直棒押注是玩家 → 檯面的轉移；胡牌收走檯面棒則反向。總點數守恆。）
import type {
  DrawEvent,
  HandEvent,
  SettlementResult,
  SettlementRules,
  Seat,
  TableState,
  WinDeclaration,
  WinEvent,
} from '../core/types';
import { SEATS } from '../core/types';

const round100 = (x: number) => Math.round(x / 100) * 100;

function emptyDeltas(): Record<Seat, number> {
  return { E: 0, S: 0, W: 0, N: 0 };
}

// 放槍者下家為 1，依序 2、3（頭跳/pot 歸屬都用「離放槍者最近」）
function distanceFromDiscarder(seat: Seat, discarder: Seat): number {
  return (SEATS.indexOf(seat) - SEATS.indexOf(discarder) + 4) % 4;
}

// 包牌是否對這一手生效
function paoActive(win: WinDeclaration, rules: SettlementRules): boolean {
  return (
    rules.pao &&
    win.score.paoYaku !== undefined &&
    rules.paoTargets.includes(win.score.paoYaku) &&
    win.context.paoTarget !== undefined
  );
}

function settleWin(event: WinEvent, table: TableState, rules: SettlementRules): SettlementResult {
  const deltas = emptyDeltas();

  // 立直押注（含未胡者；胡者自己的棒之後隨 pot 收回）
  for (const seat of event.riichiDeclaredBy) deltas[seat] -= 1000;
  const potPoints = (table.riichiSticks + event.riichiDeclaredBy.length) * 1000;

  let wins = event.wins;
  const isTsumo = wins.length === 1 && wins[0].context.isTsumo;

  if (!isTsumo) {
    // 多家榮和：依離放槍者距離排序（下家最近）
    wins = [...wins].sort(
      (a, b) =>
        distanceFromDiscarder(a.context.seatWind, a.context.ronTarget!) -
        distanceFromDiscarder(b.context.seatWind, b.context.ronTarget!),
    );
    if (rules.multiRon === 'atamahane') wins = wins.slice(0, 1); // 頭跳：只有最近者算胡
  }

  const honbaRonTotal = table.honba * rules.honbaRon;

  for (const win of wins) {
    const { score, context } = win;
    const winner = context.seatWind;
    const pao = paoActive(win, rules);
    const paoRatio = pao ? (score.paoRatio ?? 1) : 0;
    const paoSeat = context.paoTarget;

    if (isTsumo) {
      const honbaEach = table.honba * rules.honbaTsumoEach;
      // 正常應付表
      const pays = emptyDeltas();
      for (const seat of SEATS) {
        if (seat === winner) continue;
        const base =
          winner === 'E'
            ? (score.base.dealerTsumoEach ?? 0)
            : seat === 'E'
              ? (score.base.tsumoOya ?? 0)
              : (score.base.tsumoKo ?? 0);
        pays[seat] = base + honbaEach;
      }
      if (pao && paoSeat) {
        // 包牌自摸：包牌部分（含全部本場棒）由包牌者全額支付，其餘（複合役滿的
        // 非包牌部分）照正常自摸精算
        let paoPart = 0;
        for (const seat of SEATS) {
          if (seat === winner) continue;
          const basePart = pays[seat] - honbaEach;
          deltas[seat] -= round100(basePart * (1 - paoRatio));
          paoPart += round100(basePart * paoRatio);
        }
        deltas[paoSeat] -= paoPart + honbaEach * 3;
      } else {
        for (const seat of SEATS) deltas[seat] -= pays[seat];
      }
      const received = SEATS.filter((s) => s !== winner).reduce((sum, s) => sum + pays[s], 0);
      deltas[winner] += received;
    } else {
      const discarder = context.ronTarget!;
      const ronTotal = score.base.ronTotal ?? 0;
      if (pao && paoSeat && paoSeat !== discarder) {
        const paoPortion = round100(ronTotal * paoRatio);
        let paoPays: number;
        switch (rules.paoRonPayment) {
          case 'split':
            paoPays = paoPortion / 2;
            break;
          case 'pao_full':
            paoPays = paoPortion;
            break;
          case 'discarder_full':
            paoPays = 0;
            break;
        }
        deltas[paoSeat] -= paoPays;
        deltas[discarder] -= ronTotal - paoPays; // 本場棒（下方）仍由放槍者負擔
        deltas[winner] += ronTotal;
      } else {
        deltas[discarder] -= ronTotal;
        deltas[winner] += ronTotal;
      }
    }
  }

  // 本場棒（榮和）與檯面立直棒歸屬
  if (isTsumo) {
    deltas[wins[0].context.seatWind] += potPoints;
  } else {
    const discarder = wins[0].context.ronTarget!;
    if (wins.length === 1 || rules.multiRonPot === 'closest') {
      const closest = wins[0].context.seatWind; // 已排序，[0] 即最近者
      deltas[closest] += potPoints + honbaRonTotal;
      deltas[discarder] -= honbaRonTotal;
    } else {
      // split：本場與立直棒均分，百點以下餘數歸最近者
      const total = potPoints + honbaRonTotal;
      const share = Math.floor(total / wins.length / 100) * 100;
      let remainder = total - share * wins.length;
      for (const win of wins) {
        deltas[win.context.seatWind] += share;
      }
      deltas[wins[0].context.seatWind] += remainder;
      deltas[discarder] -= honbaRonTotal;
    }
  }

  const dealerWon = wins.some((w) => w.context.seatWind === 'E');
  return {
    deltas,
    nextHonba: dealerWon ? table.honba + 1 : 0,
    dealerRepeats: dealerWon,
    riichiSticksCarried: 0,
  };
}

function settleDraw(event: DrawEvent, table: TableState, rules: SettlementRules): SettlementResult {
  const deltas = emptyDeltas();
  for (const seat of event.riichiDeclaredBy) deltas[seat] -= 1000;

  const nagashi = rules.nagashiMangan ? event.nagashiSeats : [];
  if (nagashi.length > 0) {
    // 流局滿貫：比照滿貫自摸付點（莊 4000 all / 閒 2000-4000），不加本場棒
    for (const seat of nagashi) {
      for (const payer of SEATS) {
        if (payer === seat) continue;
        const pay = seat === 'E' ? 4000 : payer === 'E' ? 4000 : 2000;
        deltas[payer] -= pay;
        deltas[seat] += pay;
      }
    }
  } else if (rules.tenpaiPayment) {
    const t = event.tenpaiSeats.length;
    if (t >= 1 && t <= 3) {
      for (const seat of SEATS) {
        if (event.tenpaiSeats.includes(seat)) deltas[seat] += 3000 / t;
        else deltas[seat] -= 3000 / (4 - t);
      }
    }
  }

  return {
    deltas,
    nextHonba: table.honba + 1, // 流局一律本場 +1
    dealerRepeats: event.tenpaiSeats.includes('E'), // 親流れ判定：莊家聽牌與否
    riichiSticksCarried: table.riichiSticks + event.riichiDeclaredBy.length,
  };
}

export function settleHand(event: HandEvent, table: TableState, rules: SettlementRules): SettlementResult {
  return event.type === 'win' ? settleWin(event, table, rules) : settleDraw(event, table, rules);
}

// 測試護欄（spec §5.8）：任一局結算後總點數守恆
export function settlementInvariant(result: SettlementResult, table: TableState): number {
  const sum = SEATS.reduce((acc, s) => acc + result.deltas[s], 0);
  return sum + (result.riichiSticksCarried - table.riichiSticks) * 1000;
}
