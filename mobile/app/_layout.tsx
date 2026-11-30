import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import { BiometricLockView } from '../src/components/BiometricLockView';
import { ToastBanner } from '../src/components/ToastBanner';
import { PocketwiseProvider, usePocketwise } from '../src/context/PocketwiseContext';
import { usePocketwiseTheme } from '../src/theme/colors';

function RootNavigator() {
  const { state, isHydrating, isLocked } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (isHydrating || isLocked) return;
    const inOnboarding = segments[0] === 'onboarding';
    if (!state.settings.onboardingCompleted && !inOnboarding) {
      router.replace('/onboarding');
    } else if (state.settings.onboardingCompleted && inOnboarding) {
      router.replace('/(tabs)');
    }
  }, [isHydrating, isLocked, router, segments, state.settings.onboardingCompleted]);

  if (isHydrating) {
    return (
      <View style={[styles.loading, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.accent} />
      </View>
    );
  }

  if (isLocked) {
    return (
      <View style={styles.flex}>
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <BiometricLockView />
        <ToastBanner />
      </View>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: palette.background }]}>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="onboarding"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen
          name="scanner"
          options={{ presentation: 'modal', headerShown: false }}
        />
        <Stack.Screen
          name="settings"
          options={{ presentation: 'modal', headerShown: false }}
        />
      </Stack>
      <ToastBanner />
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.flex}>
      <PocketwiseProvider>
        <RootNavigator />
      </PocketwiseProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
