# 日麻計分工具 — MVP 規格（交付 Claude Code）

> 本文件是要交給 Claude Code 協作實作的**可執行規格**。已在對話中拍板的架構決策一律標為「已定案」，Claude Code 不需重新討論；標為「待定 / 可調」的才需要跟使用者確認。

---

## 0. 一句話定義與 MVP 範圍界定

**一句話**：一個可設定房規的日本立直麻將「番符 → 點數 → 誰付給誰」計算工具，先以手動輸入手牌為主，視覺辨識為之後階段。

**MVP 明確包含（IN）**
- 手動輸入手牌（含副露、暗槓、和了牌、赤寶牌）與情境（自摸/榮和、立直、場風自風、寶牌指示牌…）。
- 番符與點數計算（接現成函式庫，不自寫）。
- **結算引擎**：把點數換算成每家的加減，含莊閒、自摸/榮和付法、本場、立直棒、包牌、多家榮和。
- **房規設定面板**：scoring 與 settlement 兩區，附 preset。
- 多局桌面狀態：連莊、本場累積、立直棒累積、分數板。
- Web-first PWA，可在 iOS Safari 加入主畫面使用。

**MVP 明確排除（OUT，列為後續階段）**
- 相機 / 視覺辨識（Phase 1，介面已於 §3 `HandInput` 預留）。
- 原生 iOS App 殼（Phase 2，計分層以純 TS 撰寫，屆時原封搬進 RN）。
- 線上對戰 / 多人同步 / 帳號系統。
- 向聽數計算、打牌建議、AI。

---

## 1. 技術棧決策（已定案）

| 項目 | 選擇 | 理由 |
|---|---|---|
| 前端 | React + TypeScript + Vite，PWA | 單一 codebase 先驗證流程；之後可搬 RN |
| 計分核心 | `riichi-ts`（MahjongPantheon，`npm i riichi-ts`） | TS 原生、維護活躍、賽事級驗證；房規參數走建構子 |
| 計分層封裝 | 自寫 adapter 包住 `riichi-ts` | 房規面板不直接耦合套件參數名，便於替換或補規則 |
| 結算引擎 | **自寫**（函式庫不管這塊） | 誰付給誰、本場、立直棒、包牌、多家榮和都在此 |
| 狀態管理 | 輕量即可（Zustand 或 Context） | 桌面狀態不複雜 |
| 儲存 | 裝置端本地（IndexedDB / localStorage） | 對局紀錄離線可用；無後端 |
| 部署 | 靜態站（Vercel / Netlify / GitHub Pages） | 純前端，無伺服器 |

> **注意**：`riichi-ts` 的實際 API 與參數名以 build 時的最新版 README 為準，adapter 層要吸收其差異。

---

## 2. 系統架構與模組切分

```
[UI 輸入層]  手牌 picker + 情境表單 + 房規面板
      │  產生 HandInput + GameContext + RuleConfig
      ▼
[Scoring Adapter]  包住 riichi-ts
      │  回傳 ScoreResult（han / fu / yaku / 各家應付基數）
      ▼
[Settlement Engine]  自寫
      │  讀 ScoreResult + GameContext + TableState + SettlementRules
      ▼
[結算輸出]  每家 point delta + 更新後 TableState（本場/立直棒/連莊）
      │
      ▼
[分數板 UI]

（Phase 1）[Vision 層] 拍照 → 預填 HandInput.closedTiles → confirm/correct 畫面
        └── 掛在 HandInput 這個既有介面上，核心不動
```

分工一句話：**視覺（之後）填手牌 → adapter 算番符點數 → 結算引擎算誰付誰 → 分數板顯示**。房規面板同時餵 adapter（scoring）與結算引擎（settlement）。

---

## 3. 核心資料模型（先定死，這是整個工具的合約）

