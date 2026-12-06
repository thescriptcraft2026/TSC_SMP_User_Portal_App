import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  StatusBar,
  Text,
  Platform,
  TouchableOpacity,
  AppState,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useDispatch } from 'react-redux';
import { setUser } from '../redux/slices/authSlice';
import { getUser } from '../services/authApi';
import { ensureValidSession } from '../../Instance/Instance';
import Video from 'react-native-video';
import LinearGradient from 'react-native-linear-gradient';
import { reset } from '../../navigationRef';
import {
  clearPendingDeepLink,
  getPendingDeepLink,
} from '../utils/deepLinkStore';
import { handleDeepLink } from '../utils/handleDeepLink';

const isValidStoredToken = (token?: string | null): boolean => {
  return Boolean(token && token !== 'null' && token !== 'undefined');
};

const SplashScreen = () => {
  const dispatch = useDispatch<any>();
  const [networkError, setNetworkError] = useState(false);

  const logoScale = useRef(new Animated.Value(0)).current;
  const nodesOpacity = useRef(new Animated.Value(0)).current;
  const nodePulse = useRef(new Animated.Value(1)).current;
  const hasNavigatedRef = useRef(false);
  const startTimeRef = useRef(Date.now());
  const isValidatingRef = useRef(false);

  const runSessionCheck = useCallback(async () => {
    if (hasNavigatedRef.current || isValidatingRef.current) {
      return;
    }
    isValidatingRef.current = true;
    setNetworkError(false);

    const minSplashDuration = 1500;
    const ensureMinDuration = async () => {
      const elapsed = Date.now() - startTimeRef.current;
      if (elapsed < minSplashDuration) {
        await new Promise(resolve =>
          setTimeout(resolve, minSplashDuration - elapsed),
        );
      }
    };

    const safeReset = async (name: string, params?: any) => {
      if (hasNavigatedRef.current) return;
      hasNavigatedRef.current = true;
      await ensureMinDuration();
      reset(name, params);
    };

    const openPendingDeepLink = () => {
      setTimeout(() => {
        const url = getPendingDeepLink();
        if (url) {
          clearPendingDeepLink();
          handleDeepLink(url);
        }
      }, 350);
    };

    const clearTokensAndGoToAuth = async () => {
      await AsyncStorage.multiRemove(['userAccessToken', 'userRefreshToken']);
      await safeReset('Auth');
    };

    try {
      const [hasSeenOnboarding, accessToken, refreshToken] = await Promise.all([
        AsyncStorage.getItem('hasSeenOnboarding'),
        AsyncStorage.getItem('userAccessToken'),
        AsyncStorage.getItem('userRefreshToken'),
      ]);

      if (!isValidStoredToken(accessToken) && !isValidStoredToken(refreshToken)) {
        if (hasSeenOnboarding !== 'true') {
          await safeReset('onBoarding');
        } else {
          await safeReset('Auth');
        }
        return;
      }

      await ensureValidSession();

      let userData: any = null;
      let lastError: any = null;

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          userData = await getUser();
          lastError = null;
          break;
        } catch (err: any) {
          lastError = err;
          const status = err?.response?.status;
          const isAuthFailure = status === 401 || status === 403 || status === 404;
          if (isAuthFailure || attempt === 1) {
            break;
          }
          await new Promise(resolve => setTimeout(resolve, 1200));
        }
      }

      if (lastError) {
        console.log('getUser failed:', lastError);
        const status = lastError?.response?.status;
        const errorMessage =
          lastError?.response?.data?.errors?.message ||
          lastError?.response?.data?.message ||
          lastError?.response?.data?.error ||
          lastError?.message ||
          '';
        const remainingRefreshToken = await AsyncStorage.getItem(
          'userRefreshToken',
        );

        const shouldClearSession =
          !isValidStoredToken(remainingRefreshToken) ||
          errorMessage.toLowerCase().includes('user not found') ||
          status === 401 ||
          status === 403;

        if (shouldClearSession) {
          await clearTokensAndGoToAuth();
          return;
        }

        // Transient network/server failure with an intact refresh token:
        // preserve session and offer retry instead of logging out.
        setNetworkError(true);
        return;
      }

      if (userData) {
        dispatch(setUser(userData));
        const user = userData?.data;

        const hasPrimary = user?.added_primary_roles === true;
        const hasSecondary = user?.added_secondary_roles === true;
        const hasUserName = user?.user_name;
        const hasBio = !!user?.bio?.trim();
        const isPhoneVerified =
          user?.phone_verified === true ||
          user?.phone_verified === 1 ||
          user?.phone_verified === '1' ||
          String(user?.phone_verified).toLowerCase() === 'true';

        if (!isPhoneVerified) {
          await safeReset('Auth', {
            screen: 'Login',
            params: {
              requireMobileVerification: true,
              verificationUser: user,
            },
          });
          return;
        }

        if (!hasUserName) {
          await safeReset('Auth', {
            screen: 'AddUserName',
          });
          return;
        }

        if (!hasPrimary) {
          await safeReset('Auth', {
            screen: 'RoleSetup',
          });
          return;
        }

        if (!hasSecondary) {
          await safeReset('Auth', {
            screen: 'RoleSetup',
            params: { step: 3 },
          });
          return;
        }

        if (!hasBio) {
          await safeReset('Auth', {
            screen: 'BioSetup',
          });
          return;
        }

        await safeReset('App');
        openPendingDeepLink();
        return;
      }

      const remainingRefreshToken = await AsyncStorage.getItem(
        'userRefreshToken',
      );
      if (isValidStoredToken(remainingRefreshToken)) {
        setNetworkError(true);
      } else {
        await clearTokensAndGoToAuth();
      }
    } catch (error) {
      console.log('Error validating session on splash:', error);
      const remainingRefreshToken = await AsyncStorage.getItem(
        'userRefreshToken',
      );
      if (isValidStoredToken(remainingRefreshToken)) {
        setNetworkError(true);
      } else {
        await clearTokensAndGoToAuth();
      }
    } finally {
      isValidatingRef.current = false;
    }
  }, [dispatch]);

  useEffect(() => {
    Animated.sequence([
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 6,
        useNativeDriver: true,
      }),
      Animated.timing(nodesOpacity, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(nodePulse, {
          toValue: 1.3,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(nodePulse, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ]),
    ).start();

    runSessionCheck();

    // Watchdog runs after Axios timeout (15s) and never wipes an existing refresh token.
    const watchdogTimer = setTimeout(async () => {
      if (hasNavigatedRef.current) return;
      const refreshToken = await AsyncStorage.getItem('userRefreshToken');
      if (isValidStoredToken(refreshToken)) {
        setNetworkError(true);
      } else {
        hasNavigatedRef.current = true;
        reset('Auth');
      }
    }, 18000);

    const appStateSub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active' && !hasNavigatedRef.current) {
        runSessionCheck();
      }
    });

    return () => {
      clearTimeout(watchdogTimer);
      appStateSub.remove();
    };
  }, [logoScale, nodePulse, nodesOpacity, runSessionCheck]);

  return (
    <>
      <StatusBar
        translucent
        barStyle="light-content"
      />

      <View style={styles.container}>
        {/* 🎬 BACKGROUND VIDEO */}
        <Video
          source={require('../assets/videos/centervideo.mp4')}
          style={styles.bgVideo}
          resizeMode="cover" // 🔥 IMPORTANT
          repeat
          muted
          paused={false}
          playInBackground={false}
          playWhenInactive={false}
          ignoreSilentSwitch="obey"
        />

        {/* 🔥 OVERLAY */}
        <LinearGradient
          colors={['rgba(0,0,0,1)', 'rgba(0,0,0,0.2)', 'rgba(0,0,0,0.2)']}
          style={styles.overlay}
        />

        {/* 🌍 LOGO */}
        <Animated.View
          style={[
            styles.topLogoContainer,
            {
              transform: [{ scale: logoScale }],
            },
          ]}
        >
          <Animated.Image
            source={require('../assets/Logo/logo.png')}
            style={styles.topLogo}
          />
        </Animated.View>

        {networkError && (
          <View style={styles.retryContainer}>
            <Text style={styles.retryText}>
              Unable to connect. Check your internet connection.
            </Text>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={runSessionCheck}
              activeOpacity={0.8}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </>
  );
};

export default SplashScreen;

const nodePosition: any = {
  topLeft: { top: 20, left: 20 },
  topRight: { top: 20, right: 20 },
  bottomLeft: { bottom: 20, left: 20 },
  bottomRight: { bottom: 20, right: 20 },
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },

  bgVideo: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },

  overlay: {
    ...StyleSheet.absoluteFillObject,
  },

  topLogoContainer: {
    position: 'absolute',

    top: Platform.OS === 'ios' ? 90 : 70,

    alignItems: 'center',
    justifyContent: 'center',

    width: '100%',

    zIndex: 20,
  },

  topLogo: {
    width: 220, // 🔥 smaller
    height: 220,

    resizeMode: 'contain',
  },

  retryContainer: {
    position: 'absolute',
    bottom: 80,
    left: 24,
    right: 24,
    alignItems: 'center',
    zIndex: 30,
    backgroundColor: 'rgba(18, 18, 18, 0.85)',
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },

  retryText: {
    color: '#FFFFFF',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 14,
  },

  retryButton: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    paddingHorizontal: 28,
    borderRadius: 22,
  },

  retryButtonText: {
    color: '#000000',
    fontSize: 14,
    fontWeight: '600',
  },
});
