/** 版面最寬 1000 px、以 2 倍解析度匯出，超過這個寬度的像素用不到 */
export const MAX_IMAGE_WIDTH = 2000;

/** 超過這個大小就重新壓縮，避免信件超過 storage.session 的 10 MB 上限 */
export const MAX_IMAGE_BYTES = 1_500_000;

/** 只抓 Gmail 自己會用到的圖片網域，要和 manifest.config.ts 的網站權限一致 */
export function isAllowedImageUrl(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return (
      protocol === 'https:' &&
      (hostname === 'mail.google.com' ||
        hostname.endsWith('.googleusercontent.com') ||
        hostname.endsWith('.gstatic.com'))
    );
  } catch {
    return false;
  }
}

/** 等比例縮到寬度上限以內 */
export function fitWidth(width: number, height: number, max = MAX_IMAGE_WIDTH): { width: number; height: number } {
  if (width <= max) return { width, height };
  return { width: max, height: Math.max(1, Math.round((height * max) / width)) };
}
