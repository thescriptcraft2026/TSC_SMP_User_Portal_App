import React, { useEffect, useState, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  useColorScheme,
  KeyboardAvoidingView,
  Platform,
  Alert,
  TextInput,
  TouchableOpacity,
} from 'react-native';
import { OtpInput } from 'react-native-otp-entry';
import Feather from '@react-native-vector-icons/feather';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useForm, Controller } from 'react-hook-form';
import { useNavigation } from '@react-navigation/native';
import AuthHeader from '../../components/Header/AuthHeader';
import { themeColors } from '../../theme/colors';
import PrimaryButton from '../../components/Buttons/PrimaryButton';
import FloatingInputTwo from '../../components/Input/FloatingInputTwo';
import { Fonts } from '../../constants/Fonts';
import FloatingDropdown from '../../components/DropDown/FloatingDropdown';
import DatePickerr from '../../components/Input/DatePicker';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch } from '../../redux/store';
import { updateProfile } from '../../redux/slices/profileSlice';
import { useToast } from '../../components/Toast/ToastProvider';
import countries from '../../assets/json/countries.json';
import { getUserThunk, updateBio } from '../../redux/slices/authSlice';
import {
  sendChangePhoneOtpApi,
  verifyChangePhoneOtpApi,
} from '../../services/profileApi';

const INDIA_CODE = '+91';

const OTP_LENGTH = 6;
const RESEND_SECONDS = 30;
type MobileStatus = 'idle' | 'sending' | 'sent' | 'verified';

const apiErrorMessage = (error: any, fallback: string) =>
  error?.response?.data?.message || error?.message || fallback;

type FormValues = {
  name: string;
  short_bio: string;
  bio: string;
  mobile: string;
  country_code: string;
  gender: string;
  dob: string;
  city: string;
  state: string;
  country: string;
  age: string;
};

const splitPhoneNumber = (phoneValue: unknown, countryCodeValue: unknown) => {
  const rawPhone = String(phoneValue || '').trim();
  const digits = rawPhone.replace(/\D/g, '');
  const storedCode = String(countryCodeValue || '').replace(/\D/g, '');
  const isInternational = rawPhone.startsWith('+') || rawPhone.startsWith('00');
  const internationalDigits = rawPhone.startsWith('00') ? digits.slice(2) : digits;
  const matchingCode = isInternational
    ? (storedCode && internationalDigits.startsWith(storedCode) ? storedCode :
      countries
        .map((country: any) => String(country.phonecode || ''))
        .filter(code => /^[1-9]\d{0,3}$/.test(code) && internationalDigits.startsWith(code))
        .sort((a, b) => b.length - a.length)[0])
    : '';

  return {
    countryCode: `+${matchingCode || storedCode || '91'}`,
    phone: matchingCode ? internationalDigits.slice(matchingCode.length) : digits,
  };
};