```typescript
// ---------- 牌 ----------
// 記號：'1m'..'9m'（萬）, '1p'..'9p'（筒）, '1s'..'9s'（索）,
//       '1z'..'7z'（字：1東 2南 3西 4北 5白 6發 7中）
//       '0m' '0p' '0s' = 赤5
type Tile = string;

// ---------- 副露 / 槓 ----------
type MeldType = 'chi' | 'pon' | 'kan_open' | 'kan_closed' | 'kan_added';
interface Meld {
  type: MeldType;
  tiles: Tile[];
  // 計符只需區分明/暗，餵牌來源方向計分用不到，可省略
}

// ---------- 手牌（視覺層之後也產生這個型別）----------
interface HandInput {
  closedTiles: Tile[];   // 門前牌（不含副露），榮和/自摸的那張也放在這
  melds: Meld[];
  winningTile: Tile;     // 和了牌 —— 照片永遠拍不出，一律使用者提供
}

// ---------- 情境（照片拿不到的資訊）----------
type Seat = 'E' | 'S' | 'W' | 'N';
interface GameContext {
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
  doraIndicators: Tile[];    // 寶牌指示牌（表）
  uraDoraIndicators: Tile[]; // 裏寶牌指示牌（立直才計）
}

// ---------- 計分輸出 ----------
interface ScoreResult {
  isValid: boolean;          // 是否有役、是否成和
  han: number;
  fu: number;
  yaku: { name: string; han: number }[];  // 役種明細（含寶牌）
  isYakuman: boolean;
  yakumanMultiplier: number; // 0=非役滿, 1=役滿, 2=雙倍役滿…
  // 由 adapter 正規化出的「應收基數」，供結算引擎換算：
  base: {
    ronTotal?: number;       // 榮和：放槍者應付總額
    tsumoOya?: number;       // 自摸：莊家單家應付（閒家自摸時）
    tsumoKo?: number;        // 自摸：閒家單家應付
    dealerTsumoEach?: number;// 莊家自摸：每家應付
  };
  paoYaku?: string;          // 若成立包牌役（大三元/大四喜/四槓子）
}
```

> **設計要點**：`HandInput` 不含任何「照片才有 / 手動才有」的分岔——手動與視覺兩條路都產生同一個 `HandInput`，視覺層之後只是換一個產生器。這是讓核心不被視覺污染的關鍵。

---

## 4. RuleConfig：房規設定（先定死）

拆成 **scoring（丟給 adacter/函式庫）** 與 **settlement（丟給結算引擎）** 兩區，切乾淨。

```typescript
type YakumanTarget = 'daisangen' | 'daisuushii' | 'suukantsu';

interface ScoringRules {
  kuitan: boolean;                 // 食斷（喰い断）有無
  akaDora: boolean;                // 赤寶牌啟用
  akaCount: { m: number; p: number; s: number }; // 各花色赤5數，通常各 1
  ippatsu: boolean;                // 一發「存在」與否（房規層，非僅每手情境）
  uraDora: boolean;                // 裏寶牌是否存在（連盟A無）
  kanDora: boolean;                // 槓寶牌（含槓裏）是否存在（連盟A無）
  kiriageMangan: boolean;          // 切上滿貫（30符4番 / 60符3番 進位滿貫）
  kazoeYakuman: boolean;           // 數え役満；false = 封頂三倍滿（連盟A）
  doubleYakuman: boolean;          // 承認雙倍役滿與否（四暗刻單騎等）
  yakumanStacking: boolean;        // 純役滿複合累加，還是上限單倍
  localYaku: string[];             // 啟用的地方役（人和、燕返…）
  disabledYaku: string[];          // 停用的役
}

interface SettlementRules {
  startingPoints: number;          // 起始點
  honbaRon: number;                // 每本場榮和加點，預設 300（放槍者出）
  honbaTsumoEach: number;          // 每本場自摸每家加點，預設 100
  multiRon: 'atamahane' | 'all';   // 多家榮和：頭跳 vs 皆胡
  multiRonPot: 'closest' | 'split';// 皆胡時本場/立直棒歸屬
  pao: boolean;                    // 責任支付（包牌）啟用
  paoTargets: YakumanTarget[];     // 包牌適用役（各規則不同，見下表）
  paoRonPayment: 'split' | 'discarder_full' | 'pao_full'; // 包牌榮和付法（使用者可選）
  nagashiMangan: boolean;          // 流局滿貫
  tenpaiPayment: boolean;          // 流局聽牌罰符（3000 分攤）
}

interface RuleConfig {
  scoring: ScoringRules;
  settlement: SettlementRules;
}

type RulePreset = 'tenhou' | 'majsoul' | 'jpml_a' | 'custom';
```

**三組 preset 確定值（已逐項查證，2026-07）**

