const { recommend, buildStaticSite, sendJson, sendError } = require('../server/static-site');

module.exports = (req, res) => {
  if (req.method !== 'POST') return sendError(res, 405, '허용되지 않는 요청입니다.');
  const site = buildStaticSite();
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  sendJson(res, 200, recommend(site.foods, site.personas, body));
};
