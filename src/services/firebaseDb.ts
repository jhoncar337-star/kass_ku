import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { app, auth } from './googleAuth';
import {
  AppSettings,
  AppStateData,
  BankAccount,
  CashTransaction,
  Member,
  MonthlyDuePayment,
} from '../types/kas';
import { DEFAULT_LOGO_URL } from '../data/initialData';

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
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

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Server responded (e.g., permission-denied on test/connection), meaning online connectivity works
    return true;
  }
}

// Run startup connection check
void testConnection();

const DEFAULT_AVATAR = '/src/assets/images/avatar_member_1_1795864215344.jpg';

function clampString(val: unknown, max: number, fallback = ''): string {
  const s = String(val ?? fallback).trim();
  return s.length > max ? s.slice(0, max) : s;
}

function sanitizeImageString(val: unknown, fallback: string): string {
  const s = String(val ?? '').trim();
  if (!s) return fallback;
  if (s.length > 380000) return fallback;
  return s;
}

function sanitizeHexColor(val: unknown): string {
  const s = String(val ?? '#b91c1c').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : '#b91c1c';
}

function sanitizeId(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function buildWorkspacePayload(uid: string, settings: AppSettings, isCreate: boolean) {
  const base = {
    ownerId: uid,
    communityName: clampString(settings.communityName, 120, 'UANG KAS SRS') || 'UANG KAS SRS',
    communityTagline: clampString(settings.communityTagline, 160, 'Siliwangi Riders Squad'),
    logoUrl: sanitizeImageString(settings.logoUrl, DEFAULT_LOGO_URL),
    themePresetId: clampString(settings.themePresetId, 40, 'crimson') || 'crimson',
    customAccentHex: sanitizeHexColor(settings.customAccentHex),
    darkMode: Boolean(settings.darkMode),
    monthlyDueAmount: Math.max(0, Number(settings.monthlyDueAmount) || 50000),
    googleSheetId: clampString(settings.googleSheetId, 200, ''),
    appsScriptUrl: clampString(settings.appsScriptUrl, 500, ''),
    updatedAt: serverTimestamp(),
  };
  return isCreate ? { ...base, createdAt: serverTimestamp() } : base;
}

function buildMemberPayload(uid: string, m: Member, isCreate: boolean) {
  const base = {
    ownerId: uid,
    name: clampString(m.name, 120, 'Anggota') || 'Anggota',
    photoUrl: sanitizeImageString(m.photoUrl, DEFAULT_AVATAR),
    address: clampString(m.address, 300, ''),
    whatsapp: clampString(m.whatsapp, 32, '-') || '-',
    role: clampString(m.role, 80, 'Anggota Aktif'),
    joinedAt: clampString(m.joinedAt, 20, new Date().toISOString().slice(0, 10)),
    updatedAt: serverTimestamp(),
  };
  return isCreate ? { ...base, createdAt: serverTimestamp() } : base;
}

function buildTransactionPayload(uid: string, t: CashTransaction, isCreate: boolean) {
  const base = {
    ownerId: uid,
    date: clampString(t.date, 20, new Date().toISOString().slice(0, 10)) || '2026-01-01',
    time: clampString(t.time, 10, '00:00'),
    refNo: clampString(t.refNo, 64, ''),
    description: clampString(t.description, 300, 'Transaksi Kas') || 'Transaksi Kas',
    category: clampString(t.category, 80, 'Umum'),
    memberId: clampString(t.memberId || '', 128, ''),
    memberName: clampString(t.memberName || '', 120, ''),
    paymentMethod: clampString(t.paymentMethod, 80, 'Tunai'),
    type: t.type === 'keluar' ? 'keluar' : 'masuk',
    amount: Math.max(1, Number(t.amount) || 1),
    notes: clampString(t.notes, 500, ''),
    updatedAt: serverTimestamp(),
  };
  return isCreate ? { ...base, createdAt: serverTimestamp() } : base;
}

function buildDuePayload(uid: string, d: MonthlyDuePayment, isCreate: boolean) {
  const base = {
    ownerId: uid,
    memberId: sanitizeId(d.memberId),
    year: Math.min(2100, Math.max(2000, Math.round(Number(d.year) || 2026))),
    month: Math.min(12, Math.max(1, Math.round(Number(d.month) || 1))),
    amount: Math.max(1, Number(d.amount) || 1),
    paidAt: clampString(d.paidAt, 40, new Date().toISOString().slice(0, 16)) || '2026-01-01',
    paymentMethod: clampString(d.paymentMethod, 80, 'Tunai'),
    receiptNo: clampString(d.receiptNo, 64, `KWT-${Date.now()}`) || `KWT-${Date.now()}`,
    transactionId: clampString(d.transactionId, 128, `trx-${Date.now()}`) || `trx-${Date.now()}`,
    notes: clampString(d.notes, 500, ''),
    updatedAt: serverTimestamp(),
  };
  return isCreate ? { ...base, createdAt: serverTimestamp() } : base;
}

function buildBankPayload(uid: string, b: BankAccount, isCreate: boolean) {
  const base = {
    ownerId: uid,
    kind: b.kind === 'ewallet' ? 'ewallet' : 'bank',
    providerName: clampString(b.providerName, 80, 'Bank') || 'Bank',
    accountNumber: clampString(b.accountNumber, 64, '-') || '-',
    accountHolder: clampString(b.accountHolder, 120, 'Bendahara') || 'Bendahara',
    notes: clampString(b.notes, 300, ''),
    updatedAt: serverTimestamp(),
  };
  return isCreate ? { ...base, createdAt: serverTimestamp() } : base;
}

export async function ensureWorkspaceExists(uid: string, settings: AppSettings): Promise<boolean> {
  const wsPath = `workspaces/${uid}`;
  const wsRef = doc(db, 'workspaces', uid);
  try {
    const snap = await getDoc(wsRef);
    if (!snap.exists()) {
      await setDoc(wsRef, buildWorkspacePayload(uid, settings, true));
      return true; // Newly created workspace
    }
    return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }
}

export async function pushAllToFirebase(uid: string, state: AppStateData): Promise<void> {
  const wsPath = `workspaces/${uid}`;
  const wsRef = doc(db, 'workspaces', uid);
  try {
    const wsSnap = await getDoc(wsRef);
    const wsPayload = buildWorkspacePayload(uid, state.settings, !wsSnap.exists());
    await setDoc(wsRef, wsPayload, { merge: wsSnap.exists() });

    const syncCollection = async <T extends { id: string }>(
      subName: string,
      items: T[],
      buildFn: (item: T, isCreate: boolean) => Record<string, unknown>
    ) => {
      const colPath = `workspaces/${uid}/${subName}`;
      const q = query(collection(db, 'workspaces', uid, subName), where('ownerId', '==', uid));
      const existingSnap = await getDocs(q);
      const existingIds = new Set(existingSnap.docs.map((d) => d.id));
      const targetIds = new Set(items.map((item) => sanitizeId(item.id)));

      const batch = writeBatch(db);
      for (const item of items) {
        const docId = sanitizeId(item.id);
        const ref = doc(db, colPath, docId);
        const isCreate = !existingIds.has(docId);
        if (isCreate) {
          batch.set(ref, buildFn(item, true));
        } else {
          batch.update(ref, buildFn(item, false));
        }
      }

      for (const existingDoc of existingSnap.docs) {
        if (!targetIds.has(existingDoc.id)) {
          batch.delete(existingDoc.ref);
        }
      }

      await batch.commit();
    };

    await syncCollection('members', state.members, (m, isCreate) =>
      buildMemberPayload(uid, m, isCreate)
    );
    await syncCollection('transactions', state.transactions, (t, isCreate) =>
      buildTransactionPayload(uid, t, isCreate)
    );
    await syncCollection('dues', state.dues, (d, isCreate) =>
      buildDuePayload(uid, d, isCreate)
    );
    await syncCollection('bankAccounts', state.bankAccounts, (b, isCreate) =>
      buildBankPayload(uid, b, isCreate)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }
}

export async function pullAllFromFirebase(
  uid: string,
  fallbackSettings: AppSettings
): Promise<Partial<AppStateData> | null> {
  const wsPath = `workspaces/${uid}`;
  try {
    const wsSnap = await getDoc(doc(db, 'workspaces', uid));
    if (!wsSnap.exists()) return null;

    const wsData = wsSnap.data();
    const settings: AppSettings = {
      ...fallbackSettings,
      communityName: String(wsData.communityName || fallbackSettings.communityName),
      communityTagline: String(wsData.communityTagline || fallbackSettings.communityTagline),
      logoUrl: String(wsData.logoUrl || fallbackSettings.logoUrl),
      themePresetId: String(wsData.themePresetId || fallbackSettings.themePresetId),
      customAccentHex: String(wsData.customAccentHex || fallbackSettings.customAccentHex),
      darkMode: Boolean(wsData.darkMode),
      monthlyDueAmount: Number(wsData.monthlyDueAmount) || fallbackSettings.monthlyDueAmount,
      googleSheetId: String(wsData.googleSheetId || ''),
      appsScriptUrl: String(wsData.appsScriptUrl || ''),
    };

    const [membersSnap, trxSnap, duesSnap, banksSnap] = await Promise.all([
      getDocs(query(collection(db, 'workspaces', uid, 'members'), where('ownerId', '==', uid))),
      getDocs(
        query(collection(db, 'workspaces', uid, 'transactions'), where('ownerId', '==', uid))
      ),
      getDocs(query(collection(db, 'workspaces', uid, 'dues'), where('ownerId', '==', uid))),
      getDocs(
        query(collection(db, 'workspaces', uid, 'bankAccounts'), where('ownerId', '==', uid))
      ),
    ]);

    const members: Member[] = membersSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || ''),
        photoUrl: String(data.photoUrl || DEFAULT_AVATAR),
        address: String(data.address || ''),
        whatsapp: String(data.whatsapp || ''),
        role: String(data.role || 'Anggota Aktif'),
        joinedAt: String(data.joinedAt || ''),
      };
    });

    const transactions: CashTransaction[] = trxSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        date: String(data.date || ''),
        time: String(data.time || ''),
        refNo: String(data.refNo || ''),
        description: String(data.description || ''),
        category: String(data.category || ''),
        memberId: data.memberId ? String(data.memberId) : undefined,
        memberName: data.memberName ? String(data.memberName) : undefined,
        paymentMethod: String(data.paymentMethod || ''),
        type: data.type === 'keluar' ? 'keluar' : 'masuk',
        amount: Number(data.amount) || 0,
        notes: String(data.notes || ''),
      };
    });

    const dues: MonthlyDuePayment[] = duesSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        memberId: String(data.memberId || ''),
        year: Number(data.year) || 2026,
        month: Number(data.month) || 1,
        amount: Number(data.amount) || 0,
        paidAt: String(data.paidAt || ''),
        paymentMethod: String(data.paymentMethod || ''),
        receiptNo: String(data.receiptNo || ''),
        transactionId: String(data.transactionId || ''),
        notes: String(data.notes || ''),
      };
    });

    const bankAccounts: BankAccount[] = banksSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        kind: data.kind === 'ewallet' ? 'ewallet' : 'bank',
        providerName: String(data.providerName || ''),
        accountNumber: String(data.accountNumber || ''),
        accountHolder: String(data.accountHolder || ''),
        notes: String(data.notes || ''),
      };
    });

    return { members, transactions, dues, bankAccounts, settings };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, wsPath);
  }
}

