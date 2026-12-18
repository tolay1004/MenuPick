'use strict';
/**
 * Vercel(정적 배포)용 데이터 계층 — DB 없이 시드 데이터로 응답합니다.
 * 관리자 편집 내용은 저장되지 않으며, 로컬 서버(server/index.js)를 실행해야 편집·저장이 가능합니다.
 */
const seed = require('./seed-data');
const { recommend } = require('./recommend');
const { FOOD_CATEGORIES, TASTES, SITUATIONS, MOODS, POST_CATEGORIES } = require('./options');

const SEED_DATE = '2026-11-27T00:00:00.000Z';

function buildStaticSite() {
  return {
    preview: false,
    theme: seed.THEME,
    site: seed.SITE,
    nav: seed.NAV.filter((n) => n.visible),
    sections: seed.SECTIONS.filter((s) => s.visible),
    foods: seed.FOODS.filter((f) => f.visible !== false),
    combos: seed.COMBOS,
    personas: seed.PERSONAS,
    categories: FOOD_CATEGORIES,
    options: { tastes: TASTES, situations: SITUATIONS, moods: MOODS },
  };
}

function staticPosts() {
  return seed.POSTS.map((p, i) => ({
    id: i + 1,
    title: p.title,
    body: p.body,
    category: p.category,
    image: '',
    status: 'published',
    pinned: !!p.pinned,
    author: 'MenuPick',
    createdAt: SEED_DATE,
    updatedAt: SEED_DATE,
    publishedAt: SEED_DATE,
  }));
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
  res.end(JSON.stringify(body));
}

function sendError(res, status, message) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ error: message }));
}

module.exports = { buildStaticSite, staticPosts, sendJson, sendError, recommend, POST_CATEGORIES, seed };
