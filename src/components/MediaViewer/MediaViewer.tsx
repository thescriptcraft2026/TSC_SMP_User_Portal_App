import React, { memo, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import FastImage from 'react-native-fast-image';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Video from 'react-native-video';
import YoutubePlayer from 'react-native-youtube-iframe';
import { WebView } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { themeColors } from '../../theme/colors';

import {
  getFacebookEmbedUrl,
  getGoogleDocsEmbedUrl,
  getGoogleDrivePreviewUrl,
  getInstagramEmbedUrl,
  getVimeoEmbedUrl,
  getYoutubeId,
  isFacebookUrl,
  isGoogleDocsUrl,
  isGoogleDriveUrl,
  isInstagramPostUrl,
  isInstagramShareUrl,
  isInstagramUrl,
  isTwitterUrl,
  isVideoUrl,
  isVimeoUrl,
  isYoutubeUrl,
  resolveFacebookMedia,
  resolveInstagramShareUrl,
} from './mediaUtils';

type Props = {
  url?: string;
  height?: number;
};

const YOUTUBE_PLAYER_BASE = 'https://lonelycpp.github.io/react-native-youtube-iframe/';

const shouldAllowYouTubeRequest = (request: ShouldStartLoadRequest) => {
  const rawUrl = request.url || '';
  if (rawUrl === 'about:blank' || rawUrl.startsWith('data:')) {
    return true;
  }
  if (rawUrl.startsWith(YOUTUBE_PLAYER_BASE)) {
    return true;
  }
  // Allow only the embedded player iframe load itself; block clicks out to
  // youtube.com/watch, youtu.be, or vnd.youtube:// app redirects.
  return /^https?:\/\/(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/embed\//i.test(
    rawUrl,
  );
};

const shouldAllowInstagramRequest = (
  request: ShouldStartLoadRequest,
  allowDirectPage = false,
) => {
  const rawUrl = request.url || '';
  if (
    rawUrl === 'about:blank' ||
    rawUrl.startsWith('data:') ||
    rawUrl.startsWith('blob:')
  ) {
    return true;
  }
  if (
    /^https?:\/\/(?:www\.)?instagram\.com\/(?:[^/?#]+\/)?(?:reel|p|tv)\/[A-Za-z0-9_-]+\/embed/i.test(
      rawUrl,
    )
  ) {
    return true;
  }
  if (
    allowDirectPage &&
    request.navigationType !== 'click' &&
    /^https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:[^/?#]+\/)?(?:reel|reels|p|tv)\/[A-Za-z0-9_-]+/i.test(
      rawUrl,
    )
  ) {
    return true;
  }
  // Allow background sub-frame assets only; block top-level or user-clicked
  // navigations out to instagram.com, instagram://, or intent://.
  if (request.isTopFrame === false && request.navigationType !== 'click') {
    return /^https?:\/\/(?:[^/]+\.)?(?:instagram\.com|cdninstagram\.com|fbcdn\.net|facebook\.com)\//i.test(
      rawUrl,
    );
  }
  if (__DEV__) {
    console.log('[MediaViewer] Blocked IG navigation:', rawUrl, {
      isTopFrame: request.isTopFrame,
      navigationType: request.navigationType,
    });
  }
  return false;
};

const shouldAllowEmbedSubRequest = (request: ShouldStartLoadRequest) => {
  const rawUrl = request.url || '';
  if (
    rawUrl === 'about:blank' ||
    rawUrl.startsWith('data:') ||
    rawUrl.startsWith('blob:')
  ) {
    return true;
  }
  if (!/^https?:\/\//i.test(rawUrl)) {
    return false;
  }
  return request.navigationType !== 'click';
};

const shouldAllowInAppModalRequest = (request: ShouldStartLoadRequest) => {
  const rawUrl = request.url || '';
  return rawUrl === 'about:blank' || /^https?:\/\//i.test(rawUrl);
};

const INSTAGRAM_PRELOAD_JS = `
  (function() {
    if (window.__tscIgPreloadInstalled) return;
    window.__tscIgPreloadInstalled = true;

    function extractUrlAfterKey(src, key) {
      var idx = src.indexOf(key);
      if (idx === -1) return null;
      var colon = src.indexOf(':', idx + key.length);
      if (colon === -1 || colon - idx > key.length + 6) return null;
      var q1 = src.indexOf('"', colon + 1);
      if (q1 === -1 || q1 - colon > 8) return null;
      var q2 = src.indexOf('"', q1 + 1);
      while (q2 !== -1 && src.charAt(q2 - 1) === '\\\\') {
        q2 = src.indexOf('"', q2 + 1);
      }
      if (q2 === -1) return null;
      try {
        var raw = src.slice(q1 + 1, q2);
        var val = JSON.parse('"' + raw + '"');
        if (val && (val.indexOf('https://') === 0 || val.indexOf('http://') === 0)) {
          return val;
        }
      } catch (e) {}
      return null;
    }

    function scanPayload(text) {
      if (!text || typeof text !== 'string' || window.__tscNetworkMp4) return;
      if (
        text.indexOf('video_versions') === -1 &&
        text.indexOf('video_url') === -1 &&
        text.indexOf('playable_url') === -1 &&
        text.indexOf('browser_native_') === -1
      ) {
        return;
      }

      var found = null;
      var vvIdx = text.indexOf('"video_versions"');
      if (vvIdx !== -1) {
        found = extractUrlAfterKey(text.slice(vvIdx, vvIdx + 1800), '"url"');
      }
      if (!found) found = extractUrlAfterKey(text, '"video_url"');
      if (!found) found = extractUrlAfterKey(text, '"browser_native_hd_url"');
      if (!found) found = extractUrlAfterKey(text, '"browser_native_sd_url"');
      if (!found) found = extractUrlAfterKey(text, '"playable_url"');

      if (found) {
        window.__tscNetworkMp4 = found;
        try {
          var posterEl = document.querySelector('img.EmbeddedMediaImage') || document.querySelector('img');
          var poster = posterEl ? (posterEl.getAttribute('src') || '') : '';
          window.ReactNativeWebView &&
            window.ReactNativeWebView.postMessage(
              'tsc:ig-mp4:' + JSON.stringify({ videoUrl: found, poster: poster }),
            );
        } catch (e) {}
      }
    }

    window.__tscScanIgPayload = scanPayload;

    if (typeof window.fetch === 'function') {
      var origFetch = window.fetch;
      window.fetch = function() {
        return origFetch.apply(this, arguments).then(function(res) {
          try {
            var u = (res && res.url) || '';
            if (u.indexOf('instagram.com') !== -1) {
              res.clone().text().then(scanPayload).catch(function() {});
            }
          } catch (e) {}
          return res;
        });
      };
    }

    if (window.XMLHttpRequest && window.XMLHttpRequest.prototype) {
      var origOpen = window.XMLHttpRequest.prototype.open;
      var origSend = window.XMLHttpRequest.prototype.send;
      window.XMLHttpRequest.prototype.open = function(method, url) {
        this.__tscUrl = url || '';
        return origOpen.apply(this, arguments);
      };
      window.XMLHttpRequest.prototype.send = function() {
        try {
          this.addEventListener('load', function() {
            try {
              if (
                typeof this.__tscUrl === 'string' &&
                (this.__tscUrl.indexOf('graphql') !== -1 ||
                  this.__tscUrl.indexOf('/api/') !== -1 ||
                  this.__tscUrl.indexOf('instagram.com') !== -1) &&
                (!this.responseType || this.responseType === 'text' || this.responseType === 'json')
              ) {
                var txt =
                  typeof this.responseText === 'string'
                    ? this.responseText
                    : this.response && typeof this.response === 'object'
                    ? JSON.stringify(this.response)
                    : '';
                scanPayload(txt);
              }
            } catch (e) {}
          });
        } catch (e) {}
        return origSend.apply(this, arguments);
      };
    }
  })();
  true;
`;

// Automatically switches Instagram's embed teaser into inline web playback,
// hides Instagram's top header / footer chrome once media is ready, and blocks
// external <a> clicks so tapping the video toggles playback inside the app.
const INSTAGRAM_EMBED_JS = `
  (function() {
    if (window.__tscIgLocked) return;
    window.__tscIgLocked = true;
    window.open = function() { return null; };

    var continueLabels = ['continue on web', 'continue in browser', 'continue on browser'];
    var ctaHideLabels = ['open instagram', 'watch this reel in the app', 'watch on instagram', 'view on instagram', 'watch more on instagram', 'sign up for instagram', 'watch in app', 'open app'];
    var chromeHideLabels = ['view profile', 'follow', 'view more on instagram', 'watch more on instagram', 'log in', 'sign up', 'sign up for instagram', 'log in to instagram'];
    var readySent = false;

    function notifyReady() {
      if (readySent) return;
      readySent = true;
      try {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage('tsc:ig-ready');
        }
      } catch (e) {}
    }

    function injectStyles() {
      try {
        if (document.getElementById('tsc-ig-clean')) return;
        var style = document.createElement('style');
        style.id = 'tsc-ig-clean';
        style.type = 'text/css';
        style.textContent = [
          'html, body { background: #000 !important; background-color: #000 !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; width: 100% !important; }',
          '.EmbedFrame, .Embed, main, article { width: 100% !important; background: #000 !important; background-color: #000 !important; border: 0 !important; box-shadow: none !important; margin: 0 !important; }',
          '.tsc-hide-chrome .Header, .tsc-hide-chrome .HeaderCta, .tsc-hide-chrome header, .tsc-hide-chrome nav, .tsc-hide-chrome footer, .tsc-hide-chrome [role="banner"], .tsc-hide-chrome .Footer, .tsc-hide-chrome .SocialProof, .tsc-hide-chrome .Feedback, .tsc-hide-chrome .Caption, .tsc-hide-chrome .CaptionComments, .tsc-hide-chrome .HoverCard { display: none !important; height: 0 !important; min-height: 0 !important; padding: 0 !important; margin: 0 !important; overflow: hidden !important; }',
          '.tsc-video-only video { width: 100vw !important; max-width: 100vw !important; max-height: 100vh !important; object-fit: contain !important; background: #000 !important; }'
        ].join('\\n');
        (document.head || document.documentElement).appendChild(style);
      } catch (e) {}
    }

    function getLabel(el) {
      return ((el && (el.innerText || el.textContent)) || '').trim().toLowerCase();
    }

    function findContinueButton() {
      var nodes = document.querySelectorAll('button, a, div[role="button"], span');
      for (var i = 0; i < nodes.length; i++) {
        if (continueLabels.indexOf(getLabel(nodes[i])) !== -1) {
          return nodes[i];
        }
      }
      return null;
    }

    function hideMatchingLabels(labels) {
      var nodes = document.querySelectorAll('a, button, div, span, p');
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (el.querySelector && el.querySelector('video, img, iframe')) continue;
        var txt = getLabel(el);
        if (labels.indexOf(txt) !== -1) {
          el.style.display = 'none';
        }
      }
    }

    function isolateVideoChrome(video) {
      try {
        var videoRect = video.getBoundingClientRect();
        if (!videoRect || videoRect.height < 80) return false;

        document.documentElement.classList.add('tsc-hide-chrome');
        document.documentElement.classList.add('tsc-video-only');

        // Re-measure after class-based hiding
        videoRect = video.getBoundingClientRect();

        // Hide any non-video siblings strictly above/below OR carrying Instagram UI chrome
        // (like/comment/share buttons, handle, caption, Sign up CTA) beside or over the video.
        var cur = video;
        while (cur && cur !== document.body && cur.parentElement) {
          var parent = cur.parentElement;
          var children = parent.children;
          for (var c = 0; c < children.length; c++) {
            var sib = children[c];
            if (sib === cur || sib.contains(video)) continue;
            if (sib.querySelector && sib.querySelector('video')) continue;
            var tag = sib.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK' || tag === 'META') continue;
            var r = sib.getBoundingClientRect();
            var hasUiChrome =
              ((sib.innerText || '').trim().length > 0) ||
              Boolean(
                sib.querySelector &&
                  sib.querySelector('svg, a, button, [role="button"], header, footer, nav'),
              );
            if (
              hasUiChrome ||
              (r && r.height > 0 && (r.bottom <= videoRect.top + 6 || r.top >= videoRect.bottom - 6))
            ) {
              sib.style.setProperty('display', 'none', 'important');
            }
          }
          parent.style.background = '#000';
          parent.style.border = '0';
          parent.style.boxShadow = 'none';
          parent.style.margin = '0';
          cur = parent;
        }

        if (!video.hasAttribute('controls')) {
          video.setAttribute('controls', 'controls');
          video.setAttribute('controlsList', 'nodownload');
          video.controls = true;
        }
        hideMatchingLabels(chromeHideLabels);
        return true;
      } catch (e) {
        return false;
      }
    }

    function extractEmbedVideoData() {
      try {
        var posterEl = document.querySelector('img.EmbeddedMediaImage') || document.querySelector('img');
        var poster = posterEl ? (posterEl.getAttribute('src') || '') : '';

        if (window.__tscNetworkMp4) {
          return { videoUrl: window.__tscNetworkMp4, poster: poster };
        }

        var liveVideo = document.querySelector('video');
        if (liveVideo) {
          var srcNode = liveVideo.querySelector('source');
          var liveSrc = liveVideo.currentSrc || liveVideo.src || (srcNode ? srcNode.src : '');
          if (liveSrc && (liveSrc.indexOf('http://') === 0 || liveSrc.indexOf('https://') === 0)) {
            return { videoUrl: liveSrc, poster: poster };
          }
        }

        var html = document.documentElement ? document.documentElement.innerHTML : '';
        if (typeof window.__tscScanIgPayload === 'function') {
          window.__tscScanIgPayload(html);
          if (window.__tscNetworkMp4) {
            return { videoUrl: window.__tscNetworkMp4, poster: poster };
          }
        }
        var markers = ['\\\\"video_url\\\\":\\\\"', '"video_url":"'];
        for (var i = 0; i < markers.length; i++) {
          var mk = markers[i];
          var idx = html.indexOf(mk);
          if (idx === -1) continue;
          var start = idx + mk.length;
          var endMk = mk.indexOf('\\\\"') === 0 ? '\\\\"' : '"';
          var end = html.indexOf(endMk, start);
          if (end === -1) continue;
          var raw = html.slice(start, end);
          var decoded = JSON.parse('"' + raw + '"');
          if (decoded && decoded.indexOf('\\\\') !== -1) {
            try { decoded = JSON.parse('"' + decoded + '"'); } catch (e2) {}
          }
          if (decoded) {
            decoded = decoded.split('\\\\/').join('/');
          }
          if (decoded && (decoded.indexOf('http://') === 0 || decoded.indexOf('https://') === 0)) {
            return { videoUrl: decoded, poster: poster };
          }
        }
      } catch (e) {}
      return null;
    }

    function cleanEmbedUI() {
      try {
        injectStyles();

        var extracted = extractEmbedVideoData();
        if (extracted && extracted.videoUrl && !window.__tscMp4Sent) {
          window.__tscMp4Sent = true;
          try {
            if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
              window.ReactNativeWebView.postMessage('tsc:ig-mp4:' + JSON.stringify(extracted));
            }
          } catch (e) {}
        }

        var btn = findContinueButton();
        if (btn && !btn.dataset.tscClicked) {
          btn.dataset.tscClicked = '1';
          try {
            btn.click();
            btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
          } catch (e) {}
        }

        var videos = document.querySelectorAll('video');
        for (var v = 0; v < videos.length; v++) {
          videos[v].setAttribute('playsinline', '');
          videos[v].setAttribute('webkit-playsinline', '');
        }

        hideMatchingLabels(ctaHideLabels);

        var primaryVideo = videos[0];
        if (primaryVideo && isolateVideoChrome(primaryVideo)) {
          notifyReady();
          return;
        }

        // Photo post or fallback card where Continue on web is not present:
        // still hide header/footer chrome safely without touching the image/message.
        if (!btn) {
          var imgs = document.querySelectorAll('img');
          if (imgs.length > 1) {
            document.documentElement.classList.add('tsc-hide-chrome');
          }
        }
      } catch (e) {}
    }

    document.addEventListener('click', function(e) {
      var target = e.target;
      var anchor = target && target.closest ? target.closest('a') : null;
      var button = target && target.closest ? target.closest('button, [role="button"]') : null;
      var clickedLabel = getLabel(anchor || button || target);

      if (continueLabels.indexOf(clickedLabel) !== -1) {
        return;
      }

      if (anchor) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        var video = document.querySelector('video');
        if (video) {
          if (video.paused) {
            video.muted = false;
            video.play().catch(function() {});
          } else {
            video.pause();
          }
          return;
        }

        var continueBtn = findContinueButton();
        if (continueBtn) {
          continueBtn.click();
        }
      }
    }, true);

    var attempts = 0;
    var timer = setInterval(function() {
      attempts++;
      cleanEmbedUI();
      var lowerPath = (location.pathname || '').toLowerCase();
      if (
        attempts === 6 &&
        lowerPath.indexOf('/embed') !== -1 &&
        (lowerPath.indexOf('/reel/') !== -1 ||
          lowerPath.indexOf('/reels/') !== -1 ||
          lowerPath.indexOf('/tv/') !== -1) &&
        !document.querySelector('video') &&
        !findContinueButton() &&
        !extractEmbedVideoData()
      ) {
        try {
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage('tsc:ig-no-embed-video');
        } catch (e) {}
      }
      if (attempts >= 6) {
        notifyReady();
      }
      if (attempts >= 25) {
        clearInterval(timer);
      }
    }, 350);

    if (!window.__tscIgObserver && typeof MutationObserver !== 'undefined') {
      var obsPending = false;
      window.__tscIgObserver = new MutationObserver(function() {
        if (obsPending) return;
        obsPending = true;
        setTimeout(function() {
          obsPending = false;
          cleanEmbedUI();
        }, 120);
      });
      var obsTarget = document.body || document.documentElement;
      if (obsTarget) {
        window.__tscIgObserver.observe(obsTarget, { childList: true, subtree: true });
      }
    }

    setTimeout(cleanEmbedUI, 250);
  })();
  true;
`;

const EMBED_DARK_CHROME_JS = `
  (function() {
    window.open = function() { return null; };
    try {
      var s = document.createElement('style');
      s.textContent = 'html, body { background: #000 !important; background-color: #000 !important; margin: 0 !important; padding: 0 !important; }';
      (document.head || document.documentElement).appendChild(s);
    } catch (e) {}
  })();
  true;
`;

const getHostLabel = (uri: string) => {
  try {
    return new URL(uri).hostname.replace(/^www\./, '');
  } catch {
    return uri;
  }
};

const MediaViewer = ({ url, height = 220 }: Props) => {
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const [paused, setPaused] = useState(true);
  const [loading, setLoading] = useState(true);
  const [inAppUrl, setInAppUrl] = useState<string | null>(null);
  const [modalLoading, setModalLoading] = useState(true);
  const [igVideoData, setIgVideoData] = useState<{
    videoUrl: string;
    poster?: string;
  } | null>(null);
  const [igVideoFailed, setIgVideoFailed] = useState(false);
  const [resolvedIgUrl, setResolvedIgUrl] = useState<string | null>(null);
  const [fbMedia, setFbMedia] = useState<{
    canonicalUrl: string;
    embedUrl: string;
    videoUrl?: string;
    poster?: string;
  } | null>(null);
  const [fbVideoFailed, setFbVideoFailed] = useState(false);
  const igRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const trimmed = (url || '').trim();
  const normalizedUrl = trimmed
    ? trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`
    : '';

  // Reset loading and add safety timeout to prevent infinite spinners
  useEffect(() => {
    if (!normalizedUrl) return;
    let cancelled = false;
    setLoading(true);
    setIgVideoData(null);
    setIgVideoFailed(false);
    setResolvedIgUrl(null);
    setFbMedia(null);
    setFbVideoFailed(false);

    if (isInstagramUrl(normalizedUrl) && isInstagramShareUrl(normalizedUrl)) {
      resolveInstagramShareUrl(normalizedUrl)
        .then(res => {
          if (!cancelled) {
            setResolvedIgUrl(res);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResolvedIgUrl(normalizedUrl);
          }
        });
    }

    if (isFacebookUrl(normalizedUrl)) {
      resolveFacebookMedia(normalizedUrl)
        .then(res => {
          if (!cancelled) {
            setFbMedia(res);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setFbMedia({
              canonicalUrl: normalizedUrl,
              embedUrl: getFacebookEmbedUrl(normalizedUrl),
            });
          }
        });
    }

    const timer = setTimeout(() => {
      setLoading(false);
    }, 6000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (igRevealTimerRef.current) {
        clearTimeout(igRevealTimerRef.current);
        igRevealTimerRef.current = null;
      }
    };
  }, [normalizedUrl]);

  if (!normalizedUrl) {
    return null;
  }

  const openInApp = (targetUrl: string) => {
    setModalLoading(true);
    setInAppUrl(targetUrl);
  };

  const renderInAppModal = () => (
    <Modal
      visible={Boolean(inAppUrl)}
      animationType="slide"
      onRequestClose={() => setInAppUrl(null)}
    >
      <View
        style={[
          styles.modalContainer,
          { paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}
      >
        <View style={styles.modalHeader}>
          <Text numberOfLines={1} style={styles.modalTitle}>
            {inAppUrl ? getHostLabel(inAppUrl) : ''}
          </Text>
          <TouchableOpacity
            onPress={() => setInAppUrl(null)}
            style={styles.modalCloseBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        {inAppUrl ? (
          <View style={styles.modalWebWrap}>
            <WebView
              source={{ uri: inAppUrl }}
              style={styles.modalWebView}
              javaScriptEnabled
              domStorageEnabled
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              setSupportMultipleWindows={false}
              onShouldStartLoadWithRequest={shouldAllowInAppModalRequest}
              onLoadStart={() => setModalLoading(true)}
              onLoadEnd={() => setModalLoading(false)}
              onError={() => setModalLoading(false)}
            />
            {modalLoading && (
              <View style={styles.loader}>
                <ActivityIndicator size="large" color={themeColors.primary} />
              </View>
            )}
          </View>
        ) : null}
      </View>
    </Modal>
  );

  const isImageUrl = (uri: string) =>
    /\.(jpg|jpeg|png|gif|bmp|webp|svg|avif)$/i.test(uri.split('?')[0]);

  // ------------------------
  // IMAGE
  // ------------------------
  if (isImageUrl(normalizedUrl)) {
    return (
      <View style={[styles.container, { height: 450 }]}>
        <FastImage
          source={{ uri: normalizedUrl }}
          style={styles.image}
          resizeMode={FastImage.resizeMode.cover}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onError={() => setLoading(false)}
        />

        {loading && (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={themeColors.primary} />
          </View>
        )}
      </View>
    );
  }

  // ------------------------
  // YOUTUBE
  // ------------------------
  if (isYoutubeUrl(normalizedUrl)) {
    const videoId = getYoutubeId(normalizedUrl);

    if (videoId) {
      return (
        <View style={[styles.container, { height }]}>
          <YoutubePlayer
            height={height}
            play={!paused}
            videoId={videoId}
            onReady={() => setLoading(false)}
            onError={() => setLoading(false)}
            initialPlayerParams={{
              controls: true,
              rel: false,
            }}
            webViewProps={{
              allowsInlineMediaPlayback: true,
              mediaPlaybackRequiresUserAction: false,
              allowsFullscreenVideo: true,
              setSupportMultipleWindows: false,
              onShouldStartLoadWithRequest: shouldAllowYouTubeRequest,
            }}
          />

          {loading && (
            <View style={styles.loader}>
              <ActivityIndicator size="large" color={themeColors.primary} />
            </View>
          )}
        </View>
      );
    }

    // Fallback if no specific videoId (e.g. channel URL or generic youtube.com)
    return (
      <>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.linkCard}
          onPress={() => openInApp(normalizedUrl)}
        >
          <View style={styles.iconBox}>
            <Text style={[styles.iconText, { color: '#ff0000' }]}>▶</Text>
          </View>

          <View style={styles.linkContent}>
            <Text style={styles.linkTitle}>View YouTube Link</Text>
            <Text style={styles.linkDomain}>youtube.com · Opens in app</Text>
            <Text numberOfLines={1} style={styles.linkUrl}>
              {normalizedUrl}
            </Text>
          </View>
        </TouchableOpacity>
        {renderInAppModal()}
      </>
    );
  }

  const renderExtractedNativeVideo = (
    videoUrl: string,
    poster: string | undefined,
    onError: () => void,
  ) => (
    <View style={styles.instagramContainer}>
      <Video
        source={{ uri: videoUrl }}
        poster={
          poster
            ? { source: { uri: poster }, resizeMode: 'contain' }
            : undefined
        }
        style={styles.video}
        resizeMode="contain"
        paused={!isFocused}
        controls
        repeat={false}
        onLoad={() => setLoading(false)}
        onBuffer={({ isBuffering }) => setLoading(isBuffering)}
        onError={onError}
      />
      {loading && (
        <View pointerEvents="none" style={styles.loader}>
          <ActivityIndicator size="large" color={themeColors.primary} />
        </View>
      )}
    </View>
  );

  // ------------------------
  // INSTAGRAM
  // ------------------------
  if (isInstagramUrl(normalizedUrl)) {
    if (isInstagramShareUrl(normalizedUrl) && !resolvedIgUrl) {
      return (
        <View style={styles.instagramContainer}>
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={themeColors.primary} />
          </View>
        </View>
      );
    }

    const igTargetUrl = resolvedIgUrl || normalizedUrl;
    if (isInstagramPostUrl(igTargetUrl)) {
      const webUrl = getInstagramEmbedUrl(igTargetUrl);
      const directReelUrl = webUrl.replace(/embed\/?$/i, '');
      const activeIgUrl = igVideoFailed ? directReelUrl : webUrl;
      if (igVideoData?.videoUrl && !igVideoFailed) {
        return renderExtractedNativeVideo(
          igVideoData.videoUrl,
          igVideoData.poster,
          () => {
            setIgVideoFailed(true);
            setLoading(false);
          },
        );
      }

      return (
        <View style={styles.instagramContainer}>
          <WebView
            key={activeIgUrl}
            source={{ uri: activeIgUrl }}
            style={styles.instagramWebView}
            javaScriptEnabled
            domStorageEnabled
            thirdPartyCookiesEnabled
            sharedCookiesEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            setSupportMultipleWindows={false}
            scrollEnabled={false}
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            injectedJavaScriptBeforeContentLoaded={INSTAGRAM_PRELOAD_JS}
            injectedJavaScript={INSTAGRAM_EMBED_JS}
            onShouldStartLoadWithRequest={req =>
              shouldAllowInstagramRequest(req, igVideoFailed)
            }
            onMessage={event => {
              const payload = event.nativeEvent.data;
              if (payload === 'tsc:ig-no-embed-video') {
                setLoading(true);
                setIgVideoFailed(true);
                return;
              }
              if (typeof payload === 'string' && payload.startsWith('tsc:ig-mp4:')) {
                try {
                  const parsed = JSON.parse(payload.slice(11));
                  if (parsed?.videoUrl) {
                    if (parsed.videoUrl === igVideoData?.videoUrl && igVideoFailed) {
                      return;
                    }
                    if (igRevealTimerRef.current) {
                      clearTimeout(igRevealTimerRef.current);
                      igRevealTimerRef.current = null;
                    }
                    setIgVideoFailed(false);
                    setIgVideoData(parsed);
                    setLoading(true);
                    return;
                  }
                } catch {}
              }
              if (payload === 'tsc:ig-ready') {
                if (igRevealTimerRef.current) {
                  clearTimeout(igRevealTimerRef.current);
                  igRevealTimerRef.current = null;
                }
                setLoading(false);
              }
            }}
            onLoadEnd={() => {
              if (igRevealTimerRef.current) {
                clearTimeout(igRevealTimerRef.current);
              }
              igRevealTimerRef.current = setTimeout(() => {
                setLoading(false);
              }, 1800);
            }}
            onError={() => setLoading(false)}
          />
          {loading && (
            <View pointerEvents="none" style={styles.loader}>
              <ActivityIndicator size="large" color={themeColors.primary} />
            </View>
          )}
        </View>
      );
    }

    return (
      <>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.linkCard}
          onPress={() => openInApp(normalizedUrl)}
        >
          <View style={styles.iconBox}>
            <Text style={styles.iconText}>📸</Text>
          </View>

          <View style={styles.linkContent}>
            <Text style={styles.linkTitle}>View Instagram Link</Text>
            <Text style={styles.linkDomain}>instagram.com · Opens in app</Text>
            <Text numberOfLines={1} style={styles.linkUrl}>
              {normalizedUrl}
            </Text>
          </View>
        </TouchableOpacity>
        {renderInAppModal()}
      </>
    );
  }

  // ------------------------
  // FACEBOOK (supports /share/v/, /share/r/, fb.watch, /reel/, /videos/)
  // ------------------------
  if (isFacebookUrl(normalizedUrl)) {
    if (!fbMedia) {
      return (
        <View style={styles.instagramContainer}>
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={themeColors.primary} />
          </View>
        </View>
      );
    }

    if (fbMedia.videoUrl && !fbVideoFailed) {
      return renderExtractedNativeVideo(
        fbMedia.videoUrl,
        fbMedia.poster,
        () => {
          setFbVideoFailed(true);
          setLoading(false);
        },
      );
    }

    return (
      <View style={styles.instagramContainer}>
        <WebView
          key={fbMedia.embedUrl}
          source={{ uri: fbMedia.embedUrl }}
          style={styles.instagramWebView}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          setSupportMultipleWindows={false}
          injectedJavaScript={EMBED_DARK_CHROME_JS}
          onShouldStartLoadWithRequest={shouldAllowEmbedSubRequest}
          startInLoadingState
          onLoadEnd={() => setLoading(false)}
          onError={() => setLoading(false)}
          renderLoading={() => (
            <View style={styles.loader}>
              <ActivityIndicator size="large" color={themeColors.primary} />
            </View>
          )}
        />
      </View>
    );
  }

  // ------------------------
  // WEBVIEW URLS (Google Drive, Docs, Vimeo)
  // ------------------------
  let webUrl: string | null = null;
  let webHeight = 500;

  if (isGoogleDriveUrl(normalizedUrl)) {
    webUrl = getGoogleDrivePreviewUrl(normalizedUrl);
  } else if (isGoogleDocsUrl(normalizedUrl)) {
    webUrl = getGoogleDocsEmbedUrl(normalizedUrl);
    webHeight = 420;
  } else if (isVimeoUrl(normalizedUrl)) {
    webUrl = getVimeoEmbedUrl(normalizedUrl);
    webHeight = height;
  }

  if (webUrl) {
    return (
      <View style={{ height: webHeight, borderRadius: 12, overflow: 'hidden' }}>
        <WebView
          source={{ uri: webUrl }}
          style={{
            height: webHeight,
            borderRadius: 12,
          }}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={shouldAllowEmbedSubRequest}
          startInLoadingState
          onLoadEnd={() => setLoading(false)}
          onError={() => setLoading(false)}
          renderLoading={() => (
            <View style={styles.loader}>
              <ActivityIndicator size="large" color={themeColors.primary} />
            </View>
          )}
        />
      </View>
    );
  }

  // ------------------------
  // TWITTER / X
  // ------------------------
  if (isTwitterUrl(normalizedUrl)) {
    const host = getHostLabel(normalizedUrl);

    return (
      <>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.linkCard}
          onPress={() => openInApp(normalizedUrl)}
        >
          <View style={styles.iconBox}>
            <Text style={styles.iconText}>𝕏</Text>
          </View>

          <View style={styles.linkContent}>
            <Text style={styles.linkTitle}>View Post on X</Text>
            <Text style={styles.linkDomain}>{host} · Opens in app</Text>
            <Text numberOfLines={1} style={styles.linkUrl}>
              {normalizedUrl}
            </Text>
          </View>
        </TouchableOpacity>
        {renderInAppModal()}
      </>
    );
  }

  // ------------------------
  // DIRECT VIDEO FILES (.mp4, .mov, .m4v, .m3u8, etc.)
  // ------------------------
  if (isVideoUrl(normalizedUrl)) {
    return (
      <TouchableOpacity
        activeOpacity={0.9}
        style={[styles.videoWrapper, { height }]}
        onPress={() => setPaused(!paused)}
      >
        <Video
          source={{ uri: normalizedUrl }}
          style={styles.video}
          paused={paused}
          resizeMode="cover"
          repeat
          onLoad={() => setLoading(false)}
          onLoadStart={() => setLoading(true)}
          onError={() => setLoading(false)}
          onBuffer={({ isBuffering }) => setLoading(isBuffering)}
        />

        {loading && (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={themeColors.primary} />
          </View>
        )}
      </TouchableOpacity>
    );
  }

  // ------------------------
  // GENERIC WEBSITE / CONTENT LINK CARD
  // ------------------------
  const host = getHostLabel(normalizedUrl);

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.9}
        style={styles.linkCard}
        onPress={() => openInApp(normalizedUrl)}
      >
        <View style={styles.iconBox}>
          <Text style={styles.iconText}>🌐</Text>
        </View>

        <View style={styles.linkContent}>
          <Text numberOfLines={1} style={styles.linkTitle}>
            {host}
          </Text>
          <Text style={styles.linkDomain}>Opens in app</Text>
          <Text numberOfLines={1} style={styles.linkUrl}>
            {normalizedUrl}
          </Text>
        </View>
      </TouchableOpacity>
      {renderInAppModal()}
    </>
  );
};

export default memo(MediaViewer);

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
  },

  image: {
    width: '100%',
    height: '100%',
  },

  videoWrapper: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
  },

  video: {
    ...StyleSheet.absoluteFillObject,
  },

  loader: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },

  linkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#2E3A47',
    backgroundColor: '#0E1116',
    padding: 16,
    minHeight: 90,
  },

  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#1B222C',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },

  iconText: {
    fontSize: 24,
    color: themeColors.white,
  },

  linkContent: {
    flex: 1,
  },

  linkTitle: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
  },

  linkDomain: {
    color: '#A0A7B4',
    marginTop: 2,
    fontSize: 13,
  },

  linkUrl: {
    color: '#6EA8FF',
    marginTop: 4,
    fontSize: 13,
  },

  modalContainer: {
    flex: 1,
    backgroundColor: '#0E1116',
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#2E3A47',
    backgroundColor: '#0E1116',
  },

  modalTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    marginRight: 12,
  },

  modalCloseBtn: {
    padding: 4,
  },

  modalWebWrap: {
    flex: 1,
    backgroundColor: '#000',
  },

  modalWebView: {
    flex: 1,
    backgroundColor: '#000',
  },

  instagramContainer: {
    height: 500,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000',
  },

  instagramWebView: {
    height: 500,
    borderRadius: 12,
    backgroundColor: '#000',
  },
});
