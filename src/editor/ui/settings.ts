import { DEFAULT_SETTINGS, applySettings, type Settings } from '../render';

// v2：移除卡片主題、寬度改為 640／820／1000，舊設定不沿用
const SETTINGS_KEY = 'settings-v2';
const THEMES: Settings['theme'][] = ['paper', 'dark', 'gmail'];
const WIDTHS = [640, 820, 1000];

/** 主題、寬度與顯示選項，會記在本機 */
export class SettingsPanel {
  current: Settings = { ...DEFAULT_SETTINGS };
  private saved: Settings = { ...DEFAULT_SETTINGS };
  private frame: HTMLElement;
  private onChange: () => void;

  constructor(frame: HTMLElement, onChange: () => void) {
    this.frame = frame;
    this.onChange = onChange;
    document.querySelectorAll<HTMLInputElement>('input[name="theme"]').forEach((i) =>
      i.addEventListener('change', () => this.update({ theme: i.value as Settings['theme'] })),
    );
    document.querySelectorAll<HTMLInputElement>('input[name="width"]').forEach((i) =>
      i.addEventListener('change', () => this.update({ width: Number(i.value) })),
    );
    document.querySelectorAll<HTMLInputElement>('input[name="paged"]').forEach((i) =>
      i.addEventListener('change', () => this.update({ paged: i.value === '1' })),
    );
    document.querySelectorAll<HTMLInputElement>('input[data-opt]').forEach((i) =>
      i.addEventListener('change', () => this.update({ [i.dataset.opt!]: i.checked })),
    );
  }

  async load(): Promise<void> {
    const stored = (await chrome.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY] as Partial<Settings> | undefined;
    this.saved = { ...DEFAULT_SETTINGS, ...stored };
    if (!THEMES.includes(this.saved.theme)) this.saved.theme = DEFAULT_SETTINGS.theme;
    if (!WIDTHS.includes(this.saved.width)) this.saved.width = DEFAULT_SETTINGS.width;
    this.apply({ ...this.saved });
  }

  /** 只套用在這封信，不記住 */
  override(patch: Partial<Settings>): void {
    this.apply({ ...this.current, ...patch });
  }

  private update(patch: Partial<Settings>): void {
    this.saved = { ...this.saved, ...patch };
    chrome.storage.local.set({ [SETTINGS_KEY]: this.saved });
    this.apply({ ...this.current, ...patch });
  }

  private apply(next: Settings): void {
    this.current = next;
    applySettings(this.frame, next);
    const check = (name: string, value: string) => {
      const input = document.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`);
      if (input) input.checked = true;
    };
    check('theme', next.theme);
    check('width', String(next.width));
    check('paged', next.paged ? '1' : '0');
    document.querySelectorAll<HTMLInputElement>('input[data-opt]').forEach((i) => {
      i.checked = Boolean(next[i.dataset.opt as keyof Settings]);
    });
    this.onChange();
  }
}
