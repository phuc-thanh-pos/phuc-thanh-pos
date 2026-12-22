// Khởi tạo Firebase SDK (Firestore + Auth) với xử lý lỗi chuẩn và hỗ trợ dán config riêng
import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../firebase-applet-config.json';

export const CUSTOM_FIREBASE_KEY = 'phucthanh_custom_firebase_config';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface FirebaseConfigShape {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

export function getActiveFirebaseConfig(): { config: FirebaseConfigShape; isCustom: boolean } {
  try {
    const raw = localStorage.getItem(CUSTOM_FIREBASE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FirebaseConfigShape;
      if (parsed && parsed.projectId && parsed.apiKey) {
        return { config: parsed, isCustom: true };
      }
    }
  } catch {
    // Bỏ qua nếu config tùy chỉnh không hợp lệ
  }

  // Cho phép ghi đè bằng biến môi trường VITE_FIREBASE_* trên Vercel (nếu người dùng tự cấu hình)
  const env = import.meta.env;
  if (env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID) {
    return {
      config: {
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || `${env.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        appId: env.VITE_FIREBASE_APP_ID || '',
        firestoreDatabaseId: env.VITE_FIREBASE_DATABASE_ID || undefined,
        storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || undefined,
        messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
      },
      isCustom: true,
    };
  }

  return { config: defaultFirebaseConfig as FirebaseConfigShape, isCustom: false };
}

const { config: activeConfig } = getActiveFirebaseConfig();

const app: FirebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(activeConfig);

function createFirestoreInstance(targetApp: FirebaseApp, databaseId?: string): Firestore {
  const settings = {
    experimentalAutoDetectLongPolling: true,
    ...(typeof window !== 'undefined'
      ? {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        }
      : {}),
  };

  try {
    return databaseId
      ? initializeFirestore(targetApp, settings, databaseId)
      : initializeFirestore(targetApp, settings);
  } catch {
    // Đã được khởi tạo trước đó (hoặc trình duyệt không hỗ trợ IndexedDB persistence)
    try {
      const fallbackSettings = { experimentalAutoDetectLongPolling: true };
      return databaseId
        ? initializeFirestore(targetApp, fallbackSettings, databaseId)
        : initializeFirestore(targetApp, fallbackSettings);
    } catch {
      return databaseId ? getFirestore(targetApp, databaseId) : getFirestore(targetApp);
    }
  }
}

export const db: Firestore = createFirestoreInstance(app, activeConfig.firestoreDatabaseId);
export const auth: Auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'workspaces', 'phuc_thanh_pos'));
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('client is offline') || msg.includes('unavailable') || msg.includes('could not reach')) {
      console.warn('Firestore tạm thời chưa phản hồi — đang dùng bộ nhớ đệm offline và sẽ tự kết nối lại.');
      return false;
    }
    // Lỗi permission-denied vẫn chứng tỏ kết nối mạng tới Firestore hoạt động bình thường
    return true;
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
