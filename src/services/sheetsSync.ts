import {
  AppSettings,
  AppStateData,
  BankAccount,
  CashTransaction,
  Member,
  MonthlyDuePayment,
} from '../types/kas';

const SHEET_TABS = {
  MEMBERS: 'Anggota',
  CASHBOOK: 'Buku_Kas',
  DUES: 'Iuran_Bulanan',
  BANKS: 'Akun_Bank',
  SETTINGS: 'Pengaturan',
};

const HEADERS = {
  MEMBERS: ['id', 'name', 'address', 'whatsapp', 'role', 'joinedAt', 'photoUrl'],
  CASHBOOK: [
    'id',
    'date',
    'time',
    'refNo',
    'description',
    'category',
    'memberId',
    'memberName',
    'paymentMethod',
    'type',
    'amount',
    'notes',
  ],
  DUES: [
    'id',
    'memberId',
    'year',
    'month',
    'amount',
    'paidAt',
    'paymentMethod',
    'receiptNo',
    'transactionId',
    'notes',
  ],
  BANKS: ['id', 'kind', 'providerName', 'accountNumber', 'accountHolder', 'notes'],
  SETTINGS: ['key', 'value'],
};

function sanitizeCell(val: unknown): string | number {
  if (typeof val === 'number') return val;
  const s = String(val ?? '');
  // Keep data URLs short if >45k chars for Sheets cell limit (50k)
  if (s.startsWith('data:') && s.length > 45000) {
    return '[foto_tersimpan_lokal]';
  }
  return s;
}

export async function createUangKasSpreadsheet(
  accessToken: string,
  communityName: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: `${communityName || 'UANG KAS SRS'} — Database Kas`,
      },
      sheets: [
        { properties: { title: SHEET_TABS.MEMBERS } },
        { properties: { title: SHEET_TABS.CASHBOOK } },
        { properties: { title: SHEET_TABS.DUES } },
        { properties: { title: SHEET_TABS.BANKS } },
        { properties: { title: SHEET_TABS.SETTINGS } },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || 'Gagal membuat Google Spreadsheet baru.');
  }

  const data = await res.json();
  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl: data.spreadsheetUrl,
  };
}

