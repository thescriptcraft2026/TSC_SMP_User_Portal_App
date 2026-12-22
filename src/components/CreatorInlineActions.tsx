import React, { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import Ionicons from '@react-native-vector-icons/ionicons';

import Chat from '../assets/SVG/Chat';
import UserPlus from '../assets/SVG/UserPlus';
import CheckTwo from '../assets/SVG/CheckTwo';
import { themeColors } from '../theme/colors';
import { Fonts } from '../constants/Fonts';
import { connect, follow, unFollow } from '../redux/slices/profileSlice';
import { acceptConnection, withdrawConnection } from '../redux/slices/connectionSlice';
import { useToast } from './Toast/ToastProvider';

type ConnectionState = 'none' | 'requested' | 'incoming' | 'accepted';

type Props = {
  creator: any;
  currentUserId?: string | number;
  onRefresh?: () => void;
  style?: any;
  showConnect?: boolean;
  compact?: boolean;
};

const deriveFollowing = (creator: any): boolean =>
  creator?.isFollowing === 1 ||
  creator?.isFollowing === true ||
  creator?.is_following === 1 ||
  creator?.is_following === true;

const deriveConnectionState = (
  creator: any,
  connStatus: any,
  viewerId?: string | number,
): ConnectionState => {
  const statusObj = connStatus ?? creator?.connectionStatus;
  const rawStatus = String(
    statusObj?.status ?? creator?.connection_status ?? '',
  ).toLowerCase();

  if (rawStatus === 'accepted' || rawStatus === 'connected') {
    return 'accepted';
  }
  if (rawStatus === 'pending' || rawStatus === 'requested') {
    if (
      statusObj?.receiver_id != null &&
      viewerId != null &&
      String(statusObj.receiver_id) === String(viewerId)
    ) {
      return 'incoming';
    }
    return 'requested';
  }
  if (creator?.isConnected === 1 || creator?.isConnected === true) {
    return 'accepted';
  }
  return 'none';
};

/**
 * Shared Follow, Message, and Connect action row styled & behaved like Web
 * (AuthorActionButtons + CustomConnect), rendered cleanly below @username.
 */
const CreatorInlineActions = ({
  creator,
  currentUserId,
  onRefresh,
  style,
  showConnect = true,
  compact = false,
}: Props) => {
  const navigation = useNavigation<any>();
  const dispatch = useDispatch<any>();
  const authUser = useSelector((state: any) => state.auth.user);
  const { show } = useToast();

  const normalizedAuthUser = authUser?.data ?? authUser?.user ?? authUser;
  const creatorId =
    creator?.id ?? creator?.userId ?? creator?.user_id ?? creator?.added_by;
  const viewerId =
    currentUserId ??
    normalizedAuthUser?.id ??
    normalizedAuthUser?.userId ??
    normalizedAuthUser?.user_id;
  const creatorUsername = String(
    creator?.user_name ?? creator?.username ?? '',
  )
    .trim()
    .toLowerCase();
  const viewerUsername = String(
    normalizedAuthUser?.user_name ?? normalizedAuthUser?.username ?? '',
  )
    .trim()
    .toLowerCase();

  const [busy, setBusy] = useState<'message' | 'follow' | 'connect' | null>(null);
  const [isFollowing, setIsFollowing] = useState<boolean>(() =>
    deriveFollowing(creator),
  );
  const [connStatus, setConnStatus] = useState<any>(
    () => creator?.connectionStatus ?? null,
  );
  const [connectionState, setConnectionState] = useState<ConnectionState>(() =>
    deriveConnectionState(creator, creator?.connectionStatus, viewerId),
  );

  // Match Web AuthorActionButtons self check across both ID and username
  const isOwnContent = useMemo(() => {
    if (
      creatorId != null &&
      viewerId != null &&
      String(creatorId).trim() !== '' &&
      String(creatorId) === String(viewerId)
    ) {
      return true;
    }
    if (
      creatorUsername &&
      viewerUsername &&
      creatorUsername === viewerUsername
    ) {
      return true;
    }
    return false;
  }, [creatorId, viewerId, creatorUsername, viewerUsername]);

  useEffect(() => {
    setIsFollowing(deriveFollowing(creator));
  }, [creator]);

  useEffect(() => {
    const nextConnObj = creator?.connectionStatus ?? null;
    setConnStatus(nextConnObj);
    setConnectionState(deriveConnectionState(creator, nextConnObj, viewerId));
  }, [creator, viewerId]);

  if (!creatorId || isOwnContent) return null;

  const existingChatId = creator?.chat_id ?? creator?.chatId ?? null;

  const handleMessage = (e?: any) => {
    e?.stopPropagation?.();
    if (busy) return;
    setBusy('message');
    navigation.navigate('ChatRoom', {
      chatId: existingChatId,
      isNewChat: !existingChatId,
      user: {
        id: creatorId,
        userId: creatorId,
        user_name: creator?.user_name || creator?.username,
        name: creator?.name || creator?.display_name,
        avatar:
          creator?.profile_photo_path || creator?.profileImage || creator?.avatar,
        is_online: creator?.is_online,
      },
    });
    setBusy(null);
  };

  // Optimistic Follow toggle matching Web AuthorActionButtons
  const handleFollow = async (e?: any) => {
    e?.stopPropagation?.();
    if (busy) return;
    setBusy('follow');
    const prevFollowing = isFollowing;
    const nextFollowing = !prevFollowing;
    setIsFollowing(nextFollowing);

    try {
      await dispatch(
        nextFollowing ? follow(Number(creatorId)) : unFollow(Number(creatorId)),
      ).unwrap();
      onRefresh?.();
    } catch (error: any) {
      setIsFollowing(prevFollowing);
      show({
        type: 'error',
        title:
          typeof error === 'string'
            ? error
            : error?.message || 'Unable to update follow status.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleWithdrawConfirm = (connectionId: number) => {
    Alert.alert(
      'Withdraw connection request',
      `Are you sure you want to withdraw your connection request to ${
        creator?.name || 'this user'
      }?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Withdraw',
          style: 'destructive',
          onPress: async () => {
            setBusy('connect');
            const prevConn = connStatus;
            const prevState = connectionState;
            setConnStatus(null);
            setConnectionState('none');
            try {
              await dispatch(withdrawConnection(connectionId)).unwrap();
              show({
                type: 'success',
                title: 'Connection request withdrawn',
              });
              onRefresh?.();
            } catch (error: any) {
              setConnStatus(prevConn);
              setConnectionState(prevState);
              show({
                type: 'error',
                title:
                  typeof error === 'string'
                    ? error
                    : error?.message || 'Unable to withdraw request.',
              });
            } finally {
              setBusy(null);
            }
          },
        },
      ],
    );
  };

  const handleConnect = async (e?: any) => {
    e?.stopPropagation?.();
    if (busy || connectionState === 'accepted') return;

    if (connectionState === 'requested') {
      if (connStatus?.id) {
        handleWithdrawConfirm(Number(connStatus.id));
      } else {
        show({ type: 'info', title: 'Connection request already sent.' });
      }
      return;
    }

    if (connectionState === 'incoming' && connStatus?.id) {
      setBusy('connect');
      try {
        await dispatch(acceptConnection(Number(connStatus.id))).unwrap();
        setConnStatus({ ...connStatus, status: 'accepted' });
        setConnectionState('accepted');
        show({ type: 'success', title: 'Connection accepted' });
        onRefresh?.();
      } catch (error: any) {
        show({
          type: 'error',
          title:
            typeof error === 'string'
              ? error
              : error?.message || 'Unable to accept connection.',
        });
      } finally {
        setBusy(null);
      }
      return;
    }

    setBusy('connect');
    try {
      const res = await dispatch(connect(Number(creatorId))).unwrap();
      const returnedConn = res?.data ?? null;
      const statusFromRes = String(
        returnedConn?.status ?? res?.status ?? '',
      ).toLowerCase();
      setConnStatus(returnedConn);
      setConnectionState(
        statusFromRes === 'accepted' ? 'accepted' : 'requested',
      );
      show({
        type: 'success',
        title: res?.message || 'Connection request sent.',
      });
      onRefresh?.();
    } catch (error: any) {
      const message =
        typeof error === 'string'
          ? error
          : error?.message || 'Unable to send connection request.';
      if (message.toLowerCase().includes('already')) {
        setConnectionState('requested');
      } else {
        show({
          type: 'error',
          title: message,
        });
      }
    } finally {
      setBusy(null);
    }
  };

  const connectLabel =
    connectionState === 'accepted'
      ? 'Connected'
      : connectionState === 'incoming'
        ? 'Accept'
        : connectionState === 'requested'
          ? 'Requested'
          : 'Connect';

  const iconSize = compact ? 10 : 11;

  return (
    <View
      style={[
        styles.container,
        compact && styles.compactContainer,
        style,
      ]}
      onStartShouldSetResponder={() => true}
    >
      {/* Follow: Gold highlight when unfollowed, subtle grey + emerald check when Following */}
      <TouchableOpacity
        accessibilityLabel={isFollowing ? 'Following creator' : 'Follow creator'}
        accessibilityRole="button"
        disabled={!!busy}
        onPress={handleFollow}
        style={[
          styles.pillButton,
          compact && styles.compactPillButton,
          isFollowing ? styles.followingPill : styles.followInvitePill,
        ]}
      >
        {isFollowing ? (
          <CheckTwo size={iconSize} color="#34D399" />
        ) : (
          <UserPlus size={iconSize} color={themeColors.primary} />
        )}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit={compact}
          minimumFontScale={0.85}
          style={[
            styles.pillText,
            compact && styles.compactPillText,
            isFollowing ? styles.followingText : styles.followInviteText,
          ]}
        >
          {isFollowing ? 'Following' : 'Follow'}
        </Text>
      </TouchableOpacity>

      {/* Message: Neutral pill, always enabled */}
      <TouchableOpacity
        accessibilityLabel="Message creator"
        accessibilityRole="button"
        disabled={!!busy}
        onPress={handleMessage}
        style={[
          styles.pillButton,
          compact && styles.compactPillButton,
          styles.neutralPill,
        ]}
      >
        <Chat size={iconSize} color="#E5E7EB" />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit={compact}
          minimumFontScale={0.85}
          style={[
            styles.pillText,
            compact && styles.compactPillText,
            styles.neutralText,
          ]}
        >
          Message
        </Text>
      </TouchableOpacity>

      {/* Connect: Web states Connect -> Requested (Clock + Withdraw) / Accept / Connected */}
      {showConnect && (
        <TouchableOpacity
          accessibilityLabel={connectLabel}
          accessibilityRole="button"
          disabled={!!busy || connectionState === 'accepted'}
          onPress={handleConnect}
          style={[
            styles.pillButton,
            compact && styles.compactPillButton,
            connectionState === 'none' || connectionState === 'incoming'
              ? styles.followInvitePill
              : styles.neutralPill,
          ]}
        >
          {connectionState === 'accepted' ? (
            <CheckTwo size={iconSize} color="#34D399" />
          ) : connectionState === 'requested' ? (
            <Ionicons name="time-outline" size={compact ? 11 : 12} color="#D1D5DB" />
          ) : (
            <UserPlus size={iconSize} color={themeColors.primary} />
          )}
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit={compact}
            minimumFontScale={0.85}
            style={[
              styles.pillText,
              compact && styles.compactPillText,
              connectionState === 'none' || connectionState === 'incoming'
                ? styles.followInviteText
                : styles.neutralText,
            ]}
          >
            {connectLabel}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 5,
  },
  compactContainer: {
    flexWrap: 'nowrap',
    gap: 5,
  },
  pillButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  compactPillButton: {
    flexShrink: 1,
    gap: 3,
    paddingHorizontal: 7.5,
    paddingVertical: 3.5,
  },
  followInvitePill: {
    backgroundColor: 'rgba(255, 184, 0, 0.15)',
    borderColor: themeColors.primary,
  },
  followInviteText: {
    color: themeColors.primary,
    fontFamily: Fonts.SemiBold,
  },
  followingPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  followingText: {
    color: '#D1D5DB',
    fontFamily: Fonts.Medium,
  },
  neutralPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  neutralText: {
    color: '#E5E7EB',
    fontFamily: Fonts.Medium,
  },
  pillText: {
    fontSize: 11,
    includeFontPadding: false,
  },
  compactPillText: {
    fontSize: 10.5,
  },
});

export default CreatorInlineActions;
