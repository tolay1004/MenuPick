'use strict';
/**
 * 메뉴 추천 엔진 (규칙 기반 점수 계산 · 외부 AI API 미사용)
 *
 * 1) 하드 필터: 예산 상한, 카테고리(선택 시)
 * 2) 점수: 맛 일치(+2/개), 식사 상황(+3), 기분(+2), 가성비(0~5점 가산), 다이어트 시 열량 페널티
 * 3) 후보가 3개 미만이면 하드 필터를 완화하여 TOP3 보장
 * 4) 추천 이유 문장 생성 + 선택한 AI 말투(페르소나)의 오프닝/클로징 문구 적용
 *
 * 가성비 점수(0~100) = 포만감(1~5) × 12 + max(0, (20000 - 가격) / 1000 × 2)
 */

const BUDGET_LIMITS = { low: 10000, mid: 20000, high: Infinity };
const BUDGET_LABEL = { low: '1만 원 이하', mid: '1만~2만 원', high: '2만 원 이상', any: '상관없음' };

function valueScore(food) {
  const raw = food.satiety * 12 + Math.max(0, (20000 - food.price) / 1000) * 2;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

function clampList(v) {
  return Array.isArray(v) ? v.map((x) => String(x).slice(0, 20)) : [];
}

function scoreFood(food, input) {
  const reasons = [];
  let score = 0;

  // 맛
  const tasteHits = input.taste.filter((t) => food.tastes.includes(t));
  if (tasteHits.length) {
    score += tasteHits.length * 2;
    reasons.push(`선택하신 맛(${tasteHits.join(', ')})과 잘 맞아요`);
  }
  // 상황
  if (input.situation && food.situations.includes(input.situation)) {
    score += 3;
    reasons.push(`'${input.situation}' 상황에 어울리는 메뉴예요`);
  }
  // 기분
  if (input.mood && food.moods.includes(input.mood)) {
    score += 2;
    reasons.push(`지금 기분('${input.mood}')에 맞는 메뉴예요`);
  }
  // 가성비
  const value = valueScore(food);
  score += value / 20;
  if (value >= 70) reasons.push(`가성비 점수 ${value}점으로 높은 편이에요`);
  // 다이어트: 열량 페널티 / 보너스
  if (input.situation === '다이어트' || input.mood === '가볍게') {
    if (food.kcal <= 500) { score += 2; reasons.push(`약 ${food.kcal}kcal로 가볍게 드시기 좋아요`); }
    else if (food.kcal >= 800) score -= 2;
  }
  // 예산 여유
  const limit = BUDGET_LIMITS[input.budget];
  if (limit !== undefined && limit !== Infinity) reasons.push(`예산 안(약 ${food.price.toLocaleString('ko-KR')}원)에서 드실 수 있어요`);
  else reasons.push(`약 ${food.price.toLocaleString('ko-KR')}원, ${food.kcal}kcal`);

  return { score: Math.round(score * 100) / 100, reasons, value, tasteHits };
}

function recommend(foods, personas, rawInput) {
  const input = {
    budget: BUDGET_LIMITS[rawInput.budget] !== undefined ? rawInput.budget : 'any',
    category: typeof rawInput.category === 'string' && rawInput.category ? rawInput.category : 'all',
    taste: clampList(rawInput.taste),
    situation: String(rawInput.situation || '').slice(0, 20),
    mood: String(rawInput.mood || '').slice(0, 20),
    persona: String(rawInput.persona || ''),
  };
  const visible = foods.filter((f) => f.visible !== false);

  const passesHard = (f, strict) => {
    const limit = BUDGET_LIMITS[input.budget];
    if (f.price > limit) return false;
    if (strict && input.category !== 'all' && f.category !== input.category) return false;
    return true;
  };

  let pool = visible.filter((f) => passesHard(f, true));
  let relaxed = false;
  if (pool.length < 3) {
    pool = visible.filter((f) => passesHard(f, false));
    relaxed = true;
  }
  if (pool.length < 3) {
    pool = visible.slice();
    relaxed = true;
  }

  const ranked = pool
    .map((f) => ({ food: f, ...scoreFood(f, input) }))
    .sort((a, b) => b.score - a.score || b.value - a.value || a.food.price - b.food.price)
    .slice(0, 3);

  const persona = personas.find((p) => p.id === input.persona) || personas[0] || { opener: '', closer: '', name: '' };

  const top = ranked.map((r, i) => ({
    rank: i + 1,
    id: r.food.id,
    name: r.food.name,
    category: r.food.category,
    emoji: r.food.emoji,
    image: r.food.image || '',
    price: r.food.price,
    kcal: r.food.kcal,
    satiety: r.food.satiety,
    value: r.value,
    score: r.score,
    desc: r.food.desc,
    reasons: r.reasons.slice(0, 4),
    summary: `${i + 1}위 ${r.food.name} — ${r.reasons[0] || '균형 잡힌 선택이에요'}.`,
  }));

  const summary = top.length
    ? `${persona.opener || ''} 1순위 추천: ${top[0].name} (${top[0].price.toLocaleString('ko-KR')}원). ${persona.closer || ''}`.trim()
    : '조건에 맞는 메뉴를 찾지 못했어요. 필터를 조금 넓혀 보세요.';

  return {
    input: { ...input, budgetLabel: BUDGET_LABEL[input.budget] || BUDGET_LABEL.any },
    relaxed,
    candidates: pool.length,
    persona: { id: persona.id, name: persona.name, emoji: persona.emoji },
    summary,
    top,
    method: '규칙 기반 점수 계산 (외부 AI 모델 미사용)',
  };
}

module.exports = { recommend, valueScore, BUDGET_LABEL };
