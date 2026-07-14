# RiichiScorer 日麻計分工具

可設定房規的日本立直麻將「番符 → 點數 → 誰付給誰」計算工具（Web-first PWA）。
規格見 `RiichiScorer_MVP_spec.md`；本 README 記錄實作層決策與規格的差異。

## 指令

```bash
npm run dev      # 開發伺服器
npm test         # vitest（72 測試：adapter / 結算引擎 / 桌面迴圈 / 整合）
npm run build    # tsc + vite build（含 PWA service worker）
```

## 架構

```
src/core/       types.ts（合約型別，改動=破壞性變更）、tiles.ts、points.ts、presets.ts、yakuNames.ts
src/scoring/    adapter.ts —— 全專案唯一 import 'riichi-rs-bundlers' 之處
src/settlement/ engine.ts —— 自寫結算引擎（誰付誰、本場、立直棒、包牌、多家榮和、流局）
src/table/      table.ts  —— 桌面迴圈（連莊、局數推進、終局判定、uma/oka 精算）
src/ui/         畫面（開局設定、輸入一手、分數板、紀錄）
src/store.ts    zustand + persist（localStorage 對局紀錄）
```

## 與 spec 的已拍板差異（2026-07-14 與 Jay 確認）

- **A. 計分函式庫**：spec 的 `riichi-ts` 已被作者棄用且含未修復錯誤，改用同作者的
  `riichi-rs-bundlers`（Rust→WASM）。點數一律由 `core/points.ts` 重算（kazoe 封頂三倍滿、
  役滿倍數裁剪等房規在番符定案後套用），函式庫只做成和判定與役種/番/符偵測。
  注意：無役時 `calc()` 會 throw `'no yaku'`，adapter 已 catch。授權：上游為 GPL 系，
  Phase 2 上架前需重新確認。
- **B1**：`TableState` 以固定 `PlayerId`（0=起家）為 key，風位由局數推導（`seatWindOf`），
  避免連莊/過莊時搬分數。
- **B2**：`GameContext.paoTarget` —— 包牌責任者由使用者指定（無法從手牌推導）。
- **B3**：結算輸入為 `WinEvent { wins[], riichiDeclaredBy[] }`，支援多家榮和與
  「未胡者的立直棒」。
- **B4**：`DrawEvent { tenpaiSeats, nagashiSeats, riichiDeclaredBy }`；流局滿貫比照滿貫
  自摸付點、不加本場棒、親流れ仍看莊家聽牌（天鳳/雀魂標準）。
- **C5**：終局規則入 `MatchRules`（局數、返し、uma、飛び、延長戰突然死亡門檻）。
  已查證：天鳳 25000持ち30000返し・ウマ10-30・西入30000；雀魂 25000返し（無oka）・
  ウマ15/5/-5/-15・西入30000；連盟A 30000持ち・順位點12/4/-4/-12・無飛び無延長。
  オーラス和了止め不自動判定（UI 提供手動結束）。

## 待辦 / 已知限制

- PWA 圖示為程式產生的占位圖，待換設計稿。
- 複合役滿同時含多個包牌役（例：大四喜＋四槓子）時僅取一個包牌役（極罕見）。
- 連盟A 人和=滿貫特例、2023 流局細則未實作（spec 註記 M4 後對齊）。
- Phase 1（拍照辨識預填 `HandInput.closedTiles`）介面已預留，核心無視覺特例分支。
