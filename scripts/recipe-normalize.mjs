// COOKRCP01 한 건을 앱의 레시피 모양으로 바꿉니다. 원문 글자는 고치지 않고 번호와 끝의 표시 글자만 정리합니다.

/** "연두부 75g(3/4모)" → { name, amount, unit, note } */
export function parseItem(raw) {
  const s = raw.trim().replace(/\s+/g, ' ');
  if (!s) return null;
  const m = s.match(/^(.+?)\s*(\d+(?:\.\d+)?)\s*(g|kg|ml|mL|L|개|큰술|작은술|컵|장|쪽|줄기|마리|모|대|알|봉지|cm)\s*(\(.*\))?\s*$/);
  if (m) return { name: m[1].trim(), amount: Number(m[2]), unit: m[3], note: m[4] ? m[4].slice(1, -1) : '' };
  return { name: s, amount: null, unit: '', note: '' };
}

const HEADER = /^(\[.*\]|[●·•\-]?\s*[^,:]{1,12}\s*:?\s*)$/;

export function parseParts(text, title) {
  const out = [];
  for (let line of String(text ?? '').split('\n')) {
    line = line.trim().replace(/^\[[^\]]*\]\s*/, '');
    if (!line) continue;
    // "●양념장 : 고춧가루 4g, ..." 처럼 묶음 이름이 앞에 붙은 줄
    const group = line.match(/^[●·•]?\s*([^,:]{1,15})\s*:\s*(.*)$/);
    let body = line;
    if (group) body = group[2];
    if (!body || (!body.includes(',') && HEADER.test(body) && !/\d/.test(body))) continue;
    if (body.replace(/\s/g, '') === title.replace(/\s/g, '')) continue;
    for (const piece of body.split(/,(?![^()]*\))/)) {
      const it = parseItem(piece);
      if (it && it.name !== '약간' && it.name.length <= 30) out.push(it);
    }
  }
  return out;
}

export function cleanStep(s) {
  return String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\d+\.\s*/, '')
    .replace(/[a-z]$/, '')
    .trim();
}

const num = (v) => (v === '' || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));

export function normalize(row) {
  const title = String(row.RCP_NM ?? '').trim();
  if (!title) return null;
  const steps = [];
  for (let i = 1; i <= 20; i++) {
    const s = cleanStep(row[`MANUAL${String(i).padStart(2, '0')}`]);
    if (s) steps.push(s);
  }
  return {
    id: `mfds-${row.RCP_SEQ}`,
    title,
    category: String(row.RCP_PAT2 ?? '').trim(),
    method: String(row.RCP_WAY2 ?? '').trim(),
    servings: 1,
    ingredients: parseParts(row.RCP_PARTS_DTLS, title),
    steps,
    tip: String(row.RCP_NA_TIP ?? '').trim(),
    nutrition: { kcal: num(row.INFO_ENG), carb: num(row.INFO_CAR), protein: num(row.INFO_PRO), fat: num(row.INFO_FAT), sodium: num(row.INFO_NA) },
  };
}
