const { createHmac, randomBytes, randomInt, timingSafeEqual } = require('node:crypto');
const db = require('../config/db');
const { createToken } = require('../services/sessionService');
const { deliveryConfig, sendLoginCode } = require('../services/resetDelivery');

const randomChallenge = () => randomBytes(32).toString('hex');
const isChallenge = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const digestCode = (challengeId, code) => createHmac('sha256', process.env.PASSWORD_RESET_SECRET)
  .update(`${challengeId}:${code}`).digest('hex');
const invalidCode = 'Mã OTP không hợp lệ hoặc đã hết hạn.';
const fail = (res, status, message) => res.status(status).json({ success: false, message });

const requestsByIp = new Map();
const resendAtByEmail = new Map();
const resendDelayMs = 60_000;
let clearAt = 0;
let purgeAt = 0;

function endpoint(handler) {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const now = Date.now();
    if (now >= clearAt) {
      requestsByIp.clear();
      for (const [email, resendAt] of resendAtByEmail) {
        if (resendAt <= now) resendAtByEmail.delete(email);
      }
      clearAt = now + 60_000;
    }
    const key = `${handler.name}:${req.ip}`;
    const count = requestsByIp.get(key) ?? 0;
    const limit = handler === requestCode ? 5 : 20;
    if (count >= limit || (!count && requestsByIp.size >= 10_000)) {
      return fail(res, 429, 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.');
    }
    requestsByIp.set(key, count + 1);
    try {
      return await handler(req.body ?? {}, res);
    } catch (error) {
      console.error('Email login OTP error:', error.code ?? error.name);
      return fail(res, 500, 'Không thể đăng nhập bằng OTP lúc này. Vui lòng thử lại.');
    }
  };
}

async function requestCode({ email: rawEmail }, res) {
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return fail(res, 400, 'Email không hợp lệ.');
  }
  const config = deliveryConfig();
  if (!config || (process.env.PASSWORD_RESET_SECRET ?? '').length < 32) {
    return fail(res, 503, 'Gửi OTP qua email chưa được cấu hình. Vui lòng thử lại sau.');
  }

  const now = Date.now();
  const resendAt = resendAtByEmail.get(email) ?? 0;
  if (resendAt > now) {
    const seconds = Math.ceil((resendAt - now) / 1000);
    res.set('Retry-After', String(seconds));
    return fail(res, 429, `Bạn có thể gửi mã mới sau ${seconds} giây.`);
  }
  if (!resendAt && resendAtByEmail.size >= 10_000) {
    return fail(res, 429, 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.');
  }
  resendAtByEmail.set(email, now + resendDelayMs);

  if (now >= purgeAt) {
    await db.query('DELETE FROM login_otp_challenges WHERE created_at < DATE_SUB(NOW(), INTERVAL 2 DAY)');
    purgeAt = now + 60 * 60_000;
  }

  const [users] = await db.query(
    'SELECT user_id, email FROM users WHERE LOWER(email) = ? AND is_active = 1 LIMIT 2',
    [email],
  );
  const challengeId = randomChallenge();
  if (users.length === 1) {
    const user = users[0];
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    await db.query(
      `INSERT INTO login_otp_challenges (challenge_id, user_id, code_digest, expires_at)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))`,
      [challengeId, user.user_id, digestCode(challengeId, code)],
    );
    try {
      await sendLoginCode(user.email, code, config);
    } catch (error) {
      console.error('Email login OTP delivery failed:', error.message);
      await db.query('UPDATE login_otp_challenges SET code_digest = NULL WHERE challenge_id = ?', [challengeId]);
    }
  }

  // Keep the response identical for registered and unregistered addresses.
  return res.status(202).json({
    success: true,
    challengeId,
    message: 'Nếu email đã đăng ký, mã OTP sẽ được gửi đến hộp thư của bạn.',
  });
}

async function verifyCode({ challengeId, code }, res) {
  if (!isChallenge(challengeId) || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
    return fail(res, 400, invalidCode);
  }
  const [attempt] = await db.query(
    `UPDATE login_otp_challenges
     SET attempts = attempts + 1
     WHERE challenge_id = ? AND user_id IS NOT NULL AND code_digest IS NOT NULL
       AND attempts < 5 AND expires_at > NOW() AND verified_at IS NULL`,
    [challengeId],
  );
  if (!attempt.affectedRows) return fail(res, 401, invalidCode);

  const [challenges] = await db.query(
    'SELECT user_id, code_digest FROM login_otp_challenges WHERE challenge_id = ? LIMIT 1',
    [challengeId],
  );
  const challenge = challenges[0];
  const supplied = digestCode(challengeId, code);
  if (!challenge?.code_digest || !timingSafeEqual(Buffer.from(supplied), Buffer.from(challenge.code_digest))) {
    return fail(res, 401, invalidCode);
  }

  const [consumed] = await db.query(
    `UPDATE login_otp_challenges SET code_digest = NULL, verified_at = NOW()
     WHERE challenge_id = ? AND user_id = ? AND code_digest = ? AND expires_at > NOW() AND verified_at IS NULL`,
    [challengeId, challenge.user_id, challenge.code_digest],
  );
  if (!consumed.affectedRows) return fail(res, 401, invalidCode);

  const [users] = await db.query(
    'SELECT user_id, full_name, phone, email, is_active FROM users WHERE user_id = ? LIMIT 1',
    [challenge.user_id],
  );
  const user = users[0];
  if (!user || Number(user.is_active) !== 1) {
    return fail(res, 403, 'Tài khoản không hoạt động. Vui lòng liên hệ quản trị viên.');
  }
  const [updated] = await db.query(
    'UPDATE users SET last_login_at = NOW() WHERE user_id = ? AND is_active = 1',
    [user.user_id],
  );
  if (!updated.affectedRows) return fail(res, 403, 'Tài khoản không hoạt động. Vui lòng liên hệ quản trị viên.');

  return res.json({
    success: true,
    message: 'Đăng nhập thành công.',
    data: {
      user_id: user.user_id,
      full_name: user.full_name,
      phone: user.phone,
      email: user.email,
      token: createToken(user.user_id),
    },
  });
}

module.exports = {
  requestCode: endpoint(requestCode),
  verifyCode: endpoint(verifyCode),
};
