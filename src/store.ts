// 全域狀態：房規 + 桌面 + 對局紀錄，zustand persist 存 localStorage（離線可用）。
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { HandEvent, PlayerId, RuleConfig, RulePreset, TableState } from './core/types';
import { PLAYER_IDS, dealerOf, seatWindOf } from './core/types';
import { clonePreset } from './core/presets';
import { settleHand } from './settlement/engine';
import { applyAndAdvance, initialTable, roundLabel, type EndReason } from './table/table';

export interface HandRecord {
  id: string;
  label: string; // 結算前的局面，如「東1局 2本場」
  kind: 'win' | 'draw';
  summary: string;
  deltas: Record<PlayerId, number>;
  scoresAfter: Record<PlayerId, number>;
}

export type Phase = 'setup' | 'playing' | 'ended';

interface AppState {
  phase: Phase;
  preset: RulePreset;
  rules: RuleConfig;
  playerNames: string[];
  table: TableState;
  history: HandRecord[];
  endReason?: EndReason | 'manual';

  setPreset: (p: Exclude<RulePreset, 'custom'>) => void;
  setRules: (rules: RuleConfig) => void; // 手動修改 → preset 變 custom
  setPlayerName: (i: PlayerId, name: string) => void;
  startGame: () => void;
  applyEvent: (event: HandEvent, summary: string) => void;
  endGameManually: () => void;
  resetToSetup: () => void;
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      phase: 'setup',
      preset: 'tenhou',
      rules: clonePreset('tenhou'),
      playerNames: ['玩家1', '玩家2', '玩家3', '玩家4'],
      table: initialTable(clonePreset('tenhou')),
      history: [],
      endReason: undefined,

      setPreset: (p) => set({ preset: p, rules: clonePreset(p) }),
      setRules: (rules) => set({ rules, preset: 'custom' }),
      setPlayerName: (i, name) =>
        set((s) => {
          const playerNames = [...s.playerNames];
          playerNames[i] = name;
          return { playerNames };
        }),

      startGame: () =>
        set((s) => ({
          phase: 'playing',
          table: initialTable(s.rules),
          history: [],
          endReason: undefined,
        })),

      applyEvent: (event, summary) => {
        const { table, rules, history } = get();
        const dealer = dealerOf(table);
        const result = settleHand(event, table, rules.settlement);
        const outcome = applyAndAdvance(table, result, rules.match);

        const deltas = { 0: 0, 1: 0, 2: 0, 3: 0 } as Record<PlayerId, number>;
        for (const p of PLAYER_IDS) deltas[p] = result.deltas[seatWindOf(p, dealer)];

        const record: HandRecord = {
          id: `${Date.now()}-${history.length}`,
          label: roundLabel(table),
          kind: event.type,
          summary,
          deltas,
          scoresAfter: outcome.table.scores,
        };

        set({
          table: outcome.table,
          history: [...history, record],
          phase: outcome.ended ? 'ended' : 'playing',
          endReason: outcome.ended,
        });
      },

      endGameManually: () => set({ phase: 'ended', endReason: 'manual' }),
      resetToSetup: () => set({ phase: 'setup', history: [], endReason: undefined }),
    }),
    { name: 'riichiscorer' },
  ),
);
