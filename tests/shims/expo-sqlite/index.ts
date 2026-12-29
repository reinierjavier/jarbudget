// Test shim: maps expo-sqlite's sync API onto Node's built-in node:sqlite.
import { DatabaseSync } from 'node:sqlite';
export function openDatabaseSync(_name: string) {
  const raw = new DatabaseSync(':memory:');
  return {
    execSync: (sql: string) => { raw.exec(sql); },
    runSync: (sql: string, p: any[] = []) => raw.prepare(sql).run(...p),
    getFirstSync: (sql: string, p: any[] = []) => raw.prepare(sql).get(...p),
    getAllSync: (sql: string, p: any[] = []) => raw.prepare(sql).all(...p),
  };
}
