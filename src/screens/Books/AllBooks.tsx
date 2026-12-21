import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  Dimensions,
  StatusBar,
  StyleSheet,
  useColorScheme,
  View,
  FlatList,
  Text,
  TouchableOpacity,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';

import AuthHeader from '../../components/Header/AuthHeader';
import { themeColors } from '../../theme/colors';
import BookCard, { BookConnectionState } from './components/cards/BookCard';
import CardSkeleton from '../../components/Cards/CardSkeleton';
import Tabs from '../../components/Tabs/Tabs';

import {
  setInitialBookmarks,
  setInitialLikeCounts,
  setInitialLikes,
  setInitialReactions,
} from '../../redux/slices/actionSlice';

import { getBooks } from '../../redux/slices/bookSlice';

import { useHandleLike } from '../../hooks/useHandleLike';
import { useHandleBookmark } from '../../hooks/useHandleBookmark';
import { ReactionType } from '../../hooks/useEmojiReaction';
import { connect, follow, unFollow } from '../../redux/slices/profileSlice';
import {
  acceptConnection,
  withdrawConnection,
} from '../../redux/slices/connectionSlice';
import { useToast } from '../../components/Toast/ToastProvider';
import Plus from '../../assets/SVG/Plus';
import StarBanner from '../../assets/SVG/StarBanner';
import { Fonts } from '../../constants/Fonts';
import OngoingBookContestCTA from '../../components/Contest/OngoingBookContestCTA';

const { width } = Dimensions.get('window');

const CARD_MARGIN = 10;
const CARD_WIDTH = (width - CARD_MARGIN * 2.5) / 2;

