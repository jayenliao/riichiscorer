import { describe, expect, it } from 'vitest';
import { emptyWinForm, flagDisabled, formMissing, normalizeWinForm, type WinForm } from './winForm';

const env = (over: Partial<{ isTsumo: boolean; ippatsuAllowed: boolean }> = {}) => ({
  isTsumo: false,
  ippatsuAllowed: true,
  ...over,
});

const form = (over: Partial<WinForm> = {}): WinForm => ({ ...emptyWinForm(0), ...over });

describe('normalizeWinForm 互斥規則', () => {
  it('副露（非暗槓）清除立直與其附屬旗標', () => {
    const f = normalizeWinForm(
      form({ riichi: true, doubleRiichi: true, ippatsu: true, melds: [{ type: 'pon', tiles: ['5p', '5p', '5p'] }] }),
      env(),
    );
    expect(f.riichi).toBe(false);
    expect(f.doubleRiichi).toBe(false);
    expect(f.ippatsu).toBe(false);
  });

  it('暗槓不破門清：立直保留', () => {
    const f = normalizeWinForm(
      form({ riichi: true, melds: [{ type: 'kan_closed', tiles: ['1z', '1z', '1z', '1z'] }] }),
      env(),
    );
    expect(f.riichi).toBe(true);
    expect(f.isFirstTurn).toBe(false); // 但第一巡不可能有副露
  });

  it('自摸清除搶槓；榮和清除嶺上開花', () => {
    expect(normalizeWinForm(form({ isChankan: true }), env({ isTsumo: true })).isChankan).toBe(false);
    expect(normalizeWinForm(form({ isRinshan: true }), env({ isTsumo: false })).isRinshan).toBe(false);
  });

  it('嶺上/搶槓與一發互斥', () => {
    const f = normalizeWinForm(form({ riichi: true, ippatsu: true, isRinshan: true }), env({ isTsumo: true }));
    expect(f.ippatsu).toBe(false);
    expect(f.isRinshan).toBe(true);
  });

  it('第一巡清除立直（天和/地和前不可能已立直）', () => {
    const f = normalizeWinForm(form({ riichi: true, ippatsu: true, isFirstTurn: true }), env());
    expect(f.riichi).toBe(false);
    expect(f.ippatsu).toBe(false);
  });

  it('房規關閉一發時清除一發', () => {
    const f = normalizeWinForm(form({ riichi: true, ippatsu: true }), env({ ippatsuAllowed: false }));
    expect(f.ippatsu).toBe(false);
  });

  it('取消立直連帶清除雙立直與一發', () => {
    const f = normalizeWinForm(form({ riichi: false, doubleRiichi: true, ippatsu: true }), env());
    expect(f.doubleRiichi).toBe(false);
    expect(f.ippatsu).toBe(false);
  });
});

describe('flagDisabled 禁用條件', () => {
  it('未立直時雙立直/一發禁用；副露時立直禁用', () => {
    const d1 = flagDisabled(form(), env());
    expect(d1.doubleRiichi).toBe(true);
    expect(d1.ippatsu).toBe(true);
    const d2 = flagDisabled(form({ melds: [{ type: 'chi', tiles: ['1m', '2m', '3m'] }] }), env());
    expect(d2.riichi).toBe(true);
    expect(d2.isFirstTurn).toBe(true);
  });

  it('自摸禁用搶槓、榮和禁用嶺上', () => {
    expect(flagDisabled(form(), env({ isTsumo: true })).isChankan).toBe(true);
    expect(flagDisabled(form(), env({ isTsumo: false })).isRinshan).toBe(true);
  });
});

describe('formMissing 必填缺漏', () => {
  it('列出張數不足與未指定和了牌', () => {
    const missing = formMissing(form({ closedTiles: ['1m', '2m'] }), '玩家1');
    expect(missing).toHaveLength(2);
    expect(missing[0]).toContain('2/14');
    expect(missing[1]).toContain('和了牌');
  });

  it('副露後容量隨之縮減；齊備時無缺漏', () => {
    const tiles = ['2m', '3m', '4m', '6s', '7s', '8s', '2s', '2s', '6m', '7m', '8m'];
    const f = form({
      closedTiles: tiles,
      winningTile: '8m',
      melds: [{ type: 'pon', tiles: ['5p', '5p', '5p'] }],
    });
    expect(formMissing(f, '玩家1')).toHaveLength(0);
  });
});
