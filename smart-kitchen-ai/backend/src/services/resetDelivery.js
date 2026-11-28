const tls = require('node:tls');
const readline = require('node:readline');

const smtpHost = 'smtp.gmail.com';
const smtpPort = 465;

function deliveryConfig() {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_APP_PASSWORD?.replace(/\s/g, '');
  return user && pass ? { user, pass } : null;
}

function readResponse(lines) {
  return new Promise((resolve, reject) => {
    const responseLines = [];
    const cleanup = () => {
      lines.off('line', onLine);
      lines.off('close', onClose);
    };
    const onLine = line => {
      responseLines.push(line);
      if (/^\d{3} /.test(line)) {
        cleanup();
        resolve({ code: Number(line.slice(0, 3)), text: responseLines.join('\n') });
      }
    };
    const onClose = () => {
      cleanup();
      reject(new Error('Kết nối SMTP đã đóng trước khi hoàn tất.'));
    };
    lines.on('line', onLine);
    lines.once('close', onClose);
  });
}

async function write(socket, value) {
  await new Promise((resolve, reject) => {
    socket.write(value, error => error ? reject(error) : resolve());
  });
}

async function command(socket, lines, value, accepted) {
  await write(socket, `${value}\r\n`);
  const response = await readResponse(lines);
  if (!accepted.includes(response.code)) {
    const code = response.code;
    throw new Error(`SMTP từ chối thao tác (${code}).`);
  }
  return response;
}

function encodedHeader(value) {
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

function wrapBase64(value) {
  const encoded = Buffer.from(value, 'utf8').toString('base64');
  return encoded.match(/.{1,76}/g)?.join('\r\n') ?? '';
}

async function sendOtpCode(destination, code, auth, purpose) {
  if (!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(auth.user) || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(destination)) {
    throw new Error('Địa chỉ email gửi hoặc nhận không hợp lệ.');
  }

  const socket = tls.connect({
    host: smtpHost,
    port: smtpPort,
    servername: smtpHost,
    rejectUnauthorized: true,
  });
  socket.setTimeout(12_000, () => socket.destroy(new Error('Kết nối Gmail SMTP quá thời gian chờ.')));
  const lines = readline.createInterface({ input: socket, crlfDelay: Infinity });

  try {
    await new Promise((resolve, reject) => {
      socket.once('secureConnect', resolve);
      socket.once('error', reject);
    });
    const greeting = await readResponse(lines);
    if (greeting.code !== 220) throw new Error(`Gmail SMTP không sẵn sàng (${greeting.code}).`);

    await command(socket, lines, 'EHLO smart-kitchen.local', [250]);
    await command(socket, lines, 'AUTH LOGIN', [334]);
    await command(socket, lines, Buffer.from(auth.user, 'utf8').toString('base64'), [334]);
    await command(socket, lines, Buffer.from(auth.pass, 'utf8').toString('base64'), [235]);
    await command(socket, lines, `MAIL FROM:<${auth.user}>`, [250]);
    await command(socket, lines, `RCPT TO:<${destination}>`, [250, 251]);
    await command(socket, lines, 'DATA', [354]);

    const isPasswordReset = purpose === 'password-reset';
    const action = isPasswordReset ? 'đặt lại mật khẩu' : 'đăng nhập';
    const body = [
      `Bạn đã yêu cầu ${action} cho tài khoản Smart Kitchen AI.`,
      '',
      `Mã OTP của bạn: ${code}`,
      '',
      'Mã có hiệu lực trong 5 phút và chỉ sử dụng được một lần. Không chia sẻ mã này với bất kỳ ai.',
      `Nếu bạn không yêu cầu ${action}, hãy bỏ qua email này.`,
    ].join('\n');
    const message = [
      `From: ${encodedHeader('Smart Kitchen AI')} <${auth.user}>`,
      `To: <${destination}>`,
      `Subject: ${encodedHeader(`Mã OTP ${action} Smart Kitchen AI`)}`,
      `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      wrapBase64(body),
    ].join('\r\n').replace(/(^|\r\n)\./g, '$1..');
    await write(socket, `${message}\r\n.\r\n`);
    const sent = await readResponse(lines);
    if (sent.code !== 250) throw new Error(`Gmail SMTP không nhận email (${sent.code}).`);
    await command(socket, lines, 'QUIT', [221]);
  } catch (error) {
    const suffix = error.code === 'EAUTH' || /\b535\b/.test(error.message)
      ? ' Gmail từ chối đăng nhập. Hãy kiểm tra SMTP_USER và mật khẩu ứng dụng Gmail.'
      : ' Hãy kiểm tra kết nối mạng và cấu hình Gmail SMTP.';
    throw new Error(`Không gửi được mã OTP.${suffix}`);
  } finally {
    lines.close();
    socket.destroy();
  }
}

const sendResetCode = (destination, code, auth) => sendOtpCode(destination, code, auth, 'password-reset');
const sendLoginCode = (destination, code, auth) => sendOtpCode(destination, code, auth, 'login');

module.exports = { deliveryConfig, sendResetCode, sendLoginCode };
