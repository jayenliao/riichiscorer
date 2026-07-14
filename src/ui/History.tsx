import { useApp } from '../store';
import { PLAYER_IDS } from '../core/types';

export function History() {
  const { history, playerNames } = useApp();

  if (history.length === 0) {
    return <div className="muted">尚無對局紀錄。</div>;
  }

  return (
    <div>
      <h2>對局紀錄</h2>
      {[...history].reverse().map((h) => (
        <div className="card" key={h.id}>
          <div className="row between">
            <strong>{h.label}</strong>
            <span className="muted small">{h.kind === 'win' ? '和了' : '流局'}</span>
          </div>
          <div className="small" style={{ margin: '4px 0 8px' }}>{h.summary}</div>
          <table className="plain">
            <tbody>
              {PLAYER_IDS.map((p) => (
                <tr key={p}>
                  <td>{playerNames[p]}</td>
                  <td className={h.deltas[p] > 0 ? 'delta-pos' : h.deltas[p] < 0 ? 'delta-neg' : ''}>
                    {h.deltas[p] > 0 ? '+' : ''}
                    {h.deltas[p]}
                  </td>
                  <td>→ {h.scoresAfter[p]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
