import React from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { PocketwisePalette } from '../../theme/colors';
import { useReduceTransparency } from './useReduceTransparency';

interface Props extends TextInputProps {
  palette: PocketwisePalette;
  label?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  error?: string;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

export const LiquidGlassInput: React.FC<Props> = ({
  palette,
  label,
  leftIcon,
  rightSlot,
  error,
  containerStyle,
  inputStyle,
  ...rest
}) => {
  const reduceTransparency = useReduceTransparency();

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? (
        <Text style={[styles.label, { color: palette.textMuted }]}>{label}</Text>
      ) : null}
      <View
        style={[
          styles.well,
          {
            backgroundColor: reduceTransparency
              ? palette.surfaceSecondary
              : palette.glassInput,
            borderColor: error ? palette.danger : palette.glassBorderOuter,
          },
        ]}
      >
        {leftIcon ? <View style={styles.iconSlot}>{leftIcon}</View> : null}
        <TextInput
          placeholderTextColor={palette.textMuted}
          selectionColor={palette.accent}
          style={[styles.input, { color: palette.text }, inputStyle]}
          {...rest}
        />
        {rightSlot}
      </View>
      {error ? (
        <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  well: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
  },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
