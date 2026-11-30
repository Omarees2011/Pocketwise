import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PocketwisePalette } from '../../theme/colors';
import { useReduceTransparency } from './useReduceTransparency';

interface Props {
  palette: PocketwisePalette;
  children: React.ReactNode;
}

export const LiquidGlassBackdrop: React.FC<Props> = ({ palette, children }) => {
  const reduceTransparency = useReduceTransparency();

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      {!reduceTransparency ? (
        <>
          <LinearGradient
            colors={palette.ambientStops}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View
            pointerEvents="none"
            style={[styles.topOrb, { backgroundColor: palette.ambientAccentGlow }]}
          />
          <View
            pointerEvents="none"
            style={[styles.bottomOrb, { backgroundColor: palette.ambientSecondaryGlow }]}
          />
        </>
      ) : null}
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topOrb: {
    position: 'absolute',
    top: -110,
    left: -60,
    width: 320,
    height: 320,
    borderRadius: 160,
  },
  bottomOrb: {
    position: 'absolute',
    bottom: 60,
    right: -80,
    width: 280,
    height: 280,
    borderRadius: 140,
  },
});
