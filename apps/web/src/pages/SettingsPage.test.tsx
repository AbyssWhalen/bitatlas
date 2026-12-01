import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { ContentPack } from '@408os/domain';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SKIN_STORAGE_KEY } from '../components/skin';
import { resetSoundStateForTest, SOUND_STORAGE_KEY } from '../components/ui-sound';
import { SettingsPage } from './SettingsPage';

const study = vi.hoisted(() => ({
  packs: [] as ContentPack['manifest'][],
  importBackup: vi.fn(async () => undefined),
  installVerifiedPack: vi.fn(async () => undefined),
  exportBackup: vi.fn(async () => '{}'),
}));
const runtime = vi.hoisted(() => ({ server: false, role: 'member' as 'member' | 'admin' }));
vi.mock('../app/server-mode', () => ({ get SERVER_MODE() { return runtime.server; } }));
vi.mock('../app/account', () => ({
  get activeAccount() { return { account: { username: 'reader', role: runtime.role } }; },
}));

vi.mock('../app/StudyContext', () => ({
  useStudy: () => ({
    questions: Array.from({ length: 47 }),
    attempts: [],
    notes: new Map(),
    reviewSummary: { approved: 0, total: 47 },
    contentIssues: [],
    ...study,
  }),
}));
vi.mock('../app/storage', () => ({
  offlineAssetStatus: vi.fn(async () => []),
  repairOfflineAssets: vi.fn(),
  storage: { backupService: { preflight: vi.fn((json: string) => ({
    schemaVersion: JSON.parse(json).schemaVersion, counts: { attempts: 0, notes: 0 },
  })) } },
}));

const manifest = (JSON.parse(readFileSync(path.resolve('apps', 'web', 'public', 'content', '2009.json'), 'utf8')) as ContentPack).manifest;

