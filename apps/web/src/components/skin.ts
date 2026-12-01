import { useSyncExternalStore } from 'react';

export const SKINS = [
  { id: 'classic', label: '经典', colors: { day: '#ECECE7', night: '#161615' } },
  { id: 'almanac', label: '朱墨算经', colors: { day: '#F5EDE0', night: '#120E0C' } },
  { id: 'splitflap', label: '翻页时刻台', colors: { day: '#E5E3DC', night: '#131312' } },
  { id: 'observatory', label: '子夜天文台', colors: { day: '#F1EFE8', night: '#080E1A' } },
  { id: 'oscilloscope', label: '琥珀示波台', colors: { day: '#DDD7CC', night: '#090806' } },
  { id: 'lithograph', label: '深紫外晶圆', colors: { day: '#EBE8E1', night: '#08060E' } },
] as const;

export type Skin = (typeof SKINS)[number]['id'];
export const SKIN_STORAGE_KEY = 'bitatlas.ui.skin';

function resolveSkin(value: unknown): Skin {
  return SKINS.find(({ id }) => id === value)?.id ?? 'classic';
}

export function storedSkin(): Skin {
  try {
    return resolveSkin(window.localStorage.getItem(SKIN_STORAGE_KEY));
  } catch {
    return 'classic';
  }
}

export function currentSkin(): Skin {
  return resolveSkin(document.documentElement.dataset.skin);
}

export function applySkin(skin: Skin) {
  const choice = resolveSkin(skin);
  document.documentElement.dataset.skin = choice;
  try {
    window.localStorage.setItem(SKIN_STORAGE_KEY, choice);
  } catch {
    // Storage may be blocked; the root attribute still controls this tab.
  }
}

export function subscribeSkin(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-skin'] });
  return () => observer.disconnect();
}

export function useSkin(): Skin {
  return useSyncExternalStore(subscribeSkin, currentSkin);
}
