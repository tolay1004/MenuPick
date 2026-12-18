'use strict';
/**
 * 최초 실행 시 DB에 넣는 기본 콘텐츠 (관리자 페이지에서 언제든지 수정 가능)
 * 음식 가격/열량/포만감 수치는 대략적인 예시값이며 실제 매장 정보가 아닙니다.
 */

// 레시피 페이지 느낌의 파스텔 핑크 테마 (관리자 [디자인] 메뉴에서 변경 가능)
const THEME = {
  colors: {
    primary: '#FF82B2',    // 메인 핑크 (버튼, 강조)
    secondary: '#FFD7F2',  // 연한 핑크 (선택 배경, 바 배경)
    accent: '#FFB3BD',     // 코랄 핑크 (점선 테두리)
    pink: '#FFE3EC',       // 아주 연한 핑크 (태그, 보조 면)
    background: '#FFFFFF', // 흰 배경
    card: '#FFFFFF',
    text: '#5B3F4E',       // 본문 글자
  },
  font: { family: 'Noto Sans KR', baseSize: 16 },
  radius: 14,
  shadow: 'soft', // thick | soft | none
};

const SITE = {
  name: 'MenuPick',
  tagline: '오늘 뭐 먹지? 3초 만에 정해드려요',
  logo: '/assets/logo.png',
  footer: '© MenuPick. 메뉴 추천은 참고용이며 가격과 열량은 예시값입니다.',
  contact: 'hello@menupick.example',
};

const NAV = [
  { id: 'nav-picker', label: '메뉴 고르기', target: 'picker', visible: true },
  { id: 'nav-foods', label: '메뉴 DB', target: 'foods', visible: true },
  { id: 'nav-combos', label: '꿀조합', target: 'combos', visible: true },
  { id: 'nav-cards', label: 'kcal·가성비 카드', target: 'cards', visible: true },
  { id: 'nav-persona', label: 'AI 말투', target: 'persona', visible: true },
  { id: 'nav-board', label: '게시판', target: 'board', visible: true },
];

const SECTIONS = [
  {
    id: 'hero', type: 'hero', label: '메인 배너', visible: true,
    title: '오늘 뭐 먹지? 고민은 MenuPick에게!',
    subtitle: '예산·맛·상황·기분을 고르면 나에게 딱 맞는 메뉴 TOP3와 추천 이유를 알려드려요.',
    buttonText: '메뉴 고르러 가기', buttonLink: '#picker', image: '',
  },
  {
    id: 'picker', type: 'picker', label: '메뉴 추천 (조건 필터)', visible: true,
    title: '조건만 고르면 TOP3 추천', subtitle: '예산 · 카테고리 · 맛 · 식사 상황 · 기분을 골라 주세요.',
  },
  {
    id: 'banner', type: 'banner', label: '프로모션 배너', visible: true,
    title: '점심 메뉴 고민 끝! 꿀조합으로 한 끼 완성',
    subtitle: '메뉴 + 사이드 + 음료 조합을 한 번에 확인해 보세요.',
    buttonText: '꿀조합 보기', buttonLink: '#combos', image: '',
  },
  {
    id: 'foods', type: 'foods', label: '메뉴 DB 검색', visible: true,
    title: '메뉴 데이터베이스', subtitle: '이름으로 검색하거나 카테고리별로 모아볼 수 있어요.',
  },
  {
    id: 'combos', type: 'combos', label: '음식·음료 꿀조합', visible: true,
    title: '꿀조합 제안', subtitle: '메뉴와 사이드, 음료를 함께 먹으면 더 맛있는 조합이에요.',
  },
  {
    id: 'cards', type: 'cards', label: 'kcal·가성비 카드', visible: true,
    title: 'kcal · 가성비 카드 만들기', subtitle: '메뉴 카드를 이미지(PNG)로 저장해 친구에게 공유해 보세요.',
  },
  {
    id: 'persona', type: 'persona', label: 'AI 말투 선택', visible: true,
    title: 'AI 말투 고르기', subtitle: '추천 결과를 전달하는 말투(페르소나)를 골라 주세요.',
  },
  {
    id: 'board', type: 'board', label: '게시판·메뉴 제안', visible: true,
    title: '게시판 & 메뉴 제안', subtitle: '공지사항을 확인하고, 먹고 싶은 메뉴를 제안해 주세요. 제안은 관리자 승인 후 공개됩니다.',
  },
];

