import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import FastImage from 'react-native-fast-image';
import LinearGradient from 'react-native-linear-gradient';

import { themeColors } from '../../../../theme/colors';
import { Fonts } from '../../../../constants/Fonts';

import BookMark from '../../../../assets/SVG/BookMark';
import Chat from '../../../../assets/SVG/Chat';
import UserPlus from '../../../../assets/SVG/UserPlus';
import CheckTwo from '../../../../assets/SVG/CheckTwo';
import Handshake from '../../../../assets/SVG/Handshake';
import Ionicons from '@react-native-vector-icons/ionicons';
import Star from '../../../../assets/SVG/Star';
import Like from '../../../../assets/SVG/Like';
import EyeTwo from '../../../../assets/SVG/EyeTwo';
import Vote from '../../../../assets/SVG/Vote';

import {
  useEmojiReaction,
  ReactionType,
} from '../../../../hooks/useEmojiReaction';
import { formatCount } from '../../../../utils/date';
import {
  responsiveFont,
  responsiveHeight,
  responsiveWidth,
} from '../../../../utils/responsive';
import Heart from '../../../../assets/SVG/Heart';

export type BookConnectionState = 'none' | 'requested' | 'incoming' | 'accepted';

type Props = {
  image: string;
  width?: number;
  height: number;
  ribbonText: string;
  onPress?: () => void;
  bookmarked?: boolean;
  onBookmark?: () => void;
  onMessage?: () => void;
  onFollow?: () => void;
  onConnect?: () => void;
  isFollowing?: boolean;
  isConnected?: boolean;
  connectionState?: BookConnectionState;
  showCreatorActions?: boolean;
  likes?: number | any;
  votes?: number | any;
  rating?: string;
  title?: string;
  author?: string;
  views?: number | any;

  handleLike?: (reaction?: ReactionType) => void;

  isLiked?: any;
  marginRight?: number;

  emoji_type?: ReactionType;

  reactionPopupVisible?: boolean;
  onOpenReaction?: () => void;
  onCloseReaction?: () => void;
};

