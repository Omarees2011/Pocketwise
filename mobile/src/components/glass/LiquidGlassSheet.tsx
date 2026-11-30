import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PocketwisePalette } from '../../theme/colors';
import { LiquidGlassBackdrop } from './LiquidGlassBackdrop';
import { useReduceTransparency } from './useReduceTransparency';

interface Props {
  palette: PocketwisePalette;
  visible: boolean;
  title: string;
  leftLabel?: string;
  onLeftPress?: () => void;
  rightLabel?: string;
  onRightPress?: () => void;
  rightDisabled?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export const LiquidGlassSheet: React.FC<Props> = ({
  palette,
  visible,
  title,
  leftLabel = 'Cancel',
  onLeftPress,
  rightLabel,
  onRightPress,
  rightDisabled = false,
  onClose,
  children,
}) => {
  const reduceTransparency = useReduceTransparency();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const useBlur = !reduceTransparency && Platform.OS === 'ios';

  return (
    <Modal
      visible={visible}
      animationType={reducedMotion ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <LiquidGlassBackdrop palette={palette}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.flex, { paddingBottom: insets.bottom }]}
        >
          <View
            style={[
              styles.header,
              { borderBottomColor: palette.glassBorderOuter },
            ]}
          >
            {useBlur ? (
              <BlurView
                intensity={52}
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
            <Pressable
              onPress={onLeftPress ?? onClose}
              hitSlop={10}
              style={styles.sideSlot}
            >
              <Text style={[styles.leftText, { color: palette.textMuted }]}>
                {leftLabel}
              </Text>
            </Pressable>
            <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
              {title}
            </Text>
            {rightLabel && onRightPress ? (
              <Pressable
                onPress={onRightPress}
                disabled={rightDisabled}
                hitSlop={10}
                style={[styles.sideSlot, styles.sideRight]}
              >
                <Text
                  style={[
                    styles.rightText,
                    { color: palette.accent, opacity: rightDisabled ? 0.5 : 1 },
                  ]}
                >
                  {rightLabel}
                </Text>
              </Pressable>
            ) : (
              <View style={styles.sideSlot} />
            )}
          </View>
          {children}
        </KeyboardAvoidingView>
      </LiquidGlassBackdrop>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sideSlot: {
    minWidth: 64,
  },
  sideRight: {
    alignItems: 'flex-end',
  },
  leftText: {
    fontSize: 15,
    fontWeight: '500',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
  },
  rightText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