const AllBooks = () => {
  const navigation = useNavigation<any>();
  const dispatch = useDispatch<any>();

  const isDark = true;

  const [refreshing, setRefreshing] = useState(false);
  const [sortBy, setSortBy] = useState('recent');
  const [activeTab, setActiveTab] = useState('Recent');
  const [search, setSearch] = useState('');
  const [genreId, setGenreId] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [showGenreDropdown, setShowGenreDropdown] = useState(false);
  const [activeReactionBookId, setActiveReactionBookId] = useState<string | null>(null);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [connStateMap, setConnStateMap] = useState<Record<string, BookConnectionState>>({});
  const [connObjMap, setConnObjMap] = useState<Record<string, any>>({});

  const TABS = ['Recent', 'Most Rated', 'Most Viewed'];

  const { books, loading, page, hasMore, pagination } = useSelector(
    (state: any) => state.book,
  );
  const authUser = useSelector((state: any) => state.auth.user);
  const normalizedAuthUser = authUser?.data ?? authUser?.user ?? authUser;
  const viewerId =
    normalizedAuthUser?.id ??
    normalizedAuthUser?.userId ??
    normalizedAuthUser?.user_id;
  const viewerUsername = String(
    normalizedAuthUser?.user_name ?? normalizedAuthUser?.username ?? '',
  )
    .trim()
    .toLowerCase();
  const { show } = useToast();

  // ✅ custom hooks
  const { handleLike, likedIds, reactionMap, likeCountMap } = useHandleLike();

  const { handleBookmark, bookmarkedIds } = useHandleBookmark();

  const isOwnCreator = useCallback(
    (creator: any) => {
      const creatorId =
        creator?.id ?? creator?.userId ?? creator?.user_id ?? creator?.added_by;
      if (
        creatorId != null &&
        viewerId != null &&
        String(creatorId).trim() !== '' &&
        String(creatorId) === String(viewerId)
      ) {
        return true;
      }
      const creatorUsername = String(
        creator?.user_name ?? creator?.username ?? '',
      )
        .trim()
        .toLowerCase();
      return Boolean(viewerUsername && creatorUsername === viewerUsername);
    },
    [viewerId, viewerUsername],
  );

  const getCreatorFollowing = useCallback(
    (creator: any): boolean => {
      const key = creator?.id != null ? String(creator.id) : '';
      if (key && key in followingMap) return followingMap[key];
      return creator?.isFollowing === 1 || creator?.isFollowing === true;
    },
    [followingMap],
  );

  const getCreatorConnectionState = useCallback(
    (creator: any): BookConnectionState => {
      const key = creator?.id != null ? String(creator.id) : '';
      if (key && key in connStateMap) return connStateMap[key];

      const statusObj = (key ? connObjMap[key] : null) ?? creator?.connectionStatus;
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
    },
    [connStateMap, connObjMap, viewerId],
  );

  const handleMessageCreator = (book: any) => {
    const creator = book?.user;
    if (!creator?.id || isOwnCreator(creator)) return;

    navigation.navigate('ChatRoom', {
      chatId: creator?.chat_id || book?.chat_id || null,
      isNewChat: !(creator?.chat_id || book?.chat_id),
      user: {
        id: creator.id,
        userId: creator.id,
        user_name: creator.user_name,
        name: creator.name,
        avatar: creator.profile_photo_path || creator.avatar,
        is_online: creator.is_online,
      },
    });
  };

  const handleFollowCreator = async (book: any) => {
    const creator = book?.user;
    if (!creator?.id || isOwnCreator(creator)) return;

    const key = String(creator.id);
    const prevFollowing = getCreatorFollowing(creator);
    const nextFollowing = !prevFollowing;
    setFollowingMap(prev => ({ ...prev, [key]: nextFollowing }));

    try {
      await dispatch(
        prevFollowing ? unFollow(creator.id) : follow(creator.id),
      ).unwrap();
    } catch (error: any) {
      setFollowingMap(prev => ({ ...prev, [key]: prevFollowing }));
      show({
        type: 'error',
        title:
          typeof error === 'string'
            ? error
            : error?.message || 'Unable to update follow status.',
      });
    }
  };

  const handleConnectCreator = async (book: any) => {
    const creator = book?.user;
    if (!creator?.id || isOwnCreator(creator)) return;

    const key = String(creator.id);
    const currentState = getCreatorConnectionState(creator);
    const statusObj = connObjMap[key] ?? creator?.connectionStatus ?? null;

    if (currentState === 'accepted') {
      show({ type: 'info', title: 'Already connected' });
      return;
    }

    if (currentState === 'requested') {
      if (statusObj?.id) {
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
                setConnStateMap(prev => ({ ...prev, [key]: 'none' }));
                setConnObjMap(prev => ({ ...prev, [key]: null }));
                try {
                  await dispatch(
                    withdrawConnection(Number(statusObj.id)),
                  ).unwrap();
                  show({
                    type: 'success',
                    title: 'Connection request withdrawn',
                  });
                } catch (error: any) {
                  setConnStateMap(prev => ({ ...prev, [key]: 'requested' }));
                  setConnObjMap(prev => ({ ...prev, [key]: statusObj }));
                  show({
                    type: 'error',
                    title:
                      typeof error === 'string'
                        ? error
                        : error?.message || 'Unable to withdraw request.',
                  });
                }
              },
            },
          ],
        );
      } else {
        show({ type: 'info', title: 'Connection request already sent.' });
      }
      return;
    }

    if (currentState === 'incoming' && statusObj?.id) {
      setConnStateMap(prev => ({ ...prev, [key]: 'accepted' }));
      try {
        await dispatch(acceptConnection(Number(statusObj.id))).unwrap();
        setConnObjMap(prev => ({
          ...prev,
          [key]: { ...statusObj, status: 'accepted' },
        }));
        show({ type: 'success', title: 'Connection accepted' });
      } catch (error: any) {
        setConnStateMap(prev => ({ ...prev, [key]: 'incoming' }));
        show({
          type: 'error',
          title:
            typeof error === 'string'
              ? error
              : error?.message || 'Unable to accept connection.',
        });
      }
      return;
    }

    setConnStateMap(prev => ({ ...prev, [key]: 'requested' }));
    try {
      const res = await dispatch(connect(Number(creator.id))).unwrap();
      const returnedConn = res?.data ?? null;
      const statusFromRes = String(
        returnedConn?.status ?? res?.status ?? '',
      ).toLowerCase();
      setConnObjMap(prev => ({ ...prev, [key]: returnedConn }));
      setConnStateMap(prev => ({
        ...prev,
        [key]: statusFromRes === 'accepted' ? 'accepted' : 'requested',
      }));
      show({
        type: 'success',
        title: res?.message || 'Connection request sent.',
      });
    } catch (error: any) {
      const message =
        typeof error === 'string'
          ? error
          : error?.message || 'Unable to send connection request.';
      if (message.toLowerCase().includes('already')) {
        setConnStateMap(prev => ({ ...prev, [key]: 'requested' }));
        show({ type: 'info', title: message });
      } else {
        setConnStateMap(prev => ({ ...prev, [key]: 'none' }));
        show({ type: 'error', title: message });
      }
    }
  };

  const handleBack = () => navigation.goBack();

  const backgroundColor = useMemo(
    () => (isDark ? themeColors.black : themeColors.appBackground),
    [isDark],
  );

  // ✅ Fetch function to avoid code duplication
  const fetchBooks = useCallback(
    (params: {
      page: number;
      sort_by?: string;
      search?: string;
      genre_id?: string;
    }) => {
      dispatch(
        getBooks({
          page: params.page,
          sort_by: params.sort_by !== undefined ? params.sort_by : sortBy,
          search: params.search !== undefined ? params.search : search,
          genre_id: params.genre_id !== undefined ? params.genre_id : genreId,
        }),
      );
    },
    [dispatch, sortBy, search, genreId],
  );

  // ✅ initial fetch
  useEffect(() => {
    fetchBooks({
      page: 1,
      sort_by: sortBy,
      search: search,
      genre_id: genreId,
    });
  }, []);

  // ✅ set initial bookmark + likes
  useEffect(() => {
    if (!books?.length) return;

    const bookmarked = books
      .filter((item: any) => item.isWishlisted === 1)
      .map((item: any) => item.id);

    dispatch(setInitialBookmarks(bookmarked));

    const liked = books
      .filter((item: any) => item.isLiked === 1)
      .map((item: any) => item.id);

    dispatch(setInitialLikes(liked));

    const reactions: Record<string, string> = {};
    const likeCounts: Record<string, number> = {};

    books.forEach((item: any) => {
      likeCounts[item.id] = item.likes_count || 0;

      if (item.emoji_type) {
        reactions[item.id] = item.emoji_type;
      }
    });

    dispatch(setInitialReactions(reactions));
    dispatch(setInitialLikeCounts(likeCounts));
  }, [books]);

  // ✅ pagination
  const isFetchingMore = useRef(false);

  const handleScroll = () => {
    // Close reaction popup when scrolling
    if (activeReactionBookId) {
      setActiveReactionBookId(null);
    }
  };

  useFocusEffect(
    useCallback(() => {
      return () => {
        setActiveReactionBookId(null);
      };
    }, [])
  );



  const loadMore = useCallback(() => {
    if (loading || isFetchingMore.current || !hasMore) {
      return;
    }

    isFetchingMore.current = true;

    dispatch(
      getBooks({
        page: page + 1,
        sort_by: sortBy,
        search,
        genre_id: genreId,
      }),
    ).finally(() => {
      isFetchingMore.current = false;
    });
  }, [page, hasMore, loading, sortBy, search, genreId]);

  // ✅ refresh
  const onRefresh = async () => {
    setRefreshing(true);

    await dispatch(
      getBooks({
        page: 1,
        sort_by: sortBy,
        search: search,
        genre_id: genreId,
      }),
    );

    setRefreshing(false);
  };

  // ✅ Function to close search and reset everything
  const handleCloseSearch = () => {
    setShowSearch(false);
    setSearch('');

    // Reset to first page with cleared search
    dispatch(
      getBooks({
        page: 1,
        sort_by: sortBy,
        search: '',
        genre_id: genreId,
      }),
    );
  };

  // ✅ Function to close genre dropdown and reset everything
  const handleCloseGenre = () => {
    setShowGenreDropdown(false);
    setGenreId('');

    // Reset to first page with cleared genre
    dispatch(
      getBooks({
        page: 1,
        sort_by: sortBy,
        search: search,
        genre_id: '',
      }),
    );
  };

  // ✅ Toggle search with reset on close
  const handleSearchToggle = () => {
    if (showSearch) {
      // Closing search - reset everything
      handleCloseSearch();
    } else {
      // Opening search
      setShowSearch(true);
    }
  };

  // ✅ Toggle genre dropdown with reset on close
  const handleGenreToggle = () => {
    if (showGenreDropdown) {
      // Closing genre dropdown - reset everything
      handleCloseGenre();
    } else {
      // Opening genre dropdown
      setShowGenreDropdown(true);
    }
  };

  // ✅ footer
  const renderFooter = () => {
    if (loading && page > 1) {
      return (
        <View style={{ paddingVertical: 20 }}>
          <CardSkeleton width={CARD_WIDTH} height={260} />
        </View>
      );
    }

    if (!hasMore && books.length > 0) {
      return (
        <Text
          style={{
            textAlign: 'center',
            padding: 20,
            opacity: 0.6,
            color: themeColors.white,
          }}
        >
          🎉 You've reached the end
        </Text>
      );
    }

    return null;
  };

  // ✅ empty
  const renderEmpty = () => {
    if (loading) return null;

    return (
      <View
        style={{
          alignItems: 'center',
          marginTop: 100,
        }}
      >
        <StarBanner />
        <Text style={{ color: themeColors.primary, fontFamily: Fonts.Medium, fontSize: 16 }}>Oops! No Books Found</Text>
      </View>
    );
  };

  // ✅ skeleton
  const skeletonData = Array.from({ length: 6 }, (_, i) => ({
    id: i,
  }));

  const hideHeader =
    showSearch &&
    search.trim().length > 0 &&
    books.length === 0 &&
    !loading;

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        {
          backgroundColor,
        },
      ]}
      edges={['top', 'left', 'right']}
    >
      <StatusBar
        translucent
        barStyle={isDark ? 'light-content' : 'dark-content'}
      />

      <AuthHeader
        showBack
        title="Books"
        count={pagination?.total_contents}
        showCount={!loading && pagination?.total_contents !== undefined}
        onBack={handleBack}
        // ✅ Search props
        showSearchIcon={true}
        showSearchOpen={showSearch}
        onSearchToggle={handleSearchToggle}
        search={search}
        setSearch={setSearch}
        onSearch={(text: string) => {
          setSearch(text);
          dispatch(
            getBooks({
              page: 1,
              sort_by: sortBy,
              search: text,
              genre_id: genreId,
            }),
          );
        }}
        // ✅ Genre props
        showGenreIcon={true}
        showGenreDropdown={showGenreDropdown}
        handleGenre={handleGenreToggle}
        genre={genreId}
        setGenre={setGenreId}
        onGenreChange={(value: string) => {
          setGenreId(value);
          dispatch(
            getBooks({
              page: 1,
              sort_by: sortBy,
              search: search,
              genre_id: value,
            }),
          );
        }}
        dropdownType="genre"
      />

      <FlatList
        ListHeaderComponent={
          <>
            <OngoingBookContestCTA />
            {!hideHeader ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderBottomColor: themeColors.gray,
                  borderBottomWidth: 0.5,
                  marginBottom: 10,
                }}
              >
                <Tabs tabs={TABS} activeTab={activeTab} onChange={tab => {
                  if (activeReactionBookId) setActiveReactionBookId(null);
                  setActiveTab(tab);
                  const newSort = tab === 'Most Rated' ? 'most_rated' : tab === 'Most Viewed' ? 'most_viewed' : 'recent';
                  setSortBy(newSort);
                  dispatch(getBooks({ page: 1, sort_by: newSort, search, genre_id: genreId }));
                }} />
                <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('AddBook')}><Plus size={28} /></TouchableOpacity>
              </View>
            ) : null}
          </>
        }
        data={loading && page === 1 ? skeletonData : books}
        keyExtractor={(item: any) => item?.id?.toString()}
        numColumns={2}
        contentContainerStyle={styles.listContainer}
        columnWrapperStyle={styles.row}
        initialNumToRender={6}
        maxToRenderPerBatch={10}
        updateCellsBatchingPeriod={50}
        windowSize={10}
        removeClippedSubviews={true}
        refreshing={refreshing}
        onRefresh={onRefresh}
        ListFooterComponent={renderFooter}
        ListEmptyComponent={renderEmpty}
        showsVerticalScrollIndicator={false}
        onEndReached={loadMore}
        onEndReachedThreshold={0.3}
        onScroll={handleScroll} // 👈 Add this
        scrollEventThrottle={16} // 👈 Add this
        renderItem={({ item }: any) => {
          const isReactionOpen = activeReactionBookId === String(item?.id);
          return (
            <View
              style={{
                width: CARD_WIDTH,
              }}
            >
              {loading && page === 1 ? (
                <CardSkeleton width={CARD_WIDTH} height={260} />
              ) : (
                <BookCard
                  image={item?.image}
                  ribbonText={item?.genre?.name || 'Book'}
                  height={260}
                  width={CARD_WIDTH}
                  onPress={() =>
                    navigation.navigate('BookDetails', {
                      bookId: item?.id,
                    })
                  }
                  bookmarked={bookmarkedIds.includes(item?.id)}
                  onBookmark={() => handleBookmark(item?.id)}
                  showCreatorActions={
                    Boolean(item?.user?.id) && !isOwnCreator(item?.user)
                  }
                  isFollowing={getCreatorFollowing(item?.user)}
                  connectionState={getCreatorConnectionState(item?.user)}
                  onMessage={() => handleMessageCreator(item)}
                  onFollow={() => handleFollowCreator(item)}
                  onConnect={() => handleConnectCreator(item)}
                  likes={likeCountMap[item?.id] ?? item?.likes_count}
                  votes={item?.ratings_count ?? 0}
                  views={item?.views}
                  rating={item?.avg_rating ?? '0'}
                  title={item?.title}
                  author={item?.user?.name}
                  handleLike={(reaction?: ReactionType) =>
                    handleLike({
                      id: item?.id,
                      emoji_type: reaction || 'Heart',
                      likes_count: item?.likes_count || 0,
                      isReactionPress: reaction !== undefined,
                    })
                  }
                  emoji_type={
                    likedIds.includes(item?.id)
                      ? reactionMap[item?.id] ?? item?.emoji_type
                      : null
                  }
                  isLiked={likedIds.includes(item?.id)}
                  reactionPopupVisible={isReactionOpen}
                  onOpenReaction={() => {
                    setActiveReactionBookId(String(item?.id));
                  }}
                  onCloseReaction={() => {
                    setActiveReactionBookId(null);
                  }}
                />
              )}
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
};

export default AllBooks;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },

  listContainer: {
    paddingHorizontal: CARD_MARGIN,
    paddingBottom: 20,
  },

  row: {
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  addBtn: {
    backgroundColor: themeColors.primary,
    padding: 2,
    borderRadius: 100,
  },
});
