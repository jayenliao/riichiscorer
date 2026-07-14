// =============================================================================
// 核心合約型別 —— 依 RiichiScorer_MVP_spec.md §3/§4/§5 + 已拍板修正 B1–B4、C5。
// 改動此檔視為破壞性變更：adapter、結算引擎、UI、儲存全部對著這裡接。
// =============================================================================

// ---------- 牌 ----------
// 記號：'1m'..'9m'（萬）, '1p'..'9p'（筒）, '1s'..'9s'（索）,
//       '1z'..'7z'（字：1東 2南 3西 4北 5白 6發 7中）
//       '0m' '0p' '0s' = 赤5
export type Tile = string;

// ---------- 座位 ----------
// Seat 是「風位」，單一局內使用（每局輪轉）。
// PlayerId 是固定玩家（B1）：跨局的分數、莊位、紀錄一律掛在 PlayerId 上。
// 約定：PlayerId 0 為起家（東起），開局時 player i 的自風即 SEATS[i]。
export type Seat = 'E' | 'S' | 'W' | 'N';
export type PlayerId = 0 | 1 | 2 | 3;
export const SEATS: readonly Seat[] = ['E', 'S', 'W', 'N'];
export const PLAYER_IDS: readonly PlayerId[] = [0, 1, 2, 3];

// ---------- 副露 / 槓 ----------
export type MeldType = 'chi' | 'pon' | 'kan_open' | 'kan_closed' | 'kan_added';
export interface Meld {
  type: MeldType;
  tiles: Tile[]; // 計符只需區分明/暗；餵牌來源方向計分用不到
}

// ---------- 手牌（Phase 1 視覺層之後也產生這個型別）----------
export interface HandInput {
  closedTiles: Tile[]; // 門前牌（不含副露），榮和/自摸的那張也放在這
  melds: Meld[];
  winningTile: Tile;   // 和了牌 —— 一律使用者提供
}

// ---------- 情境（照片拿不到的資訊）----------
export interface GameContext {
  roundWind: Seat;           // 場風
  seatWind: Seat;            // 自風（seatWind==='E' 即莊家）
  isTsumo: boolean;          // 自摸 vs 榮和
  ronTarget?: Seat;          // 放槍者（榮和時必填）
  riichi: boolean;
  doubleRiichi: boolean;
  ippatsu: boolean;
  isHaitei: boolean;         // 海底 / 河底
  isRinshan: boolean;        // 嶺上開花
  isChankan: boolean;        // 搶槓
  isFirstTurn: boolean;      // 天和 / 地和 判定用
  paoTarget?: Seat;          // 包牌責任者（B2）：無法由手牌推導，使用者指定
  doraIndicators: Tile[];    // 寶牌指示牌（表）
  uraDoraIndicators: Tile[]; // 裏寶牌指示牌（立直才計）
}

// ---------- 計分輸出 ----------
export interface ScoreResult {
  isValid: boolean;          // 是否成和且有役
  error?: string;            // isValid=false 時的原因（UI 顯示用）
  han: number;
  fu: number;
  yaku: { name: string; han: number }[]; // 役種明細（含寶牌；役滿以 han=13*倍數 表示）
  isYakuman: boolean;
  yakumanMultiplier: number; // 0=非役滿, 1=役滿, 2=雙倍役滿…（已依房規裁剪）
  limitName?: string;        // 滿貫/跳滿/倍滿/三倍滿/役滿…（UI 顯示）
  // 由 adapter 正規化出的「應收基數」（不含本場、立直棒），供結算引擎換算：
  base: {
    ronTotal?: number;        // 榮和：放槍者應付總額
    tsumoOya?: number;        // 閒家自摸：莊家單家應付
    tsumoKo?: number;         // 閒家自摸：閒家單家應付
    dealerTsumoEach?: number; // 莊家自摸：每家應付
  };
  paoYaku?: PaoYaku;         // 若成立包牌役
  paoRatio?: number;         // 包牌役佔總役滿倍數的比例（複合役滿僅包牌部分責任支付）
}

// ---------- 房規：scoring（餵 adapter）----------
export type PaoYaku = 'daisangen' | 'daisuushii' | 'suukantsu';