export function subscribeWorkspaceData(
  uid: string,
  fallbackSettings: AppSettings,
  callbacks: {
    onSettings?: (settings: AppSettings) => void;
    onMembers?: (members: Member[]) => void;
    onTransactions?: (transactions: CashTransaction[]) => void;
    onDues?: (dues: MonthlyDuePayment[]) => void;
    onBankAccounts?: (accounts: BankAccount[]) => void;
  }
): () => void {
  const unsubs: Array<() => void> = [];

  const wsPath = `workspaces/${uid}`;
  unsubs.push(
    onSnapshot(
      doc(db, 'workspaces', uid),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        callbacks.onSettings?.({
          ...fallbackSettings,
          communityName: String(data.communityName || fallbackSettings.communityName),
          communityTagline: String(data.communityTagline || fallbackSettings.communityTagline),
          logoUrl: String(data.logoUrl || fallbackSettings.logoUrl),
          themePresetId: String(data.themePresetId || fallbackSettings.themePresetId),
          customAccentHex: String(data.customAccentHex || fallbackSettings.customAccentHex),
          darkMode: Boolean(data.darkMode),
          monthlyDueAmount: Number(data.monthlyDueAmount) || fallbackSettings.monthlyDueAmount,
          googleSheetId: String(data.googleSheetId || ''),
          appsScriptUrl: String(data.appsScriptUrl || ''),
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, wsPath);
      }
    )
  );

  const membersPath = `workspaces/${uid}/members`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', uid, 'members'), where('ownerId', '==', uid)),
      (snap) => {
        callbacks.onMembers?.(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name || ''),
              photoUrl: String(data.photoUrl || DEFAULT_AVATAR),
              address: String(data.address || ''),
              whatsapp: String(data.whatsapp || ''),
              role: String(data.role || 'Anggota Aktif'),
              joinedAt: String(data.joinedAt || ''),
            };
          })
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, membersPath);
      }
    )
  );

  const trxPath = `workspaces/${uid}/transactions`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', uid, 'transactions'), where('ownerId', '==', uid)),
      (snap) => {
        callbacks.onTransactions?.(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              date: String(data.date || ''),
              time: String(data.time || ''),
              refNo: String(data.refNo || ''),
              description: String(data.description || ''),
              category: String(data.category || ''),
              memberId: data.memberId ? String(data.memberId) : undefined,
              memberName: data.memberName ? String(data.memberName) : undefined,
              paymentMethod: String(data.paymentMethod || ''),
              type: data.type === 'keluar' ? 'keluar' : 'masuk',
              amount: Number(data.amount) || 0,
              notes: String(data.notes || ''),
            };
          })
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, trxPath);
      }
    )
  );

  const duesPath = `workspaces/${uid}/dues`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', uid, 'dues'), where('ownerId', '==', uid)),
      (snap) => {
        callbacks.onDues?.(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              memberId: String(data.memberId || ''),
              year: Number(data.year) || 2026,
              month: Number(data.month) || 1,
              amount: Number(data.amount) || 0,
              paidAt: String(data.paidAt || ''),
              paymentMethod: String(data.paymentMethod || ''),
              receiptNo: String(data.receiptNo || ''),
              transactionId: String(data.transactionId || ''),
              notes: String(data.notes || ''),
            };
          })
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, duesPath);
      }
    )
  );

  const banksPath = `workspaces/${uid}/bankAccounts`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', uid, 'bankAccounts'), where('ownerId', '==', uid)),
      (snap) => {
        callbacks.onBankAccounts?.(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              kind: data.kind === 'ewallet' ? 'ewallet' : 'bank',
              providerName: String(data.providerName || ''),
              accountNumber: String(data.accountNumber || ''),
              accountHolder: String(data.accountHolder || ''),
              notes: String(data.notes || ''),
            };
          })
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, banksPath);
      }
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