const BookCard = ({
  image,
  width,
  height,
  ribbonText,
  onPress,
  bookmarked = false,
  onBookmark,
  onMessage,
  onFollow,
  onConnect,
  isFollowing = false,
  isConnected = false,
  connectionState,
  showCreatorActions = false,
  likes,
  votes = 0,
  rating,
  title,
  author,
  views,
  handleLike,
  isLiked,
  marginRight,
  emoji_type,

  reactionPopupVisible = false,
  onOpenReaction,
  onCloseReaction,
}: Props) => {
  const formattedRating = rating ? `${Number(rating).toFixed(1)}` : '0/5';

  const [imageError, setImageError] = useState(false);
  const showReactions = reactionPopupVisible;
  const resolvedConnectionState: BookConnectionState =
    connectionState ?? (isConnected ? 'accepted' : 'none');


  const {
    reactions,
    showReactions: _,
    submitReaction,
    handleLongPress: hookHandleLongPress,
    closeReactions: hookCloseReactions,
  } = useEmojiReaction({
    onSubmit: async reaction => {
      handleLike?.(reaction);
    },
  });

  const handleLongPress = () => {
    if (!showReactions) {
      onOpenReaction?.();
    }
  };

  const closeReactions = () => {
    onCloseReaction?.();
  };

  const handleReactionSubmit = (reaction: ReactionType) => {
    submitReaction(reaction);
    closeReactions();
  };



  return (
    <View style={{ position: 'relative' }}>
      <TouchableOpacity
        style={[styles.card, { height, width, marginRight }]}
        activeOpacity={0.9}
        onPress={() => {
          // Close reactions if open when pressing outside
          if (showReactions) {
            closeReactions();
          }
          onPress?.();
        }}
      >
        {/* IMAGE */}
        <View style={styles.imageWrapper}>
          <FastImage
            source={
              imageError || !image
                ? require('../../../../assets/images/book-1.png')
                : { uri: image, priority: FastImage.priority.high }
            }
            style={styles.image}
            resizeMode="cover"
            onError={() => setImageError(true)}
          />
        </View>

        {/* GRADIENT */}
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.8)']}
          style={styles.gradient}
        />

        {showCreatorActions && (
          <View style={styles.creatorActionStack}>
            {/* 1. FOLLOW (Gold circle, black UserPlus icon) */}
            <TouchableOpacity
              accessibilityLabel={isFollowing ? 'Following creator' : 'Follow creator'}
              accessibilityRole="button"
              style={[
                styles.creatorActionButton,
                isFollowing
                  ? styles.creatorActionButtonFollowing
                  : styles.creatorActionButtonPrimary,
              ]}
              onPress={onFollow}
            >
              {isFollowing ? (
                <CheckTwo size={15} color={themeColors.primary} />
              ) : (
                <UserPlus size={16} color="#000000" />
              )}
            </TouchableOpacity>

            {/* 2. MESSAGE (Dark circle, solid white filled envelope) */}
            <TouchableOpacity
              accessibilityLabel="Message creator"
              accessibilityRole="button"
              style={[styles.creatorActionButton, styles.creatorActionButtonDark]}
              onPress={onMessage}
            >
              <Chat size={15} color={themeColors.white} filled />
            </TouchableOpacity>

            {/* 3. CONNECT (Gold circle, black Handshake icon) */}
            <TouchableOpacity
              accessibilityLabel={
                resolvedConnectionState === 'accepted'
                  ? 'Connected'
                  : resolvedConnectionState === 'incoming'
                    ? 'Accept connection'
                    : resolvedConnectionState === 'requested'
                      ? 'Connection requested'
                      : 'Connect with creator'
              }
              accessibilityRole="button"
              style={[
                styles.creatorActionButton,
                resolvedConnectionState === 'accepted'
                  ? styles.creatorActionButtonAccepted
                  : resolvedConnectionState === 'incoming'
                    ? styles.creatorActionButtonIncoming
                    : resolvedConnectionState === 'requested'
                      ? styles.creatorActionButtonRequested
                      : styles.creatorActionButtonPrimary,
              ]}
              onPress={onConnect}
            >
              {resolvedConnectionState === 'accepted' ? (
                <Handshake size={16} color="#34D399" />
              ) : resolvedConnectionState === 'incoming' ? (
                <CheckTwo size={15} color={themeColors.white} />
              ) : resolvedConnectionState === 'requested' ? (
                <Ionicons
                  name="time-outline"
                  size={16}
                  color={themeColors.primary as string}
                />
              ) : (
                <Handshake size={16} color="#000000" />
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* BADGE */}
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{ribbonText}</Text>
        </View>

        {/* REACTION PICKER */}
        {showReactions && (
          <>
            <Pressable
              style={StyleSheet.absoluteFillObject}
              onPress={closeReactions}
            />
            <View style={styles.reactionContainer}>
              {reactions.map(item => (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.8}
                  onPress={() => handleReactionSubmit(item.id as ReactionType)}
                >
                  <FastImage
                    source={item.active}
                    style={styles.reactionIcon}
                    resizeMode="contain"
                  />
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        {/* BOTTOM */}
        <View style={styles.bottomContainer}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>

          <View style={styles.authorRow}>
            <Text style={[styles.author, { flex: 1 }]} numberOfLines={1}>
              By {author}
            </Text>
            {onBookmark ? (
              <TouchableOpacity
                style={styles.bookmarkBtn}
                onPress={onBookmark}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel={
                  bookmarked ? 'Remove bookmark' : 'Bookmark book'
                }
                accessibilityRole="button"
              >
                {bookmarked ? (
                  <BookMark
                    width={responsiveWidth(4)}
                    height={responsiveWidth(4)}
                    color={themeColors.primary}
                    bookmarked
                  />
                ) : (
                  <BookMark
                    width={responsiveWidth(4)}
                    height={responsiveWidth(4)}
                    color="#fff"
                  />
                )}
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.likeBadge}>
            {/* VOTES */}
            <View style={styles.row}>
              <Vote size={responsiveWidth(3.2)} />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={styles.likeText}
              >
                {formatCount(votes ?? 0)}
              </Text>
            </View>

            {/* RATING */}
            <View style={styles.row}>
              <Star
                size={responsiveWidth(3.2)}
                filled
                color={themeColors.primary}
                fillColor={themeColors.primary}
              />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={styles.likeText}
              >
                {formattedRating}
              </Text>
            </View>

            {/* LIKE */}
            <TouchableOpacity
              onPress={() => {
                if (!showReactions) {
                  handleLike?.();
                }
              }}
              onLongPress={handleLongPress}
              delayLongPress={200}
              activeOpacity={0.8}
              style={styles.row}
            >
              {isLiked ? (
                <FastImage
                  source={
                    emoji_type === 'Love'
                      ? require('../../../../assets/Likes/heart_eyes.png')
                      : emoji_type === 'Claps'
                        ? require('../../../../assets/Likes/clap.png')
                        : emoji_type === 'Laugh'
                          ? require('../../../../assets/Likes/joy.png')
                          : emoji_type === 'Joy'
                            ? require('../../../../assets/Likes/partying_face.png')
                            : require('../../../../assets/Likes/heart.png')
                  }
                  style={{
                    width: responsiveWidth(3.5),
                    height: responsiveWidth(3.5),
                  }}
                  resizeMode="contain"
                />
              ) : (
                <Heart size={responsiveWidth(3.2)} color={themeColors.white} />
              )}

              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={styles.likeText}
              >
                {formatCount(likes ?? 0)}
              </Text>
            </TouchableOpacity>

            {/* VIEWS */}
            <View style={styles.row}>
              <EyeTwo size={responsiveWidth(3.5)} color={themeColors.white} />

              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={styles.likeText}
              >
                {formatCount(views ?? 0)}
              </Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    </View>
  );
};

export default BookCard;

const styles = StyleSheet.create({
  card: {
    borderRadius: responsiveWidth(4),
    backgroundColor: themeColors.card2,
    overflow: 'hidden',
    position: 'relative',
  },

  imageWrapper: {
    padding: responsiveWidth(0.8),
    height: '100%',
    borderRadius: responsiveWidth(4),
  },

  image: {
    width: '100%',
    height: '100%',
    borderRadius: responsiveWidth(4),
  },

  gradient: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    height: '45%',
  },

  heart: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    padding: responsiveWidth(1.6),
    borderRadius: responsiveWidth(6),
  },

  creatorActionStack: {
    position: 'absolute',
    top: responsiveHeight(1.2),
    right: responsiveWidth(2.5),
    alignItems: 'center',
    gap: responsiveHeight(0.65),
  },

  creatorActionButton: {
    width: responsiveWidth(8.2),
    height: responsiveWidth(8.2),
    borderRadius: responsiveWidth(4.1),
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 3,
    elevation: 4,
  },

  creatorActionButtonPrimary: {
    backgroundColor: themeColors.primary,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
  },

  creatorActionButtonDark: {
    backgroundColor: 'rgba(15, 20, 28, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },

  creatorActionButtonFollowing: {
    backgroundColor: 'rgba(15, 20, 28, 0.9)',
    borderWidth: 1,
    borderColor: themeColors.primary,
  },

  creatorActionButtonRequested: {
    backgroundColor: 'rgba(15, 20, 28, 0.9)',
    borderWidth: 1,
    borderColor: themeColors.primary,
  },

  creatorActionButtonIncoming: {
    backgroundColor: '#16A34A',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },

  creatorActionButtonAccepted: {
    backgroundColor: 'rgba(16, 185, 129, 0.24)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.75)',
  },

  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveWidth(1.5),
    marginTop: responsiveHeight(0.2),
  },

  bookmarkBtn: {
    padding: responsiveWidth(0.6),
    alignItems: 'center',
    justifyContent: 'center',
  },

  badge: {
    position: 'absolute',
    top: responsiveHeight(1.2),
    left: responsiveWidth(2.5),
    backgroundColor: themeColors.primary,
    paddingHorizontal: responsiveWidth(2.2),
    paddingVertical: responsiveHeight(0.35),
    borderRadius: responsiveWidth(1.8),
  },

  badgeText: {
    color: '#000',
    fontSize: responsiveFont(8),
    fontFamily: Fonts.SemiBold,
  },

  bottomContainer: {
    position: 'absolute',
    bottom: responsiveHeight(1),
    left: responsiveWidth(3),
    right: responsiveWidth(3),
  },

  title: {
    color: '#fff',
    fontSize: responsiveFont(14),
    fontFamily: Fonts.Bold,
  },

  author: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: responsiveFont(10),
    marginTop: responsiveHeight(0.2),
    fontFamily: Fonts.Regular,
  },

  likeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',

    backgroundColor: 'rgba(0,0,0,0.72)',

    paddingHorizontal: responsiveWidth(1.8),
    paddingVertical: responsiveHeight(0.65),

    borderRadius: responsiveWidth(3),

    marginTop: responsiveHeight(0.8),
    gap: responsiveWidth(1),
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 1,
    minWidth: 0,
  },

  likeText: {
    color: '#fff',
    fontSize: responsiveFont(9),
    marginLeft: responsiveWidth(0.7),
    fontFamily: Fonts.Medium,
    includeFontPadding: false,
  },

  reactionContainer: {
    position: 'absolute',
    bottom: responsiveHeight(5),
    left: responsiveWidth(3),

    flexDirection: 'row',
    alignItems: 'center',

    backgroundColor: '#111',

    paddingHorizontal: responsiveWidth(3.2),
    paddingVertical: responsiveHeight(0.8),

    borderRadius: responsiveWidth(10),

    gap: responsiveWidth(2.5),

    zIndex: 999,

    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: {
      width: 0,
      height: 4,
    },

    elevation: 10,
  },

  reactionIcon: {
    width: responsiveWidth(5),
    height: responsiveWidth(5),
  },
});
