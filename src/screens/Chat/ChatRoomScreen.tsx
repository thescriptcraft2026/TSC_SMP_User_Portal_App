import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  Animated,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';

import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { themeColors } from '../../theme/colors';
import { Fonts } from '../../constants/Fonts';
import Attach from '../../assets/SVG/Attach';
import { useDispatch, useSelector } from 'react-redux';
import { useSocket } from '../../context/SocketContext';
import {
  acceptChatRequestThunk,
  addMessage,
  clearChat,
  declineChatRequestThunk,
  deleteMessageThunk,
  editLocalMessage,
  editMessageThunk,
  getAllChatUsersThunk,
  getMessagesThunk,
  removeChatFromList,
  removeOptimisticMessage,
  setChatRequestMeta,
} from '../../redux/slices/chatSlice';
import { blockUserFromChatApi } from '../../services/chatApi';
import api from '../../../Instance/Instance';
import ChatHeader from './components/ChatHeader';
import { formatTime } from '../../utils/date';
import { launchImageLibrary } from 'react-native-image-picker';
import FastImage from 'react-native-fast-image';
import Image from '../../assets/SVG/Image';
import { ActivityIndicator } from 'react-native-paper';
import NoChat from '../../assets/SVG/NoChat';
import ReportModal from '../../components/Modals/ReportModal';
import { createReport, getReports } from '../../redux/slices/reportSlice';
import { useToast } from '../../components/Toast/ToastProvider';
import defaultProfile from '../../assets/images/default-profile.jpg';

