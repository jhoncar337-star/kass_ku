export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * GOOGLE APPS SCRIPT - BACKEND UANG KAS SRS (Siliwangi Riders Squad)
 * Cara Pasang:
 * 1. Buka Google Sheets Anda -> menu Extensions -> Apps Script.
 * 2. Hapus kode lama, tempel seluruh kode ini, lalu Simpan (Ctrl+S).
 * 3. Klik Deploy -> New deployment -> pilih "Web app".
 * 4. Execute as: "Me" | Who has access: "Anyone".
 * 5. Salin Web App URL (/exec) dan tempel di menu Pengaturan UANG KAS SRS.
 */

const SHEET_NAMES = {
  MEMBERS: 'Anggota',
  CASHBOOK: 'Buku_Kas',
  DUES: 'Iuran_Bulanan',
  BANKS: 'Akun_Bank',
  SETTINGS: 'Pengaturan',
};

function ensureSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const defs = [
    { name: SHEET_NAMES.MEMBERS, headers: ['id', 'name', 'address', 'whatsapp', 'role', 'joinedAt', 'photoUrl'] },
    { name: SHEET_NAMES.CASHBOOK, headers: ['id', 'date', 'time', 'refNo', 'description', 'category', 'memberId', 'memberName', 'paymentMethod', 'type', 'amount', 'notes'] },
    { name: SHEET_NAMES.DUES, headers: ['id', 'memberId', 'year', 'month', 'amount', 'paidAt', 'paymentMethod', 'receiptNo', 'transactionId', 'notes'] },
    { name: SHEET_NAMES.BANKS, headers: ['id', 'kind', 'providerName', 'accountNumber', 'accountHolder', 'notes'] },
    { name: SHEET_NAMES.SETTINGS, headers: ['key', 'value'] },
  ];

  defs.forEach(function (def) {
    let sheet = ss.getSheetByName(def.name);
    if (!sheet) {
      sheet = ss.insertSheet(def.name);
      sheet.appendRow(def.headers);
      sheet.getRange(1, 1, 1, def.headers.length).setFontWeight('bold').setBackground('#f1f5f9');
    } else if (sheet.getLastRow() === 0) {
      sheet.appendRow(def.headers);
    }
  });
  return ss;
}

function sheetToObjects(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values[0];
  return values.slice(1).map(function (row) {
    const obj = {};
    headers.forEach(function (h, idx) {
      obj[String(h)] = row[idx];
    });
    return obj;
  });
}

function writeObjectsToSheet(sheet, headers, rows) {
  sheet.clearContents();
  sheet.appendRow(headers);
  if (rows && rows.length > 0) {
    const matrix = rows.map(function (item) {
      return headers.map(function (h) {
        return item[h] !== undefined && item[h] !== null ? item[h] : '';
      });
    });
    sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
  }
}

function doGet(e) {
  const ss = ensureSheets();
  const data = {
    ok: true,
    members: sheetToObjects(ss.getSheetByName(SHEET_NAMES.MEMBERS)),
    transactions: sheetToObjects(ss.getSheetByName(SHEET_NAMES.CASHBOOK)),
    dues: sheetToObjects(ss.getSheetByName(SHEET_NAMES.DUES)),
    bankAccounts: sheetToObjects(ss.getSheetByName(SHEET_NAMES.BANKS)),
    settingsRows: sheetToObjects(ss.getSheetByName(SHEET_NAMES.SETTINGS)),
    syncedAt: new Date().toISOString(),
  };
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const ss = ensureSheets();
    const payload = JSON.parse(e.postData.contents || '{}');

    if (payload.members) {
      writeObjectsToSheet(
        ss.getSheetByName(SHEET_NAMES.MEMBERS),
        ['id', 'name', 'address', 'whatsapp', 'role', 'joinedAt', 'photoUrl'],
        payload.members
      );
    }
    if (payload.transactions) {
      writeObjectsToSheet(
        ss.getSheetByName(SHEET_NAMES.CASHBOOK),
        ['id', 'date', 'time', 'refNo', 'description', 'category', 'memberId', 'memberName', 'paymentMethod', 'type', 'amount', 'notes'],
        payload.transactions
      );
    }
    if (payload.dues) {
      writeObjectsToSheet(
        ss.getSheetByName(SHEET_NAMES.DUES),
        ['id', 'memberId', 'year', 'month', 'amount', 'paidAt', 'paymentMethod', 'receiptNo', 'transactionId', 'notes'],
        payload.dues
      );
    }
    if (payload.bankAccounts) {
      writeObjectsToSheet(
        ss.getSheetByName(SHEET_NAMES.BANKS),
        ['id', 'kind', 'providerName', 'accountNumber', 'accountHolder', 'notes'],
        payload.bankAccounts
      );
    }
    if (payload.settings) {
      const s = payload.settings;
      const rows = Object.keys(s).map(function (k) {
        return { key: k, value: String(s[k] ?? '') };
      });
      writeObjectsToSheet(ss.getSheetByName(SHEET_NAMES.SETTINGS), ['key', 'value'], rows);
    }

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, syncedAt: new Date().toISOString() })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
`;
