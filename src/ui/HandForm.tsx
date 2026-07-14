import { useState } from 'react';
import type { Meld, MeldType, PlayerId, RuleConfig, TableState, Tile } from '../core/types';
import { PLAYER_IDS, dealerOf, seatWindOf } from '../core/types';
import { isAka, rankOf, sortTiles, suitOf } from '../core/tiles';
import { TileChip, TilePicker } from './TilePicker';
import { seatLabel } from '../table/table';

export interface WinForm {
  player: PlayerId;
  closedTiles: Tile[];
  melds: Meld[];
  winningTile: Tile | null;
  riichi: boolean;
  doubleRiichi: boolean;
  ippatsu: boolean;
  isHaitei: boolean;
  isRinshan: boolean;
  isChankan: boolean;
  isFirstTurn: boolean;
  paoTarget: PlayerId | null;
}

export function emptyWinForm(player: PlayerId): WinForm {
  return {
    player,
    closedTiles: [],
    melds: [],
    winningTile: null,
    riichi: false,
    doubleRiichi: false,
    ippatsu: false,
    isHaitei: false,
    isRinshan: false,
    isChankan: false,
    isFirstTurn: false,
    paoTarget: null,
  };
}

const MELD_LABELS: Record<MeldType, string> = {
  chi: '吃',
  pon: '碰',
  kan_open: '明槓',
  kan_closed: '暗槓',
  kan_added: '加槓',
};

// 全手牌中某張牌（含赤/非赤合計面值）已用張數
function usedCount(form: WinForm, tile: Tile): number {
  const all = [...form.closedTiles, ...form.melds.flatMap((m) => m.tiles)];
  if (isAka(tile)) return all.filter((t) => t === tile).length; // 赤牌每花色僅 1 張
  return all.filter((t) => suitOf(t) === suitOf(tile) && rankOf(t) === rankOf(tile)).length;
}

function isMenzen(form: WinForm): boolean {
  return form.melds.every((m) => m.type === 'kan_closed');
}

