const db = require('../config/db');
const { classifyCommunityContent } = require('./geminiContentModerationService');
const { recordAIActivity } = require('./aiActivityService');

function communityContentType(title, content) {
  return /THÔNG TIN MÓN|DINH DƯỠNG ƯỚC TÍNH|NGUYÊN LIỆU\s*\n|CÁCH LÀM\s*\n|CÁC BƯỚC\s*\n/i.test(`${title}\n${content}`) ? 'RECIPE' : 'POST';
}

function moderationFailure(error) {
  const code = error.name === 'TimeoutError' ? 'TIMEOUT' : String(error.code || error.name || 'REQUEST_FAILED');
  const reasons = {
    MISSING_API_KEY: 'Máy chủ chưa cấu hình khóa Gemini.',
    TIMEOUT: 'Gemini phản hồi quá thời gian. Hãy thử lại.',
    HTTP_429: 'Gemini đang giới hạn lượt gọi. Hãy thử lại sau.',
    HTTP_503: 'Gemini tạm thời không khả dụng. Hãy thử lại sau.',
    MAX_TOKENS: 'Gemini đã dừng trước khi trả đủ kết quả. Hãy thử lại.',
    INVALID_JSON: 'Gemini trả JSON không hợp lệ. Hãy thử lại.',
    INVALID_SCHEMA: 'Kết quả Gemini thiếu hoặc sai trường dữ liệu. Hãy thử lại.',
  };
  return { code, reason: reasons[code] || 'Không thể phân tích bằng AI. Có thể thử lại.' };
}

async function saveAnalysis(reviewId, type, analysis) {
  const { flags, highlights, riskScore, confidence, recommendation, reason } = analysis;
  const safe = riskScore < 30 && flags.length === 0;
  const decision = riskScore > 80 ? 'REJECTED' : safe ? 'APPROVED' : null;
  const values = [JSON.stringify(flags), JSON.stringify(highlights), riskScore, confidence, recommendation, reason];
  const fields = `r.ai_flags=?,r.highlights=?,r.risk_score=?,r.confidence=?,r.recommendation=?,r.ai_reason=?,
    r.analysis_status='ANALYZED',r.analyzed_at=NOW()`;
  const pending = `r.review_id=? AND r.decision_status='PENDING' AND r.analysis_status IN ('PENDING_ANALYSIS','FAILED')`;
  if (decision && (type === 'POST' || type === 'RECIPE')) {
    // Update both rows atomically. HIDDEN is the queue's existing non-public state.
    const rejected = decision === 'REJECTED';
    const rejection = rejected ? `AI từ chối (rủi ro ${riskScore}%): ${reason}`.slice(0,1000) : null;
    const [result] = await db.query(`UPDATE ai_content_reviews r JOIN community_posts p ON p.post_id=r.post_id
      SET ${fields},r.decision_status=?,r.decision_note=?,r.reviewed_at=NOW(),
          p.moderation_status=?,p.rejection_reason=?,p.reviewed_at=NOW()
      WHERE ${pending} AND p.visibility='PUBLIC' AND p.moderation_status='PENDING'
        AND p.user_id=r.author_user_id AND p.post_id=r.content_id
        AND BINARY p.title=BINARY r.content_title AND BINARY p.description=BINARY r.content_text`,
      [...values, rejected ? 'HIDDEN' : 'APPROVED', 'AUTO_' + decision, decision, rejection, reviewId]);
    if (result.affectedRows) return;
  }
  // Keep comments and already processed posts in the existing advisory flow.
  await db.query(`UPDATE ai_content_reviews r SET ${fields},r.decision_status=? WHERE ${pending}`,
    [...values, safe ? 'SAFE' : 'PENDING', reviewId]);
}

async function analyzeReview(reviewId) {
  const [rows] = await db.query(`SELECT content_type,content_title,content_text,author_user_id FROM ai_content_reviews
    WHERE review_id=? AND analysis_status IN ('PENDING_ANALYSIS','FAILED') AND decision_status='PENDING'`, [reviewId]);
  if (!rows.length) return;
  const startedAt = Date.now();
  const model = process.env.GEMINI_MODERATION_MODEL || process.env.GEMINI_MODEL || 'gemini-flash-latest';
  try {
    const analysis = await classifyCommunityContent({ type: rows[0].content_type, title: rows[0].content_title, content: rows[0].content_text, model });
    await saveAnalysis(reviewId, rows[0].content_type, analysis);
    await recordAIActivity({ type: 'CONTENT_MODERATION', status: 'SUCCESS', model: analysis.model, durationMs: Date.now() - startedAt, userId: rows[0].author_user_id });
  } catch (error) {
    const {code, reason} = moderationFailure(error);
    await db.query(`UPDATE ai_content_reviews SET analysis_status='FAILED',ai_reason=? WHERE review_id=? AND decision_status='PENDING' AND analysis_status='PENDING_ANALYSIS'`, [reason, reviewId]);
    await recordAIActivity({ type: 'CONTENT_MODERATION', status: 'FAILURE', model, durationMs: Date.now() - startedAt, errorCode: code, userId: rows[0].author_user_id });
  }
}

async function queueCommunityContent({type, contentId, postId, authorId, title = '', content = '', image = ''}) {
  try {
    const [result] = await db.query(`INSERT IGNORE INTO ai_content_reviews
      (content_type,content_id,post_id,author_user_id,content_title,content_text,image_url,ai_flags,highlights,analysis_status,decision_status)
      VALUES (?,?,?,?,?,?,?,JSON_ARRAY(),JSON_ARRAY(),'PENDING_ANALYSIS','PENDING')`,
    [type, contentId, postId, authorId, String(title).slice(0, 180), String(content).slice(0, 30000), image || null]);
    if (result.insertId) setImmediate(() => void analyzeReview(result.insertId));
    return result.insertId || null;
  } catch (error) {
    console.warn('Community AI moderation queue unavailable:', error.code || error.message);
    return null;
  }
}

module.exports = { saveAnalysis, moderationFailure, queueCommunityContent, analyzeReview, communityContentType };
