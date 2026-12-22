import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Animated,
  useColorScheme,
  Alert,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  StatusBar,
  BackHandler,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { useDispatch, useSelector } from 'react-redux';

import AuthHeader from '../../components/Header/AuthHeader';
import { themeColors } from '../../theme/colors';
import { Fonts } from '../../constants/Fonts';
import PrimaryButton from '../../components/Buttons/PrimaryButton';
import {
  getPrimaryRoles,
  getUserThunk,
  getSecondaryRoles,
  updatePrimaryRoles,
  updateSecondaryRoles,
} from '../../redux/slices/authSlice';
import { useToast } from '../../components/Toast/ToastProvider';
import { reset } from '../../../navigationRef';
import { clearPendingDeepLink, getPendingDeepLink } from '../../utils/deepLinkStore';
import { handleDeepLink } from '../../utils/handleDeepLink';

const RoleSetupScreen = ({ navigation, route }: any) => {
  const initialStep = route?.params?.step;
  const { show } = useToast();
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState(initialStep || 2);

  const [selectedPrimary, setSelectedPrimary] = useState<number[]>([]);
  const [selectedSecondary, setSelectedSecondary] = useState<number[]>([]);

  const slideAnim = useRef(new Animated.Value(0)).current;
  const textColor = themeColors.white;
  const bgColor = themeColors.black;

  const dispatch = useDispatch<any>();

  const {
    primaryRoles,
    suggestedPrimary,
    secondaryRoles,
    suggestedSecondary,
    loading,
    user,
  } = useSelector((state: any) => state.auth);

  const animateStep = useCallback(() => {
    slideAnim.setValue(50);
    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [slideAnim]);

  useEffect(() => {
    if (suggestedPrimary?.length) {
      setSelectedPrimary(suggestedPrimary.map((item: any) => item.id));
    }
  }, [suggestedPrimary]);

  useEffect(() => {
    if (suggestedSecondary?.length) {
      setSelectedSecondary(suggestedSecondary.map((item: any) => item.id));
    }
  }, [suggestedSecondary]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        if (step === 2 && primaryRoles.length === 0) {
          await dispatch(getPrimaryRoles());
        }
        if (step === 3 && secondaryRoles.length === 0) {
          await dispatch(getSecondaryRoles());
        }
      } catch (err) {
        console.log('INIT FETCH ERROR:', err);
      }
    };
    fetchData();
  }, [step]);

  useEffect(() => {
    if (!user?.roles?.length) return;

    const primaryIds = user.roles
      .filter((role: any) => role?.UserRole?.isPrimary)
      .map((role: any) => role.id);

    const secondaryIds = user.roles
      .filter((role: any) => !role?.UserRole?.isPrimary)
      .map((role: any) => role.id);

    setSelectedPrimary(primaryIds);
    setSelectedSecondary(secondaryIds);
  }, [user]);

  const togglePrimary = (id: number) => {
    if (selectedPrimary.includes(id)) {
      setSelectedPrimary(prev => prev.filter(i => i !== id));
      return;
    }

    if (selectedPrimary.length >= 3) {
      show({
        type: 'info',
        title: 'Maximum 3 primary roles allowed',
      });
      return;
    }

    setSelectedPrimary(prev => [...prev, id]);
  };

  const toggleSecondary = (id: number) => {
    if (selectedSecondary.includes(id)) {
      setSelectedSecondary(prev => prev.filter(i => i !== id));
    } else {
      setSelectedSecondary(prev => [...prev, id]);
    }
  };

  const prevStep = () => {
    if (step <= 2) return;
    setStep((prev: any) => prev - 1);
    animateStep();
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step > 2) {
        setStep((prev: any) => prev - 1);
        animateStep();
      }
      return true;
    });

    return () => sub.remove();
  }, [step, animateStep]);

  const goToHome = useCallback(() => {
    reset('App', {
      screen: 'BottomTab',
      params: { screen: 'Home' },
    });

    const pendingUrl = getPendingDeepLink();
    if (pendingUrl) {
      clearPendingDeepLink();
      setTimeout(() => {
        handleDeepLink(pendingUrl);
      }, 400);
    }
  }, []);

  const submitSecondaryRoles = async (skip = false) => {
    try {
      const rolesToSave = skip
        ? []
        : selectedSecondary.filter(id => !selectedPrimary.includes(id));

      await dispatch(
        updateSecondaryRoles({
          roles: rolesToSave,
          other_roles: [],
        }),
      ).unwrap();

      await dispatch(getUserThunk()).unwrap();

      if (!skip) {
        show({
          type: 'success',
          title: 'Roles updated!',
        });
      }

      goToHome();
    } catch (error: any) {
      show({
        type: 'error',
        title: error,
      });
    }
  };

  const nextStep = async () => {
    try {
      if (step === 2) {
        if (selectedPrimary.length === 0) {
          return Alert.alert('Select at least 1 primary role');
        }

        await dispatch(
          updatePrimaryRoles({
            roles: selectedPrimary,
            other_roles: [],
          }),
        ).unwrap();

        await dispatch(getUserThunk()).unwrap();
        await dispatch(getSecondaryRoles());

        show({
          type: 'success',
          title: 'Primary roles updated!',
        });

        setStep(3);
        animateStep();
        return;
      }

      if (step === 3) {
        await submitSecondaryRoles(false);
        return;
      }
    } catch (error: any) {
      show({
        type: 'error',
        title: error,
      });
    }
  };

  useEffect(() => {
    if (initialStep) {
      setStep(initialStep);
      return;
    }

    if (!user) return;

    if (!user?.added_primary_roles) {
      setStep(2);
      return;
    }

    if (!user?.added_secondary_roles) {
      setStep(3);
      return;
    }

    goToHome();
  }, [initialStep, user, goToHome]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgColor }]}>
      <StatusBar translucent={false} barStyle={'light-content'} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined} // Remove 'height' for Android
        keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
        enabled={Platform.OS === 'ios'} // Only enable for iOS
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={{ flex: 1 }}>
            <View style={styles.innerContainer}>
              <AuthHeader
                title="Profile Setup"
                showBack={step > 2}
                onBack={prevStep}
              />

              <Animated.View
                style={{
                  flex: 1,
                  transform: [{ translateX: slideAnim }],
                }}
              >
                {/* STEP 2 */}
                {step === 2 && (
                  <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.chipsContainer}
                  >
                    <Text style={[styles.title, { color: textColor }]}>
                      Your creative primary roles
                    </Text>

                    <Text style={[styles.subTitle, { color: textColor }]}>
                      How do you contribute to cinema? Select your primary roles
                      and optionally your secondary specializations.
                    </Text>

                    {loading
                      ? Array.from({ length: 8 }).map((_, i) => (
                          <SkeletonChip key={i} />
                        ))
                      : primaryRoles.map((item: any) => (
                          <Chip
                            key={item.id}
                            item={{
                              label: item.display_name,
                            }}
                            selected={selectedPrimary.includes(item.id)}
                            onPress={() => togglePrimary(item.id)}
                          />
                        ))}
                  </ScrollView>
                )}

                {/* STEP 3 */}
                {step === 3 && (
                  <>
                    <Text style={[styles.title, { color: textColor }]}>
                      Select Secondary Roles
                    </Text>

                    <ScrollView
                      showsVerticalScrollIndicator={false}
                      contentContainerStyle={styles.chipsContainer}
                    >
                      {loading
                        ? Array.from({ length: 8 }).map((_, i) => (
                            <SkeletonChip key={i} />
                          ))
                        : secondaryRoles.map((item: any) => (
                            <Chip
                              key={item.id}
                              item={{
                                label: item.display_name,
                              }}
                              selected={selectedSecondary.includes(item.id)}
                              onPress={() => toggleSecondary(item.id)}
                            />
                          ))}
                    </ScrollView>
                  </>
                )}
              </Animated.View>
            </View>

            <View style={{ paddingBottom: insets.bottom + 12 }}>
              {step === 3 ? (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <PrimaryButton
                    title="Skip"
                    variant="outline"
                    disabled={loading}
                    onPress={() => submitSecondaryRoles(true)}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title={loading ? 'Confirming...' : 'Finish'}
                    disabled={loading}
                    onPress={nextStep}
                    loading={loading}
                    style={{ flex: 2 }}
                  />
                </View>
              ) : (
                <PrimaryButton
                  title={loading ? 'Confirming...' : 'Confirm'}
                  disabled={loading}
                  onPress={nextStep}
                  loading={loading}
                />
              )}
            </View>
          </View>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default RoleSetupScreen;

