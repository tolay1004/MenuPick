const { staticPosts, sendJson, sendError } = require('../../server/static-site');

module.exports = (req, res) => {
  if (req.method !== 'GET') return sendError(res, 405, '허용되지 않는 요청입니다.');
  const post = staticPosts().find((p) => p.id === Number(req.query.id));
  if (!post) return sendError(res, 404, '게시글을 찾을 수 없습니다.');
  sendJson(res, 200, post);
};
