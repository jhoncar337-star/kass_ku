import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CalendarCheck2,
  FileSpreadsheet,
  Home,
  Landmark,
  Settings,
  Users,
} from 'lucide-react';
import {
  AppSettings,
  AppStateData,
  AppTab,
  BankAccount,
  CashTransaction,
  Member,
  MonthlyDuePayment,
  QrCodeMeta,
} from './types/kas';
import { INITIAL_STATE, MONTHS_ID } from './data/initialData';
import { darkenHex, hexToRgba } from './utils/formatters';
import {
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from './services/googleAuth';
import {
  deleteBankInFirebase,
  deleteDueInFirebase,
  deleteMemberInFirebase,
  deleteTransactionInFirebase,
  ensureWorkspaceExists,
  pushAllToFirebase,
  saveSettingsToFirebase,
  subscribeWorkspaceData,
  upsertBankInFirebase,
  upsertDueInFirebase,
  upsertMemberInFirebase,
  upsertTransactionInFirebase,
} from './services/firebaseDb';
import { HomeDashboard } from './components/HomeDashboard';
import { MembersView } from './components/MembersView';
import { CashbookView } from './components/CashbookView';
import { BankAccountsView } from './components/BankAccountsView';
import { MemberDuesView } from './components/MemberDuesView';
import { SettingsView } from './components/SettingsView';

const STORAGE_KEY = 'uang_kas_srs_state_v1';

function loadInitialState(): AppStateData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<AppStateData>;
    return {
      members: Array.isArray(parsed.members) ? parsed.members : INITIAL_STATE.members,
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions
        : INITIAL_STATE.transactions,
      dues: Array.isArray(parsed.dues) ? parsed.dues : INITIAL_STATE.dues,
      bankAccounts: Array.isArray(parsed.bankAccounts)
        ? parsed.bankAccounts
        : INITIAL_STATE.bankAccounts,
      qrCodes: Array.isArray(parsed.qrCodes) ? parsed.qrCodes : [],
      settings: {
        ...INITIAL_STATE.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return INITIAL_STATE;
  }
}

export default function App() {
  const [state, setState] = useState<AppStateData>(loadInitialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const [activeTab, setActiveTab] = useState<AppTab>('home');

  // Firebase Auth & Workspace OAuth state
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [firebaseSyncState, setFirebaseSyncState] = useState<
    'disconnected' | 'connecting' | 'synced' | 'error'
  >('disconnected');
  const [firebaseLastSync, setFirebaseLastSync] = useState<string | undefined>(undefined);

  // Persist app state cleanly
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota overflow if very large logos are set
    }
  }, [state]);

  // Apply dynamic theme color & dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    const accent = state.settings.customAccentHex || '#b91c1c';
    root.style.setProperty('--accent-color', accent);
    root.style.setProperty('--accent-hover', darkenHex(accent, 0.16));
    root.style.setProperty('--accent-soft', hexToRgba(accent, 0.12));

    if (state.settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.customAccentHex, state.settings.darkMode]);

  // Update document title dynamically when community name changes
  useEffect(() => {
    document.title = `${state.settings.communityName} — ${state.settings.communityTagline}`;
  }, [state.settings.communityName, state.settings.communityTagline]);

  // Initialize Firebase Google Auth listener
  useEffect(() => {
    const unsub = initAuth(
      (user, token) => {
        setGoogleUser(user);
        setAccessToken(token);
      },
      () => {
        setGoogleUser(null);
        setAccessToken(null);
        setFirebaseSyncState('disconnected');
      }
    );
    return () => unsub();
  }, []);

  // Real-time Firebase Firestore Sync whenever user is authenticated
  useEffect(() => {
    if (!googleUser || !googleUser.emailVerified) {
      setFirebaseSyncState('disconnected');
      return;
    }

    let cancelled = false;
    let unsubFirestore: (() => void) | null = null;

    const connectFirestore = async () => {
      setFirebaseSyncState('connecting');
      try {
        const isNewWorkspace = await ensureWorkspaceExists(
          googleUser.uid,
          stateRef.current.settings
        );
        if (cancelled) return;

        if (isNewWorkspace) {
          await pushAllToFirebase(googleUser.uid, stateRef.current);
          if (cancelled) return;
        }

        unsubFirestore = subscribeWorkspaceData(googleUser.uid, stateRef.current.settings, {
          onSettings: (remoteSettings) => {
            setState((prev) => ({
              ...prev,
              settings: {
                ...prev.settings,
                ...remoteSettings,
              },
            }));
            setFirebaseSyncState('synced');
            setFirebaseLastSync(new Date().toLocaleTimeString('id-ID'));
          },
          onMembers: (remoteMembers) => {
            setState((prev) => ({ ...prev, members: remoteMembers }));
            setFirebaseSyncState('synced');
            setFirebaseLastSync(new Date().toLocaleTimeString('id-ID'));
          },
          onTransactions: (remoteTrx) => {
            setState((prev) => ({ ...prev, transactions: remoteTrx }));
            setFirebaseSyncState('synced');
            setFirebaseLastSync(new Date().toLocaleTimeString('id-ID'));
          },
          onDues: (remoteDues) => {
            setState((prev) => ({ ...prev, dues: remoteDues }));
            setFirebaseSyncState('synced');
            setFirebaseLastSync(new Date().toLocaleTimeString('id-ID'));
          },
          onBankAccounts: (remoteBanks) => {
            setState((prev) => ({ ...prev, bankAccounts: remoteBanks }));
            setFirebaseSyncState('synced');
            setFirebaseLastSync(new Date().toLocaleTimeString('id-ID'));
          },
        });
      } catch (err) {
        console.error('Firebase sync error:', err);
        if (!cancelled) setFirebaseSyncState('error');
      }
    };

    void connectFirestore();

    return () => {
      cancelled = true;
      unsubFirestore?.();
    };
  }, [googleUser]);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const res = await googleSignIn();
      setGoogleUser(res.user);
      setAccessToken(res.accessToken);
    } catch (err) {
      console.error('Google Sign-In failed:', err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logoutGoogle();
    setGoogleUser(null);
    setAccessToken(null);
    setFirebaseSyncState('disconnected');
  };

  // Member CRUD
  const handleAddMember = (member: Omit<Member, 'id'>) => {
    const id = `mbr-${Date.now()}`;
    const created = { ...member, id };
    setState((prev) => ({
      ...prev,
      members: [...prev.members, created],
    }));
    if (googleUser) void upsertMemberInFirebase(googleUser.uid, created, true);
  };

  const handleUpdateMember = (updated: Member) => {
    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === updated.id ? updated : m)),
    }));
    if (googleUser) void upsertMemberInFirebase(googleUser.uid, updated, false);
  };

  const handleDeleteMember = (memberId: string) => {
    setState((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== memberId),
    }));
    if (googleUser) void deleteMemberInFirebase(googleUser.uid, memberId);
  };

  // Cashbook CRUD
  const handleAddTransaction = (trx: Omit<CashTransaction, 'id'>) => {
    const id = `trx-${Date.now()}`;
    const created = { ...trx, id };
    setState((prev) => ({
      ...prev,
      transactions: [...prev.transactions, created],
    }));
    if (googleUser) void upsertTransactionInFirebase(googleUser.uid, created, true);
  };

  const handleUpdateTransaction = (updated: CashTransaction) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === updated.id ? updated : t)),
    }));
    if (googleUser) void upsertTransactionInFirebase(googleUser.uid, updated, false);
  };

  const handleDeleteTransaction = (id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
    if (googleUser) void deleteTransactionInFirebase(googleUser.uid, id);
  };

  // Bank Account & QR CRUD
  const handleAddBankAccount = (acc: Omit<BankAccount, 'id'>) => {
    const id = `bnk-${Date.now()}`;
    const created = { ...acc, id };
    setState((prev) => ({
      ...prev,
      bankAccounts: [...prev.bankAccounts, created],
    }));
    if (googleUser) void upsertBankInFirebase(googleUser.uid, created, true);
  };

  const handleUpdateBankAccount = (updated: BankAccount) => {
    setState((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.map((b) => (b.id === updated.id ? updated : b)),
    }));
    if (googleUser) void upsertBankInFirebase(googleUser.uid, updated, false);
  };

  const handleDeleteBankAccount = (id: string) => {
    setState((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.filter((b) => b.id !== id),
    }));
    if (googleUser) void deleteBankInFirebase(googleUser.uid, id);
  };

  const handleAddQrMeta = (qr: QrCodeMeta) => {
    setState((prev) => ({
      ...prev,
      qrCodes: [qr, ...prev.qrCodes],
    }));
  };

  const handleDeleteQrMeta = (id: string) => {
    setState((prev) => ({
      ...prev,
      qrCodes: prev.qrCodes.filter((q) => q.id !== id),
    }));
  };

  // Monthly Dues Payment -> auto-adds to Cashbook & returns payment for immediate receipt
  const handleRecordMonthlyDue = (input: {
    member: Member;
    year: number;
    month: number;
    amount: number;
    paymentMethod: string;
    notes: string;
  }): MonthlyDuePayment => {
    const now = new Date();
    const datePart = now.toISOString().slice(0, 10);
    const timePart = now.toTimeString().slice(0, 5);
    const monthStr = String(input.month).padStart(2, '0');
    const seq = String(state.dues.length + 1).padStart(3, '0');
    const receiptNo = `KWT-${input.year}${monthStr}-${seq}`;
    const trxId = `trx-${Date.now()}`;
    const dueId = `due-${Date.now()}`;
    const monthName = MONTHS_ID[input.month - 1];

    const newTransaction: CashTransaction = {
      id: trxId,
      date: datePart,
      time: timePart,
      refNo: receiptNo,
      description: `Iuran Kas ${monthName} ${input.year} - ${input.member.name}`,
      category: 'Iuran Bulanan',
      memberId: input.member.id,
      memberName: input.member.name,
      paymentMethod: input.paymentMethod,
      type: 'masuk',
      amount: input.amount,
      notes: input.notes || `Pembayaran iuran ${monthName} ${input.year}`,
    };

    const newDue: MonthlyDuePayment = {
      id: dueId,
      memberId: input.member.id,
      year: input.year,
      month: input.month,
      amount: input.amount,
      paidAt: `${datePart} ${timePart}`,
      paymentMethod: input.paymentMethod,
      receiptNo,
      transactionId: trxId,
      notes: input.notes,
    };

    setState((prev) => ({
      ...prev,
      dues: [...prev.dues, newDue],
      transactions: [...prev.transactions, newTransaction],
    }));

    if (googleUser) {
      void upsertDueInFirebase(googleUser.uid, newDue, true);
      void upsertTransactionInFirebase(googleUser.uid, newTransaction, true);
    }

    return newDue;
  };

  const handleVoidMonthlyDue = (due: MonthlyDuePayment) => {
    setState((prev) => ({
      ...prev,
      dues: prev.dues.filter((d) => d.id !== due.id),
      transactions: prev.transactions.filter((t) => t.id !== due.transactionId),
    }));
    if (googleUser) {
      void deleteDueInFirebase(googleUser.uid, due.id);
      if (due.transactionId) void deleteTransactionInFirebase(googleUser.uid, due.transactionId);
    }
  };

  const handleUpdateSettings = (partial: Partial<AppSettings>) => {
    const nextSettings = { ...stateRef.current.settings, ...partial };
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
    if (googleUser) void saveSettingsToFirebase(googleUser.uid, nextSettings);
  };

  const handleReplaceSyncedData = (partial: Partial<AppStateData>) => {
    setState((prev) => {
      const next: AppStateData = {
        ...prev,
        members: partial.members ?? prev.members,
        transactions: partial.transactions ?? prev.transactions,
        dues: partial.dues ?? prev.dues,
        bankAccounts: partial.bankAccounts ?? prev.bankAccounts,
        settings: partial.settings ?? prev.settings,
      };
      return next;
    });
  };

  const handleResetAllData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_STATE);
    if (googleUser) {
      void pushAllToFirebase(googleUser.uid, INITIAL_STATE);
    }
  };

  const navItems: Array<{
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: 'Beranda', icon: Home },
    { id: 'members', label: 'Anggota', icon: Users },
    { id: 'cashbook', label: 'Buku Kas', icon: FileSpreadsheet },
    { id: 'banks', label: 'Akun Bank', icon: Landmark },
    { id: 'dues', label: 'Iuran', icon: CalendarCheck2 },
    { id: 'settings', label: 'Pengaturan', icon: Settings },
  ];

  const liveToken = accessToken || getAccessToken();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark + Logo */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-3 text-left whitespace-nowrap shrink-0"
          >
            <img
              src={state.settings.logoUrl}
              alt={state.settings.communityName}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
            />
            <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {state.settings.communityName}
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden items-center gap-6 md:flex"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`border-b-2 py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                  style={active ? { borderColor: 'var(--accent-color)' } : undefined}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action (Sign in with Google / Firebase Sync) */}
          <div className="flex items-center shrink-0">
            {googleUser ? (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                style={{ backgroundColor: 'var(--accent-color)' }}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
              >
                {firebaseSyncState === 'synced' ? 'Firebase Tersinkron' : 'Sinkron Cloud'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isLoggingIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isLoggingIn ? 'Masuk...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Compact Icon Bar (strictly <= 15% viewport height) */}
      <nav
        aria-label="Menu Cepat Mobile"
        className="flex items-center justify-around border-b border-slate-200 bg-white px-2 py-2 md:hidden dark:border-slate-800 dark:bg-slate-900"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                active
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
              style={active ? { color: 'var(--accent-color)' } : undefined}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Content Container */}
      <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
        {activeTab === 'home' && (
          <HomeDashboard state={state} onNavigate={setActiveTab} />
        )}

        {activeTab === 'members' && (
          <MembersView
            members={state.members}
            communityName={state.settings.communityName}
            onAddMember={handleAddMember}
            onUpdateMember={handleUpdateMember}
            onDeleteMember={handleDeleteMember}
          />
        )}

        {activeTab === 'cashbook' && (
          <CashbookView
            transactions={state.transactions}
            members={state.members}
            onAddTransaction={handleAddTransaction}
            onUpdateTransaction={handleUpdateTransaction}
            onDeleteTransaction={handleDeleteTransaction}
          />
        )}

        {activeTab === 'banks' && (
          <BankAccountsView
            accounts={state.bankAccounts}
            qrCodes={state.qrCodes}
            onAddAccount={handleAddBankAccount}
            onUpdateAccount={handleUpdateBankAccount}
            onDeleteAccount={handleDeleteBankAccount}
            onAddQrMeta={handleAddQrMeta}
            onDeleteQrMeta={handleDeleteQrMeta}
          />
        )}

        {activeTab === 'dues' && (
          <MemberDuesView
            members={state.members}
            dues={state.dues}
            settings={state.settings}
            onRecordPayment={handleRecordMonthlyDue}
            onVoidPayment={handleVoidMonthlyDue}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            state={state}
            googleUser={googleUser}
            accessToken={liveToken}
            isLoggingIn={isLoggingIn}
            firebaseSyncState={firebaseSyncState}
            firebaseLastSync={firebaseLastSync}
            onGoogleLogin={handleGoogleLogin}
            onGoogleLogout={handleGoogleLogout}
            onUpdateSettings={handleUpdateSettings}
            onReplaceSyncedData={handleReplaceSyncedData}
            onResetAllData={handleResetAllData}
          />
        )}
      </main>

      <footer className="mt-12 border-t border-slate-200 bg-white py-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8 dark:text-slate-400">
          <span>
            {state.settings.communityName} · {state.settings.communityTagline}
          </span>
          <span>Basis Data: Firebase Firestore, Google Sheets & Apps Script</span>
        </div>
      </footer>
    </div>
  );
}
