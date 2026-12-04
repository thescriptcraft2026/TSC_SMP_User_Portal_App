import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import FastImage from 'react-native-fast-image';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PrimaryButton from '../../../components/Buttons/PrimaryButton';
import { Fonts } from '../../../constants/Fonts';
import { themeColors } from '../../../theme/colors';

export type SubmissionSummaryItem = {
  label: string;
  value: string;
  numberOfLines?: number;
};

type Props = {
  visible: boolean;
  contestTitle?: string;
  isSingleLimit?: boolean;
  loading?: boolean;
  summaryItems: SubmissionSummaryItem[];
  previewImageUri?: string;
  onClose: () => void;
  onConfirm: () => void;
};

/**
 * Bottom-sheet confirmation popup summarizing a contest entry before final submit.
 */
const ContestSubmitConfirmModal = ({
  visible,
  contestTitle,
  isSingleLimit = false,
  loading = false,
  summaryItems,
  previewImageUri,
  onClose,
  onConfirm,
}: Props) => {
  const insets = useSafeAreaInsets();
  const slideAnim = useRef(new Animated.Value(420)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(420);
      fadeAnim.setValue(0);

      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          damping: 18,
          stiffness: 180,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, slideAnim, fadeAnim]);

  const warningText = isSingleLimit
    ? 'Please review your details carefully. Once submitted, this entry cannot be edited and only 1 submission is allowed for this contest.'
    : 'Please review your details carefully. Once submitted, this entry cannot be edited.';

  return (
    <Modal
      transparent
      animationType="none"
      visible={visible}
      statusBarTranslucent
      onRequestClose={() => {
        if (!loading) onClose();
      }}
    >
      <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
        <Pressable
          style={styles.flex}
          onPress={() => {
            if (!loading) onClose();
          }}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.sheet,
          {
            paddingBottom: 20 + (Platform.OS === 'ios' ? insets.bottom : Math.max(insets.bottom, 10)),
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        <Pressable onPress={e => e.stopPropagation()}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.headerTextWrap}>
              <Text style={styles.title}>Confirm Your Entry</Text>
              {!!contestTitle && (
                <View style={styles.contestPill}>
                  <Text style={styles.contestPillText} numberOfLines={1}>
                    {contestTitle}
                  </Text>
                </View>
              )}
            </View>

            <TouchableOpacity
              onPress={onClose}
              disabled={loading}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={22} color={themeColors.white} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.summaryScroll}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.summaryCard}>
              {!!previewImageUri && (
                <FastImage
                  source={{ uri: previewImageUri }}
                  style={styles.previewImage}
                  resizeMode={FastImage.resizeMode.cover}
                />
              )}

              {summaryItems.map((row, idx) => (
                <View
                  key={`${row.label}-${idx}`}
                  style={[
                    styles.summaryRow,
                    idx === summaryItems.length - 1 && styles.summaryRowLast,
                  ]}
                >
                  <Text style={styles.summaryLabel}>{row.label}</Text>
                  <Text
                    style={styles.summaryValue}
                    numberOfLines={row.numberOfLines ?? 3}
                  >
                    {row.value}
                  </Text>
                </View>
              ))}
            </View>
          </ScrollView>

          <View style={styles.warningBox}>
            <Text style={styles.warningText}>{warningText}</Text>
          </View>

          <View style={styles.btnRow}>
            <View style={styles.btnSlot}>
              <PrimaryButton
                title="Edit Details"
                variant="outline"
                fontSize={14}
                marginTop={0}
                disabled={loading}
                onPress={onClose}
              />
            </View>
            <View style={styles.btnSlot}>
              <PrimaryButton
                title="Confirm & Submit"
                fontSize={14}
                marginTop={0}
                loading={loading}
                disabled={loading}
                onPress={onConfirm}
              />
            </View>
          </View>
        </Pressable>
      </Animated.View>
    </Modal>
  );
};

export default ContestSubmitConfirmModal;

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },

  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.72)',
  },

  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 10,
    right: 10,
    maxHeight: '82%',
    backgroundColor: themeColors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderBottomLeftRadius: Platform.OS === 'ios' ? 40 : 20,
    borderBottomRightRadius: Platform.OS === 'ios' ? 40 : 20,
    paddingHorizontal: 20,
    paddingTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },

  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#555',
    alignSelf: 'center',
    marginBottom: 14,
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
    gap: 10,
  },

  headerTextWrap: {
    flex: 1,
    gap: 6,
  },

  title: {
    fontSize: 19,
    fontFamily: Fonts.Bold,
    color: themeColors.white,
  },

  contestPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(247, 183, 51, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(247, 183, 51, 0.35)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },

  contestPillText: {
    fontSize: 11,
    fontFamily: Fonts.SemiBold,
    color: themeColors.primary,
  },

  summaryScroll: {
    maxHeight: 280,
  },

  summaryCard: {
    backgroundColor: '#1c1c1e',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },

  previewImage: {
    width: '100%',
    height: 120,
    borderRadius: 10,
    marginBottom: 12,
    backgroundColor: '#27272d',
  },

  summaryRow: {
    marginBottom: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },

  summaryRowLast: {
    marginBottom: 0,
    paddingBottom: 0,
    borderBottomWidth: 0,
  },

  summaryLabel: {
    fontSize: 11,
    fontFamily: Fonts.SemiBold,
    color: '#9A9AA3',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 3,
  },

  summaryValue: {
    fontSize: 14,
    fontFamily: Fonts.Medium,
    color: themeColors.white,
    lineHeight: 20,
  },

  warningBox: {
    backgroundColor: 'rgba(247, 183, 51, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(247, 183, 51, 0.35)',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    marginBottom: 6,
  },

  warningText: {
    fontSize: 12,
    fontFamily: Fonts.Regular,
    color: '#F5D08A',
    lineHeight: 18,
  },

  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },

  btnSlot: {
    flex: 1,
  },
});
