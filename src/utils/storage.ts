import vkBridge from '@vkontakte/vk-bridge';
import { Language, PlayerProfile } from '../types/game';

const STORAGE_KEY = 'velvet_table_profile_v1';

let vkInitialized = false;
let isInsideVK = false;

function generateId(): string {
  return 'p_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36).slice(-4);
}

function detectInitialLang(): Language {
  if (typeof navigator === 'undefined') return 'uz';
  const nav = (navigator.language || '').toLowerCase();
  if (nav.startsWith('ru')) return 'ru';
  if (nav.startsWith('uz')) return 'uz';
  return 'uz';
}

export function getDefaultProfile(): PlayerProfile {
  return {
    playerId: generateId(),
    nickname: 'Player',
    avatarId: 'crown',
    unoWins: 0,
    mafiaWins: 0,
    gamesPlayed: 0,
    lang: detectInitialLang(),
    muted: false,
  };
}

export async function initStorageAndProfile(): Promise<PlayerProfile> {
  let profile = getDefaultProfile();

  // Load localStorage fallback first
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      profile = { ...profile, ...parsed };
    }
  } catch {
    // Ignore storage errors
  }

  // Attempt VK Bridge initialization if running in VK Mini Apps context
  try {
    const hasVkParams =
      typeof window !== 'undefined' &&
      (window.location.search.includes('vk_user_id') ||
        window.location.hash.includes('vk_user_id') ||
        vkBridge.isWebView());

    if (hasVkParams && !vkInitialized) {
      await vkBridge.send('VKWebAppInit');
      vkInitialized = true;
      isInsideVK = true;

      // Try reading VK Storage
      try {
        const storageRes = await vkBridge.send('VKWebAppStorageGet', { keys: [STORAGE_KEY] });
        const vkItem = storageRes.keys?.find((k) => k.key === STORAGE_KEY);
        if (vkItem && vkItem.value) {
          const parsed = JSON.parse(vkItem.value) as Partial<PlayerProfile>;
          profile = { ...profile, ...parsed };
        }
      } catch {
        // Fallback to localStorage already loaded
      }

      // Enrich nickname from VK user info if still default
      if (profile.nickname === 'Player') {
        try {
          const user = await vkBridge.send('VKWebAppGetUserInfo');
          if (user?.first_name) {
            profile.nickname = `${user.first_name}`.slice(0, 16);
          }
        } catch {
          // Ignore
        }
      }
    }
  } catch {
    isInsideVK = false;
  }

  saveProfile(profile);
  return profile;
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore quota errors
  }

  if (isInsideVK) {
    vkBridge
      .send('VKWebAppStorageSet', {
        key: STORAGE_KEY,
        value: JSON.stringify(profile),
      })
      .catch(() => {});
  }
}
