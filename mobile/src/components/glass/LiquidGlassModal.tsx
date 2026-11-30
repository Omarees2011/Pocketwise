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
import { PocketwisePalette } from '../../theme/colors';
import { LiquidGlassCard } from './LiquidGlassCard';
import { useReduceTransparency } from './useReduceTransparency';

interface Props {
  palette: PocketwisePalette;
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

export const LiquidGlassModal: React.FC<Props> = ({
  palette,
  visible,
  title,
  subtitle,
  onClose,
  children,
}) => {
  const reduceTransparency = useReduceTransparency();
  const reducedMotion = useReducedMotion();
  const useBlur = !reduceTransparency && Platform.OS === 'ios';

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? 'none' : 'fade'}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        {useBlur ? (
          <BlurView
            intensity={28}
            tint={palette.isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <Pressable
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: palette.isDark
                ? 'rgba(0, 0, 0, 0.56)'
                : 'rgba(12, 20, 16, 0.34)',
            },
          ]}
          onPress={onClose}
        />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.centerWrap}
          pointerEvents="box-none"
        >
          <LiquidGlassCard
            palette={palette}
            variant="elevated"
            reflection
            style={styles.dialogCard}
            contentStyle={styles.dialogContent}
          >
            <View style={styles.headerBlock}>
              <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
              {subtitle ? (
                <Text style={[styles.subtitle, { color: palette.textMuted }]}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {children}
          </LiquidGlassCard>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  centerWrap: {
    width: '100%',
    alignItems: 'center',
  },
  dialogCard: {
    width: '100%',
    maxWidth: 420,
  },
  dialogContent: {
    gap: 12,
    padding: 18,
  },
  headerBlock: {
    gap: 4,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 18,
  },
});