async function ensureTabsExist(accessToken: string, spreadsheetId: string) {
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties.title`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!metaRes.ok) {
    const err = await metaRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || 'Spreadsheet ID tidak ditemukan atau tidak memiliki akses.');
  }
  const meta = await metaRes.json();
  const existingTitles = new Set<string>(
    (meta.sheets || []).map((s: { properties?: { title?: string } }) => s.properties?.title || '')
  );

  const missingTabs = Object.values(SHEET_TABS).filter((t) => !existingTitles.has(t));
  if (missingTabs.length > 0) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({ addSheet: { properties: { title } } })),
        }),
      }
    );
  }
}

export async function pushAllToGoogleSheets(
  accessToken: string,
  spreadsheetId: string,
  state: AppStateData
): Promise<void> {
  await ensureTabsExist(accessToken, spreadsheetId);

  // Clear tabs first to avoid stale trailing rows
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ranges: Object.values(SHEET_TABS).map((tab) => `${tab}!A1:Z5000`),
      }),
    }
  );

  const memberRows = [
    HEADERS.MEMBERS,
    ...state.members.map((m) => [
      m.id,
      m.name,
      m.address,
      m.whatsapp,
      m.role,
      m.joinedAt,
      sanitizeCell(m.photoUrl),
    ]),
  ];

  const cashbookRows = [
    HEADERS.CASHBOOK,
    ...state.transactions.map((t) => [
      t.id,
      t.date,
      t.time,
      t.refNo,
      t.description,
      t.category,
      t.memberId || '',
      t.memberName || '',
      t.paymentMethod,
      t.type,
      t.amount,
      t.notes,
    ]),
  ];

  const duesRows = [
    HEADERS.DUES,
    ...state.dues.map((d) => [
      d.id,
      d.memberId,
      d.year,
      d.month,
      d.amount,
      d.paidAt,
      d.paymentMethod,
      d.receiptNo,
      d.transactionId,
      d.notes,
    ]),
  ];

  const bankRows = [
    HEADERS.BANKS,
    ...state.bankAccounts.map((b) => [
      b.id,
      b.kind,
      b.providerName,
      b.accountNumber,
      b.accountHolder,
      b.notes,
    ]),
  ];

  const settingsEntries = Object.entries(state.settings).map(([k, v]) => [
    k,
    sanitizeCell(v),
  ]);
  const settingsRows = [HEADERS.SETTINGS, ...settingsEntries];

  const updateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: `${SHEET_TABS.MEMBERS}!A1`, values: memberRows },
          { range: `${SHEET_TABS.CASHBOOK}!A1`, values: cashbookRows },
          { range: `${SHEET_TABS.DUES}!A1`, values: duesRows },
          { range: `${SHEET_TABS.BANKS}!A1`, values: bankRows },
          { range: `${SHEET_TABS.SETTINGS}!A1`, values: settingsRows },
        ],
      }),
    }
  );

  if (!updateRes.ok) {
    const err = await updateRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || 'Gagal menulis data ke Google Sheets.');
  }
}

function rowsToObjects<T>(values: string[][] | undefined): T[] {
  if (!values || values.length <= 1) return [];
  const headers = values[0];
  return values.slice(1).map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = row[i] !== undefined ? String(row[i]) : '';
    });
    return obj as unknown as T;
  });
}

export async function pullAllFromGoogleSheets(
  accessToken: string,
  spreadsheetId: string,
  fallbackSettings: AppSettings,
  existingMembers: Member[]
): Promise<Partial<AppStateData>> {
  const ranges = Object.values(SHEET_TABS)
    .map((tab) => `ranges=${encodeURIComponent(`${tab}!A1:Z5000`)}`)
    .join('&');

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet?${ranges}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || 'Gagal membaca data dari Google Sheets.');
  }

  const data = await res.json();
  const valueRanges: Array<{ values?: string[][] }> = data.valueRanges || [];

  const existingPhotoMap = new Map(existingMembers.map((m) => [m.id, m.photoUrl]));

  const rawMembers = rowsToObjects<Record<string, string>>(valueRanges[0]?.values);
  const members: Member[] = rawMembers
    .filter((r) => r.id && r.name)
    .map((r) => ({
      id: r.id,
      name: r.name,
      address: r.address || '',
      whatsapp: r.whatsapp || '',
      role: r.role || 'Anggota',
      joinedAt: r.joinedAt || new Date().toISOString().slice(0, 10),
      photoUrl:
        r.photoUrl && r.photoUrl !== '[foto_tersimpan_lokal]'
          ? r.photoUrl
          : existingPhotoMap.get(r.id) || '/src/assets/images/avatar_member_1_1795864215344.jpg',
    }));

  const rawTrx = rowsToObjects<Record<string, string>>(valueRanges[1]?.values);
  const transactions: CashTransaction[] = rawTrx
    .filter((r) => r.id && r.description)
    .map((r) => ({
      id: r.id,
      date: r.date || new Date().toISOString().slice(0, 10),
      time: r.time || '00:00',
      refNo: r.refNo || '',
      description: r.description,
      category: r.category || 'Umum',
      memberId: r.memberId || undefined,
      memberName: r.memberName || undefined,
      paymentMethod: r.paymentMethod || 'Tunai',
      type: r.type === 'keluar' ? 'keluar' : 'masuk',
      amount: Number(String(r.amount || '0').replace(/[^\d.-]/g, '')) || 0,
      notes: r.notes || '',
    }));

  const rawDues = rowsToObjects<Record<string, string>>(valueRanges[2]?.values);
  const dues: MonthlyDuePayment[] = rawDues
    .filter((r) => r.id && r.memberId)
    .map((r) => ({
      id: r.id,
      memberId: r.memberId,
      year: Number(r.year) || new Date().getFullYear(),
      month: Number(r.month) || 1,
      amount: Number(String(r.amount || '0').replace(/[^\d.-]/g, '')) || 0,
      paidAt: r.paidAt || '',
      paymentMethod: r.paymentMethod || 'Tunai',
      receiptNo: r.receiptNo || '',
      transactionId: r.transactionId || '',
      notes: r.notes || '',
    }));

  const rawBanks = rowsToObjects<Record<string, string>>(valueRanges[3]?.values);
  const bankAccounts: BankAccount[] = rawBanks
    .filter((r) => r.id && r.providerName)
    .map((r) => ({
      id: r.id,
      kind: r.kind === 'ewallet' ? 'ewallet' : 'bank',
      providerName: r.providerName,
      accountNumber: r.accountNumber || '',
      accountHolder: r.accountHolder || '',
      notes: r.notes || '',
    }));

  const rawSettings = rowsToObjects<{ key: string; value: string }>(valueRanges[4]?.values);
  const settingsMap = new Map(rawSettings.map((s) => [s.key, s.value]));
  const settings: AppSettings = {
    ...fallbackSettings,
    communityName: settingsMap.get('communityName') || fallbackSettings.communityName,
    communityTagline: settingsMap.get('communityTagline') || fallbackSettings.communityTagline,
    themePresetId: settingsMap.get('themePresetId') || fallbackSettings.themePresetId,
    customAccentHex: settingsMap.get('customAccentHex') || fallbackSettings.customAccentHex,
    monthlyDueAmount: Number(settingsMap.get('monthlyDueAmount')) || fallbackSettings.monthlyDueAmount,
    googleSheetId: spreadsheetId,
  };

  return { members, transactions, dues, bankAccounts, settings };
}

export async function pushViaAppsScript(appsScriptUrl: string, state: AppStateData): Promise<void> {
  const payload = {
    members: state.members.map((m) => ({
      ...m,
      photoUrl: sanitizeCell(m.photoUrl),
    })),
    transactions: state.transactions,
    dues: state.dues,
    bankAccounts: state.bankAccounts,
    settings: {
      ...state.settings,
      logoUrl: sanitizeCell(state.settings.logoUrl),
    },
  };

  // text/plain avoids CORS preflight issues on Google Apps Script Web Apps
  const res = await fetch(appsScriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Apps Script merespons dengan status ${res.status}`);
  }
  const json = await res.json().catch(() => null);
  if (json && json.ok === false) {
    throw new Error(json.error || 'Apps Script mengembalikan error.');
  }
}

