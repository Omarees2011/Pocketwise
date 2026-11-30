# Pocketwise — Standalone Native iOS Personal Finance App

Pocketwise is a personal finance application built with **React Native, Expo (SDK 53), Expo Router, TypeScript, and SQLite (`expo-sqlite`)**, designed to track pocket money, allowances, gifts, budgets, recurring transactions, and savings goals in **Saudi Riyal (SAR)** (and configurable currencies) with integer-halala arithmetic.

The repository contains:
- **`/mobile`**: The complete standalone native iOS React Native + Expo application (independent of Expo Go).
- **`/` (root)**: The companion hardened Express + Gemini backend API (`/server.ts`) and original Vite React web reference prototype (`/src`).

---

## Core Architecture

- **Integer Halala Financial Engine (`/mobile/src/engine/`)**:
  - Stores all monetary amounts as exact integer minor units (`halalas`, `1 SAR = 100 halalas`) using string-split decimal parsing (`parseAmountInput`) so values like `19.99 SAR` never suffer IEEE-754 floating-point drift.
  - Preserves savings goal deposits and withdrawals as wallet-to-savings transfers (`savings_contribution` / `savings_withdrawal`) so savings are never double-counted as expenses.
  - Handles leap years, variable month lengths (Jan 31 -> Feb 28/29), duplicate-proof recurring generation (`recurringOccurrenceKey` unique index), and monthly budget rollover separated from real wallet balance.
- **SQLite Persistence & Legacy Migration (`/mobile/src/db/`)**:
  - Versioned `expo-sqlite` schema migrations (`migrations.ts`), foreign keys, strict `CHECK` constraints, transactional writes, safe category deletion with transaction/rule reassignment, and an in-app **Import Web Backup JSON (`pocketwise_db_v1`)** converter.
- **Native iOS Security & Capabilities (`/mobile/src/services/`)**:
  - **Face ID / Touch ID + Keychain Passcode**: Uses `expo-local-authentication` and `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) with a random 128-bit salt and 10,000-round verifier. *Note: This protects app access and credentials; the SQLite database file itself is not encrypted.*
  - **Receipt Scanner**: `expo-camera` + `expo-image-picker` + local receipt storage (`expo-file-system`), with mandatory manual review before saving.
  - **Native Exports & Reminders**: `expo-sharing` iOS Share Sheet for CSV/JSON exports, and `expo-notifications` for weekly summary & upcoming recurring local schedules.
- **Optional Privacy-First Backend (`/server.ts`)**:
  - Holds `GEMINI_API_KEY` strictly server-side, validates MIME types and payload sizes, applies per-IP rate limiting, and recomputes all financial totals server-side from raw minimal ledger records. When disabled or offline, the iOS app answers locally from verified SQLite data.

---

## Running & Testing (Windows, macOS, or Linux)

### 1. Run Financial Engine, Migration & Legacy Import Tests
```bash
cd mobile
npm install
npm test
npm run lint
```

### 2. Run the Optional Backend Server (Port 3000)
```bash
# In repository root
npm install
# Set GEMINI_API_KEY in .env if you want Cloud Gemini AI & OCR enabled
npm run dev
```

Point `/mobile/.env` to your backend URL (using your LAN IP or HTTPS tunnel when testing from an iPhone):
```env
EXPO_PUBLIC_API_URL=http://YOUR_PC_LAN_IP:3000
```

---

## Building & Installing on a Real iPhone from Windows (Without a Paid $99 Apple Developer Account)

> **Important Apple Constraint**: Compiling an iOS binary (`.app` / `.ipa`) requires Apple's Xcode toolchain on **macOS** (`xcodebuild` + CocoaPods). You cannot compile a native iOS `.ipa` locally on Windows without macOS. In addition, non-jailbroken iPhones reject unsigned `.ipa` files — **every `.ipa` must be signed** with an Apple certificate before iOS will install it.

Pocketwise includes a preconfigured GitHub Actions macOS workflow (`.github/workflows/ios-build.yml`) so Windows users can build the `.ipa` in the cloud and install it onto an iPhone using a **free personal Apple ID** via **AltStore** or **Sideloadly**.

### Step A — Prerequisites on Windows
1. Install **Node.js 22 LTS**, **Git**, and **iTunes + iCloud** (from Apple's direct Windows installers, not the Microsoft Store, if using AltStore/Sideloadly).
2. Connect your iPhone via USB and tap **Trust This Computer**.
3. Enable **Developer Mode** on your iPhone (`Settings -> Privacy & Security -> Developer Mode`).

### Step B — Generate the iOS `.ipa` via GitHub Actions (macOS Runner)
1. Push this repository to GitHub (`main` branch).
2. Open the **Actions** tab on GitHub and run **Pocketwise iOS Build (Unsigned Archive + IPA)** (or push changes in `mobile/`).
3. Download the **`Pocketwise-unsigned-ipa`** artifact and extract `Pocketwise-unsigned.ipa`.

### Step C — Sign & Install onto Your iPhone on Windows (Free Personal Apple ID)
Because GitHub Actions produces an **unsigned** `.ipa`, sign and sideload it onto your iPhone with **AltStore** or **Sideloadly**:

- **Option 1: AltStore (Windows)**
  1. Install **AltServer** on Windows and install **AltStore** onto your iPhone over USB.
  2. AirDrop/iCloud/copy `Pocketwise-unsigned.ipa` onto your iPhone, open it in **AltStore**, and sign in with your free Apple ID.
  3. AltStore re-signs the app with your personal 7-day certificate and installs it natively (re-refresh every 7 days over Wi-Fi/USB).
- **Option 2: Sideloadly (Windows)**
  1. Open **Sideloadly** on Windows with your iPhone connected via USB.
  2. Drag `Pocketwise-unsigned.ipa` into Sideloadly, enter your Apple ID, and click **Start**.
  3. On your iPhone, go to `Settings -> General -> VPN & Device Management` and trust your Apple ID developer certificate.

*(Note: Free personal Apple ID signing limits you to 3 active sideloaded apps and requires re-signing every 7 days. If you have a paid $99/yr Apple Developer account, you can sign in Xcode directly or use EAS Build with Apple credentials for 1-year TestFlight/App Store distribution.)*

---

## Building Locally on macOS (Xcode / Simulator / Device)

```bash
cd mobile
npm install
npx expo prebuild --platform ios
cd ios && pod install && cd ..
npx expo run:ios
```
Or open `mobile/ios/Pocketwise.xcworkspace` in Xcode, choose your **Development Team** under *Signing & Capabilities*, select your connected iPhone, and press **Run**.
