const express = require("express");
const multer = require("multer");
const { requireAppSession } = require("../services/appSession");
const { tokenUser } = require("../services/sessionService");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 0 },
});

router.post("/predict", (req, res, next) => {
  if (tokenUser(req)) return next();
  return requireAppSession(req, res, next);
}, upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: "Thiếu ảnh để nhận diện." });
  }

  const form = new FormData();
  const { buffer, mimetype, originalname } = req.file;
  form.append("file", new Blob([buffer], { type: mimetype }), originalname);

  const controller = new AbortController();
  const cancel = () => controller.abort();
  res.once("close", cancel);
  try {
    const response = await fetch(require("../config/visionUrl") + "/predict", {
      method: "POST",
      body: form,
      headers: { Authorization: req.get("Authorization") },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(55_000)]),
    });
    const result = await response.json();
    return res.status(response.status).json(result);
  } catch (error) {
    if (controller.signal.aborted) return;
    if (error.name === "TimeoutError") {
      return res.status(504).json({ success: false, message: "Nhận diện ảnh quá thời gian. Hãy thử lại." });
    }
    return res.status(502).json({ success: false, message: "Không kết nối được dịch vụ nhận diện ảnh." });
  } finally {
    res.off("close", cancel);
  }
});

router.use((error, req, res, next) => {
  if (!(error instanceof multer.MulterError)) return next(error);
  const tooLarge = error.code === "LIMIT_FILE_SIZE";
  return res.status(tooLarge ? 413 : 400).json({
    success: false,
    message: tooLarge ? "Ảnh tối đa 10 MB." : "Không thể đọc ảnh tải lên.",
  });
});

module.exports = router;
