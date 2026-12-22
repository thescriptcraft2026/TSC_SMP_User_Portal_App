import AsyncStorage from '@react-native-async-storage/async-storage';

import { navigate, reset } from '../../navigationRef';
import { setPendingDeepLink } from './deepLinkStore';

export const PENDING_INFLUENCER_KEY = 'pending_influencer_name';
export const PENDING_CONTEST_ATTRIBUTION_KEY = 'pending_attribution_contest_id';

let pendingInfluencerCache: string | null = null;
let pendingContestIdCache: string | null = null;

export const setPendingAttributionCache = (attribution: {
  influencer?: string;
  contestId?: string;
}) => {
  if (attribution.influencer?.trim()) {
    pendingInfluencerCache = attribution.influencer.trim();
  }
  if (attribution.contestId?.trim()) {
    pendingContestIdCache = attribution.contestId.trim();
  }
};

export const getPendingAttributionCache = (): {
  influencer?: string;
  contestId?: string;
} => ({
  influencer: pendingInfluencerCache || undefined,
  contestId: pendingContestIdCache || undefined,
});

export const clearPendingAttributionCache = () => {
  pendingInfluencerCache = null;
  pendingContestIdCache = null;
};

const safeDecode = (value: string): string => {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
};

export const parseQueryParams = (rawUrl: string): Record<string, string> => {
  const params: Record<string, string> = {};
  if (!rawUrl || typeof rawUrl !== 'string') return params;

  const withoutHash = rawUrl.split('#')[0];
  const queryIndex = withoutHash.indexOf('?');
  if (queryIndex === -1) return params;

  const queryString = withoutHash.slice(queryIndex + 1);
  if (!queryString) return params;

  for (const pair of queryString.split('&')) {
    if (!pair) continue;
    const eqIdx = pair.indexOf('=');
    const rawKey = eqIdx === -1 ? pair : pair.slice(0, eqIdx);
    const rawVal = eqIdx === -1 ? '' : pair.slice(eqIdx + 1);
    const key = safeDecode(rawKey).trim().toLowerCase();
    const val = safeDecode(rawVal).trim();
    if (key && val) {
      params[key] = val;
    }
  }

  return params;
};

