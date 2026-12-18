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
  { id: 'f27', name: '갈비탕', category: '한식', emoji: '🍲', price: 14000, kcal: 620, satiety: 5, tastes: ['담백', '짭짤'], situations: ['가족식사', '회식'], moods: ['든든하게', '따뜻하게'], desc: '진한 사골 육수에 갈비를 넣어 끓인 보양식.' },
  { id: 'f28', name: '설렁탕', category: '한식', emoji: '🥣', price: 11000, kcal: 480, satiety: 4, tastes: ['담백', '짭짤'], situations: ['혼밥', '가족식사'], moods: ['따뜻하게', '든든하게'], desc: '뽀얀 소 사골 국물에 고기와 밥을 말아 먹는 국밥.' },
  { id: 'f29', name: '육개장', category: '한식', emoji: '🥘', price: 10000, kcal: 520, satiety: 4, tastes: ['매운맛', '짭짤'], situations: ['혼밥', '점심 빠르게'], moods: ['따뜻하게', '든든하게'], desc: '고춧가루 양념에 고사리와 소고기를 넣은 얼큰한 국.' },
  { id: 'f30', name: '닭갈비', category: '한식', emoji: '🍗', price: 15000, kcal: 760, satiety: 5, tastes: ['매운맛', '달콤'], situations: ['데이트', '회식', '가족식사'], moods: ['기분전환', '스트레스 풀기'], desc: '고추장 양념 닭고기를 철판에 볶아 떡과 함께 먹는 요리.' },
  { id: 'f31', name: '보쌈 정식', category: '한식', emoji: '🥬', price: 22000, kcal: 700, satiety: 5, tastes: ['담백', '짭짤'], situations: ['회식', '가족식사'], moods: ['든든하게', '기분전환'], desc: '삶은 수육을 배추김치, 쌈장과 함께 싸 먹는 정식.' },
  { id: 'f32', name: '콩나물국밥', category: '한식', emoji: '🍚', price: 7000, kcal: 380, satiety: 3, tastes: ['담백', '시원한'], situations: ['혼밥', '다이어트'], moods: ['가볍게', '따뜻하게'], desc: '아삭한 콩나물과 뚝배기 국물로 속을 풀어 주는 국밥.' },
  { id: 'f33', name: '칼국수', category: '한식', emoji: '🍜', price: 8000, kcal: 520, satiety: 4, tastes: ['담백', '짭짤'], situations: ['혼밥', '가족식사'], moods: ['따뜻하게', '든든하게'], desc: '손으로 썬 면을 멸치 육수에 끓여 낸 칼국수.' },
  { id: 'f34', name: '냉면', category: '한식', emoji: '🥗', price: 11000, kcal: 480, satiety: 3, tastes: ['새콤', '시원한'], situations: ['혼밥', '가족식사'], moods: ['시원하게', '가볍게'], desc: '차가운 육수에 메밀면과 삶은 달걀을 올린 여름 별미.' },
  { id: 'f35', name: '부대찌개', category: '한식', emoji: '🍲', price: 14000, kcal: 740, satiety: 5, tastes: ['매운맛', '짭짤'], situations: ['가족식사', '회식', '야식'], moods: ['든든하게', '기분전환'], desc: '햄과 소시지, 라면 사리를 넣고 얼큰하게 끓인 찌개.' },
  { id: 'f36', name: '불고기 정식', category: '한식', emoji: '🥩', price: 16000, kcal: 690, satiety: 4, tastes: ['달콤', '짭짤'], situations: ['가족식사', '데이트'], moods: ['든든하게', '기분전환'], desc: '간장 양념 소고기를 달콤하게 볶아 밥과 함께 먹는 정식.' },
  { id: 'f37', name: '감자탕', category: '한식', emoji: '🥔', price: 19000, kcal: 900, satiety: 5, tastes: ['매운맛', '짭짤'], situations: ['회식', '야식'], moods: ['스트레스 풀기', '든든하게'], desc: '등뼈와 감자를 얼큰한 국물에 푹 끓인 해장 요리.' },
  { id: 'f38', name: '비빔국수', category: '한식', emoji: '🍝', price: 8000, kcal: 460, satiety: 3, tastes: ['매운맛', '새콤'], situations: ['혼밥', '점심 빠르게'], moods: ['가볍게', '기분전환'], desc: '새콤달콤 고추장 양념에 국수와 채소를 비벼 먹는 여름 메뉴.' },
  { id: 'f39', name: '마파두부 덮밥', category: '중식', emoji: '🍛', price: 10000, kcal: 610, satiety: 4, tastes: ['매운맛', '짭짤'], situations: ['혼밥', '점심 빠르게'], moods: ['든든하게', '따뜻하게'], desc: '얼얼한 두반장 소스의 두부와 다진 고기를 밥에 올린 덮밥.' },
  { id: 'f40', name: '볶음밥', category: '중식', emoji: '🍚', price: 8000, kcal: 640, satiety: 4, tastes: ['짭짤', '고소'], situations: ['혼밥', '가족식사', '점심 빠르게'], moods: ['든든하게'], desc: '고슬고슬하게 볶은 밥에 계란과 채소를 넣은 간단한 한 끼.' },
  { id: 'f41', name: '깐풍기', category: '중식', emoji: '🍗', price: 20000, kcal: 880, satiety: 4, tastes: ['매운맛', '달콤', '새콤'], situations: ['회식', '데이트', '야식'], moods: ['기분전환', '스트레스 풀기'], desc: '바삭한 닭튀김을 간장, 식초 소스에 버무린 중식 요리.' },
  { id: 'f42', name: '유산슬', category: '중식', emoji: '🍄', price: 23000, kcal: 520, satiety: 3, tastes: ['담백', '짭짤'], situations: ['데이트', '가족식사'], moods: ['가볍게', '기분전환'], desc: '해산물과 버섯, 채소를 전분 소스에 볶은 고급 중식 요리.' },
  { id: 'f43', name: '양장피', category: '중식', emoji: '🥒', price: 25000, kcal: 480, satiety: 3, tastes: ['새콤', '시원한'], situations: ['회식', '데이트'], moods: ['가볍게', '시원하게'], desc: '잡채와 해산물을 겨자 소스에 곁들인 시원한 전채 요리.' },
  { id: 'f44', name: '고추잡채', category: '중식', emoji: '🫑', price: 17000, kcal: 700, satiety: 4, tastes: ['매운맛', '짭짤'], situations: ['가족식사', '회식'], moods: ['든든하게', '기분전환'], desc: '돼지고기와 고추, 죽순을 볶아 밥과 먹는 요리.' },
  { id: 'f45', name: '규동', category: '일식', emoji: '🍚', price: 9000, kcal: 690, satiety: 4, tastes: ['달콤', '짭짤'], situations: ['혼밥', '점심 빠르게'], moods: ['든든하게', '가볍게'], desc: '달달한 간장 소고기를 양파와 함께 밥에 올린 일본식 덮밥.' },
  { id: 'f46', name: '가라아게 정식', category: '일식', emoji: '🍗', price: 12000, kcal: 820, satiety: 5, tastes: ['고소', '짭짤'], situations: ['혼밥', '야식'], moods: ['스트레스 풀기', '든든하게'], desc: '간장 양념 닭 튀김을 밥, 된장국과 함께 먹는 정식.' },
  { id: 'f47', name: '연어 덮밥', category: '일식', emoji: '🐟', price: 13000, kcal: 520, satiety: 4, tastes: ['담백', '고소'], situations: ['혼밥', '다이어트'], moods: ['가볍게', '기분전환'], desc: '신선한 연어 회를 밥 위에 올리고 간장 소스를 곁들인 덮밥.' },
  { id: 'f48', name: '일본식 카레', category: '일식', emoji: '🍛', price: 9000, kcal: 710, satiety: 4, tastes: ['달콤', '짭짤'], situations: ['혼밥', '가족식사'], moods: ['든든하게', '따뜻하게'], desc: '부드럽고 달콤한 카레 소스를 밥에 얹은 대표 일식 카레.' },
  { id: 'f49', name: '소바', category: '일식', emoji: '🍜', price: 9000, kcal: 430, satiety: 3, tastes: ['담백', '시원한'], situations: ['혼밥', '다이어트'], moods: ['가볍게', '시원하게'], desc: '메밀면을 차가운 간장 장국에 찍어 먹는 깔끔한 면 요리.' },
  { id: 'f50', name: '샤브샤브', category: '일식', emoji: '🫕', price: 22000, kcal: 560, satiety: 4, tastes: ['담백', '시원한'], situations: ['가족식사', '데이트', '회식'], moods: ['따뜻하게', '가볍게'], desc: '얇게 썬 고기와 채소를 육수에 살짝 익혀 소스에 찍어 먹는 요리.' },
  { id: 'f51', name: '오코노미야키', category: '일식', emoji: '🥞', price: 12000, kcal: 650, satiety: 4, tastes: ['짭짤', '달콤'], situations: ['데이트', '가족식사'], moods: ['기분전환', '든든하게'], desc: '양배추 반죽에 해물이나 고기를 넣어 구운 일본식 부침개.' },
  { id: 'f52', name: '피자 (한 판)', category: '양식', emoji: '🍕', price: 18000, kcal: 1200, satiety: 5, tastes: ['짭짤', '고소'], situations: ['가족식사', '야식', '회식'], moods: ['기분전환', '든든하게'], desc: '치즈가 듬뿍 올라간 도우 피자. 여럿이 나눠 먹기 좋아요.' },
  { id: 'f53', name: '오므라이스', category: '양식', emoji: '🍳', price: 10000, kcal: 640, satiety: 4, tastes: ['달콤', '짭짤'], situations: ['혼밥', '가족식사'], moods: ['든든하게', '기분전환'], desc: '볶음밥을 계란 지단으로 감싸 케첩 소스를 올린 요리.' },
  { id: 'f54', name: '함박스테이크', category: '양식', emoji: '🥩', price: 14000, kcal: 760, satiety: 5, tastes: ['짭짤', '고소'], situations: ['혼밥', '데이트', '가족식사'], moods: ['든든하게', '기분전환'], desc: '다진 고기를 동그랗게 구워 데미글라스 소스를 올린 메뉴.' },
  { id: 'f55', name: '봉골레 파스타', category: '양식', emoji: '🍝', price: 15000, kcal: 610, satiety: 4, tastes: ['고소', '담백'], situations: ['데이트', '혼밥'], moods: ['기분전환', '가볍게'], desc: '바지락과 마늘, 올리브유로 맛을 낸 깔끔한 파스타.' },
  { id: 'f56', name: '까르보나라', category: '양식', emoji: '🍝', price: 13000, kcal: 800, satiety: 5, tastes: ['고소', '짭짤'], situations: ['데이트', '혼밥'], moods: ['든든하게', '기분전환'], desc: '베이컨과 계란, 치즈로 크리미하게 만든 로마식 파스타.' },
  { id: 'f57', name: '클럽 샌드위치', category: '양식', emoji: '🥪', price: 9000, kcal: 480, satiety: 3, tastes: ['고소', '담백'], situations: ['혼밥', '점심 빠르게'], moods: ['가볍게'], desc: '닭고기, 베이컨, 채소를 세 겹으로 쌓은 샌드위치.' },
  { id: 'f58', name: '수프와 빵 세트', category: '양식', emoji: '🥖', price: 9000, kcal: 420, satiety: 3, tastes: ['담백', '고소'], situations: ['혼밥', '데이트'], moods: ['따뜻하게', '가볍게'], desc: '따뜻한 크림수프와 바삭한 바게트를 함께 먹는 가벼운 세트.' },
  { id: 'f59', name: '순대', category: '분식', emoji: '🌭', price: 6000, kcal: 450, satiety: 3, tastes: ['짭짤', '고소'], situations: ['야식', '혼밥'], moods: ['기분전환', '따뜻하게'], desc: '선지와 당면을 넣어 찐 순대에 초간장을 찍어 먹는 간식.' },
  { id: 'f60', name: '튀김 모둠', category: '분식', emoji: '🍤', price: 7000, kcal: 560, satiety: 3, tastes: ['고소', '짭짤'], situations: ['야식', '혼밥'], moods: ['기분전환'], desc: '야채와 새우, 오징어를 바삭하게 튀겨 낸 분식 간식.' },
  { id: 'f61', name: '어묵 꼬치', category: '분식', emoji: '🍢', price: 3000, kcal: 220, satiety: 2, tastes: ['짭짤', '담백'], situations: ['야식', '혼밥'], moods: ['가볍게', '따뜻하게'], desc: '따뜻한 어묵 국물과 꼬치 어묵을 가볍게 즐기는 간식.' },
  { id: 'f62', name: '주먹밥 세트', category: '분식', emoji: '🍙', price: 5000, kcal: 380, satiety: 3, tastes: ['짭짤', '고소'], situations: ['혼밥', '점심 빠르게'], moods: ['가볍게'], desc: '참치, 김 등을 넣어 뭉친 주먹밥 두 개에 국물을 곁들인 세트.' },
  { id: 'f63', name: '핫도그', category: '분식', emoji: '🌭', price: 4000, kcal: 420, satiety: 3, tastes: ['고소', '짭짤'], situations: ['야식', '혼밥'], moods: ['기분전환'], desc: '튀긴 옷을 입힌 소시지와 치즈 핫도그.' },
  { id: 'f64', name: '닭꼬치', category: '기타', emoji: '🍢', price: 4000, kcal: 350, satiety: 2, tastes: ['짭짤', '달콤'], situations: ['야식', '혼밥'], moods: ['기분전환', '가볍게'], desc: '숯불에 구운 닭고기 꼬치를 간장 양념으로 마무리한 간식.' },
  { id: 'f65', name: '나시고랭', category: '기타', emoji: '🍛', price: 11000, kcal: 690, satiety: 4, tastes: ['매운맛', '짭짤'], situations: ['혼밥', '점심 빠르게'], moods: ['든든하게', '기분전환'], desc: '인도네시아식 볶음밥에 달걀프라이와 새콤한 오이를 곁들인 메뉴.' },
  { id: 'f66', name: '포케 볼', category: '기타', emoji: '🥗', price: 13000, kcal: 480, satiety: 4, tastes: ['고소', '담백'], situations: ['다이어트', '혼밥'], moods: ['가볍게', '시원하게'], desc: '연어와 아보카도, 채소를 밥 위에 올린 하와이식 샐러드 덮밥.' },
  { id: 'f67', name: '훠궈 (1인분)', category: '기타', emoji: '🫕', price: 18000, kcal: 760, satiety: 4, tastes: ['매운맛', '짭짤'], situations: ['회식', '데이트', '가족식사'], moods: ['스트레스 풀기', '따뜻하게'], desc: '얼큰한 육수에 고기와 채소를 데쳐 먹는 중국식 샤브샤브.' },
  { id: 'f68', name: '커리 라이스', category: '기타', emoji: '🍛', price: 10000, kcal: 720, satiety: 4, tastes: ['매운맛', '달콤'], situations: ['혼밥', '점심 빠르게'], moods: ['든든하게', '따뜻하게'], desc: '향신료를 넣은 진한 커리 소스를 밥과 함께 먹는 한 그릇.' },
  { id: 'f69', name: '월남쌈', category: '기타', emoji: '🥬', price: 19000, kcal: 420, satiety: 3, tastes: ['새콤', '시원한'], situations: ['다이어트', '데이트', '가족식사'], moods: ['가볍게', '시원하게'], desc: '라이스페이퍼에 고기와 채소, 면을 넣어 말아 먹는 베트남 요리.' },
  { id: 'f70', name: '버섯 리조또 샐러드', category: '기타', emoji: '🍄', price: 12000, kcal: 380, satiety: 3, tastes: ['담백', '고소'], situations: ['다이어트', '혼밥'], moods: ['가볍게'], desc: '버섯과 채소를 듬뿍 넣은 가벼운 샐러드 한 접시.' },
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
