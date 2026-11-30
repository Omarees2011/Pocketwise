import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PocketwisePalette } from '../../theme/colors';
import { useReduceTransparency } from './useReduceTransparency';

interface Props extends BottomTabBarProps {
  palette: PocketwisePalette;
}

export const LiquidGlassTabBar: React.FC<Props> = ({
  state,
  descriptors,
  navigation,
  palette,
}) => {
  const insets = useSafeAreaInsets();
  const reduceTransparency = useReduceTransparency();
  const reducedMotion = useReducedMotion();
  const [barWidth, setBarWidth] = useState(0);
  const pillX = useSharedValue(0);

  const count = state.routes.length;
  const horizontalPadding = 6;
  const slotWidth =
    barWidth > horizontalPadding * 2 && count > 0
      ? (barWidth - horizontalPadding * 2) / count
      : 0;

  useEffect(() => {
    if (slotWidth <= 0) return;
    const target = state.index * slotWidth;
    if (reducedMotion) {
      pillX.value = target;
    } else {
      pillX.value = withSpring(target, {
        damping: 20,
        stiffness: 260,
        mass: 0.72,
      });
    }
  }, [pillX, reducedMotion, slotWidth, state.index]);

  const pillAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
  }));

  const useBlur = !reduceTransparency && Platform.OS === 'ios';

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: Math.max(insets.bottom, 10),
        },
      ]}
    >
      <View
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
        style={[
          styles.capsuleOuter,
          {
            borderColor: palette.glassBorderOuter,
            shadowColor: palette.shadowColor,
            shadowOpacity: palette.isDark ? 0.36 : 0.14,
          },
        ]}
      >
        <View style={styles.capsuleClip}>
          {useBlur ? (
            <BlurView
              intensity={65}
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
                  : palette.glassFloating,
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

          <View style={styles.tabsRow}>
            {slotWidth > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.activePill,
                  {
                    width: slotWidth,
                    backgroundColor: palette.isDark
                      ? 'rgba(52, 211, 153, 0.18)'
                      : 'rgba(22, 128, 73, 0.13)',
                    borderColor: palette.isDark
                      ? 'rgba(52, 211, 153, 0.28)'
                      : 'rgba(22, 128, 73, 0.20)',
                  },
                  pillAnimatedStyle,
                ]}
              />
            ) : null}

            {state.routes.map((route, index) => {
              const { options } = descriptors[route.key];
              const focused = state.index === index;
              const label =
                typeof options.tabBarLabel === 'string'
                  ? options.tabBarLabel
                  : options.title ?? route.name;

              const color = focused ? palette.accent : palette.textMuted;

              const onPress = () => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  void Haptics.selectionAsync();
                  navigation.navigate(route.name, route.params);
                }
              };

              const onLongPress = () => {
                navigation.emit({
                  type: 'tabLongPress',
                  target: route.key,
                });
              };

              return (
                <Pressable
                  key={route.key}
                  onPress={onPress}
                  onLongPress={onLongPress}
                  accessibilityRole="tab"
                  accessibilityState={focused ? { selected: true } : {}}
                  accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                  style={styles.tabItem}
                >
                  {options.tabBarIcon
                    ? options.tabBarIcon({ focused, color, size: 20 })
                    : null}
                  <Text
                    style={[
                      styles.tabLabel,
                      {
                        color,
                        fontWeight: focused ? '700' : '600',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
  },
  capsuleOuter: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  capsuleClip: {
    borderRadius: 28,
    overflow: 'hidden',
  },
  specularRim: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 28,
    borderWidth: 1,
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingVertical: 6,
    position: 'relative',
  },
  activePill: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    left: 6,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tabItem: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 4,
  },
  tabLabel: {
    fontSize: 10.5,
    letterSpacing: 0.1,
  },
});