| 欄位 | `tenhou`（天鳳鳳南） | `majsoul`（雀魂段位半莊） | `jpml_a`（連盟公式A） |
|---|---|---|---|
| startingPoints | 25000 | 25000 | **30000** |
| kuitan | true | true | true |
| akaDora / akaCount | true / 1·1·1 | true / 1·1·1 | **false / 0·0·0** |
| ippatsu | true | true | **false** |
| uraDora | true | true | **false** |
| kanDora | true | true | **false** |
| kiriageMangan | **false** | **false** | **false** |
| kazoeYakuman | true | true | **false（封頂三倍滿）** |
| doubleYakuman | false | **true** | false |
| yakumanStacking | true（純役滿可複合） | true（最高六倍） | **false** |
| multiRon | all（雙榮和） | all（雙/三榮和） | **atamahane（頭跳）** |
| multiRonPot | closest（上家取） | closest（上家取） | —（頭跳無此問題） |
| pao / paoTargets | true / 大三元·大四喜 | true / 大三元·大四喜 | true / 大三元·大四喜·四槓子 |
| paoRonPayment | split | split | split |
| nagashiMangan | true | true | true※ |
| honbaRon / TsumoEach | 300 / 100 | 300 / 100 | 300 / 100 |
| tenpaiPayment（場3000） | true | true | true |
| localYaku | []（無地方役） | []（無地方役） | []（人和=滿貫，另特例處理） |

**查證備註（值得寫進程式註解）**
- 三組**皆不採用切上滿貫**；採用的是最高位戦/協会/Mリーグ/一般フリー雀荘——之後要做「フリー雀荘」preset 才設 `kiriageMangan: true`。
- 包牌三組共同標準：**自摸全額責任、榮和與放槍者折半**（`paoRonPayment: 'split'`）；本場棒在榮和時由放槍者負擔。已依你的要求做成可選，另兩檔 `discarder_full`（放槍者全付）/`pao_full`（包牌者全付）供自訂房規使用。
- 天鳳/雀魂雙榮和時本場與立直棒歸「最靠近打牌者的下家」(`closest`)；三家和天鳳作途中流局（遊戲流程層，不在單手計分範圍）。
- 連盟A的 `ippatsu/uraDora/kanDora=false` 是它與線上規則最大的分野；`kazoeYakuman=false` 代表 13 番以上封頂三倍滿而非役滿。
- ※連盟A的 `nagashiMangan` 與途中流局細則 2023 改版有調整，屬遊戲流程層，實作到 M4 桌面迴圈時再對齊即可，不影響單手計分。

> 切換 preset 一次同時改動 scoring 與 settlement 兩區，避免「番算對了、點數卻按錯規則」的錯位。preset 以資料表儲存（見上表即可直接轉成 `Record<RulePreset, RuleConfig>`），新增規則不動邏輯。

---

## 5. 結算引擎規格（自寫，最易錯、要 test-first）

輸入：`ScoreResult` + `GameContext` + `TableState` + `SettlementRules`
輸出：四家 `pointDelta`（總和含立直棒重分配）+ 更新後 `TableState`

```typescript
interface TableState {
  scores: Record<Seat, number>; // 四家目前分數
  dealer: Seat;                 // 現莊
  honba: number;                // 本場數
  riichiSticks: number;         // 檯面立直棒數（每支 1000）
}
```

**結算規則（逐條實作，附測試）**

1. **榮和（ron）**
   - 放槍者付：`base.ronTotal + honba * honbaRon`。
   - 胡牌者得：同上 + 檯面立直棒(`riichiSticks*1000`) + 本局自己丟的立直棒。
   - 其餘兩家 0。

2. **閒家自摸**
   - 莊家付 `base.tsumoOya + honba*honbaTsumoEach`；兩閒家各付 `base.tsumoKo + honba*honbaTsumoEach`。
   - 胡牌者得三家總和 + 立直棒。

3. **莊家自摸**
   - 三家各付 `base.dealerTsumoEach + honba*honbaTsumoEach`。

4. **立直棒**：本局宣告立直者先扣 1000 入檯面；胡者把檯面所有立直棒收走（含自己這支）。流局則留在檯面。

5. **本場更新**：莊家和了或流局聽牌 → `honba+1` 且連莊；莊家放槍/被自摸 → `honba` 歸 0、莊家順移（親流れ）。

6. **包牌 pao（`settlement.pao` 開啟、`paoYaku ∈ paoTargets` 成立）**
   - 自摸：包牌者付全額（含本場棒）。
   - 榮和：依 `paoRonPayment`——`split`（預設，天鳳/雀魂/連盟A共同標準）包牌者與放槍者各半、本場棒由放槍者負擔；`discarder_full` 放槍者全付；`pao_full` 包牌者全付。
   - 複合役滿時僅「包牌部分」責任支付，其餘役滿正常精算。

7. **多家榮和**
   - `atamahane`：只有最靠近打牌者下家的胡算數。
   - `all`：各胡者各自向放槍者收自己那份；本場與立直棒依 `multiRonPot`（`closest` 全歸最近者 / `split` 均分）。

8. **不變量檢查（測試斷言）**：每次結算後四家分數總和 + 檯面立直棒*1000 = 常數（等於起始總分）。這條是抓結算 bug 最有效的護欄。

