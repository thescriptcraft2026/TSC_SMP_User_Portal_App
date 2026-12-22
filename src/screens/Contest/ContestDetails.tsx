import {
  Dimensions,
  FlatList,
  Image,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { themeColors } from '../../theme/colors';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import AuthHeader from '../../components/Header/AuthHeader';
import Share from '../../assets/SVG/Share';
import FastImage from 'react-native-fast-image';
import { Fonts } from '../../constants/Fonts';
import Calendar from '../../assets/SVG/Calendar';
import PrimaryButton from '../../components/Buttons/PrimaryButton';
import LinearGradient from 'react-native-linear-gradient';
import { ParticipantCard } from './components/ParticipantCard';
import { InfoItem } from './components/InfoItem';
import WinnerCard from './components/WinnerCard';
import { useDispatch, useSelector } from 'react-redux';
import { useToast } from '../../components/Toast/ToastProvider';
import {
  getContestByIdThunk,
  getContestStatusThunk,
  getParticipantsByContestId,
  toggleBookmarkLocal,
  toggleContestBookmark,
  toggleContestWishlistStatus,
} from '../../redux/slices/contestSlice';
import { formatCount, formatDate } from '../../utils/date';
import Users from '../../assets/SVG/Users';
import Movie from '../../assets/SVG/Movie';
import UserTwo from '../../assets/SVG/UserTwo';
import StarTwo from '../../assets/SVG/StarTwo';
import Note from '../../assets/SVG/Note';
import Ionicons from '@react-native-vector-icons/ionicons';
import RenderHTML from 'react-native-render-html';
import { useShare } from '../../hooks/useShare';
import ContestDetailsSkeleton from './components/ContestDetailsSkeleton';
import NotFoundScreen from '../NotFoundScreen';
import PrizeMoneyCard from './components/PrizeMoneyCard';
import ContestWinnerPodium from '../../components/ContestWinnerPodium/ContestWinnerPodium';
import {
  getContestStatus,
  hasContestExpired,
  hasContestStarted,
  navigateToContestEntry,
} from '../../utils/contest';
import { getMyBookContestSubmission } from '../../services/bookApi';
import {
  extractUserSubmissions,
  getUserSubmissionsByContestId,
} from '../../services/contestApi';

// Face to Fame is explicitly open to all eligible users; it must not depend
// on a user's optional creator-role assignments.
const OPEN_PARTICIPATION_CONTEST_IDS = new Set([
  '2474b759-13ce-4fbd-9c82-1166df5bd697',
]);

const ContestDetails = () => {
  const navigation = useNavigation<any>();
  const isDark = true;
  const route = useRoute<any>();
  const contestId = route.params?.contestId || route.params?.id;
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch<any>();
  const { show } = useToast();
  const [showFullDescription, setShowFullDescription] = useState(false);
  const { width, height: windowHeight } = useWindowDimensions();
  const bannerHeight = useMemo(
    () =>
      Math.round(
        Math.min(
          Math.max(windowHeight * 0.40, 280),
          Platform.OS === 'ios' && Platform.isPad ? 440 : 380,
        ),
      ),
    [windowHeight],
  );
  const [imageError, setImageError] = useState(false);

  const { selectedContest, bookmarkedIds, loading, error: contestError } = useSelector(
    (state: any) => state.contest,
  );

  const participantsCount = selectedContest?.participants_count;
  const {
    contestStatus: contestStatusData,
    contestStatusLoading,
    contestStatusError,
  } = useSelector((state: any) => state.contest);

  const user = useSelector((state: any) => state.auth?.user);
  const [hasBookSubmission, setHasBookSubmission] = useState(false);
  const [mySubmissions, setMySubmissions] = useState<any[]>([]);
  const [timeTick, setTimeTick] = useState(0);
  const [winnersPageSize, setWinnersPageSize] = useState(25);

  useEffect(() => {
    setWinnersPageSize(25);
  }, [contestId]);

  const isParticipated = contestStatusData?.isParticipated ?? false;
  const isWishlisted = contestStatusData?.isWishlisted ?? false;

  const submissionLimitType = selectedContest?.submission_limit_type; // "single" | "multiple"
  const isSingleLimit = submissionLimitType === 'single';

  const isBookContest = useMemo(() => {
    const values = [
      selectedContest?.contest_type,
      selectedContest?.contestType,
      selectedContest?.contest_kind,
      selectedContest?.contestKind,
      selectedContest?.content_type,
      selectedContest?.contest_content_type,
      selectedContest?.type,
      selectedContest?.submission_type,
    ].map(value => String(value ?? '').toLowerCase());

    return (
      values.some(value => value === 'book' || value.includes('book')) ||
      Number(
        selectedContest?.book_submission_limit ||
          selectedContest?.max_books ||
          selectedContest?.selection_limit,
      ) > 0 ||
      selectedContest?.is_book_contest === 1 ||
      selectedContest?.is_book_contest === true
    );
  }, [selectedContest]);

  // Only block the button when it's a single-submission contest AND the user already participated
  const blockParticipation =
    isSingleLimit && (isParticipated || (isBookContest && hasBookSubmission));

  const backgroundColor = useMemo(
    () => (isDark ? themeColors.black : themeColors.appBackground),
    [isDark],
  );

  const handleParticipate = () => {
    // Do not allow navigation while the server-side participation status is
    // still being resolved, or after a single-entry submission exists.
    if (contestStatusLoading || blockParticipation) {
      return;
    }

    // Book contests do not use role eligibility or the regular entry form.
    if (isBookContest) {
      navigation.navigate('SelectBooksForContest', { contest: selectedContest });
      return;
    }

    // This contest is open to all users. Eligibility rules such as age and
    // verified contact details remain enforced by the participation flow/API.
    if (OPEN_PARTICIPATION_CONTEST_IDS.has(String(selectedContest?.id ?? contestId))) {
      navigation.navigate('ParticipateNow', { contest_id: selectedContest });
      return;
    }

    const userRoleIds = user?.roles?.map((role: any) => Number(role?.id)) || [];

    const contestRoleIds =
      selectedContest?.roles?.map((role: any) => Number(role?.id)) || [];

    console.log('User Role IDs:', userRoleIds);
    console.log('Contest Role IDs:', contestRoleIds);

    const isEligible = userRoleIds.some((roleId: any) =>
      contestRoleIds.includes(roleId),
    );

    console.log('Is Eligible:', isEligible);

    if (!isEligible) {
      show({
        type: 'error',
        title: 'You are not eligible for contest',
      });
      return;
    }

    navigation.navigate('ParticipateNow', { contest_id: selectedContest });
  };

  const contestStatus = getContestStatus(
    selectedContest?.start_date,
    selectedContest?.end_date,
  );

  const hasStarted = hasContestStarted(selectedContest?.start_date);

  const isExpired = hasContestExpired(selectedContest?.end_date);

  const isUpcoming = !hasStarted;

  useEffect(() => {
    const parseTarget = (dateStr?: string) =>
      dateStr ? new Date(dateStr.replace('Z', '')).getTime() : NaN;
    const now = Date.now();
    const upcomingTransitions = [
      parseTarget(selectedContest?.start_date),
      parseTarget(selectedContest?.end_date),
    ].filter(ts => Number.isFinite(ts) && ts > now);

    if (!upcomingTransitions.length) return;

    const msUntilNext = Math.min(...upcomingTransitions) - now;
    const delay = Math.min(msUntilNext + 250, 2147483647);
    const timer = setTimeout(() => setTimeTick(prev => prev + 1), delay);
    return () => clearTimeout(timer);
  }, [selectedContest?.start_date, selectedContest?.end_date, timeTick]);

  useFocusEffect(
    useCallback(() => {
      if (!contestId) return;

      let active = true;
      const refreshStatus = async () => {
        const contest = await dispatch(getContestByIdThunk(contestId)).unwrap();
        dispatch(getContestStatusThunk(contestId));

        const values = [
          contest?.contest_type,
          contest?.contestType,
          contest?.content_type,
          contest?.contest_content_type,
          contest?.type,
          contest?.submission_type,
        ].map(value => String(value ?? '').toLowerCase());
        const isBook =
          values.some(value => value === 'book' || value.includes('book')) ||
          Number(
            contest?.book_submission_limit ||
              contest?.max_books ||
              contest?.selection_limit,
          ) > 0 ||
          contest?.is_book_contest === 1 ||
          contest?.is_book_contest === true;

        if (!isBook) {
          if (active) setHasBookSubmission(false);
          if (hasContestStarted(contest?.start_date)) {
            try {
              const subsRes = await getUserSubmissionsByContestId(contestId);
              if (active) setMySubmissions(extractUserSubmissions(subsRes));
            } catch {
              if (active) setMySubmissions([]);
            }
          } else if (active) {
            setMySubmissions([]);
          }
          return;
        }

        if (active) setMySubmissions([]);

        try {
          const submission = await getMyBookContestSubmission(contestId);
          // The endpoint returns HTTP 200 with data: null when the user has
          // not submitted yet. Only an actual submission id should lock the
          // single-entry Participate button.
          if (active) setHasBookSubmission(Boolean(submission?.id));
        } catch {
          if (active) setHasBookSubmission(false);
        }
      };

      refreshStatus().catch(() => {
        if (active) setHasBookSubmission(false);
      });

      return () => {
        active = false;
      };
    }, [contestId, user?.id]),
  );

  const leaderboardLimit = selectedContest?.leaderboard_limit ?? 100;
  const minLeaderboardVotes = selectedContest?.min_leaderboard_votes ?? 25;

  const leaderboardData = useMemo(
    () =>
      (selectedContest?.top_five_submissions || [])
        .filter(
          (item: any) => Number(item?.ratings_count ?? 0) >= minLeaderboardVotes,
        )
        .slice(0, leaderboardLimit),
    [selectedContest?.top_five_submissions, minLeaderboardVotes, leaderboardLimit],
  );

  const handleViewMySubmissions = () => {
    if (isUpcoming) {
      show({
        type: 'error',
        title: 'Submissions will be available once the contest starts.',
      });
      return;
    }

    if (isBookContest) {
      navigation.navigate('BookContestSubmissions', {
        contestId: selectedContest?.id || contestId,
        id: selectedContest?.id || contestId,
        contest: selectedContest,
        contestTitle: selectedContest?.title,
        startDate: selectedContest?.start_date,
        mySubmissionsOnly: true,
      });
      return;
    }

    navigation.navigate('ViewAllSubmissions', {
      contestId: selectedContest?.id || contestId,
      startDate: selectedContest?.start_date,
      contest: selectedContest,
      initialMySubmissions: mySubmissions,
      initialMySubmissionsOnly: true,
    });
  };

  const handleViewSubmissions = async () => {
    if (isUpcoming) {
      show({
        type: 'error',
        title: 'Submissions will be available once the contest starts.',
      });
      return;
    }

    const contestTypeValues = [
      selectedContest?.contest_type,
      selectedContest?.contestType,
      selectedContest?.content_type,
      selectedContest?.contest_content_type,
      selectedContest?.type,
      selectedContest?.submission_type,
    ].map(value => String(value ?? '').toLowerCase());
    const isBookContest =
      contestTypeValues.some(value => value === 'book' || value.includes('book')) ||
      Number(selectedContest?.book_submission_limit || selectedContest?.max_books || selectedContest?.selection_limit) > 0 ||
      selectedContest?.is_book_contest === 1 ||
      selectedContest?.is_book_contest === true;
    const effectiveContestId = selectedContest?.id || contestId;

    if (isBookContest) {
      navigation.navigate('BookContestSubmissions', {
        contestId: effectiveContestId,
        id: effectiveContestId,
        contest: selectedContest,
        contestTitle: selectedContest?.title,
        startDate: selectedContest?.start_date,
      });
      return;
    }

    try {
      const res = await dispatch(
        getParticipantsByContestId({
          contest_id: selectedContest?.id,
          page: 1,
          sort_by: 'rating',
        }),
      ).unwrap();
      navigation.navigate('ViewAllSubmissions', {
        participants: res?.data || res || [],
        contestId: selectedContest?.id,
        startDate: selectedContest?.start_date,
      });
    } catch (err) {
      console.log('Participants fetch error', err);
    }
  };

  const handleBookmark = async (id: string) => {
    if (!id) return;

    const isAlreadyBookmarked = isWishlisted;

    // ✅ Instant UI update
    dispatch(toggleContestWishlistStatus());

    try {
      const res = await dispatch(
        toggleContestBookmark({
          contest_id: id,
          type: isAlreadyBookmarked ? 'delete' : 'create',
        }),
      ).unwrap();

      console.log('bookmark api result', res);

      // Refresh status from API
      // await dispatch(getContestStatusThunk(id));

      show({
        type: 'success',
        title: res?.res?.message || res?.message,
      });
    } catch (error) {
      // ❌ Rollback if API fails
      dispatch(toggleContestWishlistStatus());

      show({
        type: 'error',
        title: error,
      });
    }
  };

  const MAX_LENGTH = 180;

  const description = selectedContest?.description || '';

  const plainDescription = description.replace(/<[^>]*>/g, '');

  const isLongText = plainDescription.length > MAX_LENGTH;

  const displayedText = showFullDescription
    ? description
    : `${plainDescription.slice(0, MAX_LENGTH)}...`;

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('BottomTab');
    }
  };

  const { handleShare } = useShare({
    type: 'contest',
    value: selectedContest?.id,
    title: selectedContest?.title,
    description: selectedContest?.genre?.name,
  });

  const winners = [...(selectedContest?.winners || [])].sort(
    (a, b) =>
      Number(a?.winning_position ?? 999999) -
      Number(b?.winning_position ?? 999999),
  );

  const first = winners.find(item => Number(item?.winning_position) === 1);
  const second = winners.find(item => Number(item?.winning_position) === 2);
  const third = winners.find(item => Number(item?.winning_position) === 3);
  const others = winners.filter(item => Number(item?.winning_position) > 3);
  const visibleWinners = winners.slice(0, winnersPageSize);

  const showViewSubmissions =
    !isUpcoming &&
    (selectedContest?.publish_winners || contestStatus === 'completed');

  if (loading) {
    return <ContestDetailsSkeleton />;
  }

  if (!selectedContest) {
    if (!contestId) {
      return (
        <NotFoundScreen
          title="Invalid Contest"
          description="Contest ID is missing or invalid."
          showButton={true}
        />
      );
    }
    if (contestError) {
      return (
        <NotFoundScreen
          title="Contest Not Found"
          description={
            typeof contestError === 'string'
              ? contestError
              : contestError?.message || 'Unable to load contest details.'
          }
          showButton={true}
        />
      );
    }
    return (
      <NotFoundScreen
        title="Contest Not Found"
        description="Unable to load contest details. Please try again later."
        showButton={true}
      />
    );
  }

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor }]}
      edges={['left', 'right']}
    >
      <StatusBar translucent barStyle={'light-content'} />

      {/* SCROLL */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        // contentContainerStyle={{ paddingBottom: 100 }}
        bounces={false}
        overScrollMode="auto"
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingBottom:
            insets.bottom +
            (!selectedContest?.publish_winners && !isExpired ? 150 : 100),
        }}
      >
        <View style={[styles.imageWrapper, { height: bannerHeight }]}>
          {/* AMBIENT BLURRED BACKDROP */}
          <Image
            source={
              imageError || !selectedContest?.image
                ? require('../../assets/images/fallback.png')
                : { uri: selectedContest?.image }
            }
            style={StyleSheet.absoluteFillObject}
            resizeMode="cover"
            blurRadius={Platform.OS === 'ios' ? 25 : 18}
          />
          <View
            style={[
              StyleSheet.absoluteFillObject,
              { backgroundColor: 'rgba(0,0,0,0.45)' },
            ]}
            pointerEvents="none"
          />

          {/* FOREGROUND CONTAINED IMAGE */}
          <TouchableOpacity
            activeOpacity={0.95}
            style={styles.imageTouchArea}
            onPress={() => {
              if (selectedContest?.image) {
                navigation.navigate('ImageViewer', {
                  images: [{ url: selectedContest.image }],
                  index: 0,
                });
              }
            }}
          >
            <FastImage
              source={
                imageError || !selectedContest?.image
                  ? require('../../assets/images/fallback.png')
                  : {
                      uri: selectedContest?.image,
                      priority: FastImage.priority.high,
                    }
              }
              style={styles.image}
              resizeMode={FastImage.resizeMode.contain}
              onError={() => setImageError(true)}
            />
          </TouchableOpacity>

          {/* TOP OVERLAY */}
          <LinearGradient
            colors={['rgba(0,0,0,0.85)', 'rgba(0,0,0,0.3)', 'transparent']}
            style={styles.gradient}
            pointerEvents="none"
          />

          {/* BOTTOM OVERLAY FOR TITLE */}
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.92)']}
            style={styles.bottomOverlay}
            pointerEvents="none"
          />

          {/* HEADER */}
          <View style={styles.headerOverlay} pointerEvents="box-none">
            <AuthHeader
              transparent
              showBack
              onBack={handleBack}
              showBookMark
              postId={selectedContest?.id}
              bookmarked={isWishlisted}
              onToggleBookmark={() => handleBookmark(selectedContest?.id)}
            />
          </View>

          {/* TITLE SECTION */}
          <View style={styles.titleContainer} pointerEvents="box-none">
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={styles.contestBadge}>
                <StarTwo size={18} color={themeColors.primary} />
                <Text style={styles.contestText}>CONTEST</Text>
              </View>
              {selectedContest?.user_rank && (
                <View
                  style={[
                    styles.contestBadge,
                    {
                      backgroundColor: 'rgba(255,184,0,0.7)',
                      borderColor: '#FFB800',
                      paddingVertical: 3,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.contestText,
                      {
                        color: '#FFF',
                      },
                    ]}
                  >
                    🏆 Your Rank: {selectedContest?.user_rank}
                  </Text>
                </View>
              )}
            </View>

            <Text style={styles.title} numberOfLines={2} ellipsizeMode="tail">
              {selectedContest?.title}
            </Text>
            {/* <Text style={styles.subTitle}>
              {selectedContest?.category?.name}
            </Text> */}
          </View>
        </View>

        <View style={styles.scroll}>
          {/* ACTION BAR */}
          <View
            style={[
              styles.actionContainer,
              {
                backgroundColor: isDark ? themeColors.card2 : themeColors.white,
              },
            ]}
          >
            <View style={styles.overlayRow}>
              <UserTwo color={themeColors.primary} size={23} />

              <View style={{ marginLeft: 10 }}>
                <Text
                  style={[
                    styles.overlayParticipants,
                    { color: isDark ? '#fff' : '#000' },
                  ]}
                >
                  {formatCount(participantsCount)}
                </Text>

                <Text style={styles.overlayLabel}>Participants</Text>
              </View>
            </View>

            <View
              style={[
                styles.divider,
                {
                  backgroundColor: isDark
                    ? 'rgba(255,255,255,0.2)'
                    : 'rgba(0, 0, 0, 0.6)',
                },
              ]}
            />
            <View style={styles.overlayRow}>
              <Movie color={themeColors.primary} width={23} height={23} />

              <View style={{ marginLeft: 10 }}>
                <Text
                  style={[
                    styles.overlayParticipants,
                    { color: isDark ? '#fff' : '#000' },
                  ]}
                  numberOfLines={1}
                >
                  {selectedContest?.category?.name || 'N/A'}
                </Text>

                <Text style={styles.overlayLabel}>Category</Text>
              </View>
            </View>
          </View>

          <View
            style={{
              paddingHorizontal: 10,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <View style={{ flex: 1 }}>
              {showViewSubmissions ? (
                <View style={{ gap: 8, marginTop: 10 }}>
                  <PrimaryButton
                    title={
                      mySubmissions.length > 1
                        ? 'View My Submissions'
                        : 'View My Submission'
                    }
                    onPress={handleViewMySubmissions}
                    variant="outline"
                    marginTop={0}
                  />
                  <PrimaryButton
                    title="View Submissions"
                    onPress={handleViewSubmissions}
                    marginTop={0}
                  />
                </View>
              ) : (
                <PrimaryButton
                  title={
                    isExpired
                      ? 'Contest Ended'
                      : contestStatusLoading
                      ? 'Checking Participation'
                      : blockParticipation
                      ? isUpcoming
                        ? 'Already Enrolled'
                        : 'Already Participated'
                      : isUpcoming
                      ? 'Enroll'
                      : 'Participate'
                  }
                  onPress={handleParticipate}
                  disabled={
                    isExpired ||
                    contestStatusLoading ||
                    blockParticipation
                  }
                  marginTop={10}
                  style={{
                    opacity:
                      isExpired ||
                      blockParticipation ||
                      contestStatusLoading
                        ? 0.7
                        : 1,
                  }}
                />
              )}
            </View>

            <TouchableOpacity
              style={styles.actionItem}
              onPress={() => {
                handleShare({
                  type: 'contest',
                  value: selectedContest?.id,
                  title: selectedContest?.title,
                });
              }}
            >
              <Share
                size={20}
                color={isDark ? themeColors.white : themeColors.black}
              />
            </TouchableOpacity>
          </View>

          {/* CONTENT */}
          <View style={styles.contentContainer}>
            {/* HEADER */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                marginBottom: 6,
              }}
            >
              <Note size={20} color={themeColors.primary} />

              <Text
                style={{
                  fontFamily: Fonts.Bold,
                  fontSize: 20,
                  color: themeColors.white,
                }}
              >
                About Contest
              </Text>
            </View>

            {/* DESCRIPTION */}
            <RenderHTML
              contentWidth={width}
              source={{ html: displayedText }}
              baseStyle={styles.description}
              systemFonts={[
                Fonts.Regular,
                Fonts.Bold,
                Fonts.SemiBold,
                Fonts.Italic,
                Fonts.Black,
              ]}
              tagsStyles={{
                body: {
                  color: '#fff',
                  fontSize: 14,
                  fontFamily: Fonts.Regular,
                },

                p: {
                  color: '#fff',
                  marginBottom: 8,
                },

                h1: {
                  color: '#fff',
                  fontSize: 24,
                  fontFamily: Fonts.Bold,
                },

                h2: {
                  color: '#fff',
                  fontSize: 20,
                  fontFamily: Fonts.Bold,
                },

                strong: {
                  color: '#fff',
                  fontFamily: Fonts.Bold,
                },

                li: {
                  color: '#fff',
                },
              }}
            />

            {/* READ MORE */}
            {isLongText && (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setShowFullDescription(!showFullDescription)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginTop: 2,
                  alignSelf: 'flex-start',
                  gap: 4,
                }}
              >
                <Text
                  style={{
                    color: themeColors.primary,
                    fontFamily: Fonts.SemiBold,
                    fontSize: 13,
                  }}
                >
                  {showFullDescription ? 'Read Less' : 'Read More'}
                </Text>

                <Ionicons
                  name="chevron-down"
                  size={13}
                  color={themeColors.primary}
                />
              </TouchableOpacity>
            )}
          </View>

          {/* TimeLine */}
          <View style={styles.timelineContainer}>
            {/* HEADER */}
            <View style={styles.timelineHeader}>
              <Calendar size={20} color={themeColors.primary} />

              <Text style={styles.timelineTitle}>Timeline</Text>
            </View>

            {/* LINE */}
            <View style={styles.timelineWrapper}>
              <View style={styles.timelineLine} />

              {/* START DATE */}
              <View style={[styles.timelineItem, { alignItems: 'flex-start' }]}>
                <View style={styles.timelineDotOuter}>
                  <View style={styles.timelineDotInner} />
                </View>

                <Text style={styles.timelineLabel}>Start Date</Text>

                <Text style={styles.timelineDate}>
                  {formatDate(selectedContest?.start_date)}
                </Text>
              </View>

              {/* END DATE */}
              <View
                style={[
                  styles.timelineItem,
                  {
                    alignItems: selectedContest?.voting_open_till_date
                      ? 'center'
                      : 'flex-end',
                  },
                ]}
              >
                <View style={styles.timelineDotOuter}>
                  <View style={styles.timelineDotInner} />
                </View>

                <Text style={styles.timelineLabel}>End Date</Text>

                <Text style={styles.timelineDate}>
                  {formatDate(selectedContest?.end_date)}
                </Text>
              </View>

              {/* VOTING DATE */}
              {selectedContest?.voting_open_till_date && (
                <View style={[styles.timelineItem, { alignItems: 'flex-end' }]}>
                  <View style={styles.timelineDotOuter}>
                    <View style={styles.timelineDotInner} />
                  </View>

                  <Text style={styles.timelineLabel}>Results</Text>

                  <Text style={styles.timelineDate}>
                    {formatDate(selectedContest?.voting_open_till_date)}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Prize Money */}
          {selectedContest?.prize_money && (
            <PrizeMoneyCard amount={selectedContest?.prize_money} />
          )}

          {selectedContest?.publish_winners === true
            ? winners.length > 0 &&
              (winners.length <= 5 ? (
                <View
                  style={[
                    styles.section,
                    {
                      paddingHorizontal: 0,
                      paddingVertical: 0,
                      borderRadius: 22,
                      borderWidth: 0.4,
                      borderColor: themeColors.primary,
                    },
                  ]}
                >
                  <ContestWinnerPodium
                    first={first}
                    second={second}
                    third={third}
                    others={others}
                    onWinnerPress={winner =>
                      navigateToContestEntry(navigation, winner, isBookContest)
                    }
                  />
                </View>
              ) : (
                <View style={styles.section}>
                  <View style={styles.headerWrapper}>
                    <Image
                      source={require('../../assets/images/trophy.2c38b3d7.png')}
                      style={styles.leaderboardTrophy}
                      accessibilityIgnoresInvertColors
                      accessible={false}
                    />
                    <Text
                      style={[
                        styles.sectionTitle,
                        {
                          color: isDark ? themeColors.white : themeColors.black,
                        },
                      ]}
                    >
                      Contest Winners
                    </Text>
                    <Image
                      source={require('../../assets/images/trophy.2c38b3d7.png')}
                      style={styles.leaderboardTrophy}
                      accessibilityIgnoresInvertColors
                      accessible={false}
                    />
                  </View>

                  <FlatList
                    data={visibleWinners}
                    scrollEnabled={false}
                    initialNumToRender={25}
                    maxToRenderPerBatch={25}
                    windowSize={5}
                    keyExtractor={(item: any, index: number) =>
                      `${item?.id ?? index}-${index}`
                    }
                    renderItem={({ item, index }: any) => (
                      <ParticipantCard
                        item={item}
                        index={index}
                        showRankDelta={false}
                        rankOverride={item?.winning_position || index + 1}
                        onPress={() =>
                          navigateToContestEntry(navigation, item, isBookContest)
                        }
                      />
                    )}
                  />

                  {winners.length > visibleWinners.length && (
                    <PrimaryButton
                      title={`Show more (${winners.length - visibleWinners.length} remaining)`}
                      variant="outline"
                      onPress={() => setWinnersPageSize(prev => prev + 25)}
                      style={{ marginTop: 8 }}
                    />
                  )}
                </View>
              ))
            : !isUpcoming && (
                <View style={[styles.section]}>
                  <View style={styles.headerWrapper}>
                    <Image
                      source={require('../../assets/images/trophy.2c38b3d7.png')}
                      style={styles.leaderboardTrophy}
                      accessibilityIgnoresInvertColors
                      accessible={false}
                    />
                    <Text
                      style={[
                        styles.sectionTitle,
                        {
                          color: isDark ? themeColors.white : themeColors.black,
                        },
                      ]}
                    >
                      {`Top ${leaderboardLimit} Leaderboard`}
                    </Text>
                    <Image
                      source={require('../../assets/images/trophy.2c38b3d7.png')}
                      style={styles.leaderboardTrophy}
                      accessibilityIgnoresInvertColors
                      accessible={false}
                    />
                  </View>

                  <FlatList
                    data={leaderboardData}
                    ListEmptyComponent={
                      <Text style={styles.leaderboardEmpty}>
                        {minLeaderboardVotes === 0
                          ? 'No submissions yet.'
                          : `No entries have at least ${minLeaderboardVotes} votes yet.`}
                      </Text>
                    }
                    scrollEnabled={false}
                    initialNumToRender={20}
                    maxToRenderPerBatch={20}
                    windowSize={5}
                    keyExtractor={(item: any, index: number) =>
                      `${item?.id ?? index}-${index}`
                    }
                    renderItem={({ item, index }: any) => (
                      <ParticipantCard
                        item={item}
                        index={index}
                        onPress={() =>
                          navigateToContestEntry(navigation, item, isBookContest)
                        }
                      />
                    )}
                  />
                </View>
              )}
        </View>
      </ScrollView>
      {/* 🔥 BOTTOM CTA */}
      {!selectedContest?.publish_winners && !isExpired && (
        <View
          style={[
            styles.btnWrapper,
            {
              paddingBottom:
                Platform.OS === 'android' ? insets.bottom + 10 : 15,
            },
          ]}
        >
          <PrimaryButton
            title={
              mySubmissions.length > 1
                ? 'View My Submissions'
                : 'View My Submission'
            }
            onPress={handleViewMySubmissions}
            style={{ opacity: isUpcoming ? 0.5 : 1 }}
            variant="outline"
            marginTop={0}
            disabled={isUpcoming}
          />
          <PrimaryButton
            title="View Submissions"
            onPress={handleViewSubmissions}
            style={{ opacity: isUpcoming ? 0.5 : 1 }}
            variant="outline"
            marginTop={0}
            disabled={isUpcoming}
          />
        </View>
      )}
    </SafeAreaView>
  );
};

