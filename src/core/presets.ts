// 房規 preset 資料表（spec §4，已逐項查證 2026-07；C5 終局規則 2026-07 補查證）。
// preset 是資料不是邏輯：新增規則（如フリー雀荘）只加一筆資料。
import type { RuleConfig, RulePreset } from './types';

// 天鳳（鳳南）：25000 持ち 30000 返し、ウマ10-30、西入 30000 突然死亡、飛び終局
const tenhou: RuleConfig = {
  scoring: {
    kuitan: true,
    akaDora: true,
    akaCount: { m: 1, p: 1, s: 1 },
    ippatsu: true,
    uraDora: true,
    kanDora: true,
    kiriageMangan: false,
    kazoeYakuman: true,
    doubleYakuman: false,
    yakumanStacking: true,
    localYaku: [],
    disabledYaku: [],
  },
  settlement: {
    startingPoints: 25000,
    honbaRon: 300,
    honbaTsumoEach: 100,
    multiRon: 'all',
    multiRonPot: 'closest',
    pao: true,
    paoTargets: ['daisangen', 'daisuushii'],
    paoRonPayment: 'split',
    nagashiMangan: true,
    tenpaiPayment: true,
  },
  match: {
    gameLength: 'hanchan',
    returnPoints: 30000,
    uma: [30, 10, -10, -30],
    tobi: true,
    suddenDeath: true,
    suddenDeathPoints: 30000,
  },
};

// 雀魂（段位戰半莊）：25000 持ち 25000 返し（無 oka）、ウマ +15/+5/-5/-15、西入 30000、飛び終局
const majsoul: RuleConfig = {
  scoring: {
    ...tenhou.scoring,
    doubleYakuman: true,
  },
  settlement: {
    ...tenhou.settlement,
  },
  match: {
    gameLength: 'hanchan',
    returnPoints: 25000,
    uma: [15, 5, -5, -15],
    tobi: true,
    suddenDeath: true,
    suddenDeathPoints: 30000,
  },
};

// 連盟公式A：30000 持ち、順位點 +12/+4/-4/-12、無一發/裏/槓寶、封頂三倍滿、頭跳、無飛び、無延長
const jpml_a: RuleConfig = {
  scoring: {
    kuitan: true,
    akaDora: false,
    akaCount: { m: 0, p: 0, s: 0 },
    ippatsu: false,
    uraDora: false,
    kanDora: false,
    kiriageMangan: false,
    kazoeYakuman: false,
    doubleYakuman: false,
    yakumanStacking: false,
    localYaku: [], // 人和=滿貫為特例，M2 之後視需要處理
    disabledYaku: [],
  },
  settlement: {
    startingPoints: 30000,
    honbaRon: 300,
    honbaTsumoEach: 100,
    multiRon: 'atamahane',
    multiRonPot: 'closest', // 頭跳下無實際作用，保留預設
    pao: true,
    paoTargets: ['daisangen', 'daisuushii', 'suukantsu'],
    paoRonPayment: 'split',
    nagashiMangan: true, // 2023 改版細則屬遊戲流程層，M4 對齊
    tenpaiPayment: true,
  },
  match: {
    gameLength: 'hanchan',
    returnPoints: 30000,
    uma: [12, 4, -4, -12],
    tobi: false,
    suddenDeath: false,
    suddenDeathPoints: 30000,
  },
};

export const PRESETS: Record<Exclude<RulePreset, 'custom'>, RuleConfig> = {
  tenhou,
  majsoul,
  jpml_a,
};

export const PRESET_LABELS: Record<RulePreset, string> = {
  tenhou: '天鳳（鳳南）',
  majsoul: '雀魂（段位半莊）',
  jpml_a: '連盟公式A',
  custom: '自訂',
};

export function clonePreset(preset: Exclude<RulePreset, 'custom'>): RuleConfig {
  return structuredClone(PRESETS[preset]);
}
