const fs = require('node:fs');
const path = require('node:path');
const db = require('../src/config/db');

async function migrateLoginOtp() {
  const sql = fs.readFileSync(path.join(__dirname, '../migrations/20261128_login_otp_challenges.sql'), 'utf8');
  for (const statement of sql.split(';').filter(part => part.trim())) {
    await db.query(statement);
  }
  console.log('Đã tạo bảng login_otp_challenges.');
}

migrateLoginOtp()
  .catch(error => {
    console.error('Không thể cập nhật bảng login_otp_challenges:', error.code || error.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
