import { readFileSync } from 'node:fs';
export function initializeDatabase(db) {
  db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
  // Upgrade existing databases without discarding active bookings.
  const columns=db.prepare('PRAGMA table_info(rentals)').all().map(column=>column.name);
  for(const name of ['phone','student']) {
    if(!columns.includes(name)) db.exec(`ALTER TABLE rentals ADD COLUMN ${name} TEXT`);
  }
}
