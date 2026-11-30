import React, { useEffect, useState } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { PocketwisePalette } from '../../theme/colors';
import { useReduceTransparency } from './useReduceTransparency';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

interface Props<T extends string> {
  palette: PocketwisePalette;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}

export function LiquidGlassSegmentedControl<T extends string>({
  palette,
  options,
  value,
  onChange,
  style,
}: Props<T>) {
  const reduceTransparency = useReduceTransparency();
  const reducedMotion = useReducedMotion();
  const [containerWidth, setContainerWidth] = useState(0);

  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value)
  );
  const translateX = useSharedValue(0);

  const padding = 4;
  const segmentWidth =
    containerWidth > padding * 2 && options.length > 0
      ? (containerWidth - padding * 2) / options.length
      : 0;

  useEffect(() => {
    if (segmentWidth <= 0) return;
    const target = selectedIndex * segmentWidth;
    if (reducedMotion) {
      translateX.value = target;
    } else {
      translateX.value = withSpring(target, {
        damping: 20,
        stiffness: 260,
        mass: 0.7,
      });
    }
  }, [reducedMotion, segmentWidth, selectedIndex, translateX]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <View
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
      style={[
        styles.track,
        {
          backgroundColor: reduceTransparency
            ? palette.surfaceSecondary
            : palette.glassSubtle,
          borderColor: palette.glassBorderOuter,
        },
        style,
      ]}
      accessibilityRole="tablist"
    >
      {segmentWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              width: segmentWidth,
              backgroundColor: reduceTransparency
                ? palette.fallbackElevated
                : palette.glassElevated,
              borderColor: palette.glassBorder,
              shadowColor: palette.shadowColor,
              shadowOpacity: palette.isDark ? 0.25 : 0.08,
            },
            thumbStyle,
          ]}
        />
      ) : null}

      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <Pressable
            key={opt.id}
            onPress={() => {
              if (!active) {
                void Haptics.selectionAsync();
                onChange(opt.id);
              }
            }}
            style={styles.item}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={opt.label}
          >
            <Text
              style={[
                styles.label,
                { color: active ? palette.text : palette.textMuted },
              ]}
              numberOfLines={1}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 15,
    borderWidth: 1,
    position: 'relative',
  },
  thumb: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  item: {
    flex: 1,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
});
