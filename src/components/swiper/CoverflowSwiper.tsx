import React, { useRef, useState, useEffect, useMemo } from 'react';
import {
  View,
  StyleSheet,
  Dimensions,
  Animated,
  FlatList,
  Text,
  TouchableOpacity,
} from 'react-native';
import FastImage from 'react-native-fast-image';
import { ChevronRight, Ticket } from 'lucide-react-native';
import { themeColors } from '../../theme/colors';
import { Fonts } from '../../constants/Fonts';

const { width } = Dimensions.get('window');

export type CoverflowItem = {
  id?: string | number;
  poster: string | number;
  link?: string | null;
};

type Props = {
  data: CoverflowItem[];
  title?: string;
  description?: string;
  cardWidth?: number;
  cardHeight?: number;
  spacing?: number;
  autoPlayInterval?: number;
  autoPlay?: boolean;
  showEnrollButton?: boolean;
  buttonLabel?: string;
  onBannerPress?: (item: CoverflowItem) => void;
};

export default function CoverflowSwiper({
  data = [],
  title,
  description,
  cardWidth = width * 0.8,
  cardHeight = 160,
  spacing = 0,
  autoPlayInterval = 3000,
  autoPlay = true,
  showEnrollButton = false,
  buttonLabel = 'ENROLL NOW',
  onBannerPress,
}: Props) {
  const ITEM_SIZE = cardWidth + spacing * 2;
  const isSingle = data.length === 1;

  const scrollX = useRef(new Animated.Value(0)).current;
  const flatListRef = useRef<FlatList>(null);

  const indexRef = useRef(isSingle ? 0 : 1);
  const [index, setIndex] = useState(isSingle ? 0 : 1);

  /** ♾ Loop Data */
  const loopData = useMemo(() => {
    if (!data?.length) return [];
    if (data.length === 1) return data;

    return [data[data.length - 1], ...data, data[0]];
  }, [data]);

  useEffect(() => {
    const initial = data.length <= 1 ? 0 : 1;
    indexRef.current = initial;
    setIndex(initial);
  }, [data.length]);

  /** 🔁 Auto Play */
  useEffect(() => {
    if (!autoPlay || data.length <= 1) return;

    const timer = setInterval(() => {
      scrollTo(indexRef.current + 1);
    }, autoPlayInterval);

    return () => clearInterval(timer);
  }, [autoPlay, autoPlayInterval, data.length]);

  const scrollTo = (i: number, animated = true) => {
    const safeIndex =
      data.length <= 1
        ? 0
        : Math.max(0, Math.min(i, loopData.length - 1));

    flatListRef.current?.scrollToOffset({
      offset: safeIndex * ITEM_SIZE,
      animated,
    });

    const normalizedIndex =
      data.length > 1 && safeIndex === loopData.length - 1
        ? 1
        : data.length > 1 && safeIndex === 0
          ? data.length
          : safeIndex;

    indexRef.current = normalizedIndex;
    setIndex(normalizedIndex);
  };

  /** ♾ Infinite Loop */
  const onMomentumEnd = (e: any) => {
    if (data.length <= 1) return;

    let i = Math.round(e.nativeEvent.contentOffset.x / ITEM_SIZE);

    if (i === 0) {
      i = data.length;
      scrollTo(i, false);
      return;
    }

    if (i === loopData.length - 1) {
      i = 1;
      scrollTo(i, false);
      return;
    }

    indexRef.current = i;
    setIndex(i);
  };

  const renderItem = ({ item, index: i }: { item: CoverflowItem; index: number }) => {
    const inputRange = [
      (i - 1) * ITEM_SIZE,
      i * ITEM_SIZE,
      (i + 1) * ITEM_SIZE,
    ];

    const scale = isSingle
      ? 1
      : scrollX.interpolate({
          inputRange,
          outputRange: [0.82, 1, 0.82],
          extrapolate: 'clamp',
        });

    const isCenter = isSingle || i === index;
    const canPress = !!item?.link && !!onBannerPress;
    const imageSource =
      typeof item?.poster === 'string' ? { uri: item.poster } : item?.poster;

    return (
      <Animated.View
        style={[
          styles.card,
          {
            width: cardWidth,
            height: cardHeight,
            marginHorizontal: spacing,
            transform: [{ scale }],
          },
        ]}
      >
        <TouchableOpacity
          activeOpacity={canPress ? 0.9 : 1}
          disabled={!canPress}
          onPress={() => canPress && onBannerPress?.(item)}
          style={styles.cardTouchable}
        >
          <FastImage
            source={imageSource}
            style={styles.image}
            resizeMode={FastImage.resizeMode.cover}
          />
          {showEnrollButton && isCenter && !!item?.link && (
            <TouchableOpacity
              style={styles.enrollButtonWrap}
              activeOpacity={0.8}
              onPress={() => onBannerPress?.(item)}
            >
              <View style={styles.enrollButtonOuter}>
                <View style={styles.enrollButtonInner}>
                  <Ticket size={14} color="#241604" strokeWidth={2.2} />
                  <Text style={styles.enrollButtonText}>{buttonLabel}</Text>
                  <ChevronRight size={14} color="#241604" strokeWidth={2.75} />
                </View>
              </View>
            </TouchableOpacity>
          )}
        </TouchableOpacity>
      </Animated.View>
    );
  };

  if (!data?.length) {
    return null;
  }

  return (
    <View>
      <View style={styles.header}>
        {!!title && (
          <Text style={styles.heading}>
            {title}
          </Text>
        )}

        {!!description && (
          <Text style={styles.description}>
            {description}
          </Text>
        )}
      </View>
      <View
        style={[
          styles.container,
          {
            height: cardHeight + 20,
          },
        ]}
      >

        <Animated.FlatList
          ref={flatListRef}
          data={loopData}
          horizontal
          bounces={false}
          pagingEnabled={false}
          snapToInterval={ITEM_SIZE}
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          scrollEnabled={data.length > 1}
          initialScrollIndex={isSingle ? 0 : 1}
          keyExtractor={(item, i) => `coverflow-${item?.id || 'item'}-${i}`}
          getItemLayout={(_, i) => ({
            length: ITEM_SIZE,
            offset: ITEM_SIZE * i,
            index: i,
          })}
          contentContainerStyle={{
            paddingHorizontal: (width - cardWidth) / 2 - spacing,
          }}
          onMomentumScrollEnd={onMomentumEnd}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { x: scrollX } } }],
            {
              useNativeDriver: true,
            },
          )}
          scrollEventThrottle={16}
          renderItem={renderItem}
        />

        {/* Pagination */}
        {data.length > 1 && (
          <View style={styles.dots}>
            {data.map((_, i) => (
              <View
                key={i}
                style={[styles.dot, i === index - 1 && styles.activeDot]}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },

  card: {
    borderRadius: 20,
    overflow: 'hidden',
  },

  cardTouchable: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },

  image: {
    width: '100%',
    height: '100%',
  },

  enrollButtonWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 12,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
  },

  enrollButtonOuter: {
    padding: 2.5,
    borderRadius: 999,
    backgroundColor: '#d49b27',
    shadowColor: '#eb9d08',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 6,
  },

  enrollButtonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#f5cc66',
    borderWidth: 1,
    borderColor: 'rgba(255, 248, 214, 0.75)',
  },

  enrollButtonText: {
    color: '#241604',
    fontSize: 11,
    fontFamily: Fonts.Bold,
    letterSpacing: 0.9,
  },

  dots: {
    flexDirection: 'row',
    marginTop: 10,
  },

  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: themeColors.gray,
    marginHorizontal: 4,
  },

  activeDot: {
    width: 30,
    backgroundColor: themeColors.primary,
  },

  header: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },

  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    // marginTop: 10,
  },
  badgeText: {
    color: '#E5E5E5',
    fontSize: 12,
    letterSpacing: 1.5,
    fontFamily: Fonts.SemiBold,
  },

  line: {
    width: 70,
    height: 1,
    backgroundColor: '#444',
    marginLeft: 10,
  },

  heading: {
    color: '#FFF',
    fontSize: 32,
    fontFamily: Fonts.Bold,
    // marginTop: 12,
    textTransform: "capitalize"
  },

  description: {
    color: '#9A9A9A',
    fontSize: 14,
    lineHeight: 22,
    // marginTop: 10,
    fontFamily: Fonts.Regular,
  },
});