// Individual real-time document sync helpers
export async function upsertMemberInFirebase(uid: string, member: Member, isNew: boolean) {
  const docId = sanitizeId(member.id);
  const path = `workspaces/${uid}/members/${docId}`;
  try {
    const ref = doc(db, 'workspaces', uid, 'members', docId);
    const snap = isNew ? null : await getDoc(ref);
    const createMode = isNew || !snap?.exists();
    await setDoc(ref, buildMemberPayload(uid, member, createMode), { merge: !createMode });
  } catch (error) {
    handleFirestoreError(error, createOp(isNew), path);
  }
}

export async function deleteMemberInFirebase(uid: string, memberId: string) {
  const docId = sanitizeId(memberId);
  const path = `workspaces/${uid}/members/${docId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', uid, 'members', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertTransactionInFirebase(
  uid: string,
  trx: CashTransaction,
  isNew: boolean
) {
  const docId = sanitizeId(trx.id);
  const path = `workspaces/${uid}/transactions/${docId}`;
  try {
    const ref = doc(db, 'workspaces', uid, 'transactions', docId);
    const snap = isNew ? null : await getDoc(ref);
    const createMode = isNew || !snap?.exists();
    await setDoc(ref, buildTransactionPayload(uid, trx, createMode), { merge: !createMode });
  } catch (error) {
    handleFirestoreError(error, createOp(isNew), path);
  }
}

export async function deleteTransactionInFirebase(uid: string, trxId: string) {
  const docId = sanitizeId(trxId);
  const path = `workspaces/${uid}/transactions/${docId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', uid, 'transactions', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertDueInFirebase(uid: string, due: MonthlyDuePayment, isNew: boolean) {
  const docId = sanitizeId(due.id);
  const path = `workspaces/${uid}/dues/${docId}`;
  try {
    const ref = doc(db, 'workspaces', uid, 'dues', docId);
    const snap = isNew ? null : await getDoc(ref);
    const createMode = isNew || !snap?.exists();
    await setDoc(ref, buildDuePayload(uid, due, createMode), { merge: !createMode });
  } catch (error) {
    handleFirestoreError(error, createOp(isNew), path);
  }
}

export async function deleteDueInFirebase(uid: string, dueId: string) {
  const docId = sanitizeId(dueId);
  const path = `workspaces/${uid}/dues/${docId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', uid, 'dues', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertBankInFirebase(uid: string, bank: BankAccount, isNew: boolean) {
  const docId = sanitizeId(bank.id);
  const path = `workspaces/${uid}/bankAccounts/${docId}`;
  try {
    const ref = doc(db, 'workspaces', uid, 'bankAccounts', docId);
    const snap = isNew ? null : await getDoc(ref);
    const createMode = isNew || !snap?.exists();
    await setDoc(ref, buildBankPayload(uid, bank, createMode), { merge: !createMode });
  } catch (error) {
    handleFirestoreError(error, createOp(isNew), path);
  }
}

export async function deleteBankInFirebase(uid: string, bankId: string) {
  const docId = sanitizeId(bankId);
  const path = `workspaces/${uid}/bankAccounts/${docId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', uid, 'bankAccounts', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSettingsToFirebase(uid: string, settings: AppSettings) {
  const path = `workspaces/${uid}`;
  try {
    const ref = doc(db, 'workspaces', uid);
    const snap = await getDoc(ref);
    const createMode = !snap.exists();
    await setDoc(ref, buildWorkspacePayload(uid, settings, createMode), { merge: !createMode });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function createOp(isNew: boolean): OperationType {
  return isNew ? OperationType.CREATE : OperationType.UPDATE;
}
