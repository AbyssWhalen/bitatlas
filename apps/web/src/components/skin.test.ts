import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import html from '../../index.html?raw';
import { applySkin, currentSkin, SKIN_STORAGE_KEY, SKINS, storedSkin } from './skin';
import { THEME_STORAGE_KEY } from './theme';

afterEach(() => {
  vi.restoreAllMocks();
  delete document.documentElement.dataset.skin;
  window.localStorage.removeItem(SKIN_STORAGE_KEY);
  window.localStorage.removeItem(THEME_STORAGE_KEY);
});

describe('skin preference', () => {
  it('defaults missing or invalid values to classic and reads valid choices', () => {
    expect(storedSkin()).toBe('classic');
    expect(currentSkin()).toBe('classic');
    window.localStorage.setItem(SKIN_STORAGE_KEY, 'unknown');
    document.documentElement.dataset.skin = 'unknown';
    expect(storedSkin()).toBe('classic');
    expect(currentSkin()).toBe('classic');
    applySkin('almanac');
    expect(currentSkin()).toBe('almanac');
    expect(storedSkin()).toBe('almanac');
    applySkin('splitflap');
    expect(currentSkin()).toBe('splitflap');
    expect(storedSkin()).toBe('splitflap');
    applySkin('observatory');
    expect(currentSkin()).toBe('observatory');
    expect(storedSkin()).toBe('observatory');
    applySkin('oscilloscope');
    expect(currentSkin()).toBe('oscilloscope');
    expect(storedSkin()).toBe('oscilloscope');
    applySkin('lithograph');
    expect(currentSkin()).toBe('lithograph');
    expect(storedSkin()).toBe('lithograph');
  });

  it('still applies a page-local choice when storage is unavailable', () => {
    const blocked = () => { throw new DOMException('Blocked', 'SecurityError'); };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    expect(storedSkin()).toBe('classic');
    applySkin('almanac');
    expect(currentSkin()).toBe('almanac');
  });

  it('sets the first-paint color and follows changes to either preference from other tabs', async () => {
    const page = new DOMParser().parseFromString(html.replace('%BITATLAS_SKINS%', JSON.stringify(SKINS)), 'text/html');
    const tab = new EventTarget();
    const media = Object.assign(new EventTarget(), { matches: true });
    const { dataset } = page.documentElement;
    const meta = page.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
    window.localStorage.setItem(SKIN_STORAGE_KEY, 'almanac');
    runInNewContext(page.head.querySelector('script')!.textContent!, {
      document: page, window: Object.assign(tab, { matchMedia: () => media }), localStorage: window.localStorage, MutationObserver,
    });
    expect([dataset.skin, dataset.theme, meta.content]).toEqual(['almanac', 'night', SKINS[1].colors.night]);

    window.localStorage.setItem(THEME_STORAGE_KEY, 'day');
    tab.dispatchEvent(new StorageEvent('storage', { key: THEME_STORAGE_KEY }));
    await Promise.resolve();
    expect([dataset.skin, dataset.theme, meta.content]).toEqual(['almanac', 'day', SKINS[1].colors.day]);

    window.localStorage.setItem(SKIN_STORAGE_KEY, 'splitflap');
    tab.dispatchEvent(new StorageEvent('storage', { key: SKIN_STORAGE_KEY }));
    await Promise.resolve();
    expect([dataset.skin, dataset.theme, meta.content]).toEqual(['splitflap', 'day', SKINS[2].colors.day]);

    window.localStorage.setItem(SKIN_STORAGE_KEY, 'observatory');
    tab.dispatchEvent(new StorageEvent('storage', { key: SKIN_STORAGE_KEY }));
    await Promise.resolve();
    expect([dataset.skin, dataset.theme, meta.content]).toEqual(['observatory', 'day', SKINS[3].colors.day]);

    window.localStorage.setItem(SKIN_STORAGE_KEY, 'oscilloscope');
    tab.dispatchEvent(new StorageEvent('storage', { key: SKIN_STORAGE_KEY }));
    await Promise.resolve();
    expect([dataset.skin, dataset.theme, meta.content]).toEqual(['oscilloscope', 'day', SKINS[4].colors.day]);

    window.localStorage.setItem(SKIN_STORAGE_KEY, 'lithograph');
    tab.dispatchEvent(new StorageEvent('storage', { key: SKIN_STORAGE_KEY }));
    await Promise.resolve();
    expect([dataset.skin, dataset.theme, meta.content]).toEqual(['lithograph', 'day', SKINS[5].colors.day]);

    window.localStorage.setItem(SKIN_STORAGE_KEY, 'constructor');
    tab.dispatchEvent(new StorageEvent('storage', { key: SKIN_STORAGE_KEY }));
    await Promise.resolve();
    expect([dataset.skin, dataset.theme, meta.content]).toEqual(['classic', 'day', SKINS[0].colors.day]);

    window.localStorage.clear();
    tab.dispatchEvent(new StorageEvent('storage', { key: null }));
    await Promise.resolve();
    expect([dataset.skin, dataset.theme, meta.content]).toEqual(['classic', 'night', SKINS[0].colors.night]);
  });
});