export function HandForm(props: {
  form: WinForm;
  onChange: (f: WinForm) => void;
  rules: RuleConfig;
  table: TableState;
  playerNames: string[];
  isTsumo: boolean;
  ronFrom: PlayerId | null;
  usedPlayers: PlayerId[]; // 其他胡牌者（不可重複選）
}) {
  const { form, onChange, rules, table } = props;
  const [meldType, setMeldType] = useState<MeldType | null>(null);
  const [chiBuffer, setChiBuffer] = useState<Tile[]>([]);

  const dealer = dealerOf(table);
  const closedCapacity = 14 - form.melds.length * 3;
  const handFull = form.closedTiles.length >= closedCapacity;
  const withAka = rules.scoring.akaDora;

  const set = (patch: Partial<WinForm>) => onChange({ ...form, ...patch });

  // ---- picker 點牌 ----
  const pickTile = (t: Tile) => {
    if (meldType === null) {
      if (handFull) return;
      const tiles = sortTiles([...form.closedTiles, t]);
      set({ closedTiles: tiles, winningTile: form.winningTile ?? t });
      return;
    }
    // 副露組裝
    if (meldType === 'chi') {
      const buf = [...chiBuffer, t];
      if (buf.length < 3) {
        setChiBuffer(buf);
        return;
      }
      const sorted = sortTiles(buf);
      const suits = new Set(sorted.map(suitOf));
      const ranks = sorted.map(rankOf);
      const consecutive = suits.size === 1 && !suits.has('z') && ranks[1] === ranks[0] + 1 && ranks[2] === ranks[1] + 1;
      if (consecutive) {
        set({ melds: [...form.melds, { type: 'chi', tiles: sorted }] });
        setMeldType(null);
      }
      setChiBuffer([]); // 不成順則整組重來
      return;
    }
    // 碰 / 槓：點一張自動補齊
    const face: Tile = isAka(t) ? `5${suitOf(t)}` : t;
    const n = meldType === 'pon' ? 3 : 4;
    let tiles: Tile[];
    if (rankOf(t) === 5 && suitOf(t) !== 'z' && withAka && (isAka(t) || n === 4)) {
      // 槓5必含赤；碰5點赤才含赤
      tiles = [`0${suitOf(t)}`, ...Array<Tile>(n - 1).fill(face)];
    } else {
      tiles = Array<Tile>(n).fill(face);
    }
    set({ melds: [...form.melds, { type: meldType, tiles }] });
    setMeldType(null);
  };

  const pickerDisabled = (t: Tile): boolean => {
    if (isAka(t) && usedCount(form, t) >= 1) return true;
    if (usedCount(form, isAka(t) ? `5${suitOf(t)}` : t) >= 4) return true;
    if (meldType === null) return handFull;
    if (meldType === 'chi') return suitOf(t) === 'z';
    return false;
  };

  const removeClosedAt = (i: number) => {
    const tiles = [...form.closedTiles];
    const removed = tiles.splice(i, 1)[0];
    set({
      closedTiles: tiles,
      winningTile: form.winningTile === removed && !tiles.includes(removed) ? null : form.winningTile,
    });
  };

  const menzen = isMenzen(form);
  const winIdx = form.winningTile ? form.closedTiles.indexOf(form.winningTile) : -1;

  const Flag = (p: { label: string; k: keyof WinForm; disabled?: boolean }) => (
    <button
      type="button"
      className={`chip${form[p.k] ? ' on' : ''}`}
      disabled={p.disabled}
      onClick={() => set({ [p.k]: !form[p.k] } as Partial<WinForm>)}
    >
      {p.label}
    </button>
  );

  return (
    <div className="card">
      <div className="row between">
        <h2 style={{ marginBottom: 0 }}>
          胡牌者
          <select
            style={{ marginLeft: 8 }}
            value={form.player}
            onChange={(e) => set({ player: Number(e.target.value) as PlayerId })}
          >
            {PLAYER_IDS.filter(
              (p) => p === form.player || (!props.usedPlayers.includes(p) && (props.isTsumo || p !== props.ronFrom)),
            ).map((p) => (
              <option key={p} value={p}>
                {props.playerNames[p]}（{seatLabel(p, table)}家）
              </option>
            ))}
          </select>
        </h2>
        <span className="muted small">
          門前 {form.closedTiles.length}/{closedCapacity} 張
        </span>
      </div>

      <h3>門前牌（含和了牌；點牌面設為和了牌，點 ✕ 移除）</h3>
      <div className="hand-tiles">
        {form.closedTiles.map((t, i) => (
          <TileChip
            key={`${t}-${i}`}
            tile={t}
            isWinning={i === winIdx}
            onTap={() => set({ winningTile: t })}
            onRemove={() => removeClosedAt(i)}
          />
        ))}
        {form.closedTiles.length === 0 && <span className="muted small">尚未選牌</span>}
      </div>

      {form.melds.length > 0 && (
        <div className="row" style={{ marginBottom: 6 }}>
          {form.melds.map((m, i) => (
            <span key={i} className="meld-box">
              <span className="muted small">{MELD_LABELS[m.type]}</span>
              {m.tiles.map((t, j) => (
                <TileChip key={j} tile={t} />
              ))}
              <span
                className="muted"
                style={{ cursor: 'pointer', padding: '0 4px' }}
                onClick={() => set({ melds: form.melds.filter((_, k) => k !== i) })}
              >
                ✕
              </span>
            </span>
          ))}
        </div>
      )}

      <div className="row" style={{ marginBottom: 6 }}>
        <span className="muted small">副露：</span>
        {(Object.keys(MELD_LABELS) as MeldType[]).map((mt) => (
          <button
            key={mt}
            type="button"
            className={`chip${meldType === mt ? ' on' : ''}`}
            onClick={() => {
              setMeldType(meldType === mt ? null : mt);
              setChiBuffer([]);
            }}
          >
            {MELD_LABELS[mt]}
          </button>
        ))}
        {meldType === 'chi' && (
          <span className="muted small">已選 {chiBuffer.length}/3（需同色連續）</span>
        )}
        {meldType && meldType !== 'chi' && <span className="muted small">點一張牌自動補齊</span>}
      </div>

      <TilePicker withAka={withAka} onPick={pickTile} disabled={pickerDisabled} />

      <h3>情境</h3>
      <div className="row">
        <Flag label="立直" k="riichi" disabled={!menzen} />
        <Flag label="雙立直" k="doubleRiichi" disabled={!menzen || !form.riichi} />
        <Flag label="一發" k="ippatsu" disabled={!form.riichi || !rules.scoring.ippatsu} />
        <Flag label={props.isTsumo ? '海底' : '河底'} k="isHaitei" />
        <Flag label="嶺上開花" k="isRinshan" disabled={!props.isTsumo} />
        <Flag label="搶槓" k="isChankan" disabled={props.isTsumo} />
        <Flag label="第一巡（天和/地和）" k="isFirstTurn" />
      </div>

      <div className="row" style={{ marginTop: 8 }}>
        <label className="field">
          包牌責任者（大三元／大四喜／四槓子成立時）
          <select
            value={form.paoTarget ?? ''}
            onChange={(e) => set({ paoTarget: e.target.value === '' ? null : (Number(e.target.value) as PlayerId) })}
          >
            <option value="">無</option>
            {PLAYER_IDS.filter((p) => p !== form.player).map((p) => (
              <option key={p} value={p}>
                {props.playerNames[p]}（{seatLabel(p, table)}家）
              </option>
            ))}
          </select>
        </label>
      </div>
      {!menzen && form.riichi && (
        <div className="error-box">有副露（暗槓除外）不能立直</div>
      )}
      <span className="muted small">自風：{seatWindOf(form.player, dealer) === 'E' ? '東（莊家）' : seatLabel(form.player, table)}</span>
    </div>
  );
}
