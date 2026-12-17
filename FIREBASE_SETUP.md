# One-time Firebase setup before the full phone test

Firebase project: `holy-bible-kjv-1fcba`  
Android package: `com.holybible.kjv`

## 1. Authentication

1. Open Firebase Console and select `holy-bible-kjv-1fcba`.
2. Go to Authentication → Sign-in method.
3. Enable Email/Password and Google.
4. Confirm the Android app package is exactly `com.holybible.kjv`.
5. The included debug signing key has SHA-1 `21:E9:C5:04:C0:60:88:63:FC:31:14:80:5F:12:F7:EA:19:33:88:CE`. The Android workflow uses this matching key and checks it against `google-services.json`. For a Play Store release, register the Play App Signing certificate separately.

## 2. AI Bible Companion and App Check

1. Go to Firebase Console → AI Services → AI Logic and confirm the Gemini Developer API provider is configured.
2. Go to Security → App Check → Apps and register the Android app with Play Integrity.
3. Complete the Play Integrity setup requested by Firebase Console. Android uses Play Integrity automatically in the app.
4. Confirm Firebase AI Logic App Check enforcement is enabled.
5. Do not enable App Check replay protection unless the app is also updated to request limited-use App Check tokens. This build uses normal App Check tokens.
6. If the AI still returns 403, check the exact error: confirm Firebase AI Logic is configured, the Firebase AI Logic API (`firebasevertexai.googleapis.com`) is allowed by any API-key restrictions, and the Android app is sending a valid App Check token.

Firebase began automatically enforcing App Check for Firebase AI Logic on 2 November 2026. The app now initializes App Check before Auth, Firestore and AI Logic, then checks that it can obtain a token. The AI model is updated to `gemini-3.8-flash`.

## 3. Firestore prayer-settings sync

1. Create or enable Cloud Firestore if it is not already enabled.
2. Publish the repository's `firestore.rules` file.
3. Prayer reminders are stored locally and can work for guest users. Signing in is optional and syncs reminder settings through Firestore.

## 4. Android notifications

1. Allow notifications for Holy Bible KJV when Android asks.
2. If Android opens the Alarms & reminders settings page, allow exact alarms so the selected prayer times can be scheduled accurately.
3. Use the in-app **Send a test notification** button to verify delivery. Tapping the test notification should open the prayer inside the app.

## 5. Release and unfinished integrations

The included debug keystore is for testing only. Do not use it as the Play Store release signing key.

Advertising and premium/ad-free subscriptions are still placeholders, not active ad-serving or Google Play Billing integrations. Those require the owner's ad-network and Play Console setup before they can be tested or enabled.
