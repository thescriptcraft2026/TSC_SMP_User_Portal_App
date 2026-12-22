import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Platform,
  StatusBar,
  useColorScheme,
  PermissionsAndroid,
  Linking,
  AppState,
} from 'react-native';
import Navigator from './Navigator';
import { Provider as PaperProvider } from 'react-native-paper';
import { Provider, useSelector } from 'react-redux';
import analytics from '@react-native-firebase/analytics';
import {
  request,
  PERMISSIONS,
} from 'react-native-permissions';
import { store } from './src/redux/store';
import { ToastProvider } from './src/components/Toast/ToastProvider';
import { SocketProvider } from './src/context/SocketContext';
import {
  checkInitialNotification,
  notificationListener,
  requestUserPermission,
} from './src/services/notificationService';
import { setPendingDeepLink } from './src/utils/deepLinkStore';
import {
  extractAttributionFromUrl,
  handleDeepLink,
} from './src/utils/handleDeepLink';
import {
  checkDeferredAttributionOnce,
  initLinkrunner,
  resolveLinkrunnerDeeplink,
} from './src/services/linkrunnerService';
import { configureGoogleSignIn } from './src/services/googleAuthService';

import UpdateModal from './src/components/Modals/UpdateModal';
import { checkAppUpdate, redirectToStore } from './src/services/updateService';
import { ensureValidSession } from './Instance/Instance';

const AppWrapper = () => {
  const userId = useSelector((state: any) => state.auth?.user?.id);

  // 🔄 Update state
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [updateInfo, setUpdateInfo] = useState({
    latestVersion: '',
    storeUrl: '',
    isForceUpdate: false,
    releaseNotes: '',
  });

  // 🔥 NOTIFICATION + DEEPLINK SETUP
  useEffect(() => {
    const init = async () => {
      try {
        configureGoogleSignIn();
        console.log('====================');
        console.log('APP INIT START');
        console.log('====================');

        // ✅ CHECK ALL PERMISSIONS
        await checkPermissions();

        // ✅ CHECK FOR APP UPDATE
        // Wrap in a tiny delay to ensure the splash screen or initial layout doesn't overlap immediately
        setTimeout(async () => {
          try {
            console.log('🔍 Starting update check...');

            const updateResult = await checkAppUpdate();

            console.log('🚀 APP.TSX UPDATE RESULT:', updateResult);
            console.log('🚀 needsUpdate:', updateResult.needsUpdate);

            if (updateResult.needsUpdate) {
              console.log('🔴 SHOWING UPDATE MODAL');

              setUpdateInfo({
                latestVersion: updateResult.latestVersion,
                storeUrl: updateResult.storeUrl,
                isForceUpdate: updateResult.isForceUpdate,
                releaseNotes: updateResult.releaseNotes || '',
              });

              setUpdateModalVisible(true);
            }
          } catch (updateErr) {
            console.log('❌ Update check error inside init:', updateErr);
          }
        }, 1500);
      } catch (error) {
        console.log('====================');
        console.log('APP INIT ERROR =>', error);
        console.log('====================');
      }
    };

    init();



    // 🔔 Notification listeners & cold-start check
    let notificationCleanup: (() => void) | undefined;
    const initNotifications = async () => {
      try {
        await checkInitialNotification();
        notificationCleanup = await notificationListener();
      } catch (notifErr) {
        console.log('INIT NOTIFICATIONS ERROR =>', notifErr);
      }
    };
    initNotifications();

    const processIncomingUrl = async (url: string, isColdStart: boolean) => {
      if (!url) return;
      await extractAttributionFromUrl(url);
      const resolvedUrl = await resolveLinkrunnerDeeplink(url);
      if (resolvedUrl && resolvedUrl !== url) {
        await extractAttributionFromUrl(resolvedUrl);
      }

      if (isColdStart) {
        setPendingDeepLink(resolvedUrl);
      } else {
        handleDeepLink(resolvedUrl);
      }
    };

    initLinkrunner()
      .then(() => checkDeferredAttributionOnce())
      .catch(err => console.log('Linkrunner startup check error:', err));

    const subscription = Linking.addEventListener('url', ({ url }) => {
      processIncomingUrl(url, false);
    });

    Linking.getInitialURL().then(url => {
      if (url) {
        processIncomingUrl(url, true);
      }
    });

    return () => {
      subscription.remove();
      notificationCleanup?.();
    };
  }, []);

  useEffect(() => {
    if (!userId) return;

    let cancelled = false;
    let unsubscribeTokenRefresh: (() => void) | undefined;

    const setupNotifications = async () => {
      unsubscribeTokenRefresh = await requestUserPermission();
      if (cancelled) {
        unsubscribeTokenRefresh?.();
        return;
      }
    };

    setupNotifications();

    return () => {
      cancelled = true;
      unsubscribeTokenRefresh?.();
    };
  }, [userId]);

  // 🔥 CHECK APP PERMISSIONS
  const checkPermissions = async () => {
    try {
      if (Platform.OS === 'android') {
        // await request(PERMISSIONS.ANDROID.CAMERA);

        // await request(PERMISSIONS.ANDROID.READ_MEDIA_IMAGES);

        if (Platform.Version >= 33) {
          await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
          );
        }
      }

      if (Platform.OS === 'ios') {
        // await request(PERMISSIONS.IOS.CAMERA);

        await request(PERMISSIONS.IOS.PHOTO_LIBRARY);
      }
    } catch (error) {
      console.log('Permission error', error);
    }
  };

  useEffect(() => {
    const trackAppOpen = async () => {
      try {
        await analytics().logEvent('app_opened');
        console.log('✅ Analytics event sent');
      } catch (error) {
        console.log('❌ Analytics error:', error);
      }
    };

    trackAppOpen();
  }, []);

  const appStateRef = useRef(AppState.currentState);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      const wasInBackground =
        appStateRef.current === 'background' ||
        appStateRef.current === 'inactive';
      appStateRef.current = nextState;

      if (wasInBackground && nextState === 'active') {
        ensureValidSession().catch(err => {
          console.log('Foreground session check error:', err);
        });
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  return (
    <SocketProvider userId={userId}>
      <PaperProvider>
        <StatusBar
          translucent
          barStyle="light-content"
        />

        <ToastProvider>
          <Navigator />
          <UpdateModal
            visible={updateModalVisible}
            onClose={() => setUpdateModalVisible(false)}
            onUpdate={() => redirectToStore(updateInfo.storeUrl)}
            isForceUpdate={updateInfo.isForceUpdate}
            latestVersion={updateInfo.latestVersion}
            releaseNotes={updateInfo.releaseNotes}
          />
        </ToastProvider>
      </PaperProvider>
    </SocketProvider>
  );
};

const App = () => {
  return (
    <Provider store={store}>
      <AppWrapper />
    </Provider>
  );
};

export default App;

const styles = StyleSheet.create({});
