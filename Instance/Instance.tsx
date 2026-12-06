import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CommonActions,
} from '@react-navigation/native';
import Config from 'react-native-config';
import { navigationRef } from '../navigationRef';

export const DEFAULT_API_BASE_URL = 'https://betatscapi.thescriptcraft.com/v1/user';
export const DEFAULT_SOCKET_URL = 'https://betatscapi.thescriptcraft.com';

export const API_BASE_URL = Config.API_BASE_URL || DEFAULT_API_BASE_URL;
export const SOCKET_URL = Config.SOCKET_URL || DEFAULT_SOCKET_URL;

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: false,
  timeout: 15000,
});

console.log('🔥 API BASE URL:', API_BASE_URL);
console.log('🔥 SOCKET URL:', SOCKET_URL);

const AUTH_ROUTE_NAMES = new Set([
  'Auth',
  'Splash',
  'onBoarding',
  'Login',
  'Signup',
  'OTP',
  'ForgotPassword',
  'ResetPassword',
  'AddUserName',
  'ChooseInterests',
  'BioSetup',
  'RoleSetup',
]);

type RefreshResult = {
  accessToken: string | null;
  shouldLogout: boolean;
};

let refreshPromise: Promise<RefreshResult> | null = null;
let isRedirectingToAuth = false;

const isValidTokenString = (token?: string | null): token is string => {
  return Boolean(token && token !== 'undefined' && token !== 'null');
};

const extractBearerToken = (headers: any): string | null => {
  const authHeader = headers?.Authorization || headers?.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return isValidTokenString(token) ? token : null;
};

const decodeJwtExp = (token: string): number | null => {
  try {
    const parts = token.split('.');
    if (parts.length < 2) {
      return null;
    }
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const chars =
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
    let output = '';
    for (let i = 0; i < padded.length; i += 4) {
      const enc1 = chars.indexOf(padded.charAt(i));
      const enc2 = chars.indexOf(padded.charAt(i + 1));
      const enc3 = chars.indexOf(padded.charAt(i + 2));
      const enc4 = chars.indexOf(padded.charAt(i + 3));
      if (enc1 < 0 || enc2 < 0) {
        return null;
      }
      const chr1 = enc1 * 4 + Math.floor(enc2 / 16);
      const chr2 = (enc2 % 16) * 16 + Math.floor(enc3 / 4);
      const chr3 = (enc3 % 4) * 64 + enc4;
      output += String.fromCharCode(chr1);
      if (enc3 !== 64 && enc3 >= 0) {
        output += String.fromCharCode(chr2);
      }
      if (enc4 !== 64 && enc4 >= 0) {
        output += String.fromCharCode(chr3);
      }
    }
    const payload = JSON.parse(output);
    return typeof payload?.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
};

export const getAccessToken = async () => {
  return await AsyncStorage.getItem('userAccessToken');
};

const clearStoredTokens = async () => {
  delete api.defaults.headers.common.Authorization;
  await AsyncStorage.multiRemove(['userAccessToken', 'userRefreshToken']);
};

const clearSessionAndRedirectToAuth = async () => {
  await clearStoredTokens();

  try {
    if (
      typeof navigationRef?.isReady !== 'function' ||
      !navigationRef.isReady()
    ) {
      return;
    }

    const currentRoute = navigationRef.getCurrentRoute() as
      | { name?: string }
      | undefined;
    const isAuthRoute = Boolean(
      currentRoute?.name && AUTH_ROUTE_NAMES.has(currentRoute.name),
    );

    if (!isAuthRoute && !isRedirectingToAuth) {
      isRedirectingToAuth = true;
      navigationRef.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: 'Auth' }],
        }),
      );
      setTimeout(() => {
        isRedirectingToAuth = false;
      }, 1000);
    }
  } catch (navError) {
    isRedirectingToAuth = false;
    console.log('Navigation error while handling 401:', navError);
  }
};

// Request interceptor
api.interceptors.request.use(
  async config => {
    const token = await getAccessToken();
    if (isValidTokenString(token)) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  error => {
    return Promise.reject(error);
  },
);

const refreshApi = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: false,
  timeout: 15000,
});