const SkeletonChip = () => {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 1200,
        useNativeDriver: true,
      }),
    ).start();
  }, []);

  const translateX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-100, 200],
  });

  return (
    <View style={[styles.skeletonChip, { backgroundColor: '#2A2A2A' }]}>
      <Animated.View
        style={[
          styles.shimmer,
          {
            transform: [{ translateX }],
            backgroundColor: 'rgba(255,255,255,0.1)',
          },
        ]}
      />
    </View>
  );
};

const Chip = ({
  item,
  selected,
  onPress,
}: {
  item: any;
  selected: boolean;
  onPress: () => void;
}) => {
  const scale = useRef(new Animated.Value(1)).current;

  const pressIn = () => {
    Animated.spring(scale, {
      toValue: 0.9,
      useNativeDriver: true,
    }).start();
  };

  const pressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity
        activeOpacity={0.9}
        style={[
          styles.chip,
          {
            backgroundColor: selected ? themeColors.primary : themeColors.card,
          },
        ]}
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
      >
        <Text
          style={[
            styles.chipText,
            { color: selected ? '#fff' : themeColors.white },
          ]}
        >
          {item.emoji} {item.label}
        </Text>

        <Feather
          name={selected ? 'x' : 'plus'}
          size={16}
          color={selected ? '#fff' : themeColors.primary}
        />
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 10,
  },
  innerContainer: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontFamily: Fonts.Bold,
    marginTop: 10,
  },
  subTitle: {
    fontFamily: Fonts.Regular,
    fontSize: 16,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 100,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 3,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  chipText: {
    fontSize: 14,
    fontFamily: Fonts.Medium,
  },
  skeletonChip: {
    width: 100,
    height: 36,
    borderRadius: 20,
    overflow: 'hidden',
  },
  shimmer: {
    width: 80,
    height: '100%',
    position: 'absolute',
  },
});
