const fallbackStatuses = new Set([404, 429, 500, 502, 503, 504]);

function chatError(message, status, code) {
  return Object.assign(new Error(message), { status, code });
}

function providerError(status) {
  switch (status) {
    case 401:
      return chatError('Gemini không xác thực được API key. Kiểm tra GEMINI_API_KEY trên backend.', 503, 'GEMINI_HTTP_401');
    case 400:
    case 403:
      return chatError('Yêu cầu hoặc quyền truy cập Gemini chưa hợp lệ. Kiểm tra API key và cấu hình model trên backend.', 503, `GEMINI_HTTP_${status}`);
    case 404:
      return chatError('Không tìm thấy model Gemini. Kiểm tra GEMINI_MODEL và GEMINI_FALLBACK_MODEL trên backend.', 503, 'GEMINI_HTTP_404');
    case 429:
      return chatError('AI đã đạt giới hạn lượt dùng. Vui lòng thử lại sau.', 429, 'GEMINI_HTTP_429');
    default:
      return chatError('Gemini đang gặp lỗi tạm thời. Vui lòng thử lại sau.', 503, `GEMINI_HTTP_${status}`);
  }
}

// Gọi Gemini REST từ backend, giữ API key trên máy chủ.
async function requestGeminiReply({
  apiKey, primaryModel, fallbackModel = 'gemini-3.5-flash-lite',
  history, systemInstruction, message, fetchImpl = fetch,
}) {
  const models = [...new Set([primaryModel, fallbackModel].filter(Boolean))];
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [...history, { role: 'user', parts: [{ text: message }] }],
    generationConfig: { maxOutputTokens: 2048 },
  });

  let lastError;
  for (const model of models) {
    const signal = AbortSignal.timeout(25000);
    let response;
    let result;
    try {
      response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal,
        body,
      });
      if (response.ok) result = await response.json();
    } catch (error) {
      if (signal.aborted || error.name === 'TimeoutError') {
        lastError = chatError('AI phản hồi quá lâu. Vui lòng thử lại.', 504, 'GEMINI_TIMEOUT');
      } else if (error instanceof SyntaxError) {
        lastError = chatError('Gemini trả về dữ liệu không hợp lệ. Vui lòng thử lại.', 502, 'GEMINI_INVALID_RESPONSE');
      } else {
        lastError = chatError('Backend không kết nối được Gemini. Vui lòng thử lại sau.', 503, 'GEMINI_NETWORK_ERROR');
      }
      continue;
    }

    if (!response.ok) {
      lastError = providerError(response.status);
      if (fallbackStatuses.has(response.status)) continue;
      throw lastError;
    }

    const candidate = result?.candidates?.[0];
    if (result?.promptFeedback?.blockReason || candidate?.finishReason === 'SAFETY') {
      throw chatError('Gemini không thể trả lời câu hỏi này. Hãy thử diễn đạt lại.', 422, 'GEMINI_BLOCKED');
    }

    const reply = (candidate?.content?.parts || [])
      .filter(part => !part.thought && typeof part.text === 'string')
      .map(part => part.text).join('\n').trim();
    if (reply) return reply;

    lastError = chatError('Gemini không trả về nội dung. Hãy thử gửi lại câu hỏi.', 502, 'GEMINI_EMPTY_RESPONSE');
    if (candidate?.finishReason !== 'MAX_TOKENS') throw lastError;
  }

  throw lastError;
}

module.exports = { requestGeminiReply };