const FOODS = [
  { id: 'f1', name: '김치찌개', category: '한식', emoji: '🍲', price: 9000, kcal: 480, satiety: 4, tastes: ['매운맛', '짭짤'], situations: ['혼밥', '가족식사', '점심 빠르게'], moods: ['든든하게', '따뜻하게'], desc: '잘 익은 김치와 돼지고기를 넣고 끓인 든든한 찌개.' },
  { id: 'f2', name: '된장찌개', category: '한식', emoji: '🥘', price: 8000, kcal: 420, satiety: 4, tastes: ['담백', '짭짤'], situations: ['혼밥', '가족식사'], moods: ['든든하게', '따뜻하게'], desc: '구수한 된장 베이스의 집밥 같은 찌개.' },
  { id: 'f3', name: '제육볶음 덮밥', category: '한식', emoji: '🍛', price: 9500, kcal: 780, satiety: 5, tastes: ['매운맛', '짭짤'], situations: ['혼밥', '점심 빠르게'], moods: ['든든하게', '스트레스 풀기'], desc: '매콤달콤한 제육을 밥 위에 올린 한 그릇 요리.' },
  { id: 'f4', name: '삼겹살 구이', category: '한식', emoji: '🥓', price: 18000, kcal: 900, satiety: 5, tastes: ['고소', '짭짤'], situations: ['회식', '가족식사', '데이트'], moods: ['스트레스 풀기', '기분전환'], desc: '지글지글 구워 쌈에 싸 먹는 대표 외식 메뉴.' },
  { id: 'f5', name: '비빔밥', category: '한식', emoji: '🥗', price: 9000, kcal: 560, satiety: 3, tastes: ['담백', '새콤'], situations: ['혼밥', '다이어트'], moods: ['가볍게'], desc: '여러 나물과 고추장을 비벼 먹는 영양 밸런스 메뉴.' },
  { id: 'f6', name: '순두부찌개', category: '한식', emoji: '🥣', price: 8500, kcal: 350, satiety: 3, tastes: ['매운맛', '담백'], situations: ['혼밥', '다이어트'], moods: ['가볍게', '따뜻하게'], desc: '부드러운 순두부와 해물로 속이 편한 찌개.' },
  { id: 'f7', name: '후라이드 치킨', category: '기타', emoji: '🍗', price: 18000, kcal: 1100, satiety: 5, tastes: ['고소', '짭짤'], situations: ['야식', '회식'], moods: ['스트레스 풀기', '기분전환'], desc: '바삭한 튀김옷의 정석. 맥주와 찰떡궁합.' },
  { id: 'f8', name: '떡볶이', category: '분식', emoji: '🍢', price: 5000, kcal: 520, satiety: 3, tastes: ['매운맛', '달콤'], situations: ['야식', '혼밥'], moods: ['기분전환'], desc: '쫄깃한 떡과 달콤매콤한 소스의 국민 간식.' },
  { id: 'f9', name: '김밥', category: '분식', emoji: '🍙', price: 4000, kcal: 500, satiety: 4, tastes: ['담백', '고소'], situations: ['혼밥', '점심 빠르게'], moods: ['가볍게'], desc: '한 줄로 든든하게 해결하는 간편식.' },
  { id: 'f10', name: '라볶이', category: '분식', emoji: '🍜', price: 6000, kcal: 600, satiety: 4, tastes: ['매운맛', '달콤'], situations: ['야식', '데이트'], moods: ['기분전환', '든든하게'], desc: '라면과 떡볶이를 함께 즐기는 분식 콤보.' },
  { id: 'f11', name: '짜장면', category: '중식', emoji: '🥡', price: 7000, kcal: 680, satiety: 4, tastes: ['짭짤', '달콤'], situations: ['혼밥', '가족식사'], moods: ['든든하게'], desc: '춘장 소스에 채소를 볶아 면과 비벼 먹는 클래식.' },
  { id: 'f12', name: '짬뽕', category: '중식', emoji: '🍜', price: 8000, kcal: 620, satiety: 4, tastes: ['매운맛', '시원한'], situations: ['혼밥', '회식'], moods: ['시원하게', '따뜻하게'], desc: '해물 육수에 얼큰하게 끓여낸 중식 국물 요리.' },
  { id: 'f13', name: '탕수육', category: '중식', emoji: '🍖', price: 22000, kcal: 950, satiety: 4, tastes: ['새콤', '달콤', '고소'], situations: ['회식', '데이트', '가족식사'], moods: ['기분전환'], desc: '바삭한 튀김에 새콤달콤 소스를 부은 요리.' },
  { id: 'f14', name: '마라탕', category: '중식', emoji: '🌶️', price: 12000, kcal: 720, satiety: 4, tastes: ['매운맛'], situations: ['데이트', '혼밥'], moods: ['스트레스 풀기', '기분전환'], desc: '향신료 가득한 얼얼한 매운맛 국물 요리.' },
  { id: 'f15', name: '초밥 세트', category: '일식', emoji: '🍣', price: 16000, kcal: 450, satiety: 3, tastes: ['담백', '새콤'], situations: ['데이트', '가족식사'], moods: ['가볍게', '기분전환'], desc: '신선한 생선과 초밥으로 구성된 세트.' },
  { id: 'f16', name: '돈카츠 정식', category: '일식', emoji: '🍱', price: 11000, kcal: 850, satiety: 5, tastes: ['고소', '짭짤'], situations: ['혼밥', '점심 빠르게'], moods: ['든든하게', '스트레스 풀기'], desc: '두툼한 돈카츠와 밥, 샐러드가 함께 나오는 정식.' },
  { id: 'f17', name: '라멘', category: '일식', emoji: '🍜', price: 10000, kcal: 680, satiety: 4, tastes: ['짭짤', '고소'], situations: ['혼밥', '야식'], moods: ['따뜻하게', '든든하게'], desc: '진한 육수에 면과 차슈를 올린 일본식 국수.' },
  { id: 'f18', name: '우동', category: '일식', emoji: '🍥', price: 8000, kcal: 480, satiety: 3, tastes: ['담백', '시원한'], situations: ['혼밥', '다이어트'], moods: ['가볍게', '따뜻하게'], desc: '부드러운 면과 깔끔한 가쓰오 국물의 우동.' },
  { id: 'f19', name: '파스타', category: '양식', emoji: '🍝', price: 13000, kcal: 720, satiety: 4, tastes: ['고소', '짭짤'], situations: ['데이트', '혼밥'], moods: ['기분전환'], desc: '크림이나 토마토 소스로 즐기는 대표 양식 면 요리.' },
  { id: 'f20', name: '리조또', category: '양식', emoji: '🥣', price: 14000, kcal: 650, satiety: 4, tastes: ['고소', '담백'], situations: ['데이트'], moods: ['기분전환', '따뜻하게'], desc: '부드럽게 익힌 쌀과 치즈가 어우러진 요리.' },
  { id: 'f21', name: '수제 버거 세트', category: '양식', emoji: '🍔', price: 9000, kcal: 900, satiety: 5, tastes: ['짭짤', '고소'], situations: ['야식', '혼밥'], moods: ['스트레스 풀기'], desc: '패티와 치즈가 가득한 든든한 햄버거 세트.' },
  { id: 'f22', name: '샐러드 볼', category: '양식', emoji: '🥗', price: 11000, kcal: 340, satiety: 2, tastes: ['새콤', '시원한'], situations: ['다이어트', '혼밥'], moods: ['가볍게', '시원하게'], desc: '신선한 채소와 드레싱으로 가볍게 먹는 샐러드.' },
  { id: 'f23', name: '스테이크', category: '양식', emoji: '🥩', price: 28000, kcal: 880, satiety: 5, tastes: ['고소', '짭짤'], situations: ['데이트', '회식'], moods: ['기분전환', '든든하게'], desc: '육즙 가득한 스테이크로 특별한 날을 기념해 보세요.' },
  { id: 'f24', name: '쌀국수', category: '기타', emoji: '🍲', price: 10000, kcal: 470, satiety: 3, tastes: ['담백', '시원한'], situations: ['혼밥', '가족식사'], moods: ['가볍게', '따뜻하게'], desc: '향긋한 허브와 맑은 육수의 베트남 국수.' },
  { id: 'f25', name: '타코', category: '기타', emoji: '🌮', price: 12000, kcal: 550, satiety: 3, tastes: ['매운맛', '새콤'], situations: ['데이트', '혼밥'], moods: ['기분전환'], desc: '매콤한 고기와 신선한 토핑을 또띠아에 싸 먹는 멕시칸 요리.' },
  { id: 'f26', name: '팟타이', category: '기타', emoji: '🍤', price: 11000, kcal: 600, satiety: 4, tastes: ['달콤', '짭짤'], situations: ['혼밥', '데이트'], moods: ['기분전환'], desc: '새콤달콤 땅콩 소스에 볶은 태국식 볶음국수.' },
];

