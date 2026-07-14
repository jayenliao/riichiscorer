import { useApp } from '../store';
import { PLAYER_IDS, dealerOf } from '../core/types';
import { finalStandings, roundLabel, seatLabel } from '../table/table';

const END_LABELS: Record<string, string> = {
  tobi: '飛び終局',
  regular: '全場終了',
  sudden_death: '延長戰達標終局',
  exhausted: '延長戰打完',
  manual: '手動結束',
};

export function ScoreBoard() {
  const { table, rules, playerNames, phase, endReason, history, endGameManually, resetToSetup, startGame } = useApp();
  const dealer = dealerOf(table);
  const last = history[history.length - 1];

  return (
    <div>
      <div className="row between" style={{ marginBottom: 8 }}>
        <h2 style={{ marginBottom: 0 }}>{phase === 'ended' ? `對局結束（${END_LABELS[endReason ?? 'manual']}）` : roundLabel(table)}</h2>
        <span className="muted small">供託 {table.riichiSticks} 支</span>
      </div>

      <div className="card">
        {PLAYER_IDS.map((p) => (
          <div className="score-row" key={p}>
            <span className="row">
              {p === dealer && phase !== 'ended' ? <span className="badge dealer">莊</span> : <span className="badge">{seatLabel(p, table)}</span>}
              {playerNames[p]}
            </span>
            <span className="row">
              {last && last.deltas[p] !== 0 && (
                <span className={`small ${last.deltas[p] > 0 ? 'delta-pos' : 'delta-neg'}`}>
                  {last.deltas[p] > 0 ? '+' : ''}
                  {last.deltas[p]}
                </span>
              )}
              <span className="pts">{table.scores[p]}</span>
            </span>
          </div>
        ))}
      </div>

      {phase === 'ended' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>順位精算（含順位點／供託歸屬）</h3>
          <table className="plain">
            <thead>
              <tr>
                <th>順位</th>
                <th>玩家</th>
                <th>素點</th>
                <th>精算</th>
              </tr>
            </thead>
            <tbody>
              {finalStandings(table, rules).map((s) => (
                <tr key={s.player}>
                  <td>{s.rank} 位</td>
                  <td>{playerNames[s.player]}</td>
                  <td>{s.rawScore}</td>
                  <td className={s.finalPoints >= 0 ? 'delta-pos' : 'delta-neg'}>
                    {s.finalPoints > 0 ? '+' : ''}
                    {s.finalPoints.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="row">
        {phase === 'playing' && (
          <button type="button" className="danger" onClick={() => confirm('確定結束對局並進行順位精算？') && endGameManually()}>
            結束對局
          </button>
        )}
        {phase === 'ended' && (
          <>
            <button type="button" className="primary" onClick={startGame}>
              同房規再來一場
            </button>
            <button type="button" onClick={resetToSetup}>
              回開局設定
            </button>
          </>
        )}
      </div>
    </div>
  );
}
