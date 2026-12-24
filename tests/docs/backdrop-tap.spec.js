import { test, expect } from '@playwright/test';

for (const kind of ['modal', 'drawer', 'gallery']) {
  test(kind + ' backdrop does not activate underlying content', async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, hasTouch: true, isMobile: true, viewport: { width: 390, height: 790 }, reducedMotion: 'reduce' });
    try {
      await page.goto('/site-dist/');
      let trigger;
      if (kind === 'modal') trigger = page.getByRole('button', { name: /Открыть модалку/ });
      if (kind === 'drawer') trigger = page.locator('[data-nl-open=demo-menu]').first();
      if (kind === 'gallery') trigger = page.locator('a[data-nl-gallery]').first();
      await trigger.tap();
      const dialog = page.locator('dialog[open]');
      await expect(dialog).toBeVisible();
      const point = await dialog.evaluate((d, kind) => {
        const candidates = [[8, 740], [20, 700], [8, 300], [365, 700], [365, 300], [195, 735], [30, 200]];
        const rect = d.getBoundingClientRect();
        const point = candidates.find(([x,y]) => {
          const el = document.elementFromPoint(x,y);
          return kind === 'gallery' ? el?.matches('dialog,.nl-stage,.nl-slide,.nl-track') : (d === el && (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom));
        });
        if (!point) return null;
        const [x,y] = point;
        const target = document.createElement('button');
        target.type = 'button'; target.id = 'behind-overlay';
        Object.assign(target.style, { position:'fixed', zIndex:999999, top:(y-5)+'px', left:(x-5)+'px', width:'15px',height:'15px', padding:'0' });
        document.body.append(target);
        window.backgroundClicks = 0;
        target.addEventListener('click', () => window.backgroundClicks++);
        return {x,y};
      }, kind);
      expect(point).not.toBeNull();
      await page.touchscreen.tap(point.x, point.y);
      await expect(dialog).toHaveCount(0);
      expect(await page.evaluate(() => window.backgroundClicks)).toBe(0);
      await page.touchscreen.tap(point.x, point.y);
      expect(await page.evaluate(() => window.backgroundClicks)).toBe(1);
    } finally { await page.close(); }
  });
}
