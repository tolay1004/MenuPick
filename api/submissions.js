const { sendError } = require('../server/static-site');

// 정적 배포(Vercel)에서는 제안을 저장할 DB가 없습니다. 로컬 서버(npm start)에서만 접수됩니다.
module.exports = (req, res) => {
  sendError(res, 503, '현재 정적 배포본에서는 제안 접수를 받지 않아요. 로컬 서버에서 이용해 주세요.');
};
