import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, { FadeInUp, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react-native';
import { usePocketwise } from '../context/PocketwiseContext';
import { usePocketwiseTheme } from '../theme/colors';
import { useReduceTransparency } from './glass';

export const ToastBanner: React.FC = () => {
  const { toast, dismissToast, state } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);
  const insets = useSafeAreaInsets();
  const reduceTransparency = useReduceTransparency();
  const reducedMotion = useReducedMotion();

  if (!toast) return null;

  const iconColor =
    toast.tone === 'error'
      ? palette.danger
      : toast.tone === 'info'
        ? palette.textMuted
        : palette.accent;

  const useBlur = !reduceTransparency && Platform.OS === 'ios';

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeInUp.duration(220)}
      exiting={reducedMotion ? undefined : FadeOutUp.duration(180)}
      style={[
        styles.wrapper,
        {
          top: insets.top + 8,
        },
      ]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.bannerOuter,
          {
            borderColor: palette.glassBorderOuter,
            shadowColor: palette.shadowColor,
            shadowOpacity: palette.isDark ? 0.35 : 0.12,
          },
        ]}
      >
        <View style={styles.bannerClip}>
          {useBlur ? (
            <BlurView
              intensity={56}
              tint={palette.blurTint}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: reduceTransparency
                  ? palette.fallbackElevated
                  : palette.glassElevated,
              },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.specularRim,
              {
                borderColor: palette.glassBorder,
                borderTopColor: palette.glassSpecularTop,
              },
            ]}
          />
          <View style={styles.bannerContent}>
            {toast.tone === 'error' ? (
              <AlertCircle size={18} color={iconColor} />
            ) : toast.tone === 'info' ? (
              <Info size={18} color={iconColor} />
            ) : (
              <CheckCircle2 size={18} color={iconColor} />
            )}
            <Text style={[styles.text, { color: palette.text }]} numberOfLines={2}>
              {toast.message}
            </Text>
            <Pressable
              onPress={dismissToast}
              hitSlop={10}
              accessibilityLabel="Dismiss notification"
            >
              <X size={16} color={palette.textMuted} />
            </Pressable>
          </View>
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 999,
    alignItems: 'center',
  },
  bannerOuter: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  bannerClip: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  specularRim: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 18,
    borderWidth: 1,
  },
  bannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  text: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
});
