import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { db } from './db';
import { notify } from './store';
import { installHistory } from './history';

// Tables in dependency order: parents first, children last.
const TABLES = ['accounts', 'jars', 'jar_archive', 'jar_targets', 'categories', 'category_budgets', 'cards', 'transactions', 'postings', 'debt_postings'];
const FORMAT = 'household-jar';
const VERSION = 2;

const buildBackup = () => {
  const tables: Record<string, unknown[]> = {};
  TABLES.forEach((t) => {
    tables[t] = db.getAllSync(`SELECT * FROM ${t}`);
  });
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), tables }, null, 2);
};

// Keeps a copy of the current data in the app's documents folder before a restore.
const saveSafetyCopy = async () => {
  const name = `pre-restore-${Date.now()}.json`;
  await FileSystem.writeAsStringAsync(`${FileSystem.documentDirectory}${name}`, buildBackup());
  return name;
};

export async function exportBackup() {
  const name = `household-jar-${new Date().toISOString().slice(0, 10)}.json`;
  const uri = `${FileSystem.cacheDirectory}${name}`;
  await FileSystem.writeAsStringAsync(uri, buildBackup());
  await Sharing.shareAsync(uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Save backup' });
}

// Replaces all data with the chosen backup. Returns the safety copy's file name, or null if cancelled.
export async function restoreBackup(): Promise<string | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
  if (picked.canceled) return null;

  const text = await FileSystem.readAsStringAsync(picked.assets[0].uri);
  const data = JSON.parse(text);
  if (data?.format !== FORMAT || ![1, VERSION].includes(data?.version)) {
    throw new Error('This file is not a Household JAR backup.');
  }
  TABLES.forEach((t) => {
    if ((t === 'debt_postings' || t === 'jar_archive') && data.version === 1) return;
    if (!Array.isArray(data.tables?.[t])) throw new Error(`Backup is missing the ${t} table.`);
  });

  const safety = await saveSafetyCopy();

  db.execSync('BEGIN');
  try {
    // Restored rows are not new changes, so the 'created' trigger is paused and rebuilt below.
    db.execSync('DROP TRIGGER IF EXISTS tx_history_created');
    [...TABLES].reverse().forEach((t) => db.execSync(`DELETE FROM ${t}`));
    TABLES.forEach((t) => {
      for (const row of (data.tables[t] ?? []) as Record<string, unknown>[]) {
        const cols = Object.keys(row);
        if (!cols.every((c) => /^[a-z_]+$/.test(c))) throw new Error('Backup contains invalid column names.');
        db.runSync(
          `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          cols.map((c) => row[c] as string | number | null),
        );
      }
    });
    installHistory();
    db.execSync('COMMIT');
  } catch (e) {
    db.execSync('ROLLBACK');
    throw e;
  }
  notify();
  return safety;
}
