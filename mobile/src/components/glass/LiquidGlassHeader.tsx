import React from 'react';
import { Platform, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { PocketwisePalette } from '../../theme/colors';
import { useReduceTransparency } from './useReduceTransparency';

interface Props {
  palette: PocketwisePalette;
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export const LiquidGlassHeader: React.FC<Props> = ({
  palette,
  title,
  subtitle,
  rightSlot,
  style,
}) => {
  const reduceTransparency = useReduceTransparency();
  const useBlur = !reduceTransparency && Platform.OS === 'ios';

  return (
    <View
      style={[
        styles.outer,
        {
          borderColor: palette.glassBorderOuter,
          shadowColor: palette.shadowColor,
          shadowOpacity: palette.isDark ? 0.24 : 0.06,
        },
        style,
      ]}
    >
      <View style={styles.clip}>
        {useBlur ? (
          <BlurView
            intensity={48}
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
        <View style={styles.row}>
          <View style={styles.titleCol}>
            <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={[styles.subtitle, { color: palette.textMuted }]} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {rightSlot ? <View style={styles.right}>{rightSlot}</View> : null}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outer: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  clip: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  specularRim: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 20,
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  titleCol: {
    flex: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
