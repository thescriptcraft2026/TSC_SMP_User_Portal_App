import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { themeColors } from '../../../theme/colors';
import Star from '../../../assets/SVG/Star';
import Vote from '../../../assets/SVG/Vote';
import Heart from '../../../assets/SVG/Heart';
import EyeTwo from '../../../assets/SVG/EyeTwo';
import { Fonts } from '../../../constants/Fonts';
import Avatar from '../../../components/Avatar/Avatar';
import { formatCount } from '../../../utils/date';
import CreatorInlineActions from '../../../components/CreatorInlineActions';

type ParticipantCardProps = {
  item: any;
  index: number;
  onPress?: () => void;
  showRankDelta?: boolean;
  rankOverride?: number | string;
  showActions?: boolean;
};

/**
 * Renders a unified leaderboard / winner row with rank, optional rank delta,
 * creator identity, inline social actions below @username, and vote stats.
 */
export const ParticipantCard = ({
  item,
  index,
  onPress,
  showRankDelta = true,
  rankOverride,
  showActions = true,
}: ParticipantCardProps) => {
  const isDark = true;
  const bg = isDark ? themeColors.card2 : '#F7F7F7';
  const textPrimary = isDark ? '#fff' : '#111';
  const textSecondary = isDark ? '#aaa' : '#666';
  const rank = rankOverride ?? item?.rank ?? item?.position ?? index + 1;

  const creator = item?.user || item;
  const username = creator?.user_name || creator?.username;
  const rawRankChange = item?.rank_change;
  const hasRankChange =
    showRankDelta && rawRankChange !== null && rawRankChange !== undefined;
  const rankChange = Number(rawRankChange);

  const votesCount = Number(item?.ratings_count ?? 0);
  const likesCount = Number(item?.likes_count ?? 0);
  const viewsCount = Number(item?.views ?? 0);
  const voteLabel = votesCount === 1 ? 'vote' : 'votes';
  const likesLabel = likesCount === 1 ? 'like' : 'likes';
  const viewsLabel = viewsCount === 1 ? 'view' : 'views';
  const avgRatingText = Number(item?.avg_rating ?? 0).toFixed(1);

  return (
    <View style={[styles.card, { backgroundColor: bg }]}>
      <View style={styles.topRow}>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.rankCol}
          onPress={onPress}
        >
          <Text style={styles.rankText}>#{rank}</Text>
          {hasRankChange && !Number.isNaN(rankChange) && (
            <Text
              style={[
                styles.deltaText,
                rankChange > 0
                  ? styles.deltaUp
                  : rankChange < 0
                    ? styles.deltaDown
                    : styles.deltaFlat,
              ]}
            >
              {rankChange > 0
                ? `▲ +${rankChange}`
                : rankChange < 0
                  ? `▼ ${rankChange}`
                  : '—'}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onPress}
          style={styles.avatarTouchable}
        >
          <Avatar
            uri={creator?.profile_photo_path}
            name={creator?.name}
            size={36}
          />
        </TouchableOpacity>

        <View style={styles.contentCol}>
          <TouchableOpacity activeOpacity={0.85} onPress={onPress}>
            <Text
              style={[styles.name, { color: textPrimary }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {creator?.name || 'Unknown'}
            </Text>

            {!!username && (
              <Text style={styles.username} numberOfLines={1} ellipsizeMode="tail">
                @{username}
              </Text>
            )}
          </TouchableOpacity>

          {showActions && !!creator && (
            <CreatorInlineActions
              creator={creator}
              compact
              style={styles.actionsRow}
            />
          )}
        </View>
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPress}
        style={styles.footerRow}
      >
        {!!item?.title && (
          <Text
            style={[styles.titleTwo, { color: textSecondary }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {item.title}
          </Text>
        )}

        <View style={styles.statsLine}>
          <View style={styles.statChip}>
            <Vote size={14} />
            <Text style={[styles.statsText, { color: textPrimary }]}>
              {formatCount(votesCount)} {voteLabel}
            </Text>
          </View>
          <Text style={[styles.statSep, { color: textSecondary }]}>•</Text>
          <View style={styles.statChip}>
            <Star
              size={11}
              filled
              color={themeColors.primary}
              fillColor={themeColors.primary}
            />
            <Text style={[styles.statsText, { color: textPrimary }]}>
              {avgRatingText} rated
            </Text>
          </View>
          <Text style={[styles.statSep, { color: textSecondary }]}>•</Text>
          <View style={styles.statChip}>
            <Heart size={11} color={textSecondary} />
            <Text style={[styles.statsText, { color: textSecondary }]}>
              {formatCount(likesCount)} {likesLabel}
            </Text>
          </View>
          <Text style={[styles.statSep, { color: textSecondary }]}>•</Text>
          <View style={styles.statChip}>
            <EyeTwo size={13} color={textSecondary} />
            <Text style={[styles.statsText, { color: textSecondary }]}>
              {formatCount(viewsCount)} {viewsLabel}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: 16,
    marginBottom: 8,
  },

  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },

  rankCol: {
    minWidth: 34,
    alignItems: 'center',
    paddingTop: 2,
  },

  rankText: {
    fontSize: 15,
    fontFamily: Fonts.Bold,
    color: themeColors.primary,
  },

  deltaText: {
    fontSize: 10,
    fontFamily: Fonts.Bold,
    marginTop: 2,
  },

  deltaUp: {
    color: '#22C55E',
  },

  deltaDown: {
    color: '#EF4444',
  },

  deltaFlat: {
    color: '#888888',
  },

  avatarTouchable: {
    paddingTop: 2,
  },

  contentCol: {
    flex: 1,
    minWidth: 0,
  },

  name: {
    fontSize: 15,
    fontFamily: Fonts.Bold,
  },

  username: {
    fontSize: 12,
    color: '#8E8E93',
    fontFamily: Fonts.Regular,
    marginTop: 1,
  },

  actionsRow: {
    marginTop: 6,
    marginBottom: 2,
  },

  footerRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },

  titleTwo: {
    fontSize: 12,
    fontFamily: Fonts.Medium,
  },

  statsLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },

  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  statSep: {
    fontSize: 11,
  },

  statsText: {
    fontSize: 11,
    fontFamily: Fonts.Medium,
  },
});
