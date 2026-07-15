# TODO

## Fix

（空）

## New features

（空）

## Done

1. ~~互斥選項應該在 UI 上禁用（或至少提示）而非僅在結算時 throw。~~
   → `src/ui/winForm.ts`：`normalizeWinForm`（變更後自動清除失效旗標）＋ `flagDisabled`（不可能組合直接禁用）＋ `formMissing`（試算鈕缺件禁用與提示）；流局時立直者自動計入聽牌；立直宣告清單排除胡牌者。附 11 個測試。
2. ~~新增完一手時顯示「輸入下一手」按鈕。~~
   → 記分後跳轉的分數板頂部顯示主要按鈕「輸入下一手」，一鍵回輸入頁。
3. ~~結算時提供截圖。~~
   → `src/ui/resultImage.ts`：Canvas 繪製結算卡（無外部相依、離線可用），行動端 Web Share、桌面下載 PNG。按鈕位於試算結果框（分享結算圖）與終局畫面（分享順位精算圖）。