---

## 6. UI 流程與畫面

1. **開局設定**：選 preset 或自訂房規、設起始分、座位。
2. **輸入一手（核心畫面）**
   - Tile picker：34 種牌 + 赤5，可點選加入 `closedTiles`；副露分開建立 `Meld`；指定 `winningTile`。
   - 情境表單：自摸/榮和切換、放槍者、立直/一發、場風自風、寶牌/裏寶牌指示牌。
   - **此畫面即 Phase 1 視覺層的落點**：之後拍照結果預填 `closedTiles`，使用者在同一畫面「確認 / 一鍵修正」——因此採「辨識→確認」模式，不需 99.9% 準確率。
3. **結果畫面**：役種明細、番符、點數、**四家加減**、更新後分數板與本場/立直棒。
4. **分數板 / 對局紀錄**：本地儲存，可回顧每局。

---

## 7. 建置里程碑（給 Claude Code 的順序）

- **M0 骨架**：Vite + React + TS + PWA；`Tile` 型別與 tile picker 元件（含赤5）。
- **M1 房規**：`RuleConfig` + presets + 房規設定面板。
- **M2 計分**：接 `riichi-ts` adapter；手動輸入 `HandInput`+`GameContext` → 出 `ScoreResult` 與役種明細。
- **M3 結算**：實作 §5 結算引擎（含不變量測試），出四家 delta。
- **M4 桌面**：`TableState` 多局迴圈——連莊、本場、立直棒累積、分數板、本地儲存。
- **M5 驗收**：測試向量 + 邊界案例（§8）。
- **—— MVP 完成線 ——**
- **Phase 1（後續）**：視覺層 → 拍照預填 `closedTiles` → confirm/correct（介面已於 M2 定好）。

---

## 8. 驗收與測試（邊界案例清單）

**對照基準**：以已知案例（天鳳牌譜 / 公開計算器）比對 `han/fu/點數/各家加減`。

必測邊界：
- 符數十位進位（例：40符、70符的進位方向）。
- 七對子固定 25 符；平和自摸 20 符；平和榮和 30 符。
- 滿貫/跳滿/倍滿/三倍滿封頂；切上滿貫開關前後差異。
- 國士無雙、九蓮、四暗刻等役滿；雙倍役滿與役滿複合（依 `yakumanStacking`）。
- 榮和補上刻子計為明刻（照片無法辨識的經典歧義——手動模式由使用者指定，測試需覆蓋）。
- 莊家自摸 vs 閒家自摸 vs 榮和三種付法。
- 本場 × 立直棒 × 連莊交互；多家榮和 `atamahane` / `all` 兩路。
- 包牌（大三元/大四喜/四槓子）自摸與榮和兩種付法。
- 食斷關閉時斷么九不成役、門清限定役（如立直、門前自摸）在有副露時消失。
- **不變量**：任一局結算後總分守恆。

---

## 9. 給 Claude Code 的協作備註

- **先釘合約**：`RuleConfig`、`HandInput`、`ScoreResult`、`TableState` 四個型別先定死並寫進 `types.ts`，其餘模組全部對著它們接。改這四個型別要視為破壞性變更。
- **結算引擎 test-first**：§5 是沒有函式庫可靠、最容易錯的一塊，先寫測試向量再寫實作，並保留「總分守恆」斷言。
- **adapter 隔離**：所有 `riichi-ts` 的呼叫只出現在 adapter 檔案裡，其餘程式碼只認 `ScoreResult`。之後換套件或補規則只動這一處。
- **視覺留白**：不要為視覺在核心留任何特例分支；它只是另一個 `HandInput` 產生器。
- **房規以資料驅動**：preset 是資料不是程式邏輯，方便日後新增地方規則。
- **術語**：UI 文案用台灣慣用的日麻術語（番/符、立直、自摸、榮和、副露、寶牌、赤寶牌、裏寶牌、本場、連莊、包牌）。

---

## 附：規格已定案（前三點已與使用者確認）

1. **MVP 不含相機**，視覺列 Phase 1（介面 `HandInput` 已預留）。
2. **三組 preset 數值已逐項查證填入 §4**（天鳳鳳南 / 雀魂段位半莊 / 連盟公式A），可直接轉成 `Record<RulePreset, RuleConfig>`。
3. **包牌榮和付法做成使用者可選**（`paoRonPayment`），預設 `split`（自摸全額 / 榮和折半）對齊三組標準。

> 若之後要新增「フリー雀荘」preset，主要差異就是 `kiriageMangan: true`、`akaCount` 可能加碼；其餘沿用 majsoul 那組即可。
