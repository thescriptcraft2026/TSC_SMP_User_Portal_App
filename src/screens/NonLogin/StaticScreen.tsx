// StaticScreen.tsx

import {
  Animated,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  useColorScheme,
  View,
} from 'react-native';
import React, { useEffect, useRef, useState } from 'react';
import { TabActions, useNavigation } from '@react-navigation/native';

import CoverflowSwiper, {
  CoverflowItem,
} from '../../components/swiper/CoverflowSwiper';
import { handleDeepLink } from '../../utils/handleDeepLink';
import HomeHeader from '../Home/components/Header/HomeHeader';
import OurPartners from './components/OurPartners';
import { themeColors } from '../../theme/colors';
import PressReleaseSection from './components/PressReleaseSection';
import FastImage from 'react-native-fast-image';
import AutoScrollRibbon from './components/AutoScrollRibbon';
import TestimonialSection from './components/TestimonialSection';
import FooterSection from './components/FooterSection';
import { SafeAreaView } from 'react-native-safe-area-context';
import PopularBooksSection from './components/PopularBooksSection';

import { useDispatch, useSelector } from 'react-redux';
import { fetchBanners } from '../../redux/slices/bannerSlice';
import PopularSynopsisSection from './components/PopularSynopsisSection';
import TopWritersSection from './components/TopWritersSection';
import TodaysUpdateSection from './components/TodaysUpdateSection';
import AppLoader from '../../components/Loader/AppLoader';
import TopVisionXSection from './components/TopVisionXSection';
import { useSocket } from '../../context/SocketContext';
import VideoSection from './components/VideoSection';
import CommunitySection from './components/CommunitySection';
import HeroBanner from './components/HearoBanner';
import ContactSection from './components/ContactSection';
import Collaborate from './components/Collaborate';
import { getAllContestApi } from '../../services/contestApi';
import { getContestStatus } from '../../utils/contest';

const HEADER_HEIGHT = Platform.OS === 'ios' ? 50 : 100;
// Temporary isolation test; restore full Home by setting this to false.
const HERO_ONLY_TEST = false;
const isOngoingContestRow = (row: any) =>
  row?.row_type === 'banners' &&
  /^ongoing contests?$/i.test((row?.title || '').trim());

