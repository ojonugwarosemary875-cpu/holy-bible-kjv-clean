import { initializeApp } from 'firebase/app';
import {
  getAuth, initializeAuth, indexedDBLocalPersistence, GoogleAuthProvider, signInWithPopup, getRedirectResult,
  signInWithCredential, signOut as firebaseSignOut, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, updateProfile, type User
} from 'firebase/auth';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { FirebaseAppCheck, ReCaptchaV3Provider } from '@capacitor-firebase/app-check';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';

const firebaseConfig = {
  apiKey: 'AIzaSyBA_F7l-FI_AuZItjdprDvADAFJERRlro4',
  authDomain: 'holy-bible-kjv-1fcba.firebaseapp.com',
  projectId: 'holy-bible-kjv-1fcba',
  storageBucket: 'holy-bible-kjv-1fcba.firebasestorage.app',
  messagingSenderId: '308628864182',
  appId: '1:308628864182:android:4376b11eed054a42ebfa17'
};

const app = initializeApp(firebaseConfig);
let firebaseAuth: ReturnType<typeof getAuth> | null = null;
let firestore: ReturnType<typeof getFirestore> | null = null;
let bibleModel: ReturnType<typeof getGenerativeModel> | null = null;
let appCheckError: Error | null = null;
let initializationPromise: Promise<void> | null = null;

/** Initialise App Check before Auth, Firestore and AI Logic are used. */
export function initializeFirebaseServices(): Promise<void> {
  if (!initializationPromise) {
    initializationPromise = (async () => {
      try {
        if (Capacitor.isNativePlatform()) {
          // Android uses the Play Integrity provider configured in Firebase Console.
          await FirebaseAppCheck.initialize({ isTokenAutoRefreshEnabled: true });
          await FirebaseAppCheck.getToken({ forceRefresh: false });
        } else {
          const siteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY;
          if (!siteKey) {
            throw new Error('The browser preview has no App Check reCAPTCHA site key. Use the installed Android app for AI questions.');
          }
          await FirebaseAppCheck.initialize({
            provider: new ReCaptchaV3Provider(siteKey),
            isTokenAutoRefreshEnabled: true
          });
          await FirebaseAppCheck.getToken({ forceRefresh: false });
        }
      } catch (error) {
        appCheckError = error instanceof Error ? error : new Error(String(error));
        console.warn('Firebase App Check could not initialise:', appCheckError);
      }

      firebaseAuth = Capacitor.isNativePlatform()
        ? (() => {
            try { return initializeAuth(app, { persistence: indexedDBLocalPersistence }); }
            catch { return getAuth(app); }
          })()
        : getAuth(app);
      firestore = getFirestore(app);
      const ai = getAI(app, { backend: new GoogleAIBackend() });
      bibleModel = getGenerativeModel(ai, { model: 'gemini-3.8-flash' });
    })();
  }
  return initializationPromise;
}

function requireAuth() {
  if (!firebaseAuth) throw new Error('Firebase Authentication is not ready. Please restart the app and try again.');
  return firebaseAuth;
}

function requireFirestore() {
  if (!firestore) throw new Error('Cloud storage is not ready. Please try again.');
  return firestore;
}

export type AppUser = { userId: string; name?: string; email?: string };
export const toAppUser = (user: User | null): AppUser | null => user
  ? ({ userId: user.uid, name: user.displayName || undefined, email: user.email || undefined })
  : null;

export function watchAuthState(callback: (user: AppUser | null) => void): () => void {
  let active = true;
  let unsubscribe: (() => void) | undefined;
  void initializeFirebaseServices().then(() => {
    if (!active) return;
    unsubscribe = onAuthStateChanged(requireAuth(), user => callback(toAppUser(user)));
  }).catch(() => {
    if (active) callback(null);
  });
  return () => { active = false; unsubscribe?.(); };
}

