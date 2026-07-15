import { useState } from 'react';
import { useApp } from '../store';
import { SetupScreen } from './SetupScreen';
import { InputScreen } from './InputScreen';
import { ScoreBoard } from './ScoreBoard';
import { History } from './History';

type Tab = 'input' | 'board' | 'history';

export function App() {
  const phase = useApp((s) => s.phase);
  const [tab, setTab] = useState<Tab>('input');

  if (phase === 'setup') {
    return (
      <main className="app-main">
        <SetupScreen />
      </main>
    );
  }

  const activeTab: Tab = phase === 'ended' ? (tab === 'input' ? 'board' : tab) : tab;

  return (
    <>
      <main className="app-main">
        {activeTab === 'input' && <InputScreen onCommitted={() => setTab('board')} />}
        {activeTab === 'board' && <ScoreBoard onNextHand={() => setTab('input')} />}
        {activeTab === 'history' && <History />}
      </main>
      <nav className="tabbar">
        <div className="tabbar-inner">
          <button type="button" className={activeTab === 'input' ? 'on' : ''} disabled={phase === 'ended'} onClick={() => setTab('input')}>
            輸入一手
          </button>
          <button type="button" className={activeTab === 'board' ? 'on' : ''} onClick={() => setTab('board')}>
            分數板
          </button>
          <button type="button" className={activeTab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>
            紀錄
          </button>
        </div>
      </nav>
    </>
  );
}