const performTokenRefresh = async (): Promise<RefreshResult> => {
  try {
    const storedRefreshToken = await AsyncStorage.getItem('userRefreshToken');

    if (!isValidTokenString(storedRefreshToken)) {
      console.log('No valid refresh token found');
      await clearStoredTokens();
      return { accessToken: null, shouldLogout: true };
    }

    const res = await refreshApi.post('/auth/refresh-token', {
      refreshToken: storedRefreshToken,
    });

    const newAccessToken =
      res?.data?.accessToken || res?.data?.data?.accessToken;
    const newRefreshToken =
      res?.data?.refreshToken || res?.data?.data?.refreshToken;

    if (!isValidTokenString(newAccessToken)) {
      console.log('No access token returned');
      await clearStoredTokens();
      return { accessToken: null, shouldLogout: true };
    }

    await AsyncStorage.setItem('userAccessToken', String(newAccessToken));
    api.defaults.headers.common.Authorization = `Bearer ${newAccessToken}`;

    if (isValidTokenString(newRefreshToken)) {
      await AsyncStorage.setItem('userRefreshToken', String(newRefreshToken));
    }

    return { accessToken: String(newAccessToken), shouldLogout: false };
  } catch (error: any) {
    console.log('Error refreshing token:', error?.response?.data || error);
    const status = error?.response?.status;

    // Backend returns 401 (expired) or 404 (invalid/rotated) for unusable refresh tokens.
    // Network/timeout/5xx errors keep tokens intact so transient drops do not log the user out.
    if (status === 401 || status === 403 || status === 404) {
      await clearStoredTokens();
      return { accessToken: null, shouldLogout: true };
    }

    return { accessToken: null, shouldLogout: false };
  }
};

const runSharedRefresh = async (): Promise<RefreshResult> => {
  if (!refreshPromise) {
    refreshPromise = performTokenRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
};

export const refreshToken = async (): Promise<string | null> => {
  const result = await runSharedRefresh();
  return result.accessToken;
};

/**
 * Ensures the stored access token is present and not near expiry before screens resume work.
 */
export const ensureValidSession = async (
  bufferSeconds = 60,
): Promise<string | null> => {
  const [accessToken, storedRefreshToken] = await Promise.all([
    getAccessToken(),
    AsyncStorage.getItem('userRefreshToken'),
  ]);

  if (!isValidTokenString(storedRefreshToken)) {
    return isValidTokenString(accessToken) ? accessToken : null;
  }

  if (isValidTokenString(accessToken)) {
    const exp = decodeJwtExp(accessToken);
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (exp && exp - nowSeconds > bufferSeconds) {
      return accessToken;
    }
  }

  const result = await runSharedRefresh();
  if (!result.accessToken && result.shouldLogout) {
    await clearSessionAndRedirectToAuth();
  }
  return result.accessToken;
};

api.interceptors.response.use(
  response => response,
  async error => {
    try {
      const originalRequest = error?.config;
      const status = error?.response?.status;

      if (status !== 401 || !originalRequest) {
        return Promise.reject(error);
      }

      if (originalRequest?.url?.includes('/auth/refresh-token')) {
        await clearSessionAndRedirectToAuth();
        return Promise.reject(error);
      }

      if (!originalRequest._retry) {
        const requestToken = extractBearerToken(originalRequest.headers);
        if (!requestToken) {
          return Promise.reject(error);
        }

        originalRequest._retry = true;

        // If another concurrent request already rotated the access token, reuse it directly.
        const latestToken = await getAccessToken();
        if (isValidTokenString(latestToken) && latestToken !== requestToken) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${latestToken}`;
          return api(originalRequest);
        }

        const result = await runSharedRefresh();

        if (result.accessToken) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${result.accessToken}`;
          return api(originalRequest);
        }

        if (result.shouldLogout) {
          await clearSessionAndRedirectToAuth();
        }

        return Promise.reject(error);
      }

      await clearSessionAndRedirectToAuth();
    } catch (internalErr) {
      console.log('Interceptor internal error:', internalErr);
    }

    return Promise.reject(error);
  },
);

export default api;