export default ContestDetails;

/* ---------------- STYLES ---------------- */

const styles = StyleSheet.create({
  leaderboardTrophy: {
    width: 30,
    height: 30,
    resizeMode: 'contain',
  },
  leaderboardEmpty: {
    color: '#aaa',
    textAlign: 'center',
    paddingVertical: 16,
  },
  safeArea: { flex: 1 },

  scroll: {
    paddingHorizontal: 10,
  },

  imageWrapper: {
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#000',
  },

  imageTouchArea: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },

  gradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 90, // adjust based on header height
    zIndex: 1,
  },

  headerOverlay: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 50 : 30,
    left: 0,
    right: 0,
    zIndex: 10,
  },

  bottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 140,
    zIndex: 1,
  },

  titleContainer: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    zIndex: 10,
  },

  contestBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,184,0,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255,184,0,0.35)',
    paddingHorizontal: 10,
    // paddingVertical: 2,
    borderRadius: 100,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingTop: 3,
  },

  contestText: {
    color: '#FFB800',
    fontSize: 10,
    fontFamily: Fonts.Bold,
    // letterSpacing: 1,
    marginTop: -2,
  },

  image: {
    width: '100%',
    height: '100%',
  },

  actionContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    marginTop: 6,
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: 18,
  },

  overlayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },

  overlayParticipants: {
    fontSize: 14,
    fontFamily: Fonts.Bold,
  },

  overlayLabel: {
    fontSize: 12,
    color: themeColors.gray,
    fontFamily: Fonts.Regular,
  },

  divider: {
    width: 1,
    height: 34,
    marginHorizontal: 16,
  },

  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 30,
    backgroundColor: themeColors.card2,
    padding: 12,
    marginTop: 10,
  },

  actionText: {
    fontSize: 13,
    fontFamily: Fonts.Medium,
  },

  contentContainer: {
    marginTop: 14,
    paddingHorizontal: 10,
  },

  title: {
    fontSize: Platform.OS === 'ios' ? 28 : 28,
    fontFamily: Fonts.Black,
    // lineHeight: 32,
    color: themeColors.white,
  },

  subTitle: {
    fontFamily: Fonts.Regular,
    fontSize: 16,
    color: themeColors.white,
  },

  description: {
    fontSize: 14,
    // lineHeight: 26,
    fontFamily: Fonts.Regular,
    color: themeColors.white,
  },

  // Participant style
  headerWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    justifyContent: 'center',
    marginBottom: 12,
    borderBottomColor: themeColors.primary,
    borderBottomWidth: 0.4,
    paddingBottom: 6,
  },

  badgeTwo: {
    width: 30,
    height: 30,
  },

  section: {
    marginTop: 20,
    paddingHorizontal: 10,
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 0.4,
    borderColor: themeColors.primary,
  },

  sectionTitle: {
    fontSize: 18,
    fontFamily: Fonts.Black,
  },

  infoContainer: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 6,
  },
  btnWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'column',
    gap: 8,
    paddingTop: 10,
    paddingHorizontal: 16,
    backgroundColor: themeColors.black,
  },

  winnerWrapper: {
    width: 320,
    marginRight: 14,
  },

  // Timeline
  timelineContainer: {
    marginTop: 24,
    paddingHorizontal: 16,
  },

  timelineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
  },

  timelineTitle: {
    fontFamily: Fonts.Bold,
    fontSize: 20,
    color: '#fff',
  },

  timelineWrapper: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    position: 'relative',
  },

  timelineLine: {
    position: 'absolute',
    top: 7,
    left: 8,
    right: 8,
    height: 2,
    backgroundColor: '#D89B00',
    borderRadius: 10,
  },

  timelineItem: {
    width: '33.33%',
  },

  timelineDotOuter: {
    width: 16,
    height: 16,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#FFB800',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#111',
    zIndex: 10,
  },

  timelineDotInner: {
    width: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#fff',
  },

  timelineLabel: {
    marginTop: 12,
    fontSize: 12,
    // textAlign: 'center',
    color: '#fff',
    fontFamily: Fonts.SemiBold,
    lineHeight: 20,
  },

  timelineDate: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.65)',
    fontFamily: Fonts.Regular,
    // textAlign: 'center',
  },
});