export async function finishGoogleRedirect(): Promise<AppUser | null> {
  await initializeFirebaseServices();
  if (!Capacitor.isNativePlatform()) {
    try { await getRedirectResult(requireAuth()); }
    catch (error) { console.warn('Firebase sign-in redirect did not complete:', error); }
  }
  return toAppUser(requireAuth().currentUser);
}

export async function startGoogleSignIn(): Promise<AppUser> {
  await initializeFirebaseServices();
  if (Capacitor.isNativePlatform()) {
    const nativeResult = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
    const idToken = nativeResult.credential?.idToken;
    if (!idToken) throw new Error('Google sign-in did not return an ID token. Please try again.');
    await signInWithCredential(requireAuth(), GoogleAuthProvider.credential(idToken));
  } else {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(requireAuth(), provider);
  }
  const signedInUser = toAppUser(requireAuth().currentUser);
  if (!signedInUser) throw new Error('Google sign-in completed, but the account could not be loaded. Please try again.');
  return signedInUser;
}

export async function signUpWithEmail(name: string, email: string, password: string): Promise<AppUser> {
  await initializeFirebaseServices();
  const credential = await createUserWithEmailAndPassword(requireAuth(), email.trim(), password);
  if (name.trim()) await updateProfile(credential.user, { displayName: name.trim() });
  const user = toAppUser(requireAuth().currentUser);
  if (!user) throw new Error('Your account was created, but could not be loaded. Please sign in again.');
  return user;
}

export async function signInWithEmail(email: string, password: string): Promise<AppUser> {
  await initializeFirebaseServices();
  const credential = await signInWithEmailAndPassword(requireAuth(), email.trim(), password);
  const user = toAppUser(credential.user);
  if (!user) throw new Error('Sign-in completed, but your account could not be loaded. Please try again.');
  return user;
}

export async function signOutFirebase(): Promise<void> {
  await initializeFirebaseServices();
  if (Capacitor.isNativePlatform()) {
    try { await FirebaseAuthentication.signOut(); }
    catch { /* Continue with Firebase JS sign-out. */ }
  }
  await firebaseSignOut(requireAuth());
}

export type PrayerReminderData = {
  schedule: {
    morning: { enabled: boolean; time: string };
    afternoon: { enabled: boolean; time: string };
    night: { enabled: boolean; time: string };
  };
  personalPrayerReminder: { enabled: boolean; time: string };
  prayerRequest: string;
  timezone: string;
};

export async function loadPrayerReminder(userId: string): Promise<Partial<PrayerReminderData> | null> {
  await initializeFirebaseServices();
  const snapshot = await getDoc(doc(requireFirestore(), 'users', userId, 'private', 'prayerReminder'));
  return snapshot.exists() ? snapshot.data() as Partial<PrayerReminderData> : null;
}

export async function storePrayerReminder(userId: string, data: PrayerReminderData): Promise<void> {
  await initializeFirebaseServices();
  await setDoc(doc(requireFirestore(), 'users', userId, 'private', 'prayerReminder'), {
    ...data,
    updatedAt: new Date().toISOString()
  }, { merge: true });
}

const notificationIds = { morning: 3101, afternoon: 3102, night: 3103, personal: 3104, test: 3105 };
const scheduledReminderIds = [notificationIds.morning, notificationIds.afternoon, notificationIds.night, notificationIds.personal];

function nextTimeTodayOrTomorrow(time: string): Date {
  const [hour, minute] = time.split(':').map(Number);
  const date = new Date();
  date.setSeconds(0, 0);
  date.setHours(Number.isFinite(hour) ? hour : 0, Number.isFinite(minute) ? minute : 0, 0, 0);
  if (date.getTime() <= Date.now()) date.setDate(date.getDate() + 1);
  return date;
}

export async function checkLocalNotificationPermission() {
  if (!Capacitor.isNativePlatform()) return { supported: false, permission: 'unsupported' as const };
  const status = await LocalNotifications.checkPermissions();
  return { supported: true, permission: status.display };
}

