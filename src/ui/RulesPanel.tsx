import type { RuleConfig } from '../core/types';

// 房規面板：scoring / settlement / match 三區，資料驅動編輯。
// 任何手動修改由上層把 preset 標為 custom。
export function RulesPanel(props: { rules: RuleConfig; onChange: (r: RuleConfig) => void }) {
  const { rules, onChange } = props;

  const set = (fn: (draft: RuleConfig) => void) => {
    const draft = structuredClone(rules);
    fn(draft);
    onChange(draft);
  };

  const Toggle = (p: { label: string; value: boolean; onToggle: (v: boolean) => void; note?: string }) => (
    <div className="toggle-row">
      <span>
        {p.label}
        {p.note && <div className="muted small">{p.note}</div>}
      </span>
      <button type="button" className={`chip${p.value ? ' on' : ''}`} onClick={() => p.onToggle(!p.value)}>
        {p.value ? '啟用' : '停用'}
      </button>
    </div>
  );

  return (
    <div>
      <h3>計分規則</h3>
      <div className="card">
        <Toggle label="食斷（喰い断）" value={rules.scoring.kuitan} onToggle={(v) => set((d) => (d.scoring.kuitan = v))} />
        <Toggle
          label="赤寶牌"
          note="各花色赤5 × 1"
          value={rules.scoring.akaDora}
          onToggle={(v) =>
            set((d) => {
              d.scoring.akaDora = v;
              d.scoring.akaCount = v ? { m: 1, p: 1, s: 1 } : { m: 0, p: 0, s: 0 };
            })
          }
        />
        <Toggle label="一發" value={rules.scoring.ippatsu} onToggle={(v) => set((d) => (d.scoring.ippatsu = v))} />
        <Toggle label="裏寶牌" value={rules.scoring.uraDora} onToggle={(v) => set((d) => (d.scoring.uraDora = v))} />
        <Toggle label="槓寶牌（含槓裏）" value={rules.scoring.kanDora} onToggle={(v) => set((d) => (d.scoring.kanDora = v))} />
        <Toggle
          label="切上滿貫"
          note="30符4番 / 60符3番 進位滿貫"
          value={rules.scoring.kiriageMangan}
          onToggle={(v) => set((d) => (d.scoring.kiriageMangan = v))}
        />
        <Toggle
          label="累計役滿"
          note="停用 = 13番以上封頂三倍滿"
          value={rules.scoring.kazoeYakuman}
          onToggle={(v) => set((d) => (d.scoring.kazoeYakuman = v))}
        />
        <Toggle
          label="雙倍役滿"
          note="四暗刻單騎、國士十三面、純正九蓮、大四喜"
          value={rules.scoring.doubleYakuman}
          onToggle={(v) => set((d) => (d.scoring.doubleYakuman = v))}
        />
        <Toggle
          label="役滿複合累加"
          note="停用 = 複合役滿上限單倍"
          value={rules.scoring.yakumanStacking}
          onToggle={(v) => set((d) => (d.scoring.yakumanStacking = v))}
        />
      </div>

      <h3>結算規則</h3>
      <div className="card">
        <div className="toggle-row">
          <span>起始點</span>
          <input
            type="number"
            step={1000}
            style={{ width: 96 }}
            value={rules.settlement.startingPoints}
            onChange={(e) => set((d) => (d.settlement.startingPoints = Number(e.target.value)))}
          />
        </div>
        <div className="toggle-row">
          <span>多家榮和</span>
          <select
            value={rules.settlement.multiRon}
            onChange={(e) => set((d) => (d.settlement.multiRon = e.target.value as 'atamahane' | 'all'))}
          >
            <option value="all">皆胡</option>
            <option value="atamahane">頭跳</option>
          </select>
        </div>
        {rules.settlement.multiRon === 'all' && (
          <div className="toggle-row">
            <span>皆胡時本場／立直棒歸屬</span>
            <select
              value={rules.settlement.multiRonPot}
              onChange={(e) => set((d) => (d.settlement.multiRonPot = e.target.value as 'closest' | 'split'))}
            >
              <option value="closest">最近下家取</option>
              <option value="split">均分</option>
            </select>
          </div>
        )}
        <Toggle label="包牌（責任支付）" value={rules.settlement.pao} onToggle={(v) => set((d) => (d.settlement.pao = v))} />
        {rules.settlement.pao && (
          <>
            <div className="toggle-row">
              <span>包牌適用四槓子</span>
              <button
                type="button"
                className={`chip${rules.settlement.paoTargets.includes('suukantsu') ? ' on' : ''}`}
                onClick={() =>
                  set((d) => {
                    const has = d.settlement.paoTargets.includes('suukantsu');
                    d.settlement.paoTargets = has
                      ? d.settlement.paoTargets.filter((t) => t !== 'suukantsu')
                      : [...d.settlement.paoTargets, 'suukantsu'];
                  })
                }
              >
                {rules.settlement.paoTargets.includes('suukantsu') ? '適用' : '不適用'}
              </button>
            </div>
            <div className="toggle-row">
              <span>包牌榮和付法</span>
              <select
                value={rules.settlement.paoRonPayment}
                onChange={(e) =>
                  set((d) => (d.settlement.paoRonPayment = e.target.value as 'split' | 'discarder_full' | 'pao_full'))
                }
              >
                <option value="split">折半（標準）</option>
                <option value="discarder_full">放槍者全付</option>
                <option value="pao_full">包牌者全付</option>
              </select>
            </div>
          </>
        )}
        <Toggle
          label="流局滿貫"
          value={rules.settlement.nagashiMangan}
          onToggle={(v) => set((d) => (d.settlement.nagashiMangan = v))}
        />
        <Toggle
          label="流局聽牌罰符（場3000）"
          value={rules.settlement.tenpaiPayment}
          onToggle={(v) => set((d) => (d.settlement.tenpaiPayment = v))}
        />
      </div>

      <h3>對局規則</h3>
      <div className="card">
        <div className="toggle-row">
          <span>局數</span>
          <select
            value={rules.match.gameLength}
            onChange={(e) => set((d) => (d.match.gameLength = e.target.value as 'tonpuu' | 'hanchan'))}
          >
            <option value="hanchan">半莊（東南）</option>
            <option value="tonpuu">東風</option>
          </select>
        </div>
        <div className="toggle-row">
          <span>返し（順位精算基準）</span>
          <input
            type="number"
            step={1000}
            style={{ width: 96 }}
            value={rules.match.returnPoints}
            onChange={(e) => set((d) => (d.match.returnPoints = Number(e.target.value)))}
          />
        </div>
        <div className="toggle-row">
          <span>順位點（1→4位，千點）</span>
          <span className="row" style={{ gap: 4 }}>
            {rules.match.uma.map((u, i) => (
              <input
                key={i}
                type="number"
                style={{ width: 52 }}
                value={u}
                onChange={(e) =>
                  set((d) => {
                    d.match.uma[i] = Number(e.target.value);
                  })
                }
              />
            ))}
          </span>
        </div>
        <Toggle label="飛び（負分終局）" value={rules.match.tobi} onToggle={(v) => set((d) => (d.match.tobi = v))} />
        <Toggle
          label="延長戰（南入／西入）"
          note={`全員未達 ${rules.match.suddenDeathPoints} 時延長，突然死亡制`}
          value={rules.match.suddenDeath}
          onToggle={(v) => set((d) => (d.match.suddenDeath = v))}
        />
      </div>
    </div>
  );
}
