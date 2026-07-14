// 番符 → 點數換算表（adapter 對點數的最終權威）。
// 函式庫的 ten 只在測試中做交叉驗證；正式輸出一律走這裡，
// 因為 kazoe 封頂三倍滿、役滿倍數裁剪等房規需要在番符定案後重算點數。

export interface BasePoints {
  ronTotal: number;        // 榮和放槍者應付總額
  tsumoOya: number;        // 閒家自摸：莊家付
  tsumoKo: number;         // 閒家自摸：閒家付
  dealerTsumoEach: number; // 莊家自摸：每家付
  limitName?: string;      // 滿貫/跳滿/倍滿/三倍滿/役滿…（UI 顯示）
}

const ceil100 = (x: number) => Math.ceil(x / 100) * 100;

export interface PointsInput {
  han: number;
  fu: number;
  yakumanMultiplier: number; // 0 = 非役滿
  isDealer: boolean;
  kiriageMangan: boolean;
  kazoeYakuman: boolean;     // false = 13 番以上封頂三倍滿
}

// 回傳「基本點 base」與 limit 名稱；base 上限（役滿倍數）另計
function basePoint(i: PointsInput): { base: number; limitName?: string } {
  if (i.yakumanMultiplier > 0) {
    return {
      base: 8000 * i.yakumanMultiplier,
      limitName: i.yakumanMultiplier > 1 ? `${i.yakumanMultiplier}倍役滿` : '役滿',
    };
  }
  const { han, fu } = i;
  if (han >= 13) {
    return i.kazoeYakuman
      ? { base: 8000, limitName: '累計役滿' }
      : { base: 6000, limitName: '三倍滿（封頂）' };
  }
  if (han >= 11) return { base: 6000, limitName: '三倍滿' };
  if (han >= 8) return { base: 4000, limitName: '倍滿' };
  if (han >= 6) return { base: 3000, limitName: '跳滿' };
  if (han >= 5) return { base: 2000, limitName: '滿貫' };
  if (i.kiriageMangan && ((han === 4 && fu === 30) || (han === 3 && fu === 60))) {
    return { base: 2000, limitName: '滿貫（切上）' };
  }
  const raw = fu * Math.pow(2, 2 + han);
  if (raw >= 2000) return { base: 2000, limitName: '滿貫' };
  return { base: raw };
}

export function calcBasePoints(i: PointsInput): BasePoints {
  const { base, limitName } = basePoint(i);
  if (i.isDealer) {
    return {
      ronTotal: ceil100(base * 6),
      dealerTsumoEach: ceil100(base * 2),
      tsumoOya: 0,
      tsumoKo: 0,
      limitName,
    };
  }
  return {
    ronTotal: ceil100(base * 4),
    tsumoOya: ceil100(base * 2),
    tsumoKo: ceil100(base * 1),
    dealerTsumoEach: 0,
    limitName,
  };
}
