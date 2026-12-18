const { staticPosts, sendJson, sendError, POST_CATEGORIES } = require('../server/static-site');

module.exports = (req, res) => {
  if (req.method !== 'GET') return sendError(res, 405, '허용되지 않는 요청입니다.');
  const category = req.query && req.query.category;
  let items = staticPosts();
  if (category && category !== 'all') items = items.filter((p) => p.category === category);
  items.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.id - a.id);
  sendJson(res, 200, { items, categories: POST_CATEGORIES });
};
