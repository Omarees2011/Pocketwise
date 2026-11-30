import React from 'react';
import { Tabs } from 'expo-router';
import {
  ArrowLeftRight,
  Home,
  PieChart,
  Sparkles,
  Target,
} from 'lucide-react-native';
import { LiquidGlassTabBar } from '../../src/components/glass';
import { usePocketwise } from '../../src/context/PocketwiseContext';
import { usePocketwiseTheme } from '../../src/theme/colors';

export default function TabsLayout() {
  const { state, isHydrating, isLocked } = usePocketwise();
  const palette = usePocketwiseTheme(state.settings.theme);

  if (isHydrating || !state.settings.onboardingCompleted || isLocked) {
    return null;
  }

  return (
    <Tabs
      tabBar={(props) => <LiquidGlassTabBar {...props} palette={palette} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Home size={size - 1} color={color} />,
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          title: 'Activity',
          tabBarIcon: ({ color, size }) => <ArrowLeftRight size={size - 1} color={color} />,
        }}
      />
      <Tabs.Screen
        name="budget"
        options={{
          title: 'Budget',
          tabBarIcon: ({ color, size }) => <PieChart size={size - 1} color={color} />,
        }}
      />
      <Tabs.Screen
        name="goals"
        options={{
          title: 'Goals',
          tabBarIcon: ({ color, size }) => <Target size={size - 1} color={color} />,
        }}
      />
      <Tabs.Screen
        name="assistant"
        options={{
          title: 'AI',
          tabBarAccessibilityLabel: 'AI Assistant',
          tabBarIcon: ({ color, size }) => <Sparkles size={size - 1} color={color} />,
        }}
      />
    </Tabs>
  );
}