const COMBOS = [
  { id: 'c1', title: '매콤 야식 세트', main: '떡볶이', side: '튀김 모둠', drink: '사이다', emoji: '🌶️', situations: ['야식'], reason: '매운맛 뒤의 청량감으로 입이 개운해져요.' },
  { id: 'c2', title: '치맥 황금비율', main: '후라이드 치킨', side: '무 피클', drink: '맥주 (또는 탄산음료)', emoji: '🍻', situations: ['회식', '야식'], reason: '기름진 맛을 피클의 새콤함이 잡아줘요.' },
  { id: 'c3', title: '데이트 초밥 코스', main: '초밥 세트', side: '따뜻한 우동 국물', drink: '유자 에이드', emoji: '💐', situations: ['데이트'], reason: '차가운 초밥 사이에 따뜻한 국물로 균형을 맞춰요.' },
  { id: 'c4', title: '든든 점심 루틴', main: '김치찌개', side: '계란말이', drink: '보리차', emoji: '🍚', situations: ['혼밥', '점심 빠르게'], reason: '국물과 밥으로 든든하지만 음료는 가볍게 선택했어요.' },
  { id: 'c5', title: '가벼운 다이어트 조합', main: '비빔밥', side: '오이 냉국', drink: '무가당 아이스티', emoji: '🥒', situations: ['다이어트'], reason: '채소 중심이라 열량 부담을 줄일 수 있어요.' },
  { id: 'c6', title: '주말 브런치 조합', main: '파스타', side: '샐러드 볼', drink: '탄산 레몬에이드', emoji: '🍋', situations: ['데이트', '혼밥'], reason: '고소한 면 요리에 상큼한 음료가 잘 어울려요.' },
  { id: 'c7', title: '매콤 짬뽕 + 군만두', main: '짬뽕', side: '군만두', drink: '우롱차', emoji: '🥟', situations: ['혼밥', '회식'], reason: '얼큰한 국물에 고소한 만두로 식사감을 살려요.' },
];

