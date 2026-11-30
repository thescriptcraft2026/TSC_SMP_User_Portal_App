import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  Dimensions,
  ImageBackground,
  Platform,
  ScrollView,
  TouchableOpacity,
  Linking,
} from 'react-native';

import { Fonts } from '../../../constants/Fonts';
import { handleDeepLink } from '../../../utils/handleDeepLink';

const { width } = Dimensions.get('window');

const CARD_WIDTH = Platform.OS === 'ios' ? width * 0.4 : width * 0.35;
const CARD_HEIGHT = 80;
const GAP = 6;

export type PartnerItem = {
  id?: string | number;
  image: string;
  link?: string | null;
};

type Props = {
  data?: PartnerItem[];
  title?: string;
  description?: string;
  cardWidth?: number;
  cardHeight?: number;
  gap?: number;
  cardBackground?: any;
  onPartnerPress?: (item: PartnerItem) => void;
};

const OurPartners = ({
  data = [],
  title = 'Our Trusted\nAssociated Partners',
  description = `A powerful alliance of creative forces delivering cinematic excellence through trusted collaborations and shared vision.`,
  cardWidth = CARD_WIDTH,
  cardHeight = CARD_HEIGHT,
  gap = GAP,
  cardBackground = require('../../../assets/images/PartnerImgs/cardBg.png'),
  onPartnerPress,
}: Props) => {
  const scrollRef = useRef<ScrollView>(null);
  const scrollXRef = useRef(0);
  const [isPaused, setIsPaused] = useState(false);

  const shouldLoop = data.length >= 5;
  const displayData = useMemo(
    () => (shouldLoop ? [...data, ...data] : data),
    [data, shouldLoop],
  );

  const contentWidth = (cardWidth + gap) * data.length;

  useEffect(() => {
    if (!shouldLoop || isPaused || contentWidth <= 0) return;

    const stepPx = 1.2;
    const interval = setInterval(() => {
      scrollXRef.current += stepPx;
      if (scrollXRef.current >= contentWidth) {
        scrollXRef.current = 0;
      }
      scrollRef.current?.scrollTo({
        x: scrollXRef.current,
        animated: false,
      });
    }, 16);

    return () => clearInterval(interval);
  }, [shouldLoop, isPaused, contentWidth]);

  if (!data.length) return null;

  const handlePress = (item: PartnerItem) => {
    if (onPartnerPress) {
      onPartnerPress(item);
      return;
    }

    const link = item?.link?.trim();
    if (!link) return;

    const isExternalUrl =
      /^https?:\/\//i.test(link) &&
      !/^https?:\/\/([a-z0-9-]+\.)*thescriptcraft\.com(\/|$)/i.test(link);

    if (isExternalUrl) {
      Linking.openURL(link).catch(err =>
        console.log('Failed to open partner link:', err),
      );
      return;
    }

    handleDeepLink(link);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
      </View>

      {!!description && <Text style={styles.description}>{description}</Text>}

      <View style={styles.sliderWrapper}>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          contentContainerStyle={styles.scrollContent}
          onScroll={e => {
            scrollXRef.current = e.nativeEvent.contentOffset.x;
          }}
          onTouchStart={() => setIsPaused(true)}
          onTouchEnd={() => setIsPaused(false)}
          onScrollBeginDrag={() => setIsPaused(true)}
          onScrollEndDrag={() => setIsPaused(false)}
          onMomentumScrollEnd={() => setIsPaused(false)}
        >
          {displayData.map((item, index) => {
            const hasLink = !!item?.link?.trim();
            return (
              <TouchableOpacity
                key={`${item.id ?? index}-${index}`}
                activeOpacity={hasLink ? 0.85 : 1}
                disabled={!hasLink}
                delayPressIn={0}
                pressRetentionOffset={{ top: 30, left: 30, bottom: 30, right: 30 }}
                onPress={() => hasLink && handlePress(item)}
              >
                <ImageBackground
                  source={cardBackground}
                  resizeMode="stretch"
                  style={[
                    styles.card,
                    {
                      width: cardWidth,
                      height: cardHeight,
                      marginRight: gap,
                    },
                  ]}
                >
                  <Image
                    source={
                      item.image
                        ? { uri: item.image }
                        : require('../../../assets/images/fallback.png')
                    }
                    resizeMode="contain"
                    style={styles.logo}
                  />
                </ImageBackground>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
};

export default OurPartners;

const styles = StyleSheet.create({
  container: {
    paddingVertical: 30,
  },

  header: {
    paddingHorizontal: 20,
  },

  title: {
    color: '#fff',
    fontSize: 38,
    lineHeight: 48,
    fontFamily: Fonts.Bold,
  },

  description: {
    color: '#B0B0B0',
    fontSize: 16,
    lineHeight: 28,
    fontFamily: Fonts.Regular,
    paddingHorizontal: 20,
    width: '90%',
  },

  sliderWrapper: {
    marginTop: 40,
  },

  scrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
  },

  card: {
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    borderRadius: 15,
  },

  logo: {
    width: '80%',
    height: '80%',
  },
});
