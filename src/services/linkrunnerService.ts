import AsyncStorage from '@react-native-async-storage/async-storage';
import Config from 'react-native-config';
import linkrunner from 'rn-linkrunner';

import {
  PENDING_CONTEST_ATTRIBUTION_KEY,
  PENDING_INFLUENCER_KEY,
  clearPendingAttributionCache,
  extractAttributionFromUrl,
  getPendingAttributionCache,
  handleDeepLink,
  isSupportedDeepLinkPath,
  parseQueryParams,
  setPendingAttributionCache,
} from '../utils/handleDeepLink';
import { setPendingDeepLink } from '../utils/deepLinkStore';

const INSTALL_ATTRIBUTION_CHECKED_KEY = 'lr_install_attribution_checked_v1';

let initPromise: Promise<boolean> | null = null;
let initialized = false;

export const initLinkrunner = async (): Promise<boolean> => {
  if (initialized) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const token = Config.LINKRUNNER_TOKEN?.trim();
      if (!token) {
        console.log('Linkrunner: LINKRUNNER_TOKEN not configured');
        return false;
      }

      await linkrunner.init(token, undefined, undefined, undefined, __DEV__);
      initialized = true;
      return true;
    } catch (error) {
      console.log('Linkrunner init error:', error);
      return false;
    } finally {
      if (!initialized) {
        initPromise = null;
      }
    }
  })();

  return initPromise;
};

const ATTRIBUTION_QUERY_KEYS = ['influencer', 'referrer', 'ref'] as const;

const mergeAttributionParams = (targetUrl: string, rawUrl: string): string => {
  const rawParams = parseQueryParams(rawUrl);
  const targetParams = parseQueryParams(targetUrl);

  const missingPairs: string[] = [];
  for (const key of ATTRIBUTION_QUERY_KEYS) {
    const rawVal = rawParams[key];
    if (rawVal && !targetParams[key]) {
      missingPairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(rawVal)}`);
    }
  }

  if (missingPairs.length === 0) {
    return targetUrl;
  }

  const hashIdx = targetUrl.indexOf('#');
  const base = hashIdx === -1 ? targetUrl : targetUrl.slice(0, hashIdx);
  const hash = hashIdx === -1 ? '' : targetUrl.slice(hashIdx);
  const separator = base.includes('?')
    ? base.endsWith('?') || base.endsWith('&')
      ? ''
      : '&'
    : '?';

  return `${base}${separator}${missingPairs.join('&')}${hash}`;
};

const extractCampaignAttribution = async (
  payload?: Record<string, any> | null,
): Promise<{ influencer?: string; contestId?: string }> => {
  if (!payload || typeof payload !== 'object') return {};

  const sources = [
    payload,
    payload.campaignData,
    payload.campaign_data,
    payload.attributionData,
    payload.attribution_data,
  ].filter(Boolean) as Record<string, any>[];

  let foundInfluencer = '';
  let foundContestId = '';
  for (const src of sources) {
    if (!foundInfluencer) {
      const candidate = String(
        src?.influencer ||
          src?.referrer ||
          src?.ref ||
          src?.utm_campaign ||
          '',
      ).trim();
      if (candidate) {
        foundInfluencer = candidate;
      }
    }

    if (!foundContestId) {
      const contestCandidate = String(
        src?.utm_content ||
          src?.contest_id ||
          src?.contestId ||
          '',
      ).trim();
      if (contestCandidate) {
        foundContestId = contestCandidate;
      }
    }
  }

  const cached = getPendingAttributionCache();
  setPendingAttributionCache({
    influencer: !cached.influencer && foundInfluencer ? foundInfluencer : undefined,
    contestId: !cached.contestId && foundContestId ? foundContestId : undefined,
  });

  try {
    if (foundInfluencer) {
      const existingInfluencer = await AsyncStorage.getItem(PENDING_INFLUENCER_KEY);
      if (!existingInfluencer) {
        await AsyncStorage.setItem(PENDING_INFLUENCER_KEY, foundInfluencer);
      }
    }
    if (foundContestId) {
      const existingContest = await AsyncStorage.getItem(
        PENDING_CONTEST_ATTRIBUTION_KEY,
      );
      if (!existingContest) {
        await AsyncStorage.setItem(
          PENDING_CONTEST_ATTRIBUTION_KEY,
          foundContestId,
        );
      }
    }
  } catch {}

  return {
    influencer: foundInfluencer || undefined,
    contestId: foundContestId || undefined,
  };
};

export const resolveLinkrunnerDeeplink = async (
  rawUrl: string,
): Promise<string> => {
  if (!rawUrl) return rawUrl;

  try {
    const ready = await initLinkrunner();
    if (!ready) return rawUrl;

    const result = await linkrunner.handleDeeplink(rawUrl);
    await extractCampaignAttribution(
      result as Record<string, any> | undefined,
    );
    if (result?.deeplink && typeof result.deeplink === 'string') {
      return mergeAttributionParams(result.deeplink, rawUrl);
    }
  } catch (error) {
    console.log('Linkrunner handleDeeplink error:', error);
  }

  return rawUrl;
};

export const checkDeferredAttributionOnce = async (): Promise<void> => {
  try {
    const alreadyChecked = await AsyncStorage.getItem(
      INSTALL_ATTRIBUTION_CHECKED_KEY,
    );
    if (alreadyChecked === 'true') {
      return;
    }

    const ready = await initLinkrunner();
    if (!ready) return;

    const attributionData = await linkrunner.getAttributionData();
    await AsyncStorage.setItem(INSTALL_ATTRIBUTION_CHECKED_KEY, 'true');

    const campaignAttribution = await extractCampaignAttribution(
      attributionData as Record<string, any> | undefined,
    );

    let targetDeeplink = attributionData?.deeplink?.trim() || '';
    if (!targetDeeplink && campaignAttribution.contestId) {
      const encodedContestId = encodeURIComponent(campaignAttribution.contestId);
      const querySuffix = campaignAttribution.influencer
        ? `?influencer=${encodeURIComponent(campaignAttribution.influencer)}&referrer=${encodeURIComponent(campaignAttribution.influencer)}`
        : '';
      targetDeeplink = `tsc://contests/${encodedContestId}${querySuffix}`;
    }

    if (targetDeeplink) {
      await extractAttributionFromUrl(targetDeeplink);

      if (isSupportedDeepLinkPath(targetDeeplink)) {
        setPendingDeepLink(targetDeeplink);
        const token = await AsyncStorage.getItem('userAccessToken');
        if (token) {
          handleDeepLink(targetDeeplink);
        }
      }
    }
  } catch (error) {
    console.log('Linkrunner deferred attribution error:', error);
  }
};

