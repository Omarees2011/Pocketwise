import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export function useReduceTransparency(): boolean {
  const [reduceTransparency, setReduceTransparency] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;

    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((enabled) => {
        if (active) setReduceTransparency(Boolean(enabled));
      })
      .catch(() => {
        // Ignore if unsupported
      });

    const sub = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      (enabled) => {
        if (active) setReduceTransparency(Boolean(enabled));
      }
    );

    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  return reduceTransparency;
}