const EditProfileScreen = () => {
  const navigation = useNavigation<any>();
  const isDark = true;
  const { show } = useToast();
  const dispatch = useDispatch<AppDispatch>();
  const { user } = useSelector((state: any) => state.profile);
  const { loading } = useSelector((state: any) => state.profile);
  const savedPhone = splitPhoneNumber(user?.phone, user?.country_code);
  // Same inline verify flow as Sign Up: Verify -> OTP sent -> enter code (timer + resend).
  const [mobileStatus, setMobileStatus] = useState<MobileStatus>('idle');
  const [mobileOtp, setMobileOtp] = useState('');
  const [mobileTimer, setMobileTimer] = useState(0);
  const [mobileOtpError, setMobileOtpError] = useState('');
  const mobileVerifyInFlight = useRef(false);
  // phone_verified comes from /auth/me (state.auth); the profile payload may not carry it.
  const { user: authUser } = useSelector((state: any) => state.auth);
  const phoneVerifiedValue = authUser?.phone_verified ?? user?.phone_verified;
  const isPhoneVerified =
    phoneVerifiedValue === true ||
    phoneVerifiedValue === 1 ||
    String(phoneVerifiedValue).toLowerCase() === 'true';
  // The verified Indian number on file. Prefer /auth/me (refreshed right after
  // OTP verify) over the profile payload, which stays stale until Save.
  const authPhoneRaw = String(authUser?.phone || '').trim();
  const authIndianPhone =
    authPhoneRaw && (!authPhoneRaw.startsWith('+') || authPhoneRaw.startsWith('+91'))
      ? authPhoneRaw.replace(/\D/g, '').slice(-10)
      : '';
  const verifiedIndianPhone = !isPhoneVerified
    ? ''
    : authIndianPhone ||
      (savedPhone.countryCode === INDIA_CODE ? savedPhone.phone : '');

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: {
      name: user?.name || '',
      short_bio: user?.short_bio || '',
      // Long bio entered during initial setup (About section); saved via /profile/bio.
      bio: user?.bio || authUser?.bio || '',
      mobile: savedPhone.phone,
      country_code: savedPhone.countryCode,
      gender: user?.gender || '',
      dob: user?.dob || '',
      city: user?.city || '',
      state: user?.state || '',
      country: user?.country || '',
      age: '',
    },
  });

  const calculateAge = (dob: string) => {
    if (!dob) return '';

    const birthDate = new Date(dob);
    const today = new Date();

    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();

    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }

    return age.toString();
  };

  const watchCountryCode = watch('country_code');
  const watchMobile = watch('mobile');
  const isIndiaMobile = watchCountryCode === INDIA_CODE;

  // Editing the number (or code) restarts verification, unless it is the
  // already-verified number on file.
  useEffect(() => {
    const isSavedVerified =
      isIndiaMobile && !!watchMobile && watchMobile === verifiedIndianPhone;
    setMobileStatus(isSavedVerified ? 'verified' : 'idle');
    setMobileOtp('');
    setMobileOtpError('');
    setMobileTimer(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchMobile, watchCountryCode, verifiedIndianPhone]);

  useEffect(() => {
    if (!mobileTimer) return;
    const interval = setInterval(() => {
      setMobileTimer(prev => Math.max(prev - 1, 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [mobileTimer]);

  const sendMobileOtp = async (isResend = false) => {
    const mobile = (watchMobile || '').replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      const message = 'Enter a valid 10-digit mobile number';
      setMobileOtpError(message);
      show({ type: 'error', title: message });
      return;
    }
    try {
      if (!isResend) setMobileStatus('sending');
      const res = await sendChangePhoneOtpApi(mobile);
      setMobileStatus('sent');
      setMobileOtp('');
      setMobileOtpError('');
      setMobileTimer(res?.data?.retry_after_seconds || RESEND_SECONDS);
      show({ type: 'success', title: res?.message || 'OTP sent to your mobile number' });
    } catch (error: any) {
      const message = apiErrorMessage(error, 'Failed to send mobile OTP');
      if (!isResend) setMobileStatus('idle');
      const retryAfter = error?.response?.data?.data?.retry_after_seconds;
      if (isResend && retryAfter) setMobileTimer(retryAfter);
      setMobileOtpError(message);
      show({ type: 'error', title: message });
    }
  };

  const verifyMobileOtp = async () => {
    if (mobileOtp.length !== OTP_LENGTH) {
      setMobileOtpError('Enter 6 digit OTP');
      return;
    }
    if (mobileVerifyInFlight.current || mobileStatus === 'verified') return;
    mobileVerifyInFlight.current = true;
    try {
      await verifyChangePhoneOtpApi({
        phone: (watchMobile || '').replace(/\D/g, ''),
        otp: mobileOtp,
      });
      setMobileStatus('verified');
      setMobileTimer(0);
      setMobileOtpError('');
      dispatch(getUserThunk());
      show({ type: 'success', title: 'Mobile number verified' });
    } catch (error: any) {
      const message = apiErrorMessage(error, 'Mobile verification failed');
      setMobileOtpError(message);
      show({ type: 'error', title: message });
    } finally {
      mobileVerifyInFlight.current = false;
    }
  };

  const dobValue = watch('dob');
  useEffect(() => {
    const age = calculateAge(dobValue);
    setValue('age', age);
  }, [dobValue]);

  const formatToISO = (date: any) => {
    if (!date) return null;

    const d = new Date(date);
    return d.toISOString(); // ✅ FULL ISO
  };

  const countryOptions = countries
    .map((item: any) => ({
      label: item.name,
      value: item.name,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));


  // +91 numbers must be verified (Verify button) before saving; any other
  // country code is saved directly with the profile.
  const onSubmit = async (data: FormValues) => {
    const mobile = data.mobile.replace(/\D/g, '');
    const countryCode = `+${data.country_code.replace(/\D/g, '')}`;
    if (countryCode === INDIA_CODE && mobileStatus !== 'verified') {
      show({ type: 'error', title: 'Please verify your mobile number' });
      return;
    }
    try {
      const nextBio = (data.bio || '').trim();
      const currentBio = String(user?.bio || authUser?.bio || '').trim();
      if (nextBio && nextBio !== currentBio) {
        await dispatch(updateBio({ bio: nextBio })).unwrap();
      }

      const payload = {
        name: data.name,
        short_bio: data.short_bio,
        phone: mobile,
        country_code: countryCode,
        gender: data.gender?.toLowerCase(),
        dob: formatToISO(data.dob),
        city: data.city,
        state: data.state,
        country: data.country,
      };

      console.log('FINAL PAYLOAD:', payload);

      const res = await dispatch(updateProfile(payload)).unwrap();

      console.log('update profile res', res);

      show({
        type: 'success',
        title: 'Profile updated successfully!',
      });

      navigation.goBack();
    } catch (error: any) {
      console.log('UPDATE ERROR:', error);

      const errorMessage =
        error?.message ||
        error?.response?.data?.message ||
        error ||
        'Something went wrong';

      show({
        type: 'error',
        title: errorMessage,
      });

      return;
    }
  };

  // Required fields below the fold (gender, DOB...) used to fail silently.
  const onInvalid = (formErrors: Partial<Record<keyof FormValues, any>>) => {
    const first = Object.values(formErrors).find(e => e?.message);
    show({ type: 'error', title: first?.message || 'Please fill all required fields' });
  };

  const renderInput = (
    name: keyof FormValues,
    label: string,
    props: any = {},
    rules: any = {},
  ) => (
    <Controller
      control={control}
      name={name}
      rules={rules}
      render={({ field: { onChange, value } }) => (
        <FloatingInputTwo
          label={label}
          value={value}
          onChangeText={text => {
            onChange(text);
          }}
          error={errors[name]?.message}
          {...props}
        />
      )}
    />
  );

  const renderMobileAction = () => {
    // Only Indian numbers are verified by OTP; others save directly.
    if (!isIndiaMobile) return null;

    if (mobileStatus === 'verified') {
      return (
        <View style={styles.verifiedPill}>
          <Feather name="check-circle" size={13} color="#19B846" />
          <Text style={styles.verifiedText}>Verified</Text>
        </View>
      );
    }

    if (mobileStatus === 'sent') {
      return (
        <View style={styles.otpSentPill}>
          <Text style={styles.otpSentText}>OTP Sent</Text>
        </View>
      );
    }

    return (
      <TouchableOpacity
        style={[
          styles.verifyPill,
          mobileStatus === 'sending' && styles.disabledVerifyPill,
        ]}
        onPress={() => sendMobileOtp()}
        disabled={mobileStatus === 'sending'}
      >
        <Text style={styles.verifyText}>
          {mobileStatus === 'sending' ? 'Sending...' : 'Verify'}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderMobileOtp = () => {
    if (!isIndiaMobile || mobileStatus !== 'sent') return null;

    return (
      <View style={styles.otpPanel}>
        <Text style={styles.otpHint}>
          Enter the 6-digit code sent to your mobile.
        </Text>
        <OtpInput
          numberOfDigits={OTP_LENGTH}
          focusColor={themeColors.primary}
          onTextChange={text => {
            setMobileOtp(text);
            setMobileOtpError('');
          }}
          theme={{
            containerStyle: styles.otpContainer,
            pinCodeContainerStyle: styles.otpBox,
            pinCodeTextStyle: styles.otpText,
          }}
        />
        {mobileOtpError ? (
          <Text style={styles.otpError}>{mobileOtpError}</Text>
        ) : null}
        <View style={styles.otpActions}>
          <TouchableOpacity
            style={styles.verifyCodeButton}
            onPress={verifyMobileOtp}
          >
            <Text style={styles.verifyCodeText}>Verify Code</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => sendMobileOtp(true)}
            disabled={mobileTimer > 0}
          >
            <Text
              style={[styles.resendText, mobileTimer > 0 && styles.resendMuted]}
            >
              {mobileTimer > 0 ? `Resend in ${mobileTimer}s` : 'Resend'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={{
        flex: 1,
        backgroundColor: isDark ? themeColors.black : themeColors.appBackground,
      }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
    >
      <SafeAreaView style={[styles.container]} edges={['top', 'left', 'right']}>
        <AuthHeader
          showBack
          title="Edit Profile"
          onBack={() => navigation.goBack()}
        />
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
          bounces={false}
          overScrollMode="auto"
          contentContainerStyle={{ paddingBottom: 50 }}
          scrollEventThrottle={16}
        >
          <SectionCard title="Basic Info">
            {renderInput(
              'name',
              'Profile Name',
              {},
              {
                required: 'Profile name is required',
              },
            )}

            {renderInput(
              'short_bio',
              'Short Bio',
              {
                multiline: true,
                height: 80,
                maxLength: 100,
                showBottomText:true,
                bottomText:`${watch('short_bio')?.length}/100`,
                bottomTextStyle:{
                  marginTop:5
                }
              },
              {
                required: 'Short bio is required',
                minLength: {
                  value: 10,
                  message: 'Short bio must be at least 10 characters',
                },
              },
            )}

            {renderInput(
              'bio',
              'Bio',
              {
                multiline: true,
                height: 140,
                maxLength: 500,
                showBottomText: true,
                bottomText: `${watch('bio')?.length || 0}/500`,
                bottomTextStyle: {
                  marginTop: 5,
                },
              },
              {
                validate: (value: string) => {
                  const text = (value || '').trim();
                  if (!text) return true;
                  if (text.length < 50) return 'Bio must be at least 50 characters';
                  if (text.length > 500) return 'Bio must not exceed 500 characters';
                  return true;
                },
              },
            )}

            <Controller
              control={control}
              name="mobile"
              rules={{
                required: 'Phone number is required',
                pattern: {
                  value: /^[0-9]{6,14}$/,
                  message: 'Invalid phone number',
                },
              }}
              render={({ field: { onChange, value } }) => (
                <View>
                  <View style={styles.verifiableField}>
                    <View style={styles.mobileInputShell}>
                      <Controller
                        control={control}
                        name="country_code"
                        rules={{
                          required: 'Code is required',
                          pattern: { value: /^\+[1-9][0-9]{0,3}$/, message: 'Invalid code' },
                        }}
                        render={({ field: { onChange: onCodeChange, value: code } }) => (
                          <View
                            style={[
                              styles.countryCodeBox,
                              errors.country_code && styles.countryCodeBoxError,
                            ]}
                          >
                            <TextInput
                              value={code}
                              onChangeText={text => {
                                const digits = text.replace(/[^0-9]/g, '').slice(0, 4);
                                onCodeChange(digits ? `+${digits}` : '+');
                              }}
                              keyboardType="phone-pad"
                              style={styles.countryCodeInput}
                              maxLength={5}
                            />
                          </View>
                        )}
                      />
                      <View style={styles.mobileField}>
                        <FloatingInputTwo
                          label="Phone Number"
                          value={value}
                          onChangeText={text =>
                            onChange(text.replace(/[^0-9]/g, '').slice(0, 14))
                          }
                          keyboardType="phone-pad"
                          error={errors.mobile?.message}
                        />
                      </View>
                    </View>
                    {renderMobileAction()}
                  </View>
                  {renderMobileOtp()}
                </View>
              )}
            />
          </SectionCard>

          <SectionCard title="Personal Info">
            <Controller
              control={control}
              name="gender"
              rules={{ required: 'Gender is required' }}
              render={({ field: { onChange, value } }) => (
                <FloatingDropdown
                  label="Gender"
                  value={value}
                  onChange={onChange}
                  options={[
                    { label: 'Male', value: 'Male' },
                    { label: 'Female', value: 'Female' },
                    { label: 'Other', value: 'Other' },
                  ]}
                  error={errors.gender?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="dob"
              rules={{ required: 'Date of birth is required' }}
              render={({ field: { onChange, value } }) => (
                <DatePickerr
                  label="Date of Birth"
                  value={value}
                  onChange={onChange}
                  error={errors.dob?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="age"
              render={({ field: { value } }) => (
                <FloatingInputTwo
                  label="Age"
                  value={value}
                  editable={false} // 🔥 readonly
                />
              )}
            />
          </SectionCard>

          <SectionCard title="Location">
            {renderInput(
              'city',
              'City',
              {},
              {
                required: 'City is required',
              },
            )}
            {renderInput(
              'state',
              'State',
              {},
              {
                required: 'State is required',
              },
            )}
            <Controller
              control={control}
              name="country"
              rules={{
                required: 'Country is required',
              }}
              render={({ field: { onChange, value } }) => (
                <FloatingDropdown
                  label="Country"
                  value={value}
                  onChange={onChange}
                  options={countryOptions}
                  error={errors.country?.message}
                  searchable
                />
              )}
            />
          </SectionCard>

          <PrimaryButton
            title="Save"
            onPress={handleSubmit(onSubmit, onInvalid)}
            loading={loading}
            disabled={loading}
          />
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
};

export default EditProfileScreen;

const SectionCard = ({ title, children }: any) => {
  const isDark = true;
  const cardBg = isDark ? '#1c1c1e' : themeColors.white;
  return (
    <View style={[styles.card, { backgroundColor: cardBg }]}>
      <Text style={[styles.cardTitle, { color: isDark ? '#fff' : '#000' }]}>
        {title}
      </Text>

      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // paddingHorizontal: 14,
  },

  scroll: {
    marginHorizontal: 10,
  },
  sectionTitle: {
    fontSize: 16,
    marginTop: 20,
    marginBottom: 10,
    fontWeight: '600',
  },

  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 18,
  },

  // Phone verification styles mirror Sign Up.
  verifiableField: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  mobileInputShell: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  countryCodeBox: {
    width: 62,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: '#1e1e1e',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countryCodeBoxError: {
    borderColor: '#ff4d4f',
  },
  countryCodeInput: {
    color: themeColors.primary,
    fontSize: 14,
    fontFamily: Fonts.SemiBold,
    textAlign: 'center',
    padding: 0,
    minWidth: 50,
  },
  mobileField: {
    flex: 1,
  },
  verifyPill: {
    minWidth: 76,
    height: 34,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: themeColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    paddingHorizontal: 10,
  },
  disabledVerifyPill: {
    opacity: 0.65,
  },
  verifyText: {
    color: themeColors.primary,
    fontSize: 12,
    fontFamily: Fonts.SemiBold,
  },
  verifiedPill: {
    minWidth: 86,
    height: 34,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#19B846',
    backgroundColor: 'rgba(25,184,70,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
    marginTop: 4,
    paddingHorizontal: 10,
  },
  verifiedText: {
    color: '#19B846',
    fontSize: 12,
    fontFamily: Fonts.SemiBold,
  },
  otpSentPill: {
    minWidth: 82,
    height: 34,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    paddingHorizontal: 10,
  },
  otpSentText: {
    color: '#b8b8b8',
    fontSize: 12,
    fontFamily: Fonts.SemiBold,
  },
  otpPanel: {
    marginTop: -2,
    marginBottom: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(247,183,51,0.22)',
    backgroundColor: 'rgba(247,183,51,0.07)',
    padding: 12,
  },
  otpHint: {
    color: '#b8b8b8',
    fontSize: 12,
    fontFamily: Fonts.Regular,
    marginBottom: 10,
  },
  otpContainer: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  otpBox: {
    width: 38,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: '#1e1e1e',
  },
  otpText: {
    color: '#fff',
    fontSize: 17,
    fontFamily: Fonts.SemiBold,
  },
  otpError: {
    color: '#ff4d4f',
    fontSize: 12,
    fontFamily: Fonts.Regular,
    marginTop: 8,
  },
  otpActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  verifyCodeButton: {
    height: 32,
    borderRadius: 18,
    backgroundColor: themeColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  verifyCodeText: {
    color: '#fff',
    fontSize: 12,
    fontFamily: Fonts.SemiBold,
  },
  resendText: {
    color: themeColors.primary,
    fontSize: 12,
    fontFamily: Fonts.SemiBold,
  },
  resendMuted: {
    color: '#999',
  },

  cardTitle: {
    fontSize: 16,
    fontFamily: Fonts.Bold,
    marginBottom: 12,
  },
});
