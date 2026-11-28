// Backend: Các đường dẫn API đăng nhập và đăng ký.
const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { tokenUser } = require('../services/sessionService');
const { requireAppSession } = require('../services/appSession');

function requireUserSession(req, res, next) {
  const userId = tokenUser(req);
  if (userId) {
    res.locals.userId = userId;
    return next();
  }
  return requireAppSession(req, res, next);
}

// Khai báo đường dẫn API xử lý đăng ký tài khoản
router.post('/register', authController.register);
router.post('/login', authController.login);
const loginOtp = require('../controllers/loginOtpController');
router.post('/login-otp/request', loginOtp.requestCode);
router.post('/login-otp/verify', loginOtp.verifyCode);
const passwordReset = require('../controllers/passwordResetController');
router.post('/password-reset/request', passwordReset.requestCode);
router.post('/password-reset/verify', passwordReset.verifyCode);
router.post('/password-reset/complete', passwordReset.resetPassword);
router.put('/change-password', requireUserSession, authController.changePassword);
router.post('/google', require('../controllers/googleAuthController'));
router.use('/google/expo', require('./googleExpoRoutes'));

module.exports = router;
