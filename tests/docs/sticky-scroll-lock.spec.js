import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 840 } });

for (const id of ['motion-modal', 'demo-menu']) {
  test(`keeps the sticky sidebar in place while ${id} locks page scrolling`, async ({ page }) => {
    await page.route(/https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
    await page.goto('/site-dist/', { waitUntil: 'domcontentloaded' });
    const opener = page.locator(`[data-nl-open="${id}"]`);
    const dialog = page.locator(`#${id}`);
    await dialog.evaluate(node => node.dataset.nlScrollLock = 'true');
    const state = () => page.locator('.sidebar').evaluate(sidebar => {
      const { top, left } = sidebar.getBoundingClientRect();
      return { top: Math.round(top), left: Math.round(left), y: scrollY };
    });
    await opener.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const before = await state();
    expect(before.y).toBeGreaterThan(500);
    expect(before.top).toBe(24);

    await opener.click();
    await expect(dialog).toBeVisible();
    const open = await state();
    expect(open).toMatchObject({ top: before.top, left: before.left });
    // Layout rounding may shift the scroll anchor by one CSS pixel.
    expect(Math.abs(open.y - before.y)).toBeLessThanOrEqual(1);
    await page.mouse.move(90, 500);
    await page.mouse.wheel(0, 400);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await state()).toEqual(open);

    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect.poll(async () => {
      const closed = await state();
      return { top: closed.top, left: closed.left, scrollRestored: Math.abs(closed.y - before.y) <= 1 };
    }).toEqual({ top: before.top, left: before.left, scrollRestored: true });
    await page.mouse.wheel(0, 400);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before.y);
  });
}
