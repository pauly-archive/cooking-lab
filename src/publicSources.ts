/**
 * 공개 레시피 출처 정보와 ID 규칙
 *
 * 레시피 본문은 크기가 커서 publicRecipes.ts 에서 따로 불러옵니다. 첫 화면에 필요한 출처 정보만 여기에 둡니다.
 * 값은 각 자료 파일의 source 와 같아야 하며 publicRecipes.test.ts 가 확인합니다.
 */
export const PUBLIC_SOURCE = {
  name: '식품의약품안전처 조리식품의 레시피 DB',
  url: 'https://www.data.go.kr/data/15060073/openapi.do',
  license: '공공데이터포털 이용허락범위 제한 없음',
};
export const NIH_SOURCE = {
  name: '미국 국립심장폐혈액연구소 NHLBI',
  url: 'https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes',
  license: 'Public domain',
};
export const PUBLIC_SOURCES = [PUBLIC_SOURCE, NIH_SOURCE];
export const isPublicId = (id: string) => id.startsWith('mfds-') || id.startsWith('nih-');
