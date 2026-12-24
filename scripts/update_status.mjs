// 사단 3D 사무실 상태 갱신 (결재-97). 깃허브 Actions가 30분마다 실행한다.
// 노션 04 AI 공용 업무 DB를 읽어 AI별 '건수'만 status.js에 쓴다. 공개 저장소라 업무 이름·내용은 넣지 않는다.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const TOKEN = (process.env.NOTION_TOKEN || '').replace(/[^\x21-\x7e]/g, '');
const DS = '4380ba1e-5cd1-81bb-b9f7-000b9e856883';
if (!TOKEN) { console.log('NOTION_TOKEN 없음 - 건너뜀'); process.exit(0); }
const val = p => !p ? '' : (p.select?.name ?? p.status?.name ?? '');
async function query(cursor) {
  const r = await fetch(`https://api.notion.com/v1/data_sources/${DS}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' },
    body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
  });
  if (!r.ok) throw new Error(`노션 조회 실패 ${r.status}`);
  return r.json();
}
const rows = [];
let cur;
do { const j = await query(cur); for (const p of j.results) rows.push({ ai: val(p.properties['담당 AI']), st: val(p.properties['상태']), uc: val(p.properties['사용자 확인']) }); cur = j.has_more ? j.next_cursor : null; } while (cur);
const open = rows.filter(r => r.st !== '완료' && r.st !== '취소');
// 왼쪽 id 는 index.html 의 CREW 와, 오른쪽 이름은 04 DB '담당 AI' 선택지와 같아야 한다(클릭은 04 DB에 없어 늘 0).
const map = { pickle: ['피클'], muse: ['뮤즈'], claude: ['클로드', 'Claude Code'], cloud: ['클로드예약', 'Claude 클라우드'], duet: ['듀엣'], bird: ['버드'], instinct: ['인스팅트'], chatgpt: ['챗GPT'], codex: ['Codex'], gurumi: ['구르미'], click: ['클릭'] };
const crew = {};
for (const [id, names] of Object.entries(map)) {
  const mine = open.filter(r => names.includes(r.ai));
  // 한 업무는 한 번만 센다: 캡틴 확인 > 검수 대기 > 진행
  const needs = r => r.st === '확인 필요' || r.uc === '확인 대기';
  const chk = mine.filter(needs).length;
  const rev = mine.filter(r => !needs(r) && r.st === '검수 대기').length;
  const prog = mine.length - chk - rev;
  const parts = [];
  if (prog) parts.push(`진행 중 ${prog}건`); if (rev) parts.push(`검수 대기 ${rev}건`); if (chk) parts.push(`캡틴 확인 필요 ${chk}건`);
  const doing = parts.length ? parts.join(' · ') + '이에요.' : '지금 맡은 일이 없어요. 부르시면 바로 투입돼요.';
  const report = chk ? `캡틴 확인이 필요한 건이 ${chk}건 있어요. 노션 04 DB에서 봐 주세요.` : rev ? `검수 대기 ${rev}건을 올려 두었어요.` : prog ? `진행 중인 일 ${prog}건을 계속하고 있어요.` : '새로 보고할 건 없어요.';
  crew[id] = { doing, report, alert: chk > 0, open: prog, review: rev, check: chk };
}
const captain = open.filter(r => r.ai === '캡틴').length;
// 건수가 바뀐 때만 파일을 고친다(커밋이 30분마다 쌓이지 않게).
const body = JSON.stringify({ captain, crew });
if (existsSync('status.js')) {
  try { const old = JSON.parse(readFileSync('status.js', 'utf8').replace(/^window\.SADAN_STATUS = /, '').replace(/;\s*$/, '')); if (JSON.stringify({ captain: old.captain, crew: old.crew }) === body) { console.log('변화 없음'); process.exit(0); } } catch {}
}
const kst = new Date(Date.now() + 9 * 3600e3).toISOString();
const updated = `${kst.slice(5, 10)} ${kst.slice(11, 16)}`;
writeFileSync('status.js', `window.SADAN_STATUS = ${JSON.stringify({ updated, captain, crew })};\n`);
console.log(`status.js 갱신 ${updated} (전체 ${rows.length}행, 열린 일 ${open.length}건)`);