export interface ScoringRules {
  kuitan: boolean;                 // 食斷有無
  akaDora: boolean;                // 赤寶牌啟用
  akaCount: { m: number; p: number; s: number }; // 各花色赤5數
  ippatsu: boolean;                // 一發存在與否（房規層）
  uraDora: boolean;                // 裏寶牌是否存在（連盟A無）
  kanDora: boolean;                // 槓寶牌（含槓裏）是否存在（連盟A無）
  kiriageMangan: boolean;          // 切上滿貫
  kazoeYakuman: boolean;           // 數え役満；false = 封頂三倍滿
  doubleYakuman: boolean;          // 承認雙倍役滿與否
  yakumanStacking: boolean;        // 役滿複合累加；false = 上限單倍
  localYaku: string[];             // 啟用的地方役
  disabledYaku: string[];          // 停用的役
}

// ---------- 房規：settlement（餵結算引擎）----------
export interface SettlementRules {
  startingPoints: number;          // 起始點
  honbaRon: number;                // 每本場榮和加點（預設 300，放槍者出）
  honbaTsumoEach: number;          // 每本場自摸每家加點（預設 100）
  multiRon: 'atamahane' | 'all';   // 多家榮和：頭跳 vs 皆胡
  multiRonPot: 'closest' | 'split';// 皆胡時本場/立直棒歸屬
  pao: boolean;                    // 責任支付（包牌）啟用
  paoTargets: PaoYaku[];           // 包牌適用役
  paoRonPayment: 'split' | 'discarder_full' | 'pao_full'; // 包牌榮和付法
  nagashiMangan: boolean;          // 流局滿貫
  tenpaiPayment: boolean;          // 流局聽牌罰符（場 3000 分攤）
}

// ---------- 房規：match（C5 對局生命週期）----------
export interface MatchRules {
  gameLength: 'tonpuu' | 'hanchan';// 東風 / 半莊
  returnPoints: number;            // 返し（oka 基準；= startingPoints 即無 oka）
  uma: [number, number, number, number]; // 順位點（千點單位，1→4 位）
  tobi: boolean;                   // 有人低於 0 分即終局（飛び）
  suddenDeath: boolean;            // 全落線下時延長（南入/西入，突然死亡制，最多多打一圈）
  suddenDeathPoints: number;       // 突然死亡門檻（天鳳/雀魂皆 30000；注意雀魂返し是 25000）
}

export interface RuleConfig {
  scoring: ScoringRules;
  settlement: SettlementRules;
  match: MatchRules;
}

export type RulePreset = 'tenhou' | 'majsoul' | 'jpml_a' | 'custom';

// ---------- 桌面狀態（B1：以 PlayerId 為 key）----------
export interface TableState {
  scores: Record<PlayerId, number>;
  round: { wind: Seat; kyoku: number }; // 例：東3局 = { wind:'E', kyoku:3 }
  honba: number;                        // 本場數
  riichiSticks: number;                 // 檯面立直棒數（每支 1000，含流局遺留）
}

// 現莊：東N局的莊家即 PlayerId (kyoku-1)%4（0 為起家）
export function dealerOf(state: TableState): PlayerId {
  return ((state.round.kyoku - 1) % 4) as PlayerId;
}

// 玩家在本局的自風：莊家為 E，依逆時針序輪轉
export function seatWindOf(player: PlayerId, dealer: PlayerId): Seat {
  return SEATS[(player - dealer + 4) % 4];
}

// 反查：本局自風為 seat 的玩家
export function playerOf(seat: Seat, dealer: PlayerId): PlayerId {
  return ((SEATS.indexOf(seat) + dealer) % 4) as PlayerId;
}

// ---------- 結算引擎輸入（B3/B4：一局的「事件」）----------
export interface WinDeclaration {
  hand: HandInput;      // 保留原始輸入，供紀錄回顧
  score: ScoreResult;
  context: GameContext;
}

export interface WinEvent {
  type: 'win';
  wins: WinDeclaration[];      // 單胡長度 1；雙/三榮和多筆（isTsumo 必為 false）
  riichiDeclaredBy: Seat[];    // 本局所有宣告立直者（含未胡者；B3）
}

export interface DrawEvent {
  type: 'draw';
  tenpaiSeats: Seat[];         // 流局時聽牌的家
  nagashiSeats: Seat[];        // 成立流局滿貫的家（可多家）
  riichiDeclaredBy: Seat[];
}

export type HandEvent = WinEvent | DrawEvent;

// ---------- 結算引擎輸出 ----------
export interface SettlementResult {
  deltas: Record<Seat, number>;  // 本局各家加減（含本場、立直棒重分配）
  nextHonba: number;
  dealerRepeats: boolean;        // 連莊與否（true 則局數不進）
  riichiSticksCarried: number;   // 結算後仍留在檯面的立直棒（流局遺留）
}
