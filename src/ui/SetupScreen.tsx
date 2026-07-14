import { useApp } from '../store';
import { PRESET_LABELS } from '../core/presets';
import type { PlayerId, RulePreset } from '../core/types';
import { RulesPanel } from './RulesPanel';

const PRESET_KEYS: Exclude<RulePreset, 'custom'>[] = ['tenhou', 'majsoul', 'jpml_a'];

export function SetupScreen() {
  const { preset, rules, playerNames, setPreset, setRules, setPlayerName, startGame } = useApp();

  return (
    <div>
      <h2>開局設定</h2>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>房規 preset</h3>
        <div className="row">
          {PRESET_KEYS.map((k) => (
            <button key={k} type="button" className={`chip${preset === k ? ' on' : ''}`} onClick={() => setPreset(k)}>
              {PRESET_LABELS[k]}
            </button>
          ))}
          {preset === 'custom' && <span className="badge">自訂（已修改）</span>}
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>玩家（依起家順序，玩家1為東起）</h3>
        {([0, 1, 2, 3] as PlayerId[]).map((i) => (
          <div className="toggle-row" key={i}>
            <span className="muted">玩家 {i + 1}</span>
            <input type="text" value={playerNames[i]} onChange={(e) => setPlayerName(i, e.target.value)} />
          </div>
        ))}
      </div>

      <RulesPanel rules={rules} onChange={setRules} />

      <button type="button" className="primary" style={{ width: '100%', padding: 14 }} onClick={startGame}>
        開始對局
      </button>
    </div>
  );
}
