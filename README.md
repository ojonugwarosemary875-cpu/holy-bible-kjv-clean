# Holy Bible KJV — Standalone Android Project

The app is built with React, Vite and Capacitor. AppDeploy runtime and server code have been removed.

## Replaced services
- **Google sign-in:** Native Google sign-in via the Capacitor Firebase Authentication plugin, then Firebase JS credentials for the web layer.
- **Prayer reminders:** Scheduled Android local notifications; schedules and prayer-point text are stored locally and optionally synced to each signed-in user's Firestore document.
- **Voice Companion:** Firebase AI Logic client SDK (`gemini-2.5-flash`); no separate Gemini key is hard-coded.
- **Bible content:** bundled offline KJV resource; reading and notes remain local/offline-first.

## Firebase console setup (required)
1. In Authentication, confirm Google is enabled as a sign-in provider.
2. Create/enable Cloud Firestore. Publish the included `firestore.rules` rules. The rules restrict prayer reminder records to their signed-in owner.
3. Enable Firebase AI Logic and verify the selected model, quotas and billing settings for your Firebase project.
4. Firebase App Check is recommended before public release to reduce abuse.
5. Add the Google Play App Signing SHA-1 fingerprint to Firebase before Play Store release, then download the updated `google-services.json`.

## Reminder limitations
Prayer alarms are device-local and scheduled by Android. They do not require a server or the app to remain open. Notifications are gentle fixed reminders, not dynamically generated prayers. The browser preview does not provide reliable daily scheduled notifications; use the installed Android app.

## Build
GitHub Actions builds the web assets, syncs Capacitor Android plugins, assembles a debug APK and uploads the APK as an artifact. The included keystore is for debug testing only; never use it as a Play Store release key.

## Firestore rules
`firestore.rules` is also referenced from `firebase.json` for Firebase CLI deployment.

## Notes for this repaired build
- The bundled KJV gzip file is read with `fflate`, rather than relying on the Android WebView `DecompressionStream` implementation. The app verifies the 66-book bundle and imports it into IndexedDB on first launch.
- Firebase Auth state is observed continuously so a successful native Google sign-in updates the account UI.
- The Voice Companion now displays the underlying Firebase AI Logic error instead of hiding it behind a generic connection message.
- Firebase AI Logic must be enabled for project `holy-bible-kjv-1fcba` in the Firebase console, and the Gemini Developer API / quotas must be available. The AI Companion requires internet access.
- Google sign-in requires Google enabled in Firebase Authentication. The included debug keystore SHA-1 is `21:E9:C5:04:C0:60:88:63:FC:31:14:80:5F:12:F7:EA:19:33:88:CE`; add the SHA-1 for the release signing key separately before Play Store release.


## Firebase services required for account and AI features

In Firebase Console for project `holy-bible-kjv-1fcba`, open **Authentication → Sign-in method** and enable **Email/Password** and **Google**. For Android Google sign-in, add the SHA-1 certificate fingerprint for the signing key used to build the APK to the Android app settings, then download the updated `google-services.json` and replace the repository copy.

The AI Bible Companion uses **Firebase AI Logic**. Enable Firebase AI Logic for this project and make sure the Gemini Developer API is configured in Firebase Console. The companion requires an internet connection; Bible reading remains available offline.
