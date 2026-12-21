import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';

import FastImage from 'react-native-fast-image';
import LinearGradient from 'react-native-linear-gradient';
import ArrowUpRight from '../../../assets/SVG/ArrowUpRight';
import { themeColors } from '../../../theme/colors';
import { Fonts } from '../../../constants/Fonts';
import User from '../../../assets/SVG/User';

const FALLBACK_IMAGE = require('../../../assets/images/fallback.png');

type Props = {
  url: string;
  title: string;
  subtitle: string;
  view?: any;
  votesCount?: number | null;
  type: string;
  bookmarked?: boolean;
  isOwnEntry?: boolean;
  onSaved?: () => void;
  onPress?: () => void;
  user?: any;
};

const SubmissionCard = ({
  url,
  title,
  subtitle,
  type,
  bookmarked,
  isOwnEntry = false,
  onSaved,
  onPress,
  user,
}: Props) => {
  const scale = useRef(new Animated.Value(1)).current;
  const likeScale = useRef(new Animated.Value(1)).current;
  const isDark = true;
  const { height: windowHeight } = useWindowDimensions();
  const cardHeight = Math.round(Math.min(Math.max(windowHeight * 0.36, 270), 340));
  const [imageError, setImageError] = useState(false);

  const trimmedUrl = typeof url === 'string' ? url.trim() : '';
  const hasRemoteImage =
    Boolean(trimmedUrl) &&
    trimmedUrl.toLowerCase() !== 'null' &&
    trimmedUrl.toLowerCase() !== 'undefined' &&
    !imageError;

  useEffect(() => {
    setImageError(false);
  }, [url]);

  const handleImageError = useCallback(() => {
    setImageError(prev => (prev ? prev : true));
  }, []);

  /* ---------------- THEME ---------------- */
  const colors = useMemo(() => {
    return {
      textPrimary: '#FFFFFF',
      textSecondary: '#BBBBBB',

      glassBg: isDark ? 'rgba(20,20,20,0.65)' : 'rgba(255,255,255,0.80)',

      ratingBg: isDark ? 'rgba(255,255,255,0.1)' : '#FFFFFF',

      ratingText: isDark ? '#FFF' : '#111',

      bookmarkBg: isDark ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.7)',
    };
  }, [isDark]);

  /* ---------------- ANIMATION ---------------- */
  const handlePressIn = () => {
    Animated.spring(scale, { toValue: 0.96, useNativeDriver: true }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start();
  };

  const handleSaved = () => {
    Animated.sequence([
      Animated.timing(likeScale, {
        toValue: 1.3,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.spring(likeScale, { toValue: 1, useNativeDriver: true }),
    ]).start();

    onSaved?.(); // 🔥 let parent handle state
  };

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{ scale }],
          backgroundColor: isDark ? '#0f0f10' : themeColors.white,
        },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
      >
        <View style={[styles.card, { height: cardHeight }]}>
          {/* Layer 1: Blurred AspectFill ambient backdrop + dark scrim */}
          {hasRemoteImage && (
            <Image
              source={{ uri: trimmedUrl }}
              style={styles.ambientImage}
              resizeMode="cover"
              blurRadius={Platform.OS === 'ios' ? 22 : 16}
              onError={hasRemoteImage ? handleImageError : undefined}
            />
          )}
          <View style={styles.ambientDarkOverlay} pointerEvents="none" />

          {/* Layer 2: Uncropped AspectFit foreground image */}
          <FastImage
            source={hasRemoteImage ? { uri: trimmedUrl } : FALLBACK_IMAGE}
            style={styles.foregroundImage}
            resizeMode={FastImage.resizeMode.contain}
            onError={hasRemoteImage ? handleImageError : undefined}
            defaultSource={FALLBACK_IMAGE}
          />

          {/* GRADIENT (IMPORTANT FOR DARK MODE READABILITY) */}
          <LinearGradient
            colors={
              isDark
                ? ['transparent', 'rgba(0,0,0,0.7)']
                : ['transparent', 'rgba(0,0,0,0.4)']
            }
            style={styles.gradient}
          />

          {/* Layer 3: Overlay badge preserved above both image layers */}
          {isOwnEntry && (
            <View style={styles.yourEntryBadge}>
              <Text style={styles.yourEntryText}>Your Entry</Text>
            </View>
          )}

          {/* CONTENT */}
          <View style={[styles.content, { backgroundColor: colors.glassBg }]}>
            {/* LEFT TEXT */}
            <View style={{ flex: 1, marginRight: 10 }}>
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                >
                  <User
                    size={14}
                    color={isDark ? themeColors.gray : themeColors.gray}
                  />
                  <Text style={[{ color: colors.textPrimary }]}>{user}</Text>
                </View>
              </View>
              <Text
                style={[styles.title, { color: colors.textPrimary }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {title}
              </Text>

              <Text
                style={[styles.subtitle, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                {subtitle}
              </Text>
            </View>

            <View
              style={[
                styles.arrowContainer,
                { borderColor: isDark ? themeColors.white : themeColors.black },
              ]}
            >
              <ArrowUpRight
                size={22}
                color={isDark ? themeColors.white : themeColors.black}
              />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

export default SubmissionCard;

/* ---------------- STYLES ---------------- */

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 10,
    padding: 3,
    borderRadius: 20,
    // iOS shadow
    shadowColor: '#000',
    shadowOpacity: 0.09,
    shadowRadius: 8,

    // Android
    elevation: 1,
  },

  card: {
    width: '100%',
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#000000',
    // iOS shadow
    shadowColor: '#000',
    shadowOpacity: 0.09,
    shadowRadius: 8,

    // Android
    elevation: 1,
  },

  ambientImage: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.35,
  },

  ambientDarkOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },

  foregroundImage: {
    width: '100%',
    height: '100%',
  },

  gradient: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    height: '65%',
    zIndex: 2,
  },

  bookmark: {
    position: 'absolute',
    top: 0,
    right: 15,
    padding: 3,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },

  content: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    right: 6,
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    zIndex: 4,
  },

  title: {
    fontSize: 24,
    fontFamily: Fonts.Bold,
    lineHeight: 26,
    letterSpacing: 0.3,
    marginTop: 4,
  },

  subtitle: {
    fontSize: 12,
    fontFamily: Fonts.SemiBold,
  },

  yourEntryBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(255, 184, 0, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    zIndex: 5,
  },

  yourEntryText: {
    color: '#000',
    fontSize: 11,
    fontFamily: Fonts.Bold,
  },

  arrowContainer: {
    borderWidth: 1,
    borderRadius: 100,
    padding: 4,
  },
});
