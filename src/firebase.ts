// Khởi tạo Firebase SDK (Firestore + Auth) với xử lý lỗi chuẩn và hỗ trợ dán config riêng
import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  enableMultiTabIndexedDbPersistence,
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
export const db: Firestore = activeConfig.firestoreDatabaseId
  ? getFirestore(app, activeConfig.firestoreDatabaseId)
  : getFirestore(app);
export const auth: Auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Bật bộ nhớ đệm offline cho Firestore khi mất mạng ngắn
if (typeof window !== 'undefined') {
  enableMultiTabIndexedDbPersistence(db).catch(() => {
    // Không chặn ứng dụng nếu trình duyệt không hỗ trợ multi-tab persistence
  });
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Vui lòng kiểm tra lại cấu hình Firebase.');
      return false;
    }
    // Lỗi permission-denied vẫn chứng tỏ kết nối mạng tới Firestore hoạt động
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