const PERSONAS = [
  { id: 'p1', name: '친절한 요리사', emoji: '👩‍🍳', opener: '오늘 뭐 먹을지 고민이시죠? 제가 골라 드릴게요!', closer: '맛있게 드시고 좋은 하루 보내세요 :)' },
  { id: 'p2', name: '츤데레 셰프', emoji: '😤', opener: '흥, 딱히 당신을 위해 고른 건 아니거든요.', closer: '...배고프면 먹어요. 칭찬은 기대하지 마세요.' },
  { id: 'p3', name: '발랄 마스코트', emoji: '🐰', opener: '와아~! 오늘의 메뉴 발견했어요!!', closer: '냠냠 타임 고고~! 🎉' },
  { id: 'p4', name: '담백한 분석가', emoji: '📊', opener: '입력하신 조건을 분석한 결과 아래 3개를 추천합니다.', closer: '이상입니다. 결정에 도움이 되었기를 바랍니다.' },
];

const POSTS = [
  { title: 'MenuPick 오픈 안내', body: '오늘 뭐 먹지 고민을 줄여 드리는 MenuPick가 오픈했습니다.\n예산, 맛, 상황, 기분을 고르면 TOP3 메뉴와 추천 이유를 확인할 수 있어요.', category: '공지', pinned: 1 },
  { title: '메뉴 제안 게시판 이용 안내', body: '먹고 싶은 메뉴를 제안하면 관리자 검수 후 메뉴 DB에 반영됩니다.\n욕설, 광고성 글은 삭제될 수 있어요.', category: '안내', pinned: 0 },
];

module.exports = { THEME, SITE, NAV, SECTIONS, FOODS, COMBOS, PERSONAS, POSTS };
