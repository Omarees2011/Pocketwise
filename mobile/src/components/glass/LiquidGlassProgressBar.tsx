import React, { useEffect, useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { PocketwisePalette } from '../../theme/colors';

export type ProgressTone = 'accent' | 'warning' | 'danger' | 'custom';

interface Props {
  palette: PocketwisePalette;
  percent: number;
  tone?: ProgressTone;
  customColor?: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
}

export const LiquidGlassProgressBar: React.FC<Props> = ({
  palette,
  percent,
  tone = 'accent',
  customColor,
  height = 8,
  style,
}) => {
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const clamped = Math.max(0, Math.min(100, percent));
  const fillWidth = useSharedValue(0);

  const fillColor =
    tone === 'custom' && customColor
      ? customColor
      : tone === 'danger'
        ? palette.danger
        : tone === 'warning'
          ? palette.warning
          : palette.accent;

  useEffect(() => {
    if (trackWidth <= 0) return;
    const target = (trackWidth * clamped) / 100;
    if (reducedMotion) {
      fillWidth.value = target;
    } else {
      fillWidth.value = withSpring(target, {
        damping: 22,
        stiffness: 180,
        mass: 0.8,
      });
    }
  }, [clamped, fillWidth, reducedMotion, trackWidth]);

  const animatedFill = useAnimatedStyle(() => ({
    width: fillWidth.value,
  }));

  const radius = Math.ceil(height / 2);

  return (
    <View
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      style={[
        styles.track,
        {
          height,
          borderRadius: radius,
          backgroundColor: palette.glassTrack,
          borderColor: palette.glassBorderOuter,
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          styles.fill,
          {
            borderRadius: radius,
            backgroundColor: fillColor,
          },
          animatedFill,
        ]}
      >
        <LinearGradient
          colors={['rgba(255,255,255,0.34)', 'rgba(255,255,255,0.0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.sheen}
          pointerEvents="none"
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  track: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  fill: {
    height: '100%',
    overflow: 'hidden',
  },
  sheen: {
    height: '55%',
    width: '100%',
  },
});
