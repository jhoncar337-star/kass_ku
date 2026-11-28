export type AppTab =
  | 'home'
  | 'members'
  | 'cashbook'
  | 'banks'
  | 'dues'
  | 'settings';

export interface Member {
  id: string;
  name: string;
  photoUrl: string;
  address: string;
  whatsapp: string;
  role: string;
  joinedAt: string;
}

export type TransactionType = 'masuk' | 'keluar';

export interface CashTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  refNo: string;
  description: string;
  category: string;
  memberId?: string;
  memberName?: string;
  paymentMethod: string;
  type: TransactionType;
  amount: number;
  notes: string;
}

export interface MonthlyDuePayment {
  id: string;
  memberId: string;
  year: number;
  month: number; // 1..12
  amount: number;
  paidAt: string; // ISO or YYYY-MM-DD HH:mm
  paymentMethod: string;
  receiptNo: string;
  transactionId: string;
  notes: string;
}

export interface BankAccount {
  id: string;
  kind: 'bank' | 'ewallet';
  providerName: string;
  accountNumber: string;
  accountHolder: string;
  notes: string;
}

export interface QrCodeMeta {
  id: string;
  title: string;
  provider: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  accentHex: string;
  hoverHex: string;
}

export interface AppSettings {
  communityName: string;
  communityTagline: string;
  logoUrl: string;
  themePresetId: string;
  customAccentHex: string;
  darkMode: boolean;
  monthlyDueAmount: number;
  googleSheetId: string;
  appsScriptUrl: string;
  lastSyncedAt?: string;
}

export interface AppStateData {
  members: Member[];
  transactions: CashTransaction[];
  dues: MonthlyDuePayment[];
  bankAccounts: BankAccount[];
  qrCodes: QrCodeMeta[];
  settings: AppSettings;
}