export const normalizeDeepLinkPath = (url: string): string => {
  if (!url || typeof url !== 'string') return '';
  let route = url.trim();
  route = route.split('?')[0].split('#')[0];
  route = route
    .replace(/^tsc:\/\//i, '')
    .replace(
      /^https?:\/\/(?:(?:[a-z0-9-]+\.)*thescriptcraft\.com|thescriptcraft\.app-link\.co)\/?/i,
      '',
    )
    .replace(/^\/+/, '');
  return route;
};

export const extractAttributionFromUrl = async (
  rawUrl?: string | null,
): Promise<{ influencer?: string; contestId?: string }> => {
  if (!rawUrl || typeof rawUrl !== 'string') return {};

  const queryParams = parseQueryParams(rawUrl);
  const influencer = (
    queryParams.influencer ||
    queryParams.referrer ||
    queryParams.ref ||
    ''
  ).trim();

  const route = normalizeDeepLinkPath(rawUrl);
  const parts = route.split('/').filter(Boolean);
  let contestId: string | undefined;

  if (
    parts.length >= 2 &&
    ['contest', 'contests'].includes(parts[0].toLowerCase()) &&
    parts[2]?.toLowerCase() !== 'participants'
  ) {
    contestId = safeDecode(parts[1]).trim() || undefined;
  }

  setPendingAttributionCache({
    influencer: influencer || undefined,
    contestId,
  });

  try {
    if (influencer) {
      await AsyncStorage.setItem(PENDING_INFLUENCER_KEY, influencer);
    }
    if (contestId) {
      await AsyncStorage.setItem(PENDING_CONTEST_ATTRIBUTION_KEY, contestId);
    }
  } catch (err) {
    console.log('Failed persisting attribution params:', err);
  }

  return {
    influencer: influencer || undefined,
    contestId,
  };
};

const KNOWN_TOP_ROUTES = new Set([
  'notification',
  'notifications',
  'announcement',
  'announcements',
  'chat',
  'chats',
  'messaging',
  'book',
  'books',
  'movie',
  'movies',
  'unfiltered',
  'post',
  'posts',
  'contest',
  'contests',
  'synopsis',
  'synopses',
  'synopsys',
  'vision',
  'visionx',
  'creators-zone',
  'opportunity',
  'opportunities',
  'job',
  'jobs',
  'feed',
  'home',
  'requests',
  'connections',
  'profile',
]);

export const isSupportedDeepLinkPath = (url?: string | null): boolean => {
  const route = normalizeDeepLinkPath(url || '');
  if (!route) return false;
  const parts = route.split('/').filter(Boolean);
  if (parts.length === 0) return false;
  if (parts.length >= 3 && parts[1].toLowerCase() === 'status') return true;
  return KNOWN_TOP_ROUTES.has(parts[0].toLowerCase());
};

export const handleDeepLink = async (url: string) => {
  if (!url) return;

  console.log('Deep Link URL:', url);

  // Extract and persist referral/influencer attribution BEFORE stripping query string
  await extractAttributionFromUrl(url);

  const route = normalizeDeepLinkPath(url);

  if (!route) {
    console.log('Empty route after normalizing:', url);
    return;
  }

  console.log('Parsed Route:', route);

  const parts = route.split('/').filter(Boolean);

  console.log('Parts:', parts);

  if (parts.length === 0) {
    return;
  }

  const type = parts[0].toLowerCase();

  // Static public pages that do not require authentication
  const staticPublicPages = [
    'privacy',
    'terms',
    'about',
    'contact',
    'help',
    'onboarding',
    'login',
    'signup',
  ];

  // If target is protected, preserve deep link (also in AsyncStorage) and route to Login.
  if (!staticPublicPages.includes(type)) {
    const token = await AsyncStorage.getItem('userAccessToken');
    if (!token) {
      console.log(
        '🔒 handleDeepLink: User not logged in, saving pending deep link and redirecting to Login',
      );
      setPendingDeepLink(url);
      reset('Auth');
      return;
    }
  }

  // https://thescriptcraft.com/{username}/status/{postId}
  if (parts.length >= 3 && parts[1].toLowerCase() === 'status') {
    const postId = decodeURIComponent(parts[2]);

    console.log('Opening Website Post:', postId);

    navigate('SinglePostDetailes', {
      postId,
      id: postId,
    });

    return;
  }

  const value = decodeURIComponent(parts.slice(1).join('/'));

  console.log('Type:', type);
  console.log('Value:', value);

  switch (type) {
    case 'notification':
    case 'notifications':
    case 'announcement':
    case 'announcements':
      navigate('Notification');
      break;

    case 'chat':
    case 'chats':
    case 'messaging':
      if (value) {
        navigate('ChatRoom', {
          chatId: value,
        });
      } else {
        navigate('Chats');
      }
      break;

    case 'book':
    case 'books':
      if (value) {
        navigate('BookDetails', {
          bookId: value,
          id: value,
        });
      } else {
        navigate('AllBooks');
      }
      break;

    case 'movie':
    case 'movies':
    case 'unfiltered':
      if (value) {
        navigate('SingleMovieDetails', {
          id: value,
          movieId: value,
        });
      } else {
        navigate('AllMovies');
      }
      break;

    case 'post':
    case 'posts':
      if (value) {
        console.log('Opening Post:', value);
        navigate('SinglePostDetailes', {
          postId: value,
          id: value,
        });
      } else {
        navigate('BottomTab', {
          screen: 'Feed',
        });
      }
      break;

    case 'contest':
    case 'contests':
      if (parts.length >= 4 && parts[2]?.toLowerCase() === 'participants') {
        const contestId = decodeURIComponent(parts[1]);
        const participantId = decodeURIComponent(parts[3]);

        console.log('Opening Contest Participant via Deep Link:', {
          contestId,
          participantId,
        });

        navigate('ParticipateDetails', {
          id: participantId,
          contestId,
        });
        break;
      }

      if (value) {
        navigate('ContestDetails', {
          contestId: value,
          id: value,
        });
      } else {
        navigate('AllContest');
      }
      break;

    case 'synopsis':
    case 'synopses':
    case 'synopsys':
      if (value) {
        navigate('SynopsisDetails', {
          synopsisId: value,
          id: value,
        });
      } else {
        navigate('AllSynopsis');
      }
      break;

    case 'vision':
    case 'visionx':
    case 'creators-zone':
      if (value) {
        navigate('VisionXDetails', {
          visionxId: value,
          id: value,
        });
      } else {
        navigate('AllVisionX');
      }
      break;

    case 'opportunity':
    case 'opportunities':
    case 'job':
    case 'jobs':
      if (value) {
        navigate('SingleOpportunityDetails', {
          opp_id: value,
          id: value,
          opportunity_id: value,
        });
      } else {
        navigate('AllOpportunity');
      }
      break;

    case 'feed':
      navigate('BottomTab', {
        screen: 'Feed',
      });
      break;

    case 'home':
      navigate('BottomTab', {
        screen: 'Home',
      });
      break;

    case 'requests':
    case 'connections':
      navigate('BottomTab', {
        screen: 'Connections',
      });
      break;

    case 'profile': {
      const isUUID =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          value,
        );

      navigate('Profile', isUUID ? { id: value } : { username: value });

      break;
    }

    default: {
      const staticPages = [
        'privacy',
        'terms',
        'about',
        'contact',
        'help',
        'onboarding',
        'login',
        'signup',
      ];
      if (parts.length === 1 && parts[0] && !staticPages.includes(type)) {
        navigate('Profile', {
          username: parts[0],
        });
        break;
      }
      console.log('Unknown deep link:', route);
    }
  }
};
