// riichi-rs-bundlers 役 id ↔ 名稱對照（key 供房規 disabledYaku/localYaku 引用；zh 為 UI 顯示）
export interface YakuInfo {
  id: number;
  key: string;
  zh: string;
}

export const YAKU_TABLE: YakuInfo[] = [
  { id: 0, key: 'kokushimusou_13', zh: '國士無雙十三面' },
  { id: 1, key: 'kokushimusou', zh: '國士無雙' },
  { id: 2, key: 'chuurenpoto_9', zh: '純正九蓮寶燈' },
  { id: 3, key: 'chuurenpoto', zh: '九蓮寶燈' },
  { id: 4, key: 'suuankou_tanki', zh: '四暗刻單騎' },
  { id: 5, key: 'suuankou', zh: '四暗刻' },
  { id: 6, key: 'daisuushii', zh: '大四喜' },
  { id: 7, key: 'shousuushii', zh: '小四喜' },
  { id: 8, key: 'daisangen', zh: '大三元' },
  { id: 9, key: 'tsuuiisou', zh: '字一色' },
  { id: 10, key: 'ryuuiisou', zh: '綠一色' },
  { id: 11, key: 'chinroutou', zh: '清老頭' },
  { id: 12, key: 'suukantsu', zh: '四槓子' },
  { id: 13, key: 'tenhou', zh: '天和' },
  { id: 14, key: 'chihou', zh: '地和' },
  { id: 15, key: 'renhou', zh: '人和' },
  { id: 16, key: 'daisharin', zh: '大車輪' },
  { id: 17, key: 'chinitsu', zh: '清一色' },
  { id: 18, key: 'honitsu', zh: '混一色' },
  { id: 19, key: 'ryanpeikou', zh: '二盃口' },
  { id: 20, key: 'junchan', zh: '純全帶么九' },
  { id: 21, key: 'chanta', zh: '混全帶么九' },
  { id: 22, key: 'toitoi', zh: '對對和' },
  { id: 23, key: 'honroutou', zh: '混老頭' },
  { id: 24, key: 'sankantsu', zh: '三槓子' },
  { id: 25, key: 'shousangen', zh: '小三元' },
  { id: 26, key: 'sanshoku_doukou', zh: '三色同刻' },
  { id: 27, key: 'sanankou', zh: '三暗刻' },
  { id: 28, key: 'chiitoitsu', zh: '七對子' },
  { id: 29, key: 'double_riichi', zh: '雙立直' },
  { id: 30, key: 'ittsu', zh: '一氣通貫' },
  { id: 31, key: 'sanshoku', zh: '三色同順' },
  { id: 32, key: 'tanyao', zh: '斷么九' },
  { id: 33, key: 'pinfu', zh: '平和' },
  { id: 34, key: 'iipeikou', zh: '一盃口' },
  { id: 35, key: 'menzentsumo', zh: '門前清自摸和' },
  { id: 36, key: 'riichi', zh: '立直' },
  { id: 37, key: 'ippatsu', zh: '一發' },
  { id: 38, key: 'rinshan', zh: '嶺上開花' },
  { id: 39, key: 'chankan', zh: '搶槓' },
  { id: 40, key: 'haitei', zh: '海底摸月' },
  { id: 41, key: 'houtei', zh: '河底撈魚' },
  { id: 42, key: 'round_wind_e', zh: '場風 東' },
  { id: 43, key: 'round_wind_s', zh: '場風 南' },
  { id: 44, key: 'round_wind_w', zh: '場風 西' },
  { id: 45, key: 'round_wind_n', zh: '場風 北' },
  { id: 46, key: 'own_wind_e', zh: '自風 東' },
  { id: 47, key: 'own_wind_s', zh: '自風 南' },
  { id: 48, key: 'own_wind_w', zh: '自風 西' },
  { id: 49, key: 'own_wind_n', zh: '自風 北' },
  { id: 50, key: 'haku', zh: '役牌 白' },
  { id: 51, key: 'hatsu', zh: '役牌 發' },
  { id: 52, key: 'chun', zh: '役牌 中' },
  { id: 53, key: 'dora', zh: '寶牌' },
  { id: 54, key: 'uradora', zh: '裏寶牌' },
  { id: 55, key: 'akadora', zh: '赤寶牌' },
];

export const YAKU_BY_ID = new Map(YAKU_TABLE.map((y) => [y.id, y]));
export const YAKU_BY_KEY = new Map(YAKU_TABLE.map((y) => [y.key, y]));

export const YAKU_ID = {
  daisuushii: 6,
  daisangen: 8,
  suukantsu: 12,
  renhou: 15,
  dora: 53,
  uradora: 54,
  akadora: 55,
} as const;
