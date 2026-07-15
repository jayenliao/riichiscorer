import { useState } from 'react';
import { useApp } from '../store';
import type {
  GameContext,
  HandEvent,
  PlayerId,
  ScoreResult,
  Seat,
  Tile,
  WinDeclaration,
} from '../core/types';
import { PLAYER_IDS, dealerOf, seatWindOf } from '../core/types';
import { scoreHand } from '../scoring/adapter';
import { settleHand } from '../settlement/engine';
import { roundLabel, seatLabel } from '../table/table';
import { HandForm } from './HandForm';
import { emptyWinForm, formMissing, normalizeWinForm, type WinForm } from './winForm';
import { TileChip, TilePicker } from './TilePicker';
import { renderResultImage, shareCanvas, type ImageLine } from './resultImage';

interface Preview {
  event: HandEvent;
  results: { form: WinForm; score: ScoreResult }[];
  deltas: Record<PlayerId, number>;
  summary: string;
}

export function InputScreen(props: { onCommitted: () => void }) {
  const { table, rules, playerNames, applyEvent } = useApp();
  const dealer = dealerOf(table);

  const [mode, setMode] = useState<'win' | 'draw'>('win');
  const [isTsumo, setIsTsumo] = useState(true);
  const [ronFrom, setRonFrom] = useState<PlayerId | null>(null);
  const [winForms, setWinForms] = useState<WinForm[]>([emptyWinForm(dealer)]);
  const [doraInd, setDoraInd] = useState<Tile[]>([]);
  const [uraInd, setUraInd] = useState<Tile[]>([]);
  const [riichiPlayers, setRiichiPlayers] = useState<PlayerId[]>([]);
  const [tenpai, setTenpai] = useState<PlayerId[]>([]);
  const [nagashi, setNagashi] = useState<PlayerId[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const seatOf = (p: PlayerId): Seat => seatWindOf(p, dealer);

  const resetAll = () => {
    setWinForms([emptyWinForm(dealer)]);
    setDoraInd([]);
    setUraInd([]);
    setRiichiPlayers([]);
    setTenpai([]);
    setNagashi([]);
    setPreview(null);
    setError(null);
  };

  const togglePlayerIn = (list: PlayerId[], setList: (v: PlayerId[]) => void, p: PlayerId) => {
    setList(list.includes(p) ? list.filter((x) => x !== p) : [...list, p]);
    setPreview(null);
  };

  // ---- 組事件 + 試算 ----
  const buildPreview = () => {
    setError(null);
    try {
      let event: HandEvent;
      let results: Preview['results'] = [];
      let summary: string;

      if (mode === 'win') {
        if (!isTsumo && ronFrom === null) throw new Error('請選擇放槍者');
        const wins: WinDeclaration[] = [];
        for (const form of winForms) {
          if (!form.winningTile) throw new Error(`${playerNames[form.player]}：請指定和了牌`);
          const ctx: GameContext = {
            roundWind: table.round.wind,
            seatWind: seatOf(form.player),
            isTsumo,
            ronTarget: isTsumo ? undefined : seatOf(ronFrom!),
            riichi: form.riichi,
            doubleRiichi: form.doubleRiichi,
            ippatsu: form.ippatsu,
            isHaitei: form.isHaitei,
            isRinshan: form.isRinshan,
            isChankan: form.isChankan,
            isFirstTurn: form.isFirstTurn,
            paoTarget: form.paoTarget === null ? undefined : seatOf(form.paoTarget),
            doraIndicators: doraInd,
            uraDoraIndicators: uraInd,
          };
          const hand = { closedTiles: form.closedTiles, melds: form.melds, winningTile: form.winningTile };
          const score = scoreHand(hand, ctx, rules.scoring);
          if (!score.isValid) throw new Error(`${playerNames[form.player]}：${score.error}`);
          wins.push({ hand, score, context: ctx });
          results.push({ form, score });
        }
        // 立直宣告者 = 勾選者 ∪ 立直的胡牌者
        const declared = new Set<Seat>(riichiPlayers.map(seatOf));
        for (const form of winForms) if (form.riichi) declared.add(seatOf(form.player));
        event = { type: 'win', wins, riichiDeclaredBy: [...declared] };
        summary = results
          .map(({ form, score }) => {
            const pts = score.base.ronTotal ?? (score.base.dealerTsumoEach ? score.base.dealerTsumoEach * 3 : (score.base.tsumoOya ?? 0) + (score.base.tsumoKo ?? 0) * 2);
            const grade = score.limitName ?? `${score.han}番${score.fu}符`;
            return `${playerNames[form.player]} ${isTsumo ? '自摸' : '榮和'} ${pts}（${grade}）`;
          })
          .join('、');
      } else {
        event = {
          type: 'draw',
          tenpaiSeats: effectiveTenpai.map(seatOf),
          nagashiSeats: nagashi.map(seatOf),
          riichiDeclaredBy: riichiPlayers.map(seatOf),
        };
        summary = nagashi.length > 0 ? `流局（流局滿貫：${nagashi.map((p) => playerNames[p]).join('、')}）` : '流局';
      }

      const result = settleHand(event, table, rules.settlement);
      const deltas = { 0: 0, 1: 0, 2: 0, 3: 0 } as Record<PlayerId, number>;
      for (const p of PLAYER_IDS) deltas[p] = result.deltas[seatWindOf(p, dealer)];
      setPreview({ event, results, deltas, summary });
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const commit = () => {
    if (!preview) return;
    applyEvent(preview.event, preview.summary);
    resetAll();
    props.onCommitted();
  };

  const anyRiichiWinner = winForms.some((f) => f.riichi);
  const showUra = rules.scoring.uraDora && anyRiichiWinner;

  // 試算前的必填缺漏（缺件時禁用試算鈕並提示，取代事後 throw）
  const missing: string[] =
    mode === 'win'
      ? [
          ...(!isTsumo && ronFrom === null ? ['請選擇放槍者'] : []),
          ...winForms.flatMap((f) => formMissing(f, playerNames[f.player])),
        ]
      : [];

  // 立直宣告者必為聽牌：流局時聽牌勾選與立直連動
  const effectiveTenpai = [...new Set([...tenpai, ...riichiPlayers])];

  const shareResult = () => {
    if (!preview) return;
    const lines: ImageLine[] = [
      { left: 'RiichiScorer', right: roundLabel(table), kind: 'title' },
      ...preview.results.flatMap(({ form, score }): ImageLine[] => [
        {
          left: `${playerNames[form.player]}（${seatLabel(form.player, table)}家）${isTsumo ? '自摸' : '榮和'}`,
          right: score.isYakuman ? score.limitName : `${score.han} 番 ${score.fu} 符${score.limitName ? `・${score.limitName}` : ''}`,
          kind: 'section',
        },
        ...score.yaku.map((y): ImageLine => ({ left: y.name, right: score.isYakuman ? '役滿' : `${y.han} 番` })),
      ]),
      { left: '各家加減', kind: 'section' },
      ...PLAYER_IDS.map((p): ImageLine => ({
        left: `${playerNames[p]}（${seatLabel(p, table)}家）`,
        right: `${preview.deltas[p] > 0 ? '+' : ''}${preview.deltas[p]}　→ ${table.scores[p] + preview.deltas[p]}`,
        kind: preview.deltas[p] > 0 ? 'pos' : preview.deltas[p] < 0 ? 'neg' : 'normal',
      })),
      { left: preview.summary, kind: 'total' },
    ];
    void shareCanvas(renderResultImage(lines), `riichiscorer-${Date.now()}.png`);
  };

  const PlayerChecks = (p: {
    label: string;
    list: PlayerId[];
    setList: (v: PlayerId[]) => void;
    exclude?: PlayerId[];
    forced?: PlayerId[]; // 恆為勾選且不可取消（例如立直者必聽牌）
  }) => (
    <div className="row" style={{ marginBottom: 4 }}>
      <span className="muted small" style={{ minWidth: 110 }}>{p.label}</span>
      {PLAYER_IDS.filter((x) => !(p.exclude ?? []).includes(x)).map((x) => {
        const forced = (p.forced ?? []).includes(x);
        return (
          <button
            key={x}
            type="button"
            className={`chip${forced || p.list.includes(x) ? ' on' : ''}`}
            disabled={forced}
            onClick={() => togglePlayerIn(p.list, p.setList, x)}
          >
            {playerNames[x]}
          </button>
        );
      })}
    </div>
  );

  return (
    <div>
      <div className="row between" style={{ marginBottom: 8 }}>
        <h2 style={{ marginBottom: 0 }}>{roundLabel(table)}</h2>
        <span className="muted small">供託 {table.riichiSticks} 支</span>
      </div>

      <div className="seg" style={{ marginBottom: 10 }}>
        <button type="button" className={mode === 'win' ? 'on' : ''} onClick={() => { setMode('win'); setPreview(null); }}>
          和了
        </button>
        <button type="button" className={mode === 'draw' ? 'on' : ''} onClick={() => { setMode('draw'); setPreview(null); }}>
          流局
        </button>
      </div>

      {mode === 'win' && (
        <>
          <div className="seg" style={{ marginBottom: 10 }}>
            <button
              type="button"
              className={isTsumo ? 'on' : ''}
              onClick={() => {
                setIsTsumo(true);
                // 切換後重新正規化（清除搶槓等榮和限定旗標）
                setWinForms(
                  winForms.slice(0, 1).map((f) => normalizeWinForm(f, { isTsumo: true, ippatsuAllowed: rules.scoring.ippatsu })),
                );
                setPreview(null);
              }}
            >
              自摸
            </button>
            <button
              type="button"
              className={!isTsumo ? 'on' : ''}
              onClick={() => {
                setIsTsumo(false);
                setWinForms(winForms.map((f) => normalizeWinForm(f, { isTsumo: false, ippatsuAllowed: rules.scoring.ippatsu })));
                setPreview(null);
              }}
            >
              榮和
            </button>
          </div>

          {!isTsumo && (
            <div className="card">
              <div className="row">
                <span className="muted small">放槍者：</span>
                {PLAYER_IDS.filter((p) => !winForms.some((f) => f.player === p)).map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`chip${ronFrom === p ? ' on' : ''}`}
                    onClick={() => { setRonFrom(p); setPreview(null); }}
                  >
                    {playerNames[p]}（{seatLabel(p, table)}家）
                  </button>
                ))}
              </div>
            </div>
          )}

          {winForms.map((form, i) => (
            <HandForm
              key={i}
              form={form}
              onChange={(f) => {
                const next = [...winForms];
                next[i] = f;
                setWinForms(next);
                setPreview(null);
              }}
              rules={rules}
              table={table}
              playerNames={playerNames}
              isTsumo={isTsumo}
              ronFrom={ronFrom}
              usedPlayers={winForms.filter((_, j) => j !== i).map((f) => f.player)}
            />
          ))}

          {!isTsumo && winForms.length < 3 && (
            <div className="row" style={{ marginBottom: 10 }}>
              <button
                type="button"
                onClick={() => {
                  const used = new Set([...winForms.map((f) => f.player), ...(ronFrom !== null ? [ronFrom] : [])]);
                  const free = PLAYER_IDS.find((p) => !used.has(p));
                  if (free !== undefined) setWinForms([...winForms, emptyWinForm(free)]);
                }}
              >
                ＋ 多家榮和：新增另一家
              </button>
              {winForms.length > 1 && (
                <button type="button" onClick={() => setWinForms(winForms.slice(0, -1))}>
                  移除最後一家
                </button>
              )}
            </div>
          )}

          <div className="card">
            <h3 style={{ marginTop: 0 }}>寶牌指示牌（表）</h3>
            <div className="hand-tiles">
              {doraInd.map((t, i) => (
                <TileChip key={i} tile={t} onRemove={() => { setDoraInd(doraInd.filter((_, j) => j !== i)); setPreview(null); }} />
              ))}
              {doraInd.length === 0 && <span className="muted small">未指定（可留空）</span>}
            </div>
            <TilePicker withAka={false} onPick={(t) => { setDoraInd([...doraInd, t]); setPreview(null); }} disabled={() => doraInd.length >= 5} />
            {showUra && (
              <>
                <h3>裏寶牌指示牌</h3>
                <div className="hand-tiles">
                  {uraInd.map((t, i) => (
                    <TileChip key={i} tile={t} onRemove={() => { setUraInd(uraInd.filter((_, j) => j !== i)); setPreview(null); }} />
                  ))}
                  {uraInd.length === 0 && <span className="muted small">未指定（可留空）</span>}
                </div>
                <TilePicker withAka={false} onPick={(t) => { setUraInd([...uraInd, t]); setPreview(null); }} disabled={() => uraInd.length >= 5} />
              </>
            )}
          </div>

          <div className="card">
            <PlayerChecks
              label="本局立直宣告"
              list={riichiPlayers}
              setList={setRiichiPlayers}
              exclude={winForms.map((f) => f.player)}
            />
            <div className="muted small">胡牌者本人的立直已由上方表單帶入，這裡勾其他有立直的家即可。</div>
          </div>
        </>
      )}

      {mode === 'draw' && (
        <div className="card">
          <PlayerChecks label="聽牌" list={tenpai} setList={setTenpai} forced={riichiPlayers} />
          {rules.settlement.nagashiMangan && (
            <PlayerChecks label="流局滿貫" list={nagashi} setList={setNagashi} />
          )}
          <PlayerChecks label="本局立直宣告" list={riichiPlayers} setList={setRiichiPlayers} />
          {riichiPlayers.length > 0 && <div className="muted small">立直者必為聽牌，已自動計入。</div>}
        </div>
      )}

      <button
        type="button"
        className="primary"
        style={{ width: '100%', padding: 13 }}
        disabled={missing.length > 0}
        onClick={buildPreview}
      >
        試算
      </button>
      {missing.length > 0 && (
        <div className="muted small" style={{ marginTop: 6 }}>
          {missing.map((m, i) => (
            <div key={i}>・{m}</div>
          ))}
        </div>
      )}
      {error && <div className="error-box">{error}</div>}

      {preview && (
        <div className="result-box">
          {preview.results.map(({ form, score }, i) => (
            <div key={i} style={{ marginBottom: 8 }}>
              <div className="row between">
                <strong>{playerNames[form.player]}</strong>
                <span>
                  {score.isYakuman ? score.limitName : `${score.han} 番 ${score.fu} 符${score.limitName ? `・${score.limitName}` : ''}`}
                </span>
              </div>
              {score.yaku.map((y, j) => (
                <div className="yaku-row" key={j}>
                  <span>{y.name}</span>
                  <span>{score.isYakuman ? '役滿' : `${y.han} 番`}</span>
                </div>
              ))}
            </div>
          ))}
          <table className="plain">
            <tbody>
              {PLAYER_IDS.map((p) => (
                <tr key={p}>
                  <td>{playerNames[p]}（{seatLabel(p, table)}家）</td>
                  <td className={preview.deltas[p] > 0 ? 'delta-pos' : preview.deltas[p] < 0 ? 'delta-neg' : ''}>
                    {preview.deltas[p] > 0 ? '+' : ''}
                    {preview.deltas[p]}
                  </td>
                  <td>→ {table.scores[p] + preview.deltas[p]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="total-line">{preview.summary}</div>
          <div className="row" style={{ marginTop: 10 }}>
            <button type="button" className="primary" style={{ flex: 1 }} onClick={commit}>
              確認記分
            </button>
            <button type="button" onClick={shareResult}>
              分享結算圖
            </button>
            <button type="button" onClick={() => setPreview(null)}>
              取消
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
