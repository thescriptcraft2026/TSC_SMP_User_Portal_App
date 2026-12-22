import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
  Animated,
} from 'react-native';
import { themeColors } from '../../theme/colors';
import { Fonts } from '../../constants/Fonts';
import { useLikeAnimation } from '../../hooks/useLikeAnimation';
import { LikeParticles } from '../Like/LikeParticles';

type ActionItemType = {
  icon: React.ReactNode;
  activeIcon?: React.ReactNode;
  label?: string | any;
  title?: string;
  onPress?: () => void;
  isLike?: boolean; // 👈 NEW
  liked?: boolean; // 👈 NEW
  emoji_type?: any;
  onLongPress?: () => void; // 👈 NEW (optional)
  disabled?: boolean;
};

type Props = {
  items: ActionItemType[];
  backgroundColor?: any;
  variant?: 'default' | 'floating'; // 👈 NEW
  style?: any; // 👈 allow override
};

const ActionBar = ({
  items,
  backgroundColor,
  variant = 'default',
  style,
}: Props) => {
  const isDark = true;
  const isDense = items.length >= 5;

  const { likeScale, particleAnims, animateLike, animateParticles } =
    useLikeAnimation();

  return (
    <View
      style={[
        styles.container,

        variant === 'floating' && styles.floatingContainer, // 👈 NEW

        isDense &&
          (variant === 'floating'
            ? styles.floatingDenseContainer
            : styles.denseContainer),

        {
          backgroundColor:
            backgroundColor ?? (isDark ? themeColors.card2 : themeColors.white),
        },

        style, // 👈 external override
      ]}
    >
      {items.map((item, index) => {
        const isLike = item.isLike;

        return (
          <React.Fragment key={index}>
            <View style={{ flex: 1, alignItems: 'center', minWidth: 0 }}>
              <TouchableOpacity
                style={[
                  styles.item,
                  isDense && styles.denseItem,
                  {
                    opacity: item.disabled ? 0.5 : 1,
                  },
                ]}
                activeOpacity={0.8}
                disabled={item.disabled}
                delayLongPress={200}
                onLongPress={() => {
                  if (item.disabled) return;

                  item.onLongPress?.();
                }}
                onPress={() => {
                  if (item.disabled) return;

                  item.onPress?.();

                  if (isLike) {
                    requestAnimationFrame(() => {
                      animateLike();
                      animateParticles();
                    });
                  }
                }}
              >
                {/* ❤️ LIKE ITEM */}
                {isLike ? (
                  <View
                    style={{
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                    }}
                  >
                    {/* 🔥 icon */}
                    <Animated.View
                      style={{
                        transform: [{ scale: likeScale }],
                        zIndex: 5,
                      }}
                    >
                      {!!item.liked ? (
                        item.emoji_type === 'Love' ? (
                          <Animated.Image
                            source={require('../../assets/Likes/heart_eyes.png')}
                            style={{ width: 18, height: 18 }}
                          />
                        ) : item.emoji_type === 'Claps' ? (
                          <Animated.Image
                            source={require('../../assets/Likes/clap.png')}
                            style={{ width: 18, height: 18 }}
                          />
                        ) : item.emoji_type === 'Laugh' ? (
                          <Animated.Image
                            source={require('../../assets/Likes/joy.png')}
                            style={{ width: 18, height: 18 }}
                          />
                        ) : item.emoji_type === 'Joy' ? (
                          <Animated.Image
                            source={require('../../assets/Likes/partying_face.png')}
                            style={{ width: 18, height: 18 }}
                          />
                        ) : (
                          <Animated.Image
                            source={require('../../assets/Likes/heart.png')}
                            style={{ width: 18, height: 18 }}
                          />
                        )
                      ) : (
                        typeof item.icon === 'string' || typeof item.icon === 'number' ? (
                          <Text style={styles.text}>{item.icon}</Text>
                        ) : (
                          item.icon
                        )
                      )}
                    </Animated.View>
                  </View>
                ) : typeof item.icon === 'string' || typeof item.icon === 'number' ? (
                  <Text style={styles.text}>{item.icon}</Text>
                ) : (
                  item.icon
                )}

                {item.label !== undefined && item.label !== null && (
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    style={[
                      styles.text,
                      { color: isDark ? themeColors.white : themeColors.black },
                    ]}
                  >
                    {item.label}
                  </Text>
                )}
              </TouchableOpacity>
              {!!item.title && (
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={[
                    styles.titleText,
                    {
                      color: isDark ? 'rgba(255,255,255,0.72)' : '#666',
                    },
                  ]}
                >
                  {item.title}
                </Text>
              )}
            </View>

            {index !== items.length - 1 && <View style={styles.divider} />}
          </React.Fragment>
        );
      })}
    </View>
  );
};

export default ActionBar;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    overflow: 'visible', // 🔥 ADD THIS
    zIndex: 10,
  },

  floatingContainer: {
    marginTop: -24,
    marginHorizontal: 18,
    borderRadius: 26,
    paddingVertical: 8,
    paddingHorizontal: 10,
    zIndex: 10,
    elevation: 6,
  },

  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    overflow: 'visible', // 🔥 ADD THIS
  },

  denseContainer: {
    paddingHorizontal: 6,
  },

  floatingDenseContainer: {
    marginHorizontal: 14,
    paddingHorizontal: 6,
  },

  denseItem: {
    gap: 3,
  },

  text: {
    fontSize: 12,
    fontFamily: Fonts.Bold,
  },

  titleText: {
    fontSize: 11,
    marginTop: 2,
    textAlign: 'center',
    fontFamily: Fonts.Regular,
  },

  divider: {
    width: 1,
    height: 22,
    backgroundColor: 'rgba(150,150,150,0.3)',
  },
});