export async function requestLocalNotificationPermission(): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Scheduled prayer notifications are available in the installed Android app, not browser preview.');
  }
  const current = await LocalNotifications.checkPermissions();
  const granted = current.display === 'granted' ? current : await LocalNotifications.requestPermissions();
  if (granted.display !== 'granted') {
    throw new Error('Notifications were not allowed. Enable notifications for Holy Bible KJV in Android settings and try again.');
  }
}

export async function schedulePrayerReminders(data: PrayerReminderData): Promise<void> {
  await requestLocalNotificationPermission();
  await LocalNotifications.cancel({ notifications: scheduledReminderIds.map(id => ({ id })) });

  const notifications: Array<{
    id: number;
    title: string;
    body: string;
    schedule: { at: Date; repeats?: boolean; every?: 'day' };
    extra: { openPrayer: boolean; prayerIndex: number };
  }> = [];

  const reminders = [
    ['morning', notificationIds.morning, 'Morning Prayer', 'Begin your day with God. Open Holy Bible KJV for your prayer.', 1],
    ['afternoon', notificationIds.afternoon, 'Afternoon Prayer', 'Pause for a moment of prayer and Scripture with God.', 3],
    ['night', notificationIds.night, 'Evening Prayer', 'End your day with gratitude and prayer. God is with you.', 0]
  ] as const;

  for (const [period, id, title, body, prayerIndex] of reminders) {
    const slot = data.schedule[period];
    if (slot.enabled) {
      notifications.push({
        id, title, body,
        schedule: { at: nextTimeTodayOrTomorrow(slot.time), repeats: true, every: 'day' },
        extra: { openPrayer: true, prayerIndex }
      });
    }
  }

  if (data.personalPrayerReminder.enabled) {
    notifications.push({
      id: notificationIds.personal,
      title: 'Your saved prayer point',
      body: data.prayerRequest.trim()
        ? `Remember to pray: ${data.prayerRequest.trim().slice(0, 160)}`
        : 'Take a moment to remember your personal prayer.',
      schedule: { at: nextTimeTodayOrTomorrow(data.personalPrayerReminder.time), repeats: true, every: 'day' },
      extra: { openPrayer: true, prayerIndex: 2 }
    });
  }

  if (notifications.length) await LocalNotifications.schedule({ notifications });
}

export async function sendTestPrayerNotification(): Promise<void> {
  await requestLocalNotificationPermission();
  await LocalNotifications.cancel({ notifications: [{ id: notificationIds.test }] });
  await LocalNotifications.schedule({
    notifications: [{
      id: notificationIds.test,
      title: 'Holy Bible KJV · Test reminder',
      body: 'Your prayer notification is working. Tap here to open a prayer.',
      schedule: { at: new Date(Date.now() + 8000) },
      extra: { openPrayer: true, prayerIndex: 0 }
    }]
  });
}

export async function cancelPrayerReminders(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await LocalNotifications.cancel({ notifications: Object.values(notificationIds).map(id => ({ id })) });
  }
}

export async function askBibleCompanion(question: string, reference: string): Promise<string> {
  await initializeFirebaseServices();
  if (appCheckError) {
    throw new Error(`Firebase App Check could not initialise: ${appCheckError.message}`);
  }
  if (!bibleModel) throw new Error('The AI Bible Companion is not ready. Please restart the app and try again.');
  const prompt = `You are a gentle Bible companion inside Holy Bible KJV. Answer the user's question with humility, warmth, and practical encouragement. Ground answers in the King James Version (KJV) and clearly distinguish exact Scripture quotations from your explanation. Do not invent verse references or claim a verse says something it does not. If a question is not biblical, briefly answer helpfully and connect back to Scripture only when appropriate. Current reading: ${reference}. User question: ${question}`;
  const result = await bibleModel.generateContent(prompt);
  const answer = result.response.text().trim();
  if (!answer) throw new Error('The Bible companion returned an empty answer. Please try again.');
  return answer;
}
