const fs = require('node:fs');
const path = require('node:path');
const db = require('../src/config/db');

async function migratePasswordResets() {
  const sql = fs.readFileSync(path.join(__dirname, '../migrations/20261128_password_resets.sql'), 'utf8');
  for (const statement of sql.split(';').filter(part => part.trim())) {
    await db.query(statement);
  }
  console.log('Đã tạo bảng password_resets.');
}

migratePasswordResets()
  .catch(error => {
    console.error('Không thể cập nhật bảng password_resets:', error.code || error.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
