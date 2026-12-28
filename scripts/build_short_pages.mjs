// 짧은 링크별 미리보기 페이지 생성: s/<코드>.html
// Firebase 공개 데이터(shortLinks, litters/.../puppies/.../name·photo)만 읽는다. 비밀키 불필요.
import fs from 'node:fs';
import path from 'node:path';

const DB = 'https://goldie-shelter-d6c81-default-rtdb.firebaseio.com';
const OUT = path.resolve('s');
const DESC = '직접 낳아 키운 골든 리트리버 · 사진과 영상으로 만나보세요';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function getJson(p) {
  const r = await fetch(`${DB}/${p}.json`);
  if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
  return r.json();
}
function ogImage(photo) {
  if (typeof photo !== 'string' || !/^https:\/\//.test(photo)) return '';
  // Cloudinary면 미리보기용 크기로 (1200x630, 얼굴 중심 자르기)
  return photo.includes('res.cloudinary.com/') && photo.includes('/upload/')
    ? photo.replace(/\/upload\/(?:[^/]*\/)?(v\d+\/)/, '/upload/c_fill,g_auto,w_1200,h_630,q_auto,f_jpg/$1')
    : photo;
}

// 상세 화면의 "이미지 1"과 같은 규칙: 대표 사진(photo)이 있으면 그것, 없으면 media를 order 순으로 정렬해 첫 이미지
export function firstImage(photo, media) {
  const ok = u => typeof u === 'string' && /^https:\/\//.test(u);
  if (ok(photo)) return photo;
  const list = Object.values(media || {})
    .filter(v => v && ok(v.src) && (v.type || 'image') === 'image')
    .sort((a, b) => (typeof a.order === 'number' ? a.order : 999) - (typeof b.order === 'number' ? b.order : 999));
  return list.length ? list[0].src : '';
}

export function pageHtml(code, l, p, name, photo) {
  const title = name ? `🐶 ${name} · 골디쉼터 분양 프로필` : '🐶 골디쉼터 분양 프로필';
  const img = ogImage(photo);
  const target = `../puppy_profile.html?litter=${encodeURIComponent(l)}&puppy=${encodeURIComponent(p)}`;
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(DESC)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="골디쉼터">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(DESC)}">
<meta property="og:url" content="https://daveheo89.github.io/Goldie/s/${esc(code)}">
${img ? `<meta property="og:image" content="${esc(img)}">\n<meta name="twitter:card" content="summary_large_image">\n` : ''}<meta http-equiv="refresh" content="0; url=${esc(target)}">
</head>
<body style="font-family:sans-serif;text-align:center;padding-top:40vh;color:#475569;">
🐶 프로필을 여는 중이에요… <a href="${esc(target)}">바로 열기</a>
<script>location.replace(${JSON.stringify(target)});</script>
</body>
</html>
`;
}

async function main() {
  const links = (await getJson('shortLinks')) || {};
  fs.mkdirSync(OUT, { recursive: true });
  const keep = new Set();
  let written = 0;
  for (const [code, v] of Object.entries(links)) {
    if (!/^[a-z0-9]{3,8}$/.test(code) || !v || !v.l || !v.p) continue;
    let name = '', photo = '';
    try {
      const base = `litters/${encodeURIComponent(v.l)}/puppies/${encodeURIComponent(v.p)}`;
      const [n, ph, media] = await Promise.all([getJson(`${base}/name`), getJson(`${base}/photo`), getJson(`${base}/media`)]);
      name = n; photo = firstImage(ph, media);
    } catch (e) { console.warn('skip details', code, e.message); }
    const html = pageHtml(code, v.l, v.p, typeof name === 'string' ? name.trim() : '', photo);
    const file = path.join(OUT, `${code}.html`);
    keep.add(`${code}.html`);
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== html) { fs.writeFileSync(file, html); written++; }
  }
  let removed = 0;
  for (const f of fs.readdirSync(OUT)) {
    if (f.endsWith('.html') && !keep.has(f)) { fs.unlinkSync(path.join(OUT, f)); removed++; }
  }
  console.log(`short pages: ${keep.size} total, ${written} written, ${removed} removed`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
