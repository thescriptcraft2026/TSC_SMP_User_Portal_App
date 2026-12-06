const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export const isYoutubeUrl = (url?: string) =>
  !!url && /(youtube\.com|youtube-nocookie\.com|youtu\.be)/i.test(url);

export const isInstagramUrl = (url?: string) =>
  !!url && /instagram\.com/i.test(url) && !url.toLowerCase().includes('/stories/');

const INSTAGRAM_POST_REGEX =
  /instagram\.com\/(?:[^/?#]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i;

export const isInstagramPostUrl = (url?: string) =>
  !!url && INSTAGRAM_POST_REGEX.test(url);

export const isInstagramShareUrl = (url?: string) =>
  !!url && /instagram\.com\/share\//i.test(url);

export const isVideoUrl = (url?: string) =>
  !!url && /\.(mp4|m4v|mov|mkv|webm|m3u8|ts)(\?.*)?$/i.test(url.split('?')[0]);

const getQueryParam = (url: string, key: string): string | null => {
  const queryStart = url.indexOf('?');
  if (queryStart === -1) return null;
  const query = url.slice(queryStart + 1).split('#')[0];
  for (const part of query.split('&')) {
    const eqIndex = part.indexOf('=');
    const rawKey = eqIndex === -1 ? part : part.slice(0, eqIndex);
    if (rawKey === key) {
      const rawVal = eqIndex === -1 ? '' : part.slice(eqIndex + 1);
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return null;
};

export const getYoutubeId = (url?: string): string | null => {
  if (!url) return null;

  const cleaned = url.trim().replace(/&amp;/g, '&');
  const candidateUrl = /^https?:\/\//i.test(cleaned)
    ? cleaned
    : `https://${cleaned}`;

  try {
    const parsed = new URL(candidateUrl);
    const host = parsed.hostname.toLowerCase();

    if (host.includes('youtu.be')) {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      if (id && YOUTUBE_ID_REGEX.test(id)) return id;
    }

    if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const vParam = getQueryParam(candidateUrl, 'v');
      if (vParam && YOUTUBE_ID_REGEX.test(vParam)) return vParam;

      if (parsed.pathname === '/attribution_link') {
        const innerPath = getQueryParam(candidateUrl, 'u');
        if (innerPath) {
          return getYoutubeId(`https://www.youtube.com${innerPath}`);
        }
      }

      const pathMatch = parsed.pathname.match(
        /^\/(?:watch|embed|shorts|live|v|e)\/([a-zA-Z0-9_-]{11})(?:[/?#]|$)/i,
      );
      if (pathMatch?.[1]) return pathMatch[1];
    }
  } catch {
    // Fall through to regex extraction for malformed URLs
  }

  const regExp =
    /(?:youtube(?:-nocookie)?\.com\/(?:(?:watch|v|e(?:mbed)?|shorts|live)\/|[^?\n\s]*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i;

  return cleaned.match(regExp)?.[1] || null;
};

export const getInstagramEmbedUrl = (url?: string) => {
  if (!url) return '';

  const match = url.match(INSTAGRAM_POST_REGEX);
  if (match?.[1] && match?.[2]) {
    const type = match[1].toLowerCase() === 'reels' ? 'reel' : match[1].toLowerCase();
    return `https://www.instagram.com/${type}/${match[2]}/embed/`;
  }

  const cleanUrl = url.split(/[?#]/)[0].replace(/\/$/, '');
  return cleanUrl.endsWith('/embed') ? `${cleanUrl}/` : `${cleanUrl}/embed/`;
};

export const isFacebookUrl = (url?: string) =>
  !!url && /(facebook\.com|fb\.watch|fb\.gg)/i.test(url);

export const isFacebookShareUrl = (url?: string) =>
  !!url && /(?:facebook\.com\/share\/|fb\.watch\/|fb\.gg\/)/i.test(url);

export const isGoogleDriveUrl = (url?: string) =>
  !!url && /(drive\.google\.com)/i.test(url);

export const getFacebookEmbedUrl = (url: string) => {
  if (/\/(?:posts|photo|permalink\.php)/i.test(url)) {
    return `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(
      url,
    )}&show_text=true&width=500`;
  }
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
    url,
  )}&show_text=false&width=560`;
};

const MOBILE_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const FB_DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Resolves Instagram `/share/...` short links to their canonical `/reel/` or `/p/`
 * URL so MediaViewer can embed or extract the stream without external redirects.
 */
export const resolveInstagramShareUrl = async (rawUrl: string): Promise<string> => {
  if (!isInstagramShareUrl(rawUrl)) return rawUrl;
  try {
    const res = await fetch(rawUrl, {
      headers: { 'User-Agent': MOBILE_SAFARI_UA, Accept: 'text/html' },
    });
    if (res.url && isInstagramPostUrl(res.url)) {
      return res.url;
    }
    const html = await res.text();
    const canonMatch =
      html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ||
      html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i) ||
      html.match(/property=["']og:url["'][^>]+content=["']([^"']+)["']/i);
    if (canonMatch?.[1] && isInstagramPostUrl(canonMatch[1])) {
      return canonMatch[1].replace(/&amp;/g, '&');
    }
  } catch {
    // keep rawUrl fallback
  }
  return rawUrl;
};

const extractFacebookCanonicalUrl = (html: string, finalUrl?: string): string | null => {
  if (finalUrl && !isFacebookShareUrl(finalUrl) && isFacebookUrl(finalUrl)) {
    return finalUrl;
  }
  const canonicalMatch =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ||
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
  if (canonicalMatch?.[1] && !isFacebookShareUrl(canonicalMatch[1])) {
    return canonicalMatch[1].replace(/&amp;/g, '&');
  }
  const oembedMatch = html.match(/oembed_video\?url=([^"'&]+)/i);
  if (oembedMatch?.[1]) {
    try {
      const decoded = decodeURIComponent(oembedMatch[1]);
      if (isFacebookUrl(decoded) && !isFacebookShareUrl(decoded)) {
        return decoded;
      }
    } catch {
      // ignore malformed URL encoding
    }
  }
  const ogMatch = html.match(/property=["']og:url["'][^>]+content=["']([^"']+)["']/i);
  if (ogMatch?.[1] && !isFacebookShareUrl(ogMatch[1])) {
    return ogMatch[1].replace(/&amp;/g, '&');
  }
  return null;
};

const extractFacebookStreamFromHtml = (html: string): { videoUrl?: string; poster?: string } => {
  let videoUrl: string | undefined;
  const keys = [
    'hd_src',
    'browser_native_hd_url',
    'playable_url_quality_hd',
    'sd_src',
    'browser_native_sd_url',
    'playable_url',
  ];
  for (const key of keys) {
    const match = html.match(new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`));
    if (match?.[1]) {
      try {
        const decoded = JSON.parse(`"${match[1]}"`);
        if (typeof decoded === 'string' && /^https?:\/\//i.test(decoded)) {
          videoUrl = decoded;
          break;
        }
      } catch {
        // ignore unparseable escaped string
      }
    }
  }

  let poster: string | undefined;
  const posterMatch =
    html.match(/property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<img[^>]+class=["'][^"']*cover[^"']*["'][^>]+src=["']([^"']+)["']/i);
  if (posterMatch?.[1]) {
    poster = posterMatch[1].replace(/&amp;/g, '&');
  }

  return { videoUrl, poster };
};

/**
 * Resolves Facebook short share links (`/share/v/`, `/share/r/`, `fb.watch`) to
 * canonical video permalinks and extracts the direct MP4 stream when present so
 * Facebook submissions play in-app without "Video unavailable" errors.
 */
export const resolveFacebookMedia = async (
  rawUrl: string,
): Promise<{ canonicalUrl: string; embedUrl: string; videoUrl?: string; poster?: string }> => {
  let canonicalUrl = rawUrl;
  let lastHtml = '';

  if (isFacebookShareUrl(rawUrl)) {
    for (const ua of [MOBILE_SAFARI_UA, 'facebookexternalhit/1.1']) {
      try {
        const res = await fetch(rawUrl, {
          headers: { 'User-Agent': ua, Accept: 'text/html' },
        });
        const text = await res.text();
        lastHtml = text;
        const resolved = extractFacebookCanonicalUrl(text, res.url);
        if (resolved) {
          canonicalUrl = resolved;
          break;
        }
      } catch {
        // try fallback user agent
      }
    }
  }

  const fromShareHtml = lastHtml ? extractFacebookStreamFromHtml(lastHtml) : {};
  if (fromShareHtml.videoUrl) {
    return {
      canonicalUrl,
      embedUrl: isFacebookShareUrl(canonicalUrl)
        ? canonicalUrl
        : getFacebookEmbedUrl(canonicalUrl),
      ...fromShareHtml,
    };
  }

  const embedUrl = isFacebookShareUrl(canonicalUrl)
    ? canonicalUrl
    : getFacebookEmbedUrl(canonicalUrl);

  if (!isFacebookShareUrl(canonicalUrl)) {
    try {
      const pluginRes = await fetch(embedUrl, {
        headers: { 'User-Agent': FB_DESKTOP_UA, Accept: 'text/html' },
      });
      const pluginHtml = await pluginRes.text();
      const fromPlugin = extractFacebookStreamFromHtml(pluginHtml);
      if (fromPlugin.videoUrl) {
        return { canonicalUrl, embedUrl, ...fromPlugin };
      }
    } catch {
      // fall back to WebView embedUrl
    }
  }

  return { canonicalUrl, embedUrl };
};

export const getGoogleDrivePreviewUrl = (url: string) => {
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);

  if (match?.[1]) {
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  }

  const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);

  if (idMatch?.[1]) {
    return `https://drive.google.com/file/d/${idMatch[1]}/preview`;
  }

  return url;
};

/* -------------------- Google Docs -------------------- */

export const isGoogleDocsUrl = (url?: string) =>
  !!url &&
  /(docs\.google\.com\/(document|presentation|spreadsheets))/i.test(url);

export const getGoogleDocsEmbedUrl = (url?: string) => {
  if (!url) return '';

  // Already embedded
  if (url.includes('/preview') || url.includes('/embed')) {
    return url;
  }

  // Docs
  if (url.includes('/document/')) {
    return `${url.replace(/\/edit.*$/, '')}/preview`;
  }

  // Sheets
  if (url.includes('/spreadsheets/')) {
    return `${url.replace(/\/edit.*$/, '')}/preview`;
  }

  // Slides
  if (url.includes('/presentation/')) {
    return `${url.replace(/\/edit.*$/, '')}/embed`;
  }

  return url;
};

/* -------------------- Twitter / X -------------------- */

export const isTwitterUrl = (url?: string) =>
  !!url && /(twitter\.com|x\.com)/i.test(url);

export const getTwitterEmbedUrl = (url?: string) => {
  if (!url) return '';

  return `https://twitframe.com/show?url=${encodeURIComponent(url)}`;
};

/* -------------------- Vimeo -------------------- */

export const isVimeoUrl = (url?: string) =>
  !!url && /vimeo\.com/i.test(url);

export const getVimeoId = (url?: string) => {
  if (!url) return null;

  const match = url.match(
    /(?:vimeo\.com\/(?:video\/)?)(\d+)|player\.vimeo\.com\/video\/(\d+)/,
  );

  return match?.[1] || match?.[2] || null;
};

export const getVimeoEmbedUrl = (url?: string) => {
  const id = getVimeoId(url);

  return id ? `https://player.vimeo.com/video/${id}` : '';
};