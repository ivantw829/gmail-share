const CSS_URL = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi;

/** 列出樣式字串裡所有 url() 的網址 */
export function cssUrls(css: string): string[] {
  return [...css.matchAll(CSS_URL)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
}

/** 逐一替換樣式字串裡的 url()，回傳 null 代表移除這張圖 */
export function replaceCssUrls(css: string, replace: (url: string) => string | null): string {
  return css.replace(CSS_URL, (_all, a?: string, b?: string, c?: string) => {
    const next = replace(a ?? b ?? c ?? '');
    return next ? `url("${next}")` : 'none';
  });
}
