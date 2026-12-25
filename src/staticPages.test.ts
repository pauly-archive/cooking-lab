import { describe, expect, it } from 'vitest';
import { PUBLIC_RECIPES } from './publicRecipes';
import { routePages, routesManifest, staticPages } from './staticPages';

// 라우터 경로는 App.tsx 원문에서 읽습니다
const appSource = Object.values(import.meta.glob<string>('./App.tsx', { query: '?raw', import: 'default', eager: true }))[0] ?? '';

describe('미리 만드는 주소', () => {
  it('App.tsx 의 경로를 빠짐없이 다룹니다', () => {
    const paths = [...appSource.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '/' && p !== '*');
    expect(Object.keys(routePages()).sort()).toEqual([...new Set(paths)].sort());
  });
  it('매개변수가 없는 경로는 그 주소를 만들고 공개 레시피는 레시피마다 주소를 만듭니다', () => {
    for (const [path, pages] of Object.entries(routePages())) if (!path.includes(':')) expect(pages).toEqual([path.slice(1)]);
    const pages = staticPages();
    expect(pages).toContain('dishes');
    expect(pages).toContain('r/wb-pad-thai');
    expect(pages.filter((p) => p.startsWith('r/'))).toHaveLength(PUBLIC_RECIPES.length);
    expect(new Set(pages).size).toBe(pages.length);
  });
  it('주간 링크 점검용 경로 목록은 첫 화면과 미리 만드는 주소를 빠짐없이 담고 빌드마다 같습니다', () => {
    const m = routesManifest();
    expect(m.app).toBe('cooking-lab');
    expect(m.routes[0]).toBe('');
    expect(m.routes.slice(1)).toEqual(staticPages());
    expect(m.routes).toContain('status');
    expect(m.routes.every((r) => !r.endsWith('/') && !r.startsWith('/'))).toBe(true);
    expect(new Set(m.routes).size).toBe(m.routes.length);
    expect(JSON.stringify(routesManifest())).toBe(JSON.stringify(m));
    expect(Object.keys(m)).toEqual(['app', 'routes']);
  });
});
