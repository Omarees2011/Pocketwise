import { useColorScheme } from 'react-native';
import { ThemePreference } from '../types/finance';

export interface PocketwisePalette {
  isDark: boolean;
  background: string;
  card: string;
  surfaceSecondary: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  warning: string;
  danger: string;
  dangerSoft: string;
  tabBar: string;
  // Liquid Glass design tokens
  ambientStops: readonly [string, string, string];
  ambientAccentGlow: string;
  ambientSecondaryGlow: string;
  glassSurface: string;
  glassElevated: string;
  glassSubtle: string;
  glassFloating: string;
  glassInput: string;
  glassTrack: string;
  glassBorder: string;
  glassBorderOuter: string;
  glassSpecularTop: string;
  glassHeroGradient: readonly [string, string, string];
  glassReflectionGradient: readonly [string, string];
  fallbackSurface: string;
  fallbackElevated: string;
  blurTint: 'systemChromeMaterialLight' | 'systemChromeMaterialDark';
  shadowColor: string;
}

export const LIGHT_PALETTE: PocketwisePalette = {
  isDark: false,
  background: '#EFF4F1',
  card: '#FFFFFF',
  surfaceSecondary: '#E9EFEC',
  border: 'rgba(17, 20, 19, 0.09)',
  text: '#101412',
  textMuted: '#5C6661',
  accent: '#168049',
  accentText: '#FFFFFF',
  accentSoft: 'rgba(22, 128, 73, 0.12)',
  warning: '#D97706',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.11)',
  tabBar: 'rgba(255, 255, 255, 0.82)',
  ambientStops: ['#ECF3EE', '#F4F7F5', '#EAF1EE'],
  ambientAccentGlow: 'rgba(22, 128, 73, 0.10)',
  ambientSecondaryGlow: 'rgba(14, 165, 233, 0.06)',
  glassSurface: 'rgba(255, 255, 255, 0.72)',
  glassElevated: 'rgba(255, 255, 255, 0.86)',
  glassSubtle: 'rgba(255, 255, 255, 0.56)',
  glassFloating: 'rgba(255, 255, 255, 0.80)',
  glassInput: 'rgba(239, 244, 241, 0.82)',
  glassTrack: 'rgba(218, 226, 222, 0.85)',
  glassBorder: 'rgba(255, 255, 255, 0.85)',
  glassBorderOuter: 'rgba(17, 20, 19, 0.08)',
  glassSpecularTop: 'rgba(255, 255, 255, 0.94)',
  glassHeroGradient: [
    'rgba(255, 255, 255, 0.92)',
    'rgba(236, 248, 241, 0.78)',
    'rgba(255, 255, 255, 0.84)',
  ],
  glassReflectionGradient: ['rgba(255, 255, 255, 0.55)', 'rgba(255, 255, 255, 0.0)'],
  fallbackSurface: '#FFFFFF',
  fallbackElevated: '#FFFFFF',
  blurTint: 'systemChromeMaterialLight',
  shadowColor: '#0C1812',
};

export const DARK_PALETTE: PocketwisePalette = {
  isDark: true,
  background: '#0A0D0C',
  card: '#161B19',
  surfaceSecondary: '#202623',
  border: 'rgba(255, 255, 255, 0.11)',
  text: '#F4F7F5',
  textMuted: '#9AA49F',
  accent: '#34D399',
  accentText: '#08120D',
  accentSoft: 'rgba(52, 211, 153, 0.16)',
  warning: '#F59E0B',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.16)',
  tabBar: 'rgba(22, 28, 25, 0.82)',
  ambientStops: ['#09100D', '#0C100F', '#0A1210'],
  ambientAccentGlow: 'rgba(52, 211, 153, 0.12)',
  ambientSecondaryGlow: 'rgba(56, 189, 248, 0.07)',
  glassSurface: 'rgba(23, 29, 26, 0.68)',
  glassElevated: 'rgba(29, 37, 33, 0.82)',
  glassSubtle: 'rgba(20, 26, 23, 0.56)',
  glassFloating: 'rgba(23, 30, 27, 0.80)',
  glassInput: 'rgba(30, 38, 34, 0.80)',
  glassTrack: 'rgba(38, 46, 42, 0.85)',
  glassBorder: 'rgba(255, 255, 255, 0.15)',
  glassBorderOuter: 'rgba(255, 255, 255, 0.09)',
  glassSpecularTop: 'rgba(255, 255, 255, 0.24)',
  glassHeroGradient: [
    'rgba(23, 44, 34, 0.84)',
    'rgba(22, 30, 27, 0.74)',
    'rgba(17, 24, 21, 0.82)',
  ],
  glassReflectionGradient: ['rgba(255, 255, 255, 0.13)', 'rgba(255, 255, 255, 0.0)'],
  fallbackSurface: '#161B19',
  fallbackElevated: '#1D2421',
  blurTint: 'systemChromeMaterialDark',
  shadowColor: '#000000',
};

export function usePocketwiseTheme(preference: ThemePreference): PocketwisePalette {
  const system = useColorScheme();
  const useDark =
    preference === 'dark' || (preference === 'system' && system === 'dark');
  return useDark ? DARK_PALETTE : LIGHT_PALETTE;
}
