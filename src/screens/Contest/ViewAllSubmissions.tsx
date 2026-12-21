import {
  FlatList,
  Modal,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import React, {
  useMemo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import AuthHeader from '../../components/Header/AuthHeader';
import { useNavigation, useRoute } from '@react-navigation/native';
import { themeColors } from '../../theme/colors';
import SubmissionCard from './components/SubmissionCard';
import { useDispatch, useSelector } from 'react-redux';
import {
  getParticipantsByContestId,
  resetParticipants,
} from '../../redux/slices/contestSlice';
import {
  extractUserSubmissions,
  getUserSubmissionsByContestId,
} from '../../services/contestApi';

import { ActivityIndicator } from 'react-native-paper';
import AppLoader from '../../components/Loader/AppLoader';
import { Fonts } from '../../constants/Fonts';
import {
  hasContestStarted,
  isBookContestData,
  navigateToContestEntry,
} from '../../utils/contest';

type SubmissionSortKey = 'rating' | 'top_50' | 'top_100' | 'newest' | 'oldest';

const SORT_OPTIONS: { label: string; value: SubmissionSortKey }[] = [
  { label: 'Most Rated', value: 'rating' },
  { label: 'Top 50', value: 'top_50' },
  { label: 'Top 100', value: 'top_100' },
  { label: 'Newest to oldest', value: 'newest' },
  { label: 'Oldest to newest', value: 'oldest' },
];

const compareByRatingTieBreakers = (a: any, b: any): number => {
  const votesDiff = Number(b?.ratings_count ?? 0) - Number(a?.ratings_count ?? 0);
  if (votesDiff !== 0) return votesDiff;

  const ratingDiff = Number(b?.avg_rating ?? 0) - Number(a?.avg_rating ?? 0);
  if (ratingDiff !== 0) return ratingDiff;

  const likesDiff = Number(b?.likes_count ?? 0) - Number(a?.likes_count ?? 0);
  if (likesDiff !== 0) return likesDiff;

  const viewsDiff = Number(b?.views ?? 0) - Number(a?.views ?? 0);
  if (viewsDiff !== 0) return viewsDiff;

  const aTime = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
  const bTime = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
  return aTime - bTime;
};

const ViewAllSubmissions = () => {
  const navigation = useNavigation<any>();
  const dispatch = useDispatch<any>();
  const route = useRoute<any>();
  const { contestId, startDate: paramStartDate } = route.params || {};
  const isDark = true;
  const [refreshing, setRefreshing] = useState(false);
  const [bookmarkedItems, setBookmarkedItems] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SubmissionSortKey>('rating');
  const [showSearch, setShowSearch] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);

  const initialMySubmissions = useMemo(
    () =>
      Array.isArray(route.params?.initialMySubmissions)
        ? route.params.initialMySubmissions
        : [],
    [route.params?.initialMySubmissions],
  );

  const [mySubmissions, setMySubmissions] = useState<any[]>(initialMySubmissions);
  const [mySubmissionsLoading, setMySubmissionsLoading] = useState<boolean>(
    () =>
      Boolean(contestId) &&
      Boolean(route.params?.initialMySubmissionsOnly) &&
      initialMySubmissions.length === 0,
  );
  const [mySubmissionOnly, setMySubmissionOnly] = useState(
    Boolean(route.params?.initialMySubmissionsOnly),
  );

  useEffect(() => {
    setMySubmissionOnly(Boolean(route.params?.initialMySubmissionsOnly));
  }, [contestId, route.params?.initialMySubmissionsOnly]);

  useEffect(() => {
    if (initialMySubmissions.length > 0) {
      setMySubmissions(initialMySubmissions);
    }
  }, [contestId, initialMySubmissions]);

  const isFetchingMore = useRef(false);

  /* ---------------- REDUX ---------------- */

  const {
    participants,
    participantsLoading,
    participantsPage,
    participantsHasMore,
    participantsTotalItems,
    selectedContest,
  } = useSelector((state: any) => state.contest);
  const authUser = useSelector((state: any) => state.auth?.user);

  const contestObj =
    route.params?.contest ||
    (String(selectedContest?.id) === String(contestId)
      ? selectedContest
      : null);

  const isBookContest = isBookContestData(contestObj);

  const effectiveStartDate =
    paramStartDate ||
    route.params?.contest?.start_date ||
    (String(selectedContest?.id) === String(contestId)
      ? selectedContest?.start_date
      : undefined);

  const isContestUpcoming = effectiveStartDate
    ? !hasContestStarted(effectiveStartDate)
    : false;

  /* ---------------- INITIAL FETCH ---------------- */

  useEffect(() => {
    if (!contestId || isContestUpcoming) return;

    dispatch(resetParticipants());

    dispatch(
      getParticipantsByContestId({
        contest_id: contestId,
        page: 1,
        search: '',
        sort_by: 'rating',
      }),
    );
  }, [contestId, isContestUpcoming, dispatch]);

  useEffect(() => {
    let active = true;
    if (!contestId || isContestUpcoming) {
      setMySubmissions([]);
      setMySubmissionsLoading(false);
      return;
    }

    setMySubmissionsLoading(true);
    getUserSubmissionsByContestId(contestId)
      .then((res: any) => {
        if (!active) return;
        const extracted = extractUserSubmissions(res);
        setMySubmissions(extracted);
      })
      .catch(() => {
        if (active && initialMySubmissions.length === 0) {
          setMySubmissions([]);
        }
      })
      .finally(() => {
        if (active) setMySubmissionsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [contestId, isContestUpcoming, initialMySubmissions.length]);

  const normalizedAuthUser = authUser?.data ?? authUser?.user ?? authUser;
  const currentViewerId =
    normalizedAuthUser?.id ?? normalizedAuthUser?.userId ?? normalizedAuthUser?.user_id;
  const currentViewerUsername = String(
    normalizedAuthUser?.user_name ?? normalizedAuthUser?.username ?? '',
  )
    .trim()
    .toLowerCase();

  const resolvedMySubmissions = useMemo(() => {
    if (mySubmissions.length > 0) return mySubmissions;
    if (!Array.isArray(participants) || participants.length === 0) return [];
    if (!currentViewerId && !currentViewerUsername) return [];

    return participants.filter((item: any) => {
      const entryUserId =
        item?.user?.id ?? item?.user_id ?? item?.added_by ?? item?.userId;
      if (
        currentViewerId != null &&
        entryUserId != null &&
        String(entryUserId) === String(currentViewerId)
      ) {
        return true;
      }
      const entryUsername = String(
        item?.user?.user_name ?? item?.user?.username ?? '',
      )
        .trim()
        .toLowerCase();
      return Boolean(
        currentViewerUsername &&
          entryUsername &&
          entryUsername === currentViewerUsername,
      );
    });
  }, [mySubmissions, participants, currentViewerId, currentViewerUsername]);

  const mySubmissionIdSet = useMemo(
    () => new Set(resolvedMySubmissions.map((item: any) => String(item?.id))),
    [resolvedMySubmissions],
  );

  /* ---------------- LOAD MORE ---------------- */

  const loadMore = async () => {
    if (
      mySubmissionOnly ||
      participantsLoading ||
      !participantsHasMore ||
      !contestId ||
      isFetchingMore.current
    ) {
      return;
    }

    isFetchingMore.current = true;

    try {
      await dispatch(
        getParticipantsByContestId({
          contest_id: contestId,
          page: participantsPage + 1,
          search,
          sort_by: sortBy,
        }),
      );
    } finally {
      isFetchingMore.current = false;
    }
  };

  /* ---------------- REFRESH ---------------- */

  const onRefresh = async () => {
    if (!contestId) return;

    setRefreshing(true);

    try {
      if (mySubmissionOnly) {
        const res = await getUserSubmissionsByContestId(contestId);
        setMySubmissions(extractUserSubmissions(res));
      } else {
        dispatch(resetParticipants());
        await dispatch(
          getParticipantsByContestId({
            contest_id: contestId,
            page: 1,
            search,
            sort_by: sortBy,
          }),
        );
      }
    } finally {
      setRefreshing(false);
    }
  };

  /* ---------------- THEME ---------------- */

  const backgroundColor = useMemo(
    () => (isDark ? themeColors.black : themeColors.appBackground),
    [isDark],
  );

  /* ---------------- BOOKMARK ---------------- */

  const toggleBookmark = useCallback((id: string) => {
    setBookmarkedItems(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id],
    );
  }, []);

  /* ---------------- DATA ---------------- */

  const filteredSortedMySubmissions = useMemo(() => {
    if (!mySubmissionOnly) return [];
    const q = search.trim().toLowerCase();
    const filtered = resolvedMySubmissions.filter((item: any) => {
      if (!q) return true;
      const fields = [
        item?.title,
        item?.story,
        item?.user?.name,
        item?.user?.user_name,
      ];
      return fields.some(val => String(val || '').toLowerCase().includes(q));
    });

    const sorted = [...filtered].sort((a: any, b: any) => {
      const aTime = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (sortBy === 'newest') return bTime - aTime;
      if (sortBy === 'oldest') return aTime - bTime;
      return compareByRatingTieBreakers(a, b);
    });

    if (sortBy === 'top_50') return sorted.slice(0, 50);
    if (sortBy === 'top_100') return sorted.slice(0, 100);
    return sorted;
  }, [mySubmissionOnly, resolvedMySubmissions, search, sortBy]);

  const submissions = useMemo(() => {
    if (isContestUpcoming) return [];
    if (mySubmissionOnly) return filteredSortedMySubmissions;
    // Keep server order untouched in All mode (tie-breakers handled by backend).
    return participants || [];
  }, [
    participants,
    isContestUpcoming,
    mySubmissionOnly,
    filteredSortedMySubmissions,
  ]);

  const headerCount = mySubmissionOnly
    ? filteredSortedMySubmissions.length
    : participantsTotalItems || submissions.length;

  const headerCountLabel = `${headerCount} ${
    headerCount === 1 ? 'Submission' : 'Submissions'
  }`;

  const activeSortLabel =
    SORT_OPTIONS.find(opt => opt.value === sortBy)?.label || 'Most Rated';

  const handleSortSelect = (value: SubmissionSortKey) => {
    setSortMenuOpen(false);
    setSortBy(value);
    if (!mySubmissionOnly && contestId && !isContestUpcoming) {
      dispatch(resetParticipants());
      dispatch(
        getParticipantsByContestId({
          contest_id: contestId,
          page: 1,
          search,
          sort_by: value,
        }),
      );
    }
  };

  /* ---------------- RENDER ITEM ---------------- */

  const renderItem = useCallback(
    ({ item }: any) => {
      const isBookmarked = bookmarkedItems.includes(item?.id);
      const isOwnEntry =
        mySubmissionOnly ||
        mySubmissionIdSet.has(String(item?.id)) ||
        (!!currentViewerId &&
          String(
            item?.user?.id ?? item?.user_id ?? item?.added_by ?? item?.userId,
          ) === String(currentViewerId));

      return (
        <View style={styles.cardWrapper}>
          <SubmissionCard
            url={item?.image}
            title={item?.title}
            subtitle={item?.story}
            view={item?.views}
            votesCount={item?.ratings_count}
            type={item?.type}
            bookmarked={isBookmarked}
            isOwnEntry={isOwnEntry}
            onSaved={() => toggleBookmark(item?.id)}
            onPress={() => {
              navigateToContestEntry(navigation, item, isBookContest);
            }}
            user={item?.user?.name}
          />
        </View>
      );
    },
    [
      bookmarkedItems,
      mySubmissionOnly,
      mySubmissionIdSet,
      currentViewerId,
      isBookContest,
      navigation,
      toggleBookmark,
    ],
  );

  /* ---------------- KEY EXTRACTOR ---------------- */

  const keyExtractor = useCallback(
    (item: any, index: number) => `${item?.id}-${index}`,
    [],
  );

  /* ---------------- STATUS BAR ---------------- */

  useEffect(() => {
    StatusBar.setBarStyle(isDark ? 'light-content' : 'dark-content');
  }, [isDark]);

  /* ---------------- FULLSCREEN LOADER ---------------- */

  if (
    submissions.length === 0 &&
    (mySubmissionOnly ? mySubmissionsLoading || participantsLoading : participantsLoading)
  ) {
    return <AppLoader visible />;
  }

  /* ---------------- FOOTER ---------------- */

  const renderFooter = () => {
    if (mySubmissionOnly || !participantsLoading || !participantsHasMore) {
      return null;
    }

    return (
      <View style={{ paddingVertical: 20 }}>
        <ActivityIndicator size="small" color={themeColors.primary as any} />
      </View>
    );
  };

  /* ---------------- EMPTY ---------------- */

  const renderEmpty = () => {
    if (participantsLoading && !mySubmissionOnly) return null;

    if (isContestUpcoming) {
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>Submissions Locked</Text>

          <Text style={styles.emptySubtitle}>
            Submissions will be visible once the contest starts.
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyTitle}>No Submissions Found</Text>

        <Text style={styles.emptySubtitle}>
          {mySubmissionOnly
            ? resolvedMySubmissions.length === 0
              ? 'You have not submitted any entries for this contest yet.'
              : 'No matching entries found in your submissions.'
            : 'No submissions yet.'}
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor }]}
      edges={['top', 'left', 'right']}
    >
      <StatusBar translucent barStyle={'light-content'} />

      <AuthHeader
        showBack
        title="Submissions"
        fontSize={20}
        onBack={() => navigation.goBack()}
        showSearchIcon
        search={search}
        setSearch={setSearch}
        showSearchOpen={showSearch}
        onSearchToggle={() => {
          setShowSearch(prev => {
            const next = !prev;

            if (!next) {
              setSearch('');
              if (!mySubmissionOnly) {
                dispatch(
                  getParticipantsByContestId({
                    contest_id: contestId,
                    page: 1,
                    search: '',
                    sort_by: sortBy,
                  }),
                );
              }
            }

            return next;
          });
        }}
        onSearch={(text: string) => {
          setSearch(text);
          if (!mySubmissionOnly) {
            dispatch(
              getParticipantsByContestId({
                contest_id: contestId,
                page: 1,
                search: text,
                sort_by: sortBy,
              }),
            );
          }
        }}
      />

      {/* Toolbar: Total Submissions Count + Sort Dropdown + Single My Submission Toggle Pill */}
      {!isContestUpcoming && (
        <View style={styles.toolbar}>
          <Text style={styles.countText}>{headerCountLabel}</Text>

          <View style={styles.toolbarRight}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setSortMenuOpen(true)}
              style={styles.sortPill}
            >
              <Ionicons name="funnel-outline" size={14} color={themeColors.white} />
              <Text style={styles.sortPillText}>{activeSortLabel}</Text>
              <Ionicons name="chevron-down" size={14} color="#9CA3AF" />
            </TouchableOpacity>

            {(resolvedMySubmissions.length > 0 || mySubmissionOnly) && (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setMySubmissionOnly(prev => !prev)}
                style={[
                  styles.myPill,
                  mySubmissionOnly && styles.myPillActive,
                ]}
              >
                {mySubmissionOnly && (
                  <Ionicons
                    name="checkmark"
                    size={13}
                    color={themeColors.black}
                  />
                )}
                <Text
                  style={[
                    styles.myPillText,
                    mySubmissionOnly && styles.myPillTextActive,
                  ]}
                >
                  {resolvedMySubmissions.length <= 1
                    ? `My Submission (${resolvedMySubmissions.length})`
                    : `My Submissions (${resolvedMySubmissions.length})`}
                </Text>
                {mySubmissionOnly && (
                  <Ionicons name="close" size={13} color={themeColors.black} />
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      <FlatList
        data={submissions}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListFooterComponent={renderFooter}
        ListEmptyComponent={renderEmpty}
        refreshing={refreshing}
        onRefresh={onRefresh}
        removeClippedSubviews={false}
        onEndReachedThreshold={0.8}
        onEndReached={loadMore}
      />

      <Modal
        visible={sortMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSortMenuOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSortMenuOpen(false)}
        >
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Sort Submissions</Text>
            {SORT_OPTIONS.map(option => {
              const selected = sortBy === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.sortOptionRow,
                    selected && styles.sortOptionRowActive,
                  ]}
                  onPress={() => handleSortSelect(option.value)}
                >
                  <Text
                    style={[
                      styles.sortOptionText,
                      selected && { color: themeColors.primary, fontFamily: Fonts.Bold },
                    ]}
                  >
                    {option.label}
                  </Text>
                  {selected && (
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={themeColors.primary}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
};

export default ViewAllSubmissions;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },

  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 10,
    gap: 8,
  },

  countText: {
    color: themeColors.white,
    fontSize: 13,
    fontFamily: Fonts.SemiBold,
  },

  toolbarRight: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },

  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#1E1E22',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },

  sortPillText: {
    color: themeColors.white,
    fontSize: 12,
    fontFamily: Fonts.Medium,
  },

  myPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#1E1E22',
    borderWidth: 1,
    borderColor: 'rgba(255,184,0,0.45)',
  },

  myPillActive: {
    backgroundColor: themeColors.primary,
    borderColor: themeColors.primary,
  },

  myPillText: {
    color: themeColors.primary,
    fontSize: 12,
    fontFamily: Fonts.SemiBold,
  },

  myPillTextActive: {
    color: themeColors.black,
    fontFamily: Fonts.Bold,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },

  modalSheet: {
    backgroundColor: '#18181B',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },

  modalTitle: {
    color: themeColors.white,
    fontSize: 16,
    fontFamily: Fonts.Bold,
    marginBottom: 10,
  },

  sortOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
  },

  sortOptionRowActive: {
    backgroundColor: 'rgba(255,184,0,0.1)',
  },

  sortOptionText: {
    color: themeColors.white,
    fontSize: 14,
    fontFamily: Fonts.Medium,
  },

  listContent: {
    paddingVertical: 6,
    paddingBottom: 40,
    flexGrow: 1,
  },

  cardWrapper: {
    marginBottom: 4,
  },

  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 120,
    paddingHorizontal: 20,
  },

  emptyTitle: {
    color: themeColors.white,
    fontSize: 18,
    fontFamily: Fonts.Bold,
    textAlign: 'center',
  },

  emptySubtitle: {
    color: '#999',
    fontSize: 14,
    fontFamily: Fonts.Regular,
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 20,
  },
});
