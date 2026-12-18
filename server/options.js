'use strict';
/** 공용 옵션 상수 (서버 · Vercel 서버리스 함수 공유, DB 의존 없음) */
const SECTION_TYPES = ['hero', 'picker', 'banner', 'foods', 'combos', 'cards', 'persona', 'board', 'text'];
const FOOD_CATEGORIES = ['한식', '중식', '일식', '양식', '분식', '기타'];
// 추천 필터에 사용되는 태그 목록 (음식 데이터의 tastes/situations/moods 는 이 목록에서 선택)
const TASTES = ['매운맛', '달콤', '짭짤', '담백', '고소', '새콤', '시원한'];
const SITUATIONS = ['혼밥', '데이트', '회식', '가족식사', '야식', '다이어트', '점심 빠르게'];
const MOODS = ['든든하게', '가볍게', '스트레스 풀기', '기분전환', '따뜻하게', '시원하게'];

const POST_CATEGORIES = ['공지', '이벤트', '안내', '메뉴제안', '기타'];

module.exports = { SECTION_TYPES, FOOD_CATEGORIES, TASTES, SITUATIONS, MOODS, POST_CATEGORIES };
