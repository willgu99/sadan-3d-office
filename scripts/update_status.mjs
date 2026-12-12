// 사단 3D 사무실 상태 갱신 (결재-97). 깃허브 Actions가 30분마다 실행한다.
// 노션 04 AI 공용 업무 DB를 읽어 AI별 '건수'만 status.js에 쓴다. 공개 저장소라 업무 이름·내용은 넣지 않는다.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const TOKEN = (process.env.NOTION_TOKEN || '').replace(/[^\x21-\x7e]/g, '');
const DS = '42d55717-5570-81cb-bfc6-000bfd2f7c70';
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
const map = { pickle: '피클', muse: '뮤즈', claude: 'Claude Code', chatgpt: '챗GPT', gurumi: '구르미', keyring: '구르미' };
const crew = {};
for (const [id, name] of Object.entries(map)) {
  const mine = open.filter(r => r.ai === name);
  const prog = mine.filter(r => r.st === '진행 중' || r.st === '대기').length;
  const rev = mine.filter(r => r.st === '검수 대기').length;
  const chk = mine.filter(r => r.st === '확인 필요' || r.uc === '확인 대기').length;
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
