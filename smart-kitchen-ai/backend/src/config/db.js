// Backend: Kết nối MySQL dùng chung cho các API.
const mysql = require('mysql2');
require('dotenv').config(); 

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT,
  timezone: "+07:00",
  waitForConnections: true,
  connectionLimit: 10, 
  queueLimit: 0
});

// CURDATE and NOW use the same Vietnam calendar on every pooled connection.
pool.on('connection', connection => {
  connection.query("SET SESSION time_zone = '+07:00'");
});
const db = pool.promise();

console.log('⚡ Hệ thống kết nối MySQL đã sẵn sàng (Cổng ' + process.env.DB_PORT + ')');

module.exports = db;