const StaticScreen = () => {
  const navigation = useNavigation<any>();
  const isDark = useColorScheme() === 'dark';
  const headerOffset = useRef(new Animated.Value(0)).current;
  const pagerRef = useRef(null);
  const pagerScroll = useRef(new Animated.Value(0)).current;
  const dispatch = useDispatch<any>();
  const [refreshing, setRefreshing] = useState(false);
  const [ongoingContests, setOngoingContests] = useState<CoverflowItem[]>([]);


  const { rows, loading } = useSelector((state: any) => state.banners);
  const { user } = useSelector((state: any) => state.auth);
  const { notificationCount: socketNotificationCount } = useSocket();

  const notificationCountValue = useSelector(
    (state: any) => state.notification?.count || 0,
  );
  const totalNotificationCount =
    notificationCountValue + socketNotificationCount;

  useEffect(() => {
    dispatch(fetchBanners());
    loadOngoingContests();
  }, []);

  const loadOngoingContests = async () => {
    try {
      const contests: any[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const response = await getAllContestApi(page, 'ongoing');
        if (!Array.isArray(response?.data)) throw new Error('Invalid contest response');
        contests.push(...response.data);
        totalPages = Number(response?.pagination?.total_pages) || 1;
        page += 1;
      } while (page <= totalPages);
      setOngoingContests(contests
        .filter(contest => contest?.id && contest?.image &&
          getContestStatus(contest.start_date, contest.end_date) === 'ongoing')
        .map(contest => ({
          id: contest.id,
          poster: contest.image,
          link: `contests/${contest.id}`,
        })));
    } catch (error) {
      console.log('Failed to load ongoing contests:', error);
    }
  };

  if (loading && !HERO_ONLY_TEST) {
    return <AppLoader visible={true} />;
  }

  const bg = isDark ? themeColors.black : themeColors.black;

  const onRefresh = async () => {
    try {
      setRefreshing(true);
      await Promise.all([dispatch(fetchBanners()), loadOngoingContests()]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleUpcomingBannerPress = (item: CoverflowItem) => {
    const link = item?.link?.trim();
    if (!link) return;

    const isExternalUrl =
      /^https?:\/\//i.test(link) &&
      !/^https?:\/\/([a-z0-9-]+\.)*thescriptcraft\.com(\/|$)/i.test(link);

    if (isExternalUrl) {
      Linking.openURL(link).catch(err =>
        console.log('Failed to open upcoming banner link:', err),
      );
      return;
    }

    handleDeepLink(link);
  };

  if (HERO_ONLY_TEST) {
    return (
      <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="always">
          <HeroBanner onGetStarted={() => navigation.navigate('Feed')} />
          {rows?.filter((row: any) => row?.row_type === 'partners')
            .map((row: any, index: number) => (
              <OurPartners
                key={`test-partners-${row.id}-${index}`}
                title={row.title}
                description={row.description}
                data={[...(row.images || [])]
                  .sort((a: any, b: any) => (a.position || 0) - (b.position || 0))
                  .map((image: any) => ({ id: image.id, image: image.image, link: image.link }))}
              />
            ))}
          {rows?.filter((row: any) =>
            row?.row_type === 'banners' &&
            (row?.title || '').trim().toLowerCase() === 'upcoming contests',
          ).map((row: any, index: number) => (
            <View key={`test-contests-${row.id}-${index}`} style={styles.swiperContainer}>
              <CoverflowSwiper
                title={row.title}
                description={row.description}
                data={[...(row.images || [])]
                  .sort((a: any, b: any) => (a.position || 0) - (b.position || 0))
                  .map((image: any) => ({ id: image.id, poster: image.image, link: image.link }))}
                showEnrollButton
                onBannerPress={handleUpcomingBannerPress}
              />
            </View>
          ))}
        </ScrollView>
        <HomeHeader
          headerOffset={headerOffset}
          showTabs={false}
          notificationCount={totalNotificationCount}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: bg }]}
      edges={['top', 'left', 'right']}
    >
      <StatusBar
        translucent
        barStyle={'light-content'}
      />
      <ScrollView
        style={styles.scroll}
        bounces={false}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews={false}
        contentContainerStyle={styles.content}
        onScroll={event => headerOffset.setValue(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={themeColors.primary}
            colors={[themeColors.primary]}
            progressBackgroundColor={themeColors.black}
          />
        }
      >

        <View collapsable={false} style={styles.pageContent}>
        {/* Background Patterns */}
        <FastImage
          pointerEvents="none"
          source={require('../../assets/images/awards-bg-removebg-preview.png')}
          style={styles.leftPattern}
          resizeMode="contain"
        />

        <FastImage
          pointerEvents="none"
          source={require('../../assets/images/about-pattern.png')}
          style={styles.rightPattern}
          resizeMode="contain"
        />

        <HeroBanner onGetStarted={() => {
          const state = navigation.getState();
          if (state.type === 'tab' && state.routeNames.includes('Feed')) {
            navigation.dispatch({ ...TabActions.jumpTo('Feed'), target: state.key });
          } else {
            navigation.navigate('BottomTab', { screen: 'Feed' });
          }
        }} />

        {!rows?.some(isOngoingContestRow) && ongoingContests.length > 0 && (
          <View style={styles.swiperContainer}>
            <CoverflowSwiper title="Ongoing Contests" data={ongoingContests}
              showEnrollButton buttonLabel="PARTICIPATE" onBannerPress={handleUpcomingBannerPress} />
          </View>
        )}
        {rows?.map((row: any, index: number) => {
          // BANNERS
          if (row?.row_type === 'banners') {
            const isUpcomingContestsSection =
              (row?.title || '').trim().toLowerCase() === 'upcoming contests';
            const isOngoingContestsSection = isOngoingContestRow(row);

            if (isOngoingContestsSection && ongoingContests.length === 0) return null;

            const sortedBanners: CoverflowItem[] = [...(row?.images || [])]
              .sort(
                (a: any, b: any) =>
                  (a?.position || 0) - (b?.position || 0),
              )
              .map((img: any) => ({
                id: img?.id,
                poster: img?.image,
                link: img?.link,
              }));

            const bannerData: CoverflowItem[] =
              isOngoingContestsSection ? ongoingContests :
              isUpcomingContestsSection && sortedBanners.length === 0
                ? [
                    {
                      id: 'upcoming-contest-coming-soon',
                      poster: require('../../assets/images/new-contest-coming-soon.jpg'),
                      link: null,
                    },
                  ]
                : sortedBanners;

            return (
              <View
                key={`${row?.row_type}-${row?.id}-${index}`}
                style={styles.swiperContainer}
              >
                <CoverflowSwiper
                  title={row?.title}
                  description={row?.description}
                  data={bannerData}
                  showEnrollButton={isUpcomingContestsSection || isOngoingContestsSection}
                  buttonLabel={isOngoingContestsSection ? 'PARTICIPATE' : 'ENROLL NOW'}
                  onBannerPress={
                    isUpcomingContestsSection || isOngoingContestsSection
                      ? handleUpcomingBannerPress
                      : undefined
                  }
                />
              </View>
            );
          }

          // PARTNERS
          if (row?.row_type === 'partners') {
            return (
              <OurPartners
                key={`${row?.row_type}-${row?.id}-${index}`}
                title={row?.title}
                description={row?.description}
                data={
                  [...(row?.images || [])]
                    .sort(
                      (a: any, b: any) =>
                        (a?.position || 0) - (b?.position || 0),
                    )
                    .map((img: any) => ({
                      id: img?.id,
                      image: img?.image,
                      link: img?.link,
                    })) || []
                }
              />
            );
          }

          // NEWS
          if (row?.row_type === 'news') {
            return (
              <PressReleaseSection
                key={`${row?.row_type}-${row?.id}-${index}`}
                title={row?.title}
                data={
                  (row?.contents || []).map((item: any) => ({
                    id: item?.id,
                    title: item?.title,
                    description: item?.description,
                    image: item?.image,
                    link: item?.link,
                    createdAt: item?.createdAt,
                  })) || []
                }
              />
            );
          }

          // BOOKS
          if (row?.row_type === 'book') {
            return (
              <PopularBooksSection
                key={`${row?.row_type}-${row?.id}-${index}`}
                title={row?.title}
                description={row?.description}
                data={
                  (row?.contents || []).map((item: any) => ({
                    id: item?.id,
                    title: item?.title,
                    synopsis: item?.synopsis,
                    image: item?.image,
                    avg_rating: item?.avg_rating,
                    link: item?.link,
                    user: item?.user?.name,
                  })) || []
                }
              />
            );
          }

          // Synpses
          if (row?.row_type === 'script') {
            return (
              <PopularSynopsisSection
                key={`${row?.row_type}-${row?.id}-${index}`}
                title={row?.title}
                description={row?.description}
                data={
                  (row?.contents || []).map((item: any) => ({
                    id: item?.id,
                    title: item?.title,
                    synopsis: item?.synopsis,
                    image: item?.image,
                    avg_rating: item?.avg_rating,
                    genre: item?.genre,
                    views: item?.views,
                    likes_count: item?.likes_count,
                    comments_count: item?.comments_count,
                    reading_time: item?.reading_time, // optional if available
                    user: item?.user,
                  })) || []
                }
              />
            );
          }

          // TOP WRITERS
          if (row?.row_type === 'users') {
            return (
              <TopWritersSection
                key={`${row?.row_type}-${row?.id}-${index}`}
                title={row?.title}
                description={row?.description}
                data={(row?.contents || [])
                  .filter(
                    (item: any) =>
                      item?.id !== user?.id &&
                      item?.user_name !== user?.user_name,
                  )
                  .map((item: any) => ({
                    id: item?.id,
                    name: item?.name,
                    user_name: item?.user_name,
                    profile_photo_path: item?.profile_photo_path,
                    cover_photo_path: item?.cover_photo_path,
                    followers_count: item?.followers_count,
                    connections_count: item?.connections_count,
                    active_score: item?.active_score,
                    handleViewProfile: () => {
                      navigation.navigate('Profile', {
                        username: item?.user_name || item?.id,
                      });
                    },
                  }))}
              />
            );
          }

          // Today's Update
          if (row?.row_type === 'todays_update') {
            return (
              <TodaysUpdateSection
                key={`${row.row_type}-${row.id}-${index}`}
                title={row.title}
                description={row.description}
                data={[...(row.images || [])]
                  .sort((a, b) => a.position - b.position)
                  .map(item => ({
                    id: item.id,
                    image: item.image,
                    link: item.link,
                  }))}
              />
            );
          }

          // VisionX
          if (row?.row_type === 'visionx') {
            return (
              <TopVisionXSection
                key={`${row?.row_type}-${row?.id}-${index}`}
                title={row?.title}
                description={row?.description}
                data={(row?.contents || []).map((item: any) => ({
                  id: item?.id,
                  title: item?.title,
                  story: item?.story,
                  synopsis: item?.synopsis,

                  image: item?.image,
                  link: item?.link, // ✅ Pass this
                  platform: item?.platform, // ✅ Pass this

                  avg_rating: item?.avg_rating,
                  trending_score: item?.trending_score,
                  views: item?.views,
                  likes_count: item?.likes_count,
                  comments_count: item?.comments_count,

                  genre: item?.genre,

                  user: {
                    id: item?.user?.id,
                    name: item?.user?.name,
                    user_name: item?.user?.user_name,
                    profile_photo_path: item?.user?.profile_photo_path,
                  },
                }))}
              />
            );
          }

          return null;
        })}

        {/* <View style={{ marginVertical: 20 }}>
          <AutoScrollRibbon />
        </View> */}

        <Collaborate />

        <VideoSection />
        <CommunitySection />
        <TestimonialSection />
        <ContactSection />
        <FooterSection />
        </View>
      </ScrollView>
      <HomeHeader
        headerOffset={headerOffset}
        pagerRef={pagerRef}
        pagerScroll={pagerScroll}
        showTabs={false}
        notificationCount={totalNotificationCount}
      />
    </SafeAreaView>
  );
};

export default StaticScreen;

const styles = StyleSheet.create({
  pageContent: {
    position: 'relative',
  },
  scroll: {
    flex: 1,
  },
  root: {
    flex: 1,
  },

  content: {
    paddingTop: Platform.OS === 'ios' ? HEADER_HEIGHT + 10 : HEADER_HEIGHT - 50,
    paddingBottom: 120,
  },

  swiperContainer: {
    marginTop: 10,
    marginBottom: 10,
  },

  leftPattern: {
    position: 'absolute',
    left: -120,
    top: 140,
    width: 280,
    height: 500,
    opacity: 0.22,
  },

  rightPattern: {
    position: 'absolute',
    right: -80,
    bottom: 80,
    width: 240,
    height: 400,
    opacity: 0.22,
  },
});
