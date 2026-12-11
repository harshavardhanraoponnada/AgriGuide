import { initializeApp, getApps, getApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';

// Optional local AI Studio config (gitignored; does not break fresh clones, Vercel builds, or Node tests when absent)
const localConfigModules =
  typeof import.meta.glob === 'function'
    ? (import.meta.glob('../../firebase-applet-config.json', {
        eager: true,
      }) as Record<string, { default?: FirebaseOptions } | FirebaseOptions>)
    : {};

const localModule = Object.values(localConfigModules)[0];
const localConfig: Partial<FirebaseOptions> =
  localModule && 'default' in localModule && localModule.default
    ? localModule.default
    : ((localModule as Partial<FirebaseOptions> | undefined) ?? {});

const env = (import.meta.env ?? {}) as Record<string, string | undefined>;
const firebaseConfig: FirebaseOptions = {
  apiKey: env['VITE_FIREBASE_API_KEY'] || localConfig.apiKey || 'demo-local-placeholder',
  authDomain: env['VITE_FIREBASE_AUTH_DOMAIN'] || localConfig.authDomain || '',
  projectId: env['VITE_FIREBASE_PROJECT_ID'] || localConfig.projectId || 'agriguide-local',
  storageBucket: env['VITE_FIREBASE_STORAGE_BUCKET'] || localConfig.storageBucket || '',
  messagingSenderId: env['VITE_FIREBASE_MESSAGING_SENDER_ID'] || localConfig.messagingSenderId || '',
  appId: env['VITE_FIREBASE_APP_ID'] || localConfig.appId || '',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in first.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export async function optionalAuthFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  const headers = new Headers(init.headers);
  if (user) {
    const token = await user.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
