import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";
import type { AuthUser } from "../components/AuthLanding";

const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY ?? "").trim(),
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "").trim(),
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "").trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID ?? "").trim(),
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? "").trim(),
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "").trim(),
};

const PLACEHOLDER_TOKENS = [
  "",
  "your_firebase_web_api_key_here",
  "your-project-id",
  "your-project-id.firebaseapp.com",
  "1:000000000000:web:your_app_id_here",
];

export const isFirebaseConfigured =
  !PLACEHOLDER_TOKENS.includes(firebaseConfig.apiKey) &&
  !PLACEHOLDER_TOKENS.includes(firebaseConfig.authDomain) &&
  !PLACEHOLDER_TOKENS.includes(firebaseConfig.projectId) &&
  !PLACEHOLDER_TOKENS.includes(firebaseConfig.appId);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

if (isFirebaseConfigured) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
}

function toAuthUser(user: User, fallbackProvider: "google" | "email" = "email"): AuthUser {
  const isGoogle = user.providerData.some((p) => p.providerId === "google.com");
  return {
    name: user.displayName || user.email?.split("@")[0] || "Runner",
    email: user.email || "",
    provider: isGoogle ? "google" : fallbackProvider,
  };
}

function requireAuth(): Auth {
  if (!auth) {
    const err = new Error(
      "Firebase Auth is not configured yet. Add your VITE_FIREBASE_* values in frontend/.env and restart the dev server."
    );
    (err as Error & { code?: string }).code = "auth/not-configured";
    throw err;
  }
  return auth;
}

export async function firebaseGoogleSignIn(): Promise<AuthUser> {
  const instance = requireAuth();
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(instance, provider);
  return toAuthUser(cred.user, "google");
}

export async function firebaseEmailSignIn(email: string, password: string): Promise<AuthUser> {
  const instance = requireAuth();
  const cred = await signInWithEmailAndPassword(instance, email, password);
  return toAuthUser(cred.user, "email");
}

export async function firebaseEmailSignUp(
  name: string,
  email: string,
  password: string
): Promise<AuthUser> {
  const instance = requireAuth();
  const cred = await createUserWithEmailAndPassword(instance, email, password);
  if (name.trim()) {
    await updateProfile(cred.user, { displayName: name.trim() });
  }
  return {
    name: name.trim() || cred.user.email?.split("@")[0] || "Runner",
    email: cred.user.email || email,
    provider: "email",
  };
}

export async function firebaseForgotPassword(email: string): Promise<void> {
  const instance = requireAuth();
  await sendPasswordResetEmail(instance, email);
}

export async function firebaseSignOut(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export async function firebaseDeleteAccount(currentPassword?: string): Promise<void> {
  if (!auth || !auth.currentUser) return;
  const user = auth.currentUser;
  const isGoogle = user.providerData.some((p) => p.providerId === "google.com");

  try {
    await deleteUser(user);
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    if (code !== "auth/requires-recent-login") {
      throw err;
    }
    if (isGoogle) {
      await reauthenticateWithPopup(user, new GoogleAuthProvider());
    } else if (user.email && currentPassword) {
      const cred = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, cred);
    } else {
      throw err;
    }
    await deleteUser(user);
  }
}

export function subscribeAuthState(callback: (user: AuthUser | null) => void): () => void {
  if (!auth) {
    return () => {};
  }
  return onAuthStateChanged(auth, (fbUser) => {
    callback(fbUser ? toAuthUser(fbUser) : null);
  });
}
