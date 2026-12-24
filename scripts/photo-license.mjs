// 표기와 주소가 같은 이용 조건을 가리킬 때만 허용합니다.
export function acceptedCC(name, url) {
  const base = url.replace(/\/deed\.[a-z]{2,3}(?:[-_][a-z]{2,4})?\/?$/i, '/').replace(/\/$/, '');
  const root = 'https://creativecommons.org/';
  if (name === 'CC0') return base === root + 'publicdomain/zero/1.0';
  if (name === 'CC BY-SA 2.0 kr') return base === root + 'licenses/by-sa/2.0/kr';
  const match = /^CC (BY(?:-SA)?) (2\.0|2\.5|3\.0|4\.0)$/.exec(name);
  return !!match && base === root + 'licenses/' + match[1].toLowerCase() + '/' + match[2];
}
