import React from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { PocketwisePalette } from '../../theme/colors';
import { useReduceTransparency } from './useReduceTransparency';

export type LiquidGlassCardVariant = 'surface' | 'elevated' | 'hero' | 'subtle';

interface Props {
  palette: PocketwisePalette;
  variant?: LiquidGlassCardVariant;
  reflection?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export const LiquidGlassCard: React.FC<Props> = ({
  palette,
  variant = 'surface',
  reflection = false,
  onPress,
  disabled = false,
  accessibilityLabel,
  style,
  contentStyle,
  children,
}) => {
  const reduceTransparency = useReduceTransparency();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const useBlur =
    !reduceTransparency && Platform.OS === 'ios' && variant !== 'subtle';

  const radius = variant === 'hero' ? 24 : variant === 'elevated' ? 20 : 18;

  const surfaceTint =
    reduceTransparency
      ? variant === 'elevated' || variant === 'hero'
        ? palette.fallbackElevated
        : palette.fallbackSurface
      : variant === 'hero'
        ? palette.glassElevated
        : variant === 'elevated'
          ? palette.glassElevated
          : variant === 'subtle'
            ? palette.glassSubtle
            : palette.glassSurface;

  const blurIntensity = variant === 'hero' ? 58 : variant === 'elevated' ? 50 : 38;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (!onPress || reducedMotion) return;
    scale.value = withSpring(0.985, { damping: 18, stiffness: 320 });
  };

  const handlePressOut = () => {
    if (!onPress || reducedMotion) return;
    scale.value = withSpring(1, { damping: 16, stiffness: 280 });
  };

  const body = (
    <Animated.View
      style={[
        styles.outer,
        {
          borderRadius: radius,
          borderColor: palette.glassBorderOuter,
          shadowColor: palette.shadowColor,
          shadowOpacity: palette.isDark ? 0.28 : variant === 'hero' ? 0.09 : 0.05,
          shadowRadius: variant === 'hero' ? 20 : 12,
          shadowOffset: { width: 0, height: variant === 'hero' ? 8 : 4 },
        },
        style,
        onPress ? animatedStyle : undefined,
      ]}
    >
      <View style={[styles.clip, { borderRadius: radius }]}>
        {useBlur ? (
          <BlurView
            intensity={blurIntensity}
            tint={palette.blurTint}
            style={StyleSheet.absoluteFill}
          />
        ) : null}

        {variant === 'hero' && !reduceTransparency ? (
          <LinearGradient
            colors={palette.glassHeroGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        ) : (
          <View
            style={[StyleSheet.absoluteFill, { backgroundColor: surfaceTint }]}
            pointerEvents="none"
          />
        )}

        {reflection && !reduceTransparency ? (
          <LinearGradient
            colors={palette.glassReflectionGradient}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.85, y: 0.9 }}
            style={styles.reflectionLayer}
            pointerEvents="none"
          />
        ) : null}

        {/* Top specular highlight hairline */}
        <View
          pointerEvents="none"
          style={[
            styles.specularRim,
            {
              borderRadius: radius,
              borderColor: palette.glassBorder,
              borderTopColor: palette.glassSpecularTop,
            },
          ]}
        />

        <View style={[styles.content, contentStyle]}>{children}</View>
      </View>
    </Animated.View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
      >
        {body}
      </Pressable>
    );
  }

  return body;
};

const styles = StyleSheet.create({
  outer: {
    borderWidth: StyleSheet.hairlineWidth,
    elevation: 2,
  },
  clip: {
    overflow: 'hidden',
  },
  reflectionLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '58%',
  },
  specularRim: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 1,
  },
  content: {
    padding: 16,
  },
});
