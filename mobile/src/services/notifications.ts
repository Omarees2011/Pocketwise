import * as Notifications from 'expo-notifications';
import { formatMoney } from '../engine/money';
import { PocketwiseState } from '../types/finance';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function requestNotificationPermissions(): Promise<boolean> {
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const req = await Notifications.requestPermissionsAsync();
    return req.granted;
  } catch {
    return false;
  }
}

export async function syncLocalNotificationSchedules(state: PocketwiseState): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const prefs = state.settings.notifications;
    const anyEnabled =
      prefs.recurringReminders ||
      prefs.weeklyReports ||
      prefs.monthlySummaries;
    if (!anyEnabled) return;

    const existing = await Notifications.getPermissionsAsync();
    if (!existing.granted) return;

    if (prefs.weeklyReports) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Pocketwise Weekly Summary',
          body: 'Review your past 7 days of spending and budget progress.',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: 1, // Sunday
          hour: 18,
          minute: 0,
        },
      });
    }

    if (prefs.recurringReminders) {
      const upcoming = state.recurringRules.filter((r) => !r.paused).slice(0, 5);
      for (const rule of upcoming) {
        const [y, m, d] = rule.nextDueDate.split('-').map(Number);
        const target = new Date(y, m - 1, d, 9, 0, 0);
        if (target.getTime() > Date.now() + 60_000) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: `Upcoming: ${rule.title}`,
              body: `${formatMoney(rule.amountHalalas, state.settings.currency)} scheduled for ${rule.nextDueDate}.`,
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: target,
            },
          });
        }
      }
    }
  } catch {
    // Graceful no-op on simulators or when permission is not granted
  }
}

export async function sendImmediateLocalNotification(title: string, body: string): Promise<void> {
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (!existing.granted) return;
    await Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: null,
    });
  } catch {
    // Graceful no-op
  }
}