describe('SettingsPage content and backup imports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runtime.server = false;
    runtime.role = 'member';
    study.packs = [{ ...manifest, sha256: '372a9f91b59501108d17f15815104854469d31fa3b254cc8e36c3f2b72d78bc3' }];
  });

  afterEach(() => {
    cleanup();
    window.localStorage.removeItem(SKIN_STORAGE_KEY);
    window.localStorage.removeItem(SOUND_STORAGE_KEY);
    resetSoundStateForTest();
    delete document.documentElement.dataset.skin;
    vi.restoreAllMocks();
  });

  it('selects the local interface skin and sound toggle and follows changes made outside settings', async () => {
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    const picker = within(screen.getByRole('group', { name: '界面主题' }));
    const classic = picker.getByRole('button', { name: '经典（默认）', pressed: true });
    const almanac = picker.getByRole('button', { name: '朱墨算经', pressed: false });
    const splitflap = picker.getByRole('button', { name: '翻页时刻台', pressed: false });
    const observatory = picker.getByRole('button', { name: '子夜天文台', pressed: false });
    const oscilloscope = picker.getByRole('button', { name: '琥珀示波台', pressed: false });
    const lithograph = picker.getByRole('button', { name: '深紫外晶圆', pressed: false });
    fireEvent.click(almanac);
    await waitFor(() => expect(almanac).toHaveAttribute('aria-pressed', 'true'));
    expect(classic).toHaveAttribute('aria-pressed', 'false');
    expect(window.localStorage.getItem(SKIN_STORAGE_KEY)).toBe('almanac');

    fireEvent.click(splitflap);
    await waitFor(() => expect(splitflap).toHaveAttribute('aria-pressed', 'true'));
    expect(window.localStorage.getItem(SKIN_STORAGE_KEY)).toBe('splitflap');

    fireEvent.click(observatory);
    await waitFor(() => expect(observatory).toHaveAttribute('aria-pressed', 'true'));
    expect(window.localStorage.getItem(SKIN_STORAGE_KEY)).toBe('observatory');

    fireEvent.click(oscilloscope);
    await waitFor(() => expect(oscilloscope).toHaveAttribute('aria-pressed', 'true'));
    expect(window.localStorage.getItem(SKIN_STORAGE_KEY)).toBe('oscilloscope');

    fireEvent.click(lithograph);
    await waitFor(() => expect(lithograph).toHaveAttribute('aria-pressed', 'true'));
    expect(window.localStorage.getItem(SKIN_STORAGE_KEY)).toBe('lithograph');

    document.documentElement.dataset.skin = 'classic';
    await waitFor(() => expect(classic).toHaveAttribute('aria-pressed', 'true'));

    const soundPicker = within(screen.getByRole('group', { name: '交互微音' }));
    const soundOff = soundPicker.getByRole('button', { name: '关闭（默认）', pressed: true });
    const soundOn = soundPicker.getByRole('button', { name: '开启', pressed: false });
    fireEvent.click(soundOn);
    await waitFor(() => expect(soundOn).toHaveAttribute('aria-pressed', 'true'));
    expect(soundOff).toHaveAttribute('aria-pressed', 'false');
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe('on');
  });

  it('shows source checking and human approval as separate progress', () => {
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    expect(screen.getByRole('heading', { name: '2009 来源核对' })).toBeVisible();
    expect(screen.getByText(/AI 已完成 47 \/ 47 题的来源核对与校订/)).toBeVisible();
    expect(screen.getByText('题包有效审核状态：verified。本机逐题复核记录已通过 0 / 47。')).toBeVisible();
  });

  it.each([
    ['local', false, 'member', true],
    ['server member', true, 'member', false],
    ['server admin', true, 'admin', true],
  ] as const)('offers content administration only when permitted: %s', (_name, server, role, allowed) => {
    runtime.server = server; runtime.role = role;
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    for (const name of ['2009 人工复核', '激活正式题包']) {
      expect(Boolean(screen.queryByRole('heading', { name }))).toBe(allowed);
    }
    for (const name of ['进入复核', '导入 Verified 题包']) {
      expect(Boolean(screen.queryByRole('button', { name }))).toBe(allowed);
    }
    expect(screen.getByRole('button', { name: '导出备份' })).toBeEnabled();
  });

  it.each([[false, 4], [true, 5]] as const)('names the current backup in recovery guidance (server=%s)', (server, version) => {
    runtime.server = server;
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    const section = screen.getByRole('heading', { name: '升级前恢复副本' }).closest('section')!;
    expect(within(section).getByText(/备份/)).toHaveTextContent(`v${version}`);
  });

  it.each(['sha256', 'contentVersion'] as const)('does not show source checking when the installed %s differs', (field) => {
    study.packs = [{ ...manifest, [field]: 'different' }];
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    expect(screen.queryByRole('heading', { name: '2009 来源核对' })).not.toBeInTheDocument();
    expect(screen.getByText(`题包有效审核状态：${field === 'contentVersion' ? 'needs-review' : 'verified'}。本机逐题复核记录已通过 0 / 47。`)).toBeVisible();
  });

  it('keeps verified content installation separate from user backup restore', async () => {
    const confirmRestore = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { container } = render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    const inputs = container.querySelectorAll<HTMLInputElement>('input[type="file"]');
    expect(inputs).toHaveLength(2);
    expect(screen.getByText('verified', { selector: '.success-text' })).toBeVisible();
    expect(screen.getByText('BACKUP V4')).toBeVisible();

    const packFile = new File(['{"manifest":{}}'], '2009.pack.json', { type: 'application/json' });
    Object.defineProperty(packFile, 'text', { value: vi.fn(async () => '{"manifest":{}}') });
    fireEvent.change(inputs[0]!, { target: { files: [packFile] } });
    await waitFor(() => expect(study.installVerifiedPack).toHaveBeenCalledWith('{"manifest":{}}'));
    expect(study.importBackup).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Verified 题包已校验并激活');

    const backupFile = new File(['{"schemaVersion":1}'], 'backup.json', { type: 'application/json' });
    Object.defineProperty(backupFile, 'text', { value: vi.fn(async () => '{"schemaVersion":1}') });
    fireEvent.change(inputs[1]!, { target: { files: [backupFile] } });
    await waitFor(() => expect(confirmRestore).toHaveBeenCalledWith(expect.stringContaining('替换当前浏览器')));
    await waitFor(() => expect(study.importBackup).toHaveBeenCalledWith('{"schemaVersion":1}'));
  });

  it('does not replace local learning data when backup restore is cancelled', async () => {
    const confirmRestore = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { container } = render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    const inputs = container.querySelectorAll<HTMLInputElement>('input[type="file"]');
    const backupFile = new File(['{"schemaVersion":3}'], 'backup.json', { type: 'application/json' });
    Object.defineProperty(backupFile, 'text', { value: vi.fn(async () => '{"schemaVersion":3}') });

    fireEvent.change(inputs[1]!, { target: { files: [backupFile] } });

    await waitFor(() => expect(confirmRestore).toHaveBeenCalledWith(expect.stringContaining('替换当前浏览器')));
    expect(study.importBackup).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('已取消备份恢复');
  });
});