export async function pullViaAppsScript(
  appsScriptUrl: string,
  fallbackSettings: AppSettings,
  existingMembers: Member[]
): Promise<Partial<AppStateData>> {
  const res = await fetch(appsScriptUrl, { method: 'GET' });
  if (!res.ok) {
    throw new Error(`Gagal memuat data dari Apps Script (status ${res.status})`);
  }
  const data = await res.json();
  if (!data || data.ok === false) {
    throw new Error(data?.error || 'Respons Apps Script tidak valid.');
  }

  const existingPhotoMap = new Map(existingMembers.map((m) => [m.id, m.photoUrl]));
  const members: Member[] = (data.members || []).map((r: Record<string, unknown>) => ({
    id: String(r.id || ''),
    name: String(r.name || ''),
    address: String(r.address || ''),
    whatsapp: String(r.whatsapp || ''),
    role: String(r.role || 'Anggota'),
    joinedAt: String(r.joinedAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
    photoUrl:
      r.photoUrl && r.photoUrl !== '[foto_tersimpan_lokal]'
        ? String(r.photoUrl)
        : existingPhotoMap.get(String(r.id || '')) ||
          '/src/assets/images/avatar_member_1_1795864215344.jpg',
  }));

  const transactions: CashTransaction[] = (data.transactions || []).map(
    (r: Record<string, unknown>) => ({
      id: String(r.id || ''),
      date: String(r.date || '').slice(0, 10),
      time: String(r.time || '00:00'),
      refNo: String(r.refNo || ''),
      description: String(r.description || ''),
      category: String(r.category || 'Umum'),
      memberId: r.memberId ? String(r.memberId) : undefined,
      memberName: r.memberName ? String(r.memberName) : undefined,
      paymentMethod: String(r.paymentMethod || 'Tunai'),
      type: r.type === 'keluar' ? 'keluar' : 'masuk',
      amount: Number(r.amount) || 0,
      notes: String(r.notes || ''),
    })
  );

  const dues: MonthlyDuePayment[] = (data.dues || []).map((r: Record<string, unknown>) => ({
    id: String(r.id || ''),
    memberId: String(r.memberId || ''),
    year: Number(r.year) || new Date().getFullYear(),
    month: Number(r.month) || 1,
    amount: Number(r.amount) || 0,
    paidAt: String(r.paidAt || ''),
    paymentMethod: String(r.paymentMethod || 'Tunai'),
    receiptNo: String(r.receiptNo || ''),
    transactionId: String(r.transactionId || ''),
    notes: String(r.notes || ''),
  }));

  const bankAccounts: BankAccount[] = (data.bankAccounts || []).map(
    (r: Record<string, unknown>) => ({
      id: String(r.id || ''),
      kind: r.kind === 'ewallet' ? 'ewallet' : 'bank',
      providerName: String(r.providerName || ''),
      accountNumber: String(r.accountNumber || ''),
      accountHolder: String(r.accountHolder || ''),
      notes: String(r.notes || ''),
    })
  );

  return {
    members: members.filter((m) => m.id && m.name),
    transactions: transactions.filter((t) => t.id && t.description),
    dues: dues.filter((d) => d.id && d.memberId),
    bankAccounts: bankAccounts.filter((b) => b.id && b.providerName),
    settings: fallbackSettings,
  };
}
