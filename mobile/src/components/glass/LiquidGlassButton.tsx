import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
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

export type LiquidGlassButtonVariant = 'primary' | 'glass' | 'ghost' | 'danger';
export type LiquidGlassButtonSize = 'sm' | 'md' | 'lg';

interface Props {
  palette: PocketwisePalette;
  label: string;
  onPress: () => void;
  variant?: LiquidGlassButtonVariant;
  size?: LiquidGlassButtonSize;
  icon?: React.ReactNode;
  disabled?: boolean;
  haptic?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export const LiquidGlassButton: React.FC<Props> = ({
  palette,
  label,
  onPress,
  variant = 'glass',
  size = 'md',
  icon,
  disabled = false,
  haptic = true,
  accessibilityLabel,
  style,
  textStyle,
}) => {
  const reduceTransparency = useReduceTransparency();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const minHeight = size === 'sm' ? 38 : size === 'lg' ? 50 : 44;
  const paddingHorizontal = size === 'sm' ? 12 : size === 'lg' ? 18 : 14;
  const borderRadius = size === 'sm' ? 12 : 15;

  const isPrimary = variant === 'primary';
  const isDanger = variant === 'danger';
  const isGlass = variant === 'glass';

  const bgColor = isPrimary
    ? palette.accent
    : isDanger
      ? palette.dangerSoft
      : isGlass
        ? reduceTransparency
          ? palette.fallbackSurface
          : palette.glassElevated
        : palette.surfaceSecondary;

  const borderColor = isPrimary
    ? palette.accent
    : isDanger
      ? 'rgba(220, 38, 38, 0.25)'
      : isGlass
        ? palette.glassBorder
        : 'transparent';

  const textColor = isPrimary
    ? palette.accentText
    : isDanger
      ? palette.danger
      : palette.text;

  return (
    <Pressable
      onPress={() => {
        if (haptic) void Haptics.selectionAsync();
        onPress();
      }}
      onPressIn={() => {
        if (!reducedMotion && !disabled) {
          scale.value = withSpring(0.96, { damping: 16, stiffness: 320 });
        }
      }}
      onPressOut={() => {
        if (!reducedMotion) {
          scale.value = withSpring(1, { damping: 16, stiffness: 280 });
        }
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={style}
    >
      <Animated.View
        style={[
          styles.btn,
          {
            minHeight,
            paddingHorizontal,
            borderRadius,
            backgroundColor: bgColor,
            borderColor,
            borderWidth: variant === 'ghost' ? 0 : 1,
            opacity: disabled ? 0.5 : 1,
          },
          animatedStyle,
        ]}
      >
        {isGlass && !reduceTransparency ? (
          <BlurView
            intensity={36}
            tint={palette.blurTint}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        ) : null}
        {isPrimary ? (
          <View
            pointerEvents="none"
            style={[
              styles.primarySpecular,
              { borderRadius, borderTopColor: 'rgba(255,255,255,0.34)' },
            ]}
          />
        ) : null}
        {icon}
        <Text
          style={[
            styles.label,
            { color: textColor, fontSize: size === 'sm' ? 12 : size === 'lg' ? 15 : 13 },
            textStyle,
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    overflow: 'hidden',
  },
  primarySpecular: {
    ...StyleSheet.absoluteFillObject,
    borderTopWidth: 1,
  },
  label: {
    fontWeight: '600',
  },
});
