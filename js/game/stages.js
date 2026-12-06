/* 🏁 단지 미션 — 미니게임 3개를 1단계 → 2단계 → 3단계로 깨요.
   목표를 넘기면 그 단계 클리어 → 다음 단계가 열려요. 3단계까지 다 깨면 "친구에게 보내기" 카드.
   기록은 이 휴대폰(localStorage)에 · 계정으로 로그인했으면 서버에도 (js/game/save.js). 친구가 보낸 도전장 링크(?play=게임)로 들어오면 그 게임은 바로 열려요. */
import { store } from './ui.js';

export const STAGES = [
  { id: 'parcel', no: 1, emoji: '📦', title: '택배 배달', place: 'guard', where: '경비실', goal: 60, goalText: '60점 넘기기', unit: '점' },
  { id: 'recycle', no: 2, emoji: '♻️', title: '분리수거', place: 'recycle', where: '분리수거장', goal: 100, goalText: '100점 넘기기', unit: '점' },
  { id: 'cats', no: 3, emoji: '🐈', title: '길고양이 찾기', place: 'park', where: '공원 · 단지 곳곳', goal: 5, goalText: '고양이 5마리 이상 찾기', unit: '마리' }
];
export const stageOf = id => STAGES.find(s => s.id === id) || null;
export const nextStage = id => { const s = stageOf(id); return s ? STAGES[s.no] || null : null; };

const KEY = 'stage.clear';
const opened = new Set();   // 도전장 링크로 이번에만 연 게임
const read = () => { const v = store.get(KEY, {}); return v && typeof v === 'object' ? v : {}; };

export const stages = {
  cleared: id => !!read()[id],
  clearedCount: () => STAGES.filter(s => read()[s.id]).length,
  allClear: () => STAGES.every(s => read()[s.id]),
  // 앞 단계를 깼거나(1단계는 늘 열려 있어요) 도전장 링크로 들어왔으면 열려 있어요
  unlocked(id){ const s = stageOf(id); if (!s) return false; if (s.no === 1 || opened.has(id)) return true; return !!read()[STAGES[s.no - 2].id]; },
  open(id){ if (stageOf(id)) opened.add(id); },
  // 클리어 기록 → 이번에 처음 깼으면 true
  markClear(id){ const v = read(); if (v[id]) return false; v[id] = Date.now(); store.set(KEY, v); return true; },
  // 이번 판이 목표를 넘었는지 (value = 점수 또는 찾은 수)
  passed(id, value){ const s = stageOf(id); return !!s && value >= s.goal; }
};
