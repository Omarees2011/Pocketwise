import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { PocketwisePalette } from '../../theme/colors';
import { useReduceTransparency } from './useReduceTransparency';

interface Props {
  palette: PocketwisePalette;
  onPress: () => void;
  accessibilityLabel: string;
  children: React.ReactNode;
  badgeCount?: number;
  size?: 'sm' | 'md';
  variant?: 'glass' | 'ghost' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const LiquidGlassIconButton: React.FC<Props> = ({
  palette,
  onPress,
  accessibilityLabel,
  children,
  badgeCount = 0,
  size = 'md',
  variant = 'glass',
  disabled = false,
  style,
}) => {
  const reduceTransparency = useReduceTransparency();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const dim = size === 'sm' ? 38 : 44;
  const radius = size === 'sm' ? 12 : 14;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const bg =
    variant === 'danger'
      ? palette.dangerSoft
      : variant === 'ghost'
        ? palette.surfaceSecondary
        : reduceTransparency
          ? palette.fallbackElevated
          : palette.glassElevated;

  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      onPressIn={() => {
        if (!reducedMotion && !disabled) {
          scale.value = withSpring(0.92, { damping: 16, stiffness: 340 });
        }
      }}
      onPressOut={() => {
        if (!reducedMotion) {
          scale.value = withSpring(1, { damping: 16, stiffness: 280 });
        }
      }}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={style}
    >
      <Animated.View
        style={[
          styles.btn,
          {
            width: dim,
            height: dim,
            borderRadius: radius,
            backgroundColor: bg,
            borderColor:
              variant === 'glass' ? palette.glassBorderOuter : 'transparent',
            borderWidth: variant === 'glass' ? 1 : 0,
            opacity: disabled ? 0.5 : 1,
          },
          animatedStyle,
        ]}
      >
        {variant === 'glass' && !reduceTransparency ? (
          <BlurView
            intensity={36}
            tint={palette.blurTint}
            style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
            pointerEvents="none"
          />
        ) : null}
        {children}
      </Animated.View>
      {badgeCount > 0 ? (
        <View style={[styles.badge, { backgroundColor: palette.accent }]}>
          <Text style={[styles.badgeText, { color: palette.accentText }]}>
            {badgeCount > 9 ? '9+' : badgeCount}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
});