export const getPendingAttribution = async (): Promise<{
  influencer?: string;
  contestId?: string;
}> => {
  const cached = getPendingAttributionCache();
  if (cached.influencer && cached.contestId) {
    return cached;
  }

  try {
    const [storedInfluencer, storedContestId] = await Promise.all([
      cached.influencer
        ? Promise.resolve(cached.influencer)
        : AsyncStorage.getItem(PENDING_INFLUENCER_KEY),
      cached.contestId
        ? Promise.resolve(cached.contestId)
        : AsyncStorage.getItem(PENDING_CONTEST_ATTRIBUTION_KEY),
    ]);

    const influencer = storedInfluencer?.trim() || undefined;
    const contestId = storedContestId?.trim() || undefined;

    if (influencer || contestId) {
      setPendingAttributionCache({ influencer, contestId });
    }

    return {
      influencer,
      contestId,
    };
  } catch {
    return cached;
  }
};

export const clearPendingAttribution = async (): Promise<void> => {
  clearPendingAttributionCache();
  try {
    await Promise.all([
      AsyncStorage.removeItem(PENDING_INFLUENCER_KEY),
      AsyncStorage.removeItem(PENDING_CONTEST_ATTRIBUTION_KEY),
    ]);
  } catch {}
};

export const trackLinkrunnerSignup = async (user: {
  id?: string | number;
  email?: string | null;
  name?: string | null;
}): Promise<void> => {
  try {
    if (!user?.id) return;

    const ready = await initLinkrunner();
    if (!ready) return;

    const { influencer, contestId } = await getPendingAttribution();

    await linkrunner.signup({
      user_data: {
        id: String(user.id),
        email: user.email || undefined,
        name: user.name || undefined,
      },
      data: {
        influencer: influencer || undefined,
        contest_id: contestId || undefined,
      },
    });
  } catch (error) {
    console.log('Linkrunner signup tracking error:', error);
  }
};
