module.exports = (process.env.AI_SERVICE_URL?.trim() || 'http://127.0.0.1:8000').replace(/\/+$/, '');