const ChatRoomScreen = () => {
  const isDark = true;
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  const flatListRef = useRef<FlatList>(null);
  const sendAnim = useRef(new Animated.Value(1)).current;

  const [text, setText] = useState('');
  const [inputHeight, setInputHeight] = useState(40);
  const [selectedFile, setSelectedFile] = useState<any>(null);
  const [isTyping, setIsTyping] = useState(false);
  const typingTimeoutRef = useRef<any | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [selectedMsg, setSelectedMsg] = useState<any>(null);
  const [showActions, setShowActions] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ x: 0, y: 0 });
  const [editingMsg, setEditingMsg] = useState<any>(null);
  const [reportVisible, setReportVisible] = useState(false);
  const [reportType, setReportType] = useState<'CHAT' | 'MESSAGE'>('CHAT');

  const dispatch = useDispatch<any>();
  const route = useRoute<any>();
  const { show } = useToast();

  const {
    chatId: routeChatId,
    user: initialUser,
    chatStatus: routeChatStatus,
    requesterId: routeRequesterId,
  } = route.params || {};
  const [activeChatId, setActiveChatId] = useState<any>(routeChatId || null);
  const [requestActionLoading, setRequestActionLoading] = useState(false);

  const {
    messages,
    chatUsers,
    chatStatus: storeChatStatus,
    requesterId: storeRequesterId,
  } = useSelector((state: any) => state.chat);
  const { user: authUser } = useSelector((state: any) => state.auth);
  const myId = authUser?.id;

  const chatId = activeChatId;
  const effectiveChatStatus = storeChatStatus ?? routeChatStatus ?? 'active';
  const effectiveRequesterId =
    storeRequesterId !== undefined && storeChatStatus !== null
      ? storeRequesterId
      : (routeRequesterId ?? null);
  const isPendingApproval = effectiveChatStatus === 'pending_approval';
  const isSenderWaiting =
    isPendingApproval &&
    effectiveRequesterId != null &&
    String(effectiveRequesterId) === String(myId);
  const isReceiverRequest =
    isPendingApproval &&
    effectiveRequesterId != null &&
    String(effectiveRequesterId) !== String(myId);

  const [activeUser, setActiveUser] = useState<any>(initialUser || null);

  useEffect(() => {
    setActiveChatId(routeChatId || null);
  }, [routeChatId]);

  useEffect(() => {
    if (routeChatStatus) {
      dispatch(
        setChatRequestMeta({
          chatStatus: routeChatStatus,
          requesterId: routeRequesterId ?? null,
        }),
      );
    }
  }, [routeChatId, routeChatStatus, routeRequesterId, dispatch]);

  useEffect(() => {
    if (initialUser) {
      setActiveUser(initialUser);
      return;
    }

    if (chatUsers && chatUsers.length > 0) {
      const found = chatUsers.find(
        (c: any) =>
          String(c.id) === String(chatId) ||
          String(c.chat_id) === String(chatId),
      );
      if (found) {
        setActiveUser({
          userId: found.user_id,
          id: found.user_id,
          name: found.name,
          avatar: found.avatar,
          is_online: found.online,
          isBlocked: found.isBlocked,
          isDeleted: found.isDeleted,
          user_name: found.user_name,
        });
        return;
      }
    }

    dispatch(getAllChatUsersThunk({ page: 1, limit: 100 }));
  }, [initialUser, chatId, chatUsers]);

  // If activeUser is still missing details, deduce other participant from messages
  useEffect(() => {
    if ((!activeUser || !activeUser.userId) && messages?.length > 0 && myId) {
      const otherMsg =
        messages.find(
          (m: any) =>
            String(m.chat_id) === String(chatId) &&
            String(m.sender_id) !== String(myId),
        ) ||
        messages.find(
          (m: any) =>
            String(m.chat_id) === String(chatId) &&
            m.receiver_id &&
            String(m.receiver_id) !== String(myId),
        );

      const otherUserId = otherMsg
        ? String(otherMsg.sender_id) !== String(myId)
          ? otherMsg.sender_id
          : otherMsg.receiver_id
        : null;

      if (otherUserId) {
        api
          .get(`/profile/${otherUserId}`)
          .then((res: any) => {
            const u = res?.data?.data || res?.data;
            if (u) {
              setActiveUser((prev: any) => ({
                ...prev,
                userId: u.id,
                id: u.id,
                name: u.name,
                avatar: u.profile_photo_path || u.avatar,
                user_name: u.user_name,
                is_online: u.is_online,
              }));
            }
          })
          .catch(() => {});
      }
    }
  }, [messages, activeUser, chatId, myId]);

  const {
    socket,
    typingUsers,
    emitStopTyping,
    emitTyping,
    onlineUsers,
    markMessageAsRead,
  } = useSocket();

  const { page, hasMore, loading } = useSelector((state: any) => state.chat);

  const textColor = isDark ? '#fff' : '#000';

  const receiverId = activeUser?.userId ?? activeUser?.id;

  const [isUserOnline, setIsUserOnline] = useState(
    activeUser?.is_online ?? false,
  );

  useEffect(() => {
    if (activeUser?.is_online !== undefined) {
      setIsUserOnline(activeUser.is_online);
    }
  }, [activeUser?.is_online]);

  useEffect(() => {
    // Don't override the API value until socket has emitted something.
    if (onlineUsers.size === 0 || !receiverId) return;

    setIsUserOnline(
      onlineUsers.has(Number(receiverId)) || onlineUsers.has(receiverId),
    );
  }, [onlineUsers, receiverId]);

  /* ---------------- LOAD MESSAGES ---------------- */

  useFocusEffect(
    React.useCallback(() => {
      if (!routeChatId) {
        dispatch(clearChat());
        return () => {
          dispatch(clearChat());
        };
      }

      dispatch(clearChat());
      dispatch(getMessagesThunk({ chatId: routeChatId, page: 1 }));

      return () => {
        dispatch(clearChat());
      };
    }, [routeChatId, dispatch]),
  );

  /* ---------------- SOCKET LISTENER ---------------- */
  useEffect(() => {
    if (!chatId || !messages.length || !myId) return;

    const unreadMessages = messages.filter(
      (msg: any) =>
        String(msg.chat_id) === String(chatId) &&
        String(msg.sender_id) !== String(myId) &&
        !msg.is_read,
    );

    if (unreadMessages.length > 0) {
      const messageIds = unreadMessages.map((m: any) => m.id).filter(Boolean);

      // ✅ optimistic update (instant UI)
      dispatch({
        type: 'chat/markMessagesSeen',
        payload: {
          chat_id: chatId,
          message_ids: messageIds,
        },
      });

      // ✅ socket emit
      markMessageAsRead({
        chat_id: chatId,
        message_ids: messageIds,
        sender_id: myId,
        receiver_id: receiverId,
      });
    }
  }, [messages, chatId, myId, receiverId]);

  /* ---------------- SEND MESSAGE ---------------- */

  const isChatDisabled = !!(
    activeUser?.isBlocked ||
    activeUser?.isDeleted ||
    isPendingApproval
  );

  const handleTyping = useCallback(() => {
    const targetUserId = activeUser?.userId || activeUser?.id;
    if (!targetUserId || !chatId) return;

    if (!isTyping) {
      setIsTyping(true);
      emitTyping({
        sender_id: authUser?.id!,
        receiver_id: targetUserId,
        chat_id: chatId,
      });
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      if (isTyping) {
        setIsTyping(false);
        emitStopTyping({
          sender_id: authUser?.id!,
          receiver_id: targetUserId,
          chat_id: chatId,
        });
      }
    }, 2000);
  }, [
    isTyping,
    activeUser?.userId,
    activeUser?.id,
    chatId,
    authUser?.id,
    emitTyping,
    emitStopTyping,
  ]);

  const handleMessageChange = (text: string) => {
    setText(text);
    handleTyping();
  };

  const pickImage = async () => {
    const result = await launchImageLibrary({
      mediaType: 'photo',
      quality: 0.7,
    });

    if (result.didCancel || !result.assets?.length) return;

    setSelectedFile(result.assets[0]); // ✅ store only
  };

  const sendMessage = async () => {
    if (isChatDisabled) return;
    if (!text.trim() && !selectedFile) return;

    // ✏️ EDIT MODE
    if (editingMsg) {
      dispatch(
        editLocalMessage({
          message_id: editingMsg.id,
          message: text,
        }),
      );

      dispatch(
        editMessageThunk({
          message_id: editingMsg.id,
          message: text,
        }),
      );

      setEditingMsg(null);
      setText('');
      return;
    }

    const tempId = Date.now().toString();

    // 🔥 optimistic UI
    dispatch(
      addMessage({
        id: tempId,
        message: text,
        image: selectedFile?.uri,
        sender_id: myId,
        chat_id: chatId,
        status: 'sending',
        type: selectedFile ? 'image' : 'text',
        createdAt: new Date().toISOString(),
      }),
    );

    const formData = new FormData();
    const targetReceiverId = activeUser?.userId || activeUser?.id || receiverId;
    if (targetReceiverId) {
      formData.append('receiver_id', String(targetReceiverId));
    }

    if (text.trim()) {
      formData.append('message', text);
    }

    if (selectedFile) {
      formData.append('file', {
        uri: selectedFile.uri,
        name: selectedFile.fileName || 'image.jpg',
        type: selectedFile.type || 'image/jpeg',
      });
    }

    const sentText = text;
    setText('');
    setSelectedFile(null); // ✅ clear after send

    try {
      const res = await api.post('/chat', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const payloadData = res?.data?.data ?? res?.data ?? {};
      const resolvedChatId =
        payloadData?.chat_id ?? res?.data?.chat_id ?? chatId ?? null;
      const resolvedStatus =
        payloadData?.chat_status ??
        payloadData?.status ??
        res?.data?.chat_status ??
        res?.data?.status;
      const resolvedRequesterId =
        payloadData?.requester_id ?? res?.data?.requester_id;

      if (!chatId && resolvedChatId) {
        setActiveChatId(resolvedChatId);
      }

      if (resolvedStatus) {
        dispatch(
          setChatRequestMeta({
            chatStatus: resolvedStatus,
            requesterId: resolvedRequesterId ?? null,
          }),
        );
      }

      dispatch(
        addMessage({
          ...payloadData,
          chat_id: resolvedChatId,
          tempId,
          status: 'sent',
        }),
      );
    } catch (error: any) {
      console.log('Send failed', error);
      dispatch(removeOptimisticMessage(tempId));
      setText(sentText);

      const statusCode = error?.response?.status;
      const errorMsg =
        error?.response?.data?.message ||
        error?.message ||
        'Unable to send message';

      if (statusCode === 403) {
        dispatch(
          setChatRequestMeta({
            chatStatus: 'pending_approval',
            requesterId: myId ?? null,
          }),
        );
      }

      show({
        type: 'error',
        title: errorMsg,
      });
    }
  };

  const navigateBackToChatList = () => {
    dispatch(getAllChatUsersThunk({ page: 1, limit: 20 }));
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Chats');
    }
  };

  const handleAcceptRequest = async () => {
    if (!chatId || requestActionLoading) return;
    setRequestActionLoading(true);
    try {
      await dispatch(acceptChatRequestThunk(chatId)).unwrap();
      show({ type: 'success', title: 'Message request accepted' });
      dispatch(getAllChatUsersThunk({ page: 1, limit: 20 }));
    } catch (error: any) {
      show({
        type: 'error',
        title: error?.message || 'Failed to accept message request',
      });
    } finally {
      setRequestActionLoading(false);
    }
  };

  const handleDeclineRequest = async () => {
    if (!chatId || requestActionLoading) return;
    setRequestActionLoading(true);
    try {
      await dispatch(declineChatRequestThunk(chatId)).unwrap();
      dispatch(removeChatFromList(chatId));
      show({ type: 'success', title: 'Message request deleted' });
      navigateBackToChatList();
    } catch (error: any) {
      show({
        type: 'error',
        title: error?.message || 'Failed to delete message request',
      });
    } finally {
      setRequestActionLoading(false);
    }
  };

  const handleBlockRequest = () => {
    if (!chatId || !receiverId || requestActionLoading) return;
    Alert.alert(
      'Block User',
      `Block ${activeUser?.name || 'this user'} and remove this message request?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            setRequestActionLoading(true);
            try {
              await blockUserFromChatApi(receiverId);
              await dispatch(declineChatRequestThunk(chatId)).unwrap().catch(() => {});
              dispatch(removeChatFromList(chatId));
              show({ type: 'success', title: 'User blocked' });
              navigateBackToChatList();
            } catch (error: any) {
              show({
                type: 'error',
                title:
                  error?.response?.data?.message ||
                  error?.message ||
                  'Failed to block user',
              });
            } finally {
              setRequestActionLoading(false);
            }
          },
        },
      ],
    );
  };

  const isOtherTyping = useMemo(() => {
    return Array.from(typingUsers.values()).some(
      t => String(t.chat_id) === String(chatId) && t.sender_id !== myId,
    );
  }, [typingUsers, chatId, myId]);

  const headerSubtitle = useMemo(() => {
    if (isUserOnline) return 'online';
    return 'offline';
  }, [isUserOnline]);

  /* ---------------- Edit / Delete MESSAGE ---------------- */
  const handleDeletePress = () => {
    if (!selectedMsg) return;

    dispatch(deleteMessageThunk(selectedMsg.id));

    setShowActions(false);
  };

  const handleEditPress = () => {
    if (!selectedMsg) return;

    setEditingMsg(selectedMsg);
    setText(selectedMsg.text); // fill input
    setShowActions(false);
  };

  /* ---------------- FORMAT MESSAGES ---------------- */

  const formattedMessages = useMemo(() => {
    return messages
      .filter((msg: any) => {
        return msg.message || msg.file || msg.image;
      })
      .map((msg: any) => ({
        id: msg.id || msg.tempId,
        text: msg.isDeleted
          ? String(msg.sender_id) === String(myId)
            ? 'You deleted this message'
            : 'This message was deleted'
          : msg.message || '',
        image: msg.isDeleted ? null : msg.file || msg.image,
        mine: String(msg.sender_id) === String(myId),
        time: msg.createdAt,
        status: (msg.is_read || msg.status === 'seen') ? 'seen' : msg.status || 'sent',
        type: msg.message_type || (msg.file ? 'image' : 'text'),
        is_deleted: msg.isDeleted,
        is_edited: msg.isEdited,
      }));
  }, [messages, myId]);

  useEffect(() => {
    if (!messages.length) return;

    // wait for UI render
    const timeout = setTimeout(() => {
      if (isAtBottom) {
        flatListRef.current?.scrollToOffset({
          offset: 0,
          animated: true,
        });
      }
    }, 50);

    return () => clearTimeout(timeout);
  }, [messages]);

  const onEndReachedCalledDuringMomentum = useRef(true);

  const handleLoadMore = () => {
    if (
      onEndReachedCalledDuringMomentum.current ||
      loading ||
      !hasMore ||
      !chatId ||
      messages.length === 0
    )
      return;

    dispatch(getMessagesThunk({ chatId, page: page + 1 }));
    onEndReachedCalledDuringMomentum.current = true;
  };

  const handleReport = async (data: any) => {
    try {
      if (!chatId) return; // ✅ correct check

      const payload: any = {
        report_id: data.reason,
        description: data.message || '',
        synopses_id: null,
        reported_user_id: null,
        chat_id: null,
        message_id: null,
      };

      // 🔥 MAIN LOGIC
      if (reportType === 'CHAT') {
        payload.chat_id = chatId;
        payload.message_id = null;
      }

      if (reportType === 'MESSAGE') {
        payload.chat_id = null;
        payload.message_id = selectedMsg?.id;
      }

      console.log('FINAL REPORT PAYLOAD:', payload);

      const res: any = await dispatch(createReport(payload));

      if (res?.meta?.requestStatus === 'fulfilled') {
        show({
          type: 'success',
          title: res?.payload?.message || 'Reported successfully',
        });
      } else {
        show({
          type: 'error',
          title: 'Report failed',
        });
      }

      setReportVisible(false);
    } catch (error: any) {
      show({
        type: 'error',
        title: 'Something went wrong',
      });
    }
  };

  const showInitialLoader = loading && messages.length === 0;

  /* ---------------- MESSAGE ITEM ---------------- */

  const ChatItem = React.memo(({ item, onImagePress }: any) => {
    const [imgError, setImgError] = useState(false);
    useEffect(() => {
      setImgError(false);
    }, [item?.image]);
    return (
      <View
        style={{
          alignSelf: item.mine ? 'flex-end' : 'flex-start',
          marginBottom: 12,
          maxWidth: '75%',
        }}
      >
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={isChatDisabled}
          onLongPress={e => {
            if (isChatDisabled) return;

            const { pageX, pageY } = e.nativeEvent;

            setSelectedMsg(item);
            setMenuPosition({ x: pageX, y: pageY });
            setShowActions(true);
          }}
        >
          <View
            style={[
              styles.msgBubble,
              {
                backgroundColor: item.is_deleted
                  ? themeColors.card // WhatsApp deleted bubble
                  : selectedMsg?.id === item.id
                    ? '#d1f5d3'
                    : item.mine
                      ? themeColors.card2
                      : isDark
                        ? '#1e1e1e'
                        : '#fff',
                borderTopRightRadius: item?.mine ? 0 : 10,
                borderTopLeftRadius: item?.mine ? 10 : 0,
              },
            ]}
          >
            {/* 🔥 IMAGE */}
            {item.image && !item.is_deleted && (
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => onImagePress(item.image)}
                onLongPress={e => {
                  if (isChatDisabled) return;

                  const { pageX, pageY } = e.nativeEvent;

                  setSelectedMsg(item);
                  setMenuPosition({ x: pageX, y: pageY });
                  setShowActions(true);
                }}
                delayLongPress={250}
              >
                <FastImage
                  source={
                    imgError
                      ? require('../../assets/images/fallback.png')
                      : { uri: item.image }
                  }
                  style={{
                    width: 220,
                    aspectRatio: 1,
                    borderRadius: 12,
                  }}
                  resizeMode={FastImage.resizeMode.cover}
                  onError={() => setImgError(true)}
                />
              </TouchableOpacity>
            )}

            {/* 🔥 MESSAGE (caption) */}
            {item.is_deleted ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="ban-outline" size={14} color="#666" />
                <Text
                  style={{ fontStyle: 'italic', color: '#666', marginLeft: 4 }}
                >
                  {item.text}
                </Text>
              </View>
            ) : item.text ? (
              <>
                <Text
                  style={{
                    marginTop: item.image ? 6 : 0,
                    color: textColor,
                    fontSize: 14,
                    fontFamily: Fonts.Regular,
                  }}
                >
                  {item.text}
                </Text>

                {/* ✏️ EDITED LABEL */}
                {item.is_edited && (
                  <Text
                    style={{
                      fontSize: 10,
                      color: '#888',
                      marginTop: 2,
                      fontStyle: 'italic',
                    }}
                  >
                    edited
                  </Text>
                )}
              </>
            ) : null}
          </View>
        </TouchableOpacity>

        {/* 🔥 TIME + STATUS */}
        <View
          style={[
            styles.metaRow,
            {
              justifyContent: item.mine ? 'flex-end' : 'flex-start',
            },
          ]}
        >
          <Text style={styles.timeText}>{formatTime(item.time)}</Text>

          {/* ✅ ONLY FOR MY MESSAGES */}
          {item.mine && (
            <Ionicons
              name={
                item.status === 'sending'
                  ? 'time-outline'
                  : item.status === 'seen'
                    ? 'checkmark-done'
                    : 'checkmark'
              }
              size={14}
              color={
                item.status === 'seen'
                  ? '#4fc3f7' // blue tick
                  : '#999'
              }
              style={{ marginLeft: 4 }}
            />
          )}
        </View>
      </View>
    );
  });

  const renderItem = useCallback(({ item }: any) => {
    return (
      <ChatItem
        item={item}
        onImagePress={setPreviewImage}
        setSelectedMsg={setSelectedMsg}
        setShowActions={setShowActions}
      />
    );
  }, []);

  console.log('Received ChatId:', chatId, 'activeUser:', activeUser);

  return (
    <SafeAreaView
      style={[
        styles.safe,
        {
          backgroundColor: isDark
            ? themeColors.black
            : themeColors.appBackground,
        },
      ]}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 15 : 0}
      >
        <StatusBar
          translucent
          barStyle={'light-content'}
        />

        {/* HEADER */}
        <ChatHeader
          title={activeUser?.name || 'Chat'}
          name={activeUser?.name || ''}
          is_online={isChatDisabled ? false : isUserOnline}
          showBack
          onBack={() => navigation.goBack()}
          style={{
            borderBottomWidth: 0.5,
            borderBottomColor: themeColors.border,
          }}
          uri={isChatDisabled ? defaultProfile : activeUser?.avatar}
          showMenu={!isChatDisabled}
          onReport={() => {
            if (isChatDisabled) return;

            dispatch(getReports());
            setReportType('CHAT');
            setReportVisible(true);
          }}
          handleProfile={() => {
            if (isChatDisabled) return;
            const targetUsername =
              activeUser?.user_name || activeUser?.userId || activeUser?.id;
            if (targetUsername) {
              navigation.navigate('Profile', {
                username: targetUsername,
              });
            }
          }}
        />

        {/* CHAT BODY */}
        <View style={{ flex: 1 }}>
          {/* CHAT LIST */}

          {showInitialLoader ? (
            <View
              style={{
                flex: 1,
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <ActivityIndicator size="large" />
            </View>
          ) : (
            <FlatList
              ref={flatListRef}
              extraData={messages}
              data={formattedMessages}
              renderItem={renderItem}
              keyExtractor={item => String(item?.id)}
              contentContainerStyle={{
                padding: 14,
                flexGrow: 1, // 🔥 important for empty state
              }}
              showsVerticalScrollIndicator={false}
              inverted
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.1}
              onMomentumScrollBegin={() => {
                onEndReachedCalledDuringMomentum.current = false;
              }}
              initialNumToRender={15}
              maxToRenderPerBatch={10}
              windowSize={5}
              removeClippedSubviews={true}
              onScroll={e => {
                const offset = e.nativeEvent.contentOffset.y;
                setIsAtBottom(offset < 80);
              }}
              scrollEventThrottle={16}
              maintainVisibleContentPosition={{
                minIndexForVisible: 0,
              }}
              ListFooterComponent={
                loading && page > 1 ? <ActivityIndicator size="small" /> : null
              }
              ListEmptyComponent={
                !loading ? (
                  <View
                    style={{
                      flex: 1,
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    <NoChat size={100} />
                    <Text
                      style={{
                        fontSize: 16,
                        marginTop: 10,
                        color: isDark ? '#aaa' : '#666',
                        fontFamily: Fonts.Bold,
                      }}
                    >
                      No conversation yet
                    </Text>
                    <Text
                      style={{
                        fontSize: 13,
                        fontFamily: Fonts.Regular,
                        color: isDark ? '#777' : '#999',
                      }}
                    >
                      Start the conversation!
                    </Text>
                  </View>
                ) : null
              }
            />
          )}
          {!isAtBottom && (
            <TouchableOpacity
              onPress={() =>
                flatListRef.current?.scrollToOffset({
                  offset: 0,
                  animated: true,
                })
              }
              style={{
                position: 'absolute',
                bottom: 50,
                right: 5,
                backgroundColor: themeColors.primary,
                width: 35,
                height: 35,
                borderRadius: 100,
                justifyContent: 'center',
                alignItems: 'center',
                elevation: 5,
              }}
            >
              <Ionicons name="arrow-down" size={18} color={textColor} />
            </TouchableOpacity>
          )}
          {selectedFile && (
            <View
              style={{
                paddingHorizontal: 12,
                marginBottom: 6,
              }}
            >
              <View style={{ alignSelf: 'flex-start' }}>
                <FastImage
                  source={{ uri: selectedFile.uri }}
                  style={{
                    width: 70,
                    height: 70,
                    borderRadius: 10,
                  }}
                />

                <TouchableOpacity
                  onPress={() => setSelectedFile(null)}
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -6,
                    backgroundColor: '#000',
                    borderRadius: 12,
                  }}
                >
                  <Ionicons name="close" size={16} color="#fff" />
                </TouchableOpacity>
              </View>
            </View>
          )}
          {/* ✅ TYPING INDICATOR */}
          {isOtherTyping && <TypingIndicator />}

          {isSenderWaiting ? (
            <View style={styles.pendingBanner}>
              <Ionicons
                name="time-outline"
                size={18}
                color={themeColors.primary}
              />
              <Text style={styles.pendingBannerText}>
                Waiting for {activeUser?.name || 'this user'} to accept your
                message request before sending more messages.
              </Text>
            </View>
          ) : isReceiverRequest ? (
            <View style={styles.requestBar}>
              <Text style={styles.requestTitle}>Message Request</Text>
              <Text style={styles.requestSubtitle}>
                {activeUser?.name || 'This user'} wants to send you a message.
              </Text>
              <View style={styles.requestActions}>
                <TouchableOpacity
                  disabled={requestActionLoading}
                  onPress={handleAcceptRequest}
                  style={[styles.requestBtn, styles.acceptBtn]}
                >
                  <Text style={styles.acceptBtnText}>Accept</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={requestActionLoading}
                  onPress={handleDeclineRequest}
                  style={[styles.requestBtn, styles.deleteBtn]}
                >
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={requestActionLoading}
                  onPress={handleBlockRequest}
                  style={[styles.requestBtn, styles.blockBtn]}
                >
                  <Text style={styles.blockBtnText}>Block</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={[styles.inputBar]}>
              <TouchableOpacity
                disabled={isChatDisabled}
                style={{
                  marginRight: 8,
                  opacity: isChatDisabled ? 0.5 : 1,
                }}
                onPress={pickImage}
              >
                <Image
                  size={22}
                  color={isDark ? themeColors.white : themeColors.black}
                />
              </TouchableOpacity>

              <TextInput
                multiline
                editable={!isChatDisabled}
                value={text}
                placeholder={
                  activeUser?.isDeleted
                    ? 'You cannot message a deleted user'
                    : activeUser?.isBlocked
                      ? 'You cannot message this user'
                      : 'Type a message...'
                }
                placeholderTextColor="#888"
                onChangeText={handleMessageChange}
                onContentSizeChange={e => {
                  setInputHeight(
                    Math.min(120, Math.max(40, e.nativeEvent.contentSize.height)),
                  );
                }}
                style={[
                  styles.input,
                  {
                    minHeight: 40,
                    maxHeight: 120,
                    textAlignVertical: 'top',
                    color: isDark ? '#fff' : '#000',
                    backgroundColor: isDark ? '#1e1e1e' : themeColors.white,
                    opacity: isChatDisabled ? 0.7 : 1,
                  },
                ]}
              />

              <Animated.View
                style={{
                  transform: [{ scale: sendAnim }],
                  opacity: activeUser?.isBlocked ? 0.5 : 1,
                }}
              >
                <TouchableOpacity
                  disabled={isChatDisabled}
                  style={[
                    styles.sendBtn,
                    {
                      opacity: isChatDisabled ? 0.5 : 1,
                    },
                  ]}
                  onPress={sendMessage}
                >
                  <Ionicons name="send" size={20} color="#fff" />
                </TouchableOpacity>
              </Animated.View>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>

      {previewImage && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: '#000',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 999,
          }}
        >
          <TouchableOpacity
            style={{ position: 'absolute', top: 50, right: 20, zIndex: 10 }}
            onPress={() => setPreviewImage(null)}
          >
            <Ionicons name="close" size={30} color="#fff" />
          </TouchableOpacity>

          <FastImage
            source={{ uri: previewImage }}
            style={{
              width: '100%',
              height: '70%',
            }}
            resizeMode={FastImage.resizeMode.contain}
          />
        </View>
      )}

      {showActions && !isChatDisabled && (
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setShowActions(false)}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
          }}
        >
          <View
            style={{
              position: 'absolute',
              top: menuPosition.y - 0,
              left: selectedMsg?.mine
                ? menuPosition.x - 150 // right side (your message)
                : menuPosition.x - 20, // left side (received message)
              backgroundColor: isDark ? '#2a2a2a' : '#fff',
              borderRadius: 12,
              paddingVertical: 6,
              width: 160,
              elevation: 8,
              shadowColor: '#000',
              shadowOpacity: 0.2,
              shadowRadius: 10,
            }}
          >
            {selectedMsg?.mine && (
              <>
                {/* EDIT */}
                <TouchableOpacity
                  onPress={handleEditPress}
                  style={{
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                  }}
                >
                  <Ionicons name="create-outline" size={18} color={textColor} />
                  <Text style={{ marginLeft: 10, color: textColor }}>Edit</Text>
                </TouchableOpacity>

                {/* DELETE */}
                <TouchableOpacity
                  onPress={handleDeletePress}
                  style={{
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                  }}
                >
                  <Ionicons name="trash-outline" size={18} color="red" />
                  <Text style={{ marginLeft: 10, color: 'red' }}>Delete</Text>
                </TouchableOpacity>
              </>
            )}

            {/* REPORT */}
            {/* ONLY SHOW FOR RECEIVED MESSAGE */}
            {!selectedMsg?.mine && (
              <TouchableOpacity
                onPress={() => {
                  setShowActions(false);
                  setReportType('MESSAGE');
                  setReportVisible(true);
                }}
                style={{
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                <Ionicons name="flag-outline" size={18} color="orange" />
                <Text style={{ marginLeft: 10, color: 'orange' }}>Report</Text>
              </TouchableOpacity>
            )}
          </View>
        </TouchableOpacity>
      )}

      <ReportModal
        visible={reportVisible}
        onClose={() => setReportVisible(false)}
        post={reportType === 'MESSAGE' ? selectedMsg : null}
        reportType="MESSAGE"
        onSubmit={handleReport}
      />
    </SafeAreaView>
  );
};

export default ChatRoomScreen;

const TypingIndicator = () => {
  const dot1 = useRef(new Animated.Value(0.3)).current;
  const dot2 = useRef(new Animated.Value(0.3)).current;
  const dot3 = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const animate = (dot: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0.3,
            duration: 300,
            useNativeDriver: true,
          }),
        ]),
      );
    };

    const a1 = animate(dot1, 0);
    const a2 = animate(dot2, 200);
    const a3 = animate(dot3, 400);

    a1.start();
    a2.start();
    a3.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, []);

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingBottom: 8,
      }}
    >
      {[dot1, dot2, dot3].map((anim, index) => (
        <Animated.View
          key={index}
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: '#9ca3af',
            marginRight: 5,
            opacity: anim,
            transform: [
              {
                scale: anim.interpolate({
                  inputRange: [0.3, 1],
                  outputRange: [0.8, 1.2],
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },

  msgBubble: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
  },

  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    marginTop: 3,
  },

  timeText: {
    fontSize: 11,
    color: '#999',
    fontFamily: Fonts.Regular,
  },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderTopWidth: 0.5,
    borderTopColor: themeColors.border,
  },

  input: {
    flex: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },

  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: themeColors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
  },

  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },

  headerTitle: {
    fontSize: 22,
    fontFamily: Fonts.Bold,
    marginLeft: 10,
  },

  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 0.5,
    borderTopColor: themeColors.border,
    backgroundColor: '#16161A',
  },

  pendingBannerText: {
    flex: 1,
    color: '#D1D5DB',
    fontSize: 13,
    fontFamily: Fonts.Medium,
    lineHeight: 18,
  },

  requestBar: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 0.5,
    borderTopColor: themeColors.border,
    backgroundColor: '#16161A',
  },

  requestTitle: {
    color: themeColors.primary,
    fontSize: 14,
    fontFamily: Fonts.Bold,
  },

  requestSubtitle: {
    color: '#D1D5DB',
    fontSize: 12,
    fontFamily: Fonts.Regular,
    marginTop: 2,
    marginBottom: 12,
  },

  requestActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  requestBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  acceptBtn: {
    backgroundColor: themeColors.primary,
  },

  acceptBtnText: {
    color: themeColors.black,
    fontSize: 13,
    fontFamily: Fonts.Bold,
  },

  deleteBtn: {
    backgroundColor: '#27272A',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },

  deleteBtnText: {
    color: themeColors.white,
    fontSize: 13,
    fontFamily: Fonts.SemiBold,
  },

  blockBtn: {
    backgroundColor: 'rgba(239,68,68,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.45)',
  },

  blockBtnText: {
    color: '#EF4444',
    fontSize: 13,
    fontFamily: Fonts.Bold,
  },
});
