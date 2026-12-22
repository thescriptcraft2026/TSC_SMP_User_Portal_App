import AsyncStorage from '@react-native-async-storage/async-storage';

const PENDING_DEEP_LINK_KEY = 'pending_deep_link_v1';

let pendingDeepLink: string | null = null;

export const setPendingDeepLink = (url: string) => {
  pendingDeepLink = url;
  AsyncStorage.setItem(PENDING_DEEP_LINK_KEY, url).catch(() => {});
};

export const getPendingDeepLink = () => pendingDeepLink;

export const hydratePendingDeepLink = async (): Promise<string | null> => {
  if (pendingDeepLink) return pendingDeepLink;
  try {
    const stored = await AsyncStorage.getItem(PENDING_DEEP_LINK_KEY);
    if (stored) {
      pendingDeepLink = stored;
      return stored;
    }
  } catch {}
  return null;
};

export const clearPendingDeepLink = () => {
  pendingDeepLink = null;
  AsyncStorage.removeItem(PENDING_DEEP_LINK_KEY).catch(() => {});
};
