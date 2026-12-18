const { buildStaticSite, sendJson } = require('../server/static-site');

module.exports = (req, res) => {
  if (req.method !== 'GET') return sendJson(res, 405, { error: '허용되지 않는 요청입니다.' });
  sendJson(res, 200, buildStaticSite());
};
