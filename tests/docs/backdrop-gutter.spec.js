import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 840 } });

for (const gutter of ['auto', 'stable both-edges']) {
  test(`backdrop paints through the former scrollbar gap (${gutter})`, async ({ page }) => {
    await page.route(/https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
    await page.goto('/site-dist/', { waitUntil: 'domcontentloaded' });
    // Force classic scrollbars and use a contrasting uniform canvas for pixel comparisons.
    await page.addStyleTag({ content: 'html::-webkit-scrollbar { width: 15px }' +
      'html,body { background: white !important }' });
    await page.locator('html').evaluate((html, value) => html.style.scrollbarGutter = value, gutter);
    const geometry = () => page.locator('.sidebar').evaluate(sidebar => {
      const { top, left } = sidebar.getBoundingClientRect();
      return { top: Math.round(top), left: Math.round(left), y: scrollY };
    });
    const opener = page.locator('[data-nl-open="motion-modal"]');
    await page.locator('#motion-modal').evaluate(dialog => dialog.dataset.nlScrollLock = 'true');
    await opener.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    expect(await page.evaluate(() => innerWidth - document.body.getBoundingClientRect().width)).toBeGreaterThanOrEqual(10);
    const before = await geometry();
    await opener.click();
    await expect(page.locator('#motion-modal')).toBeVisible();
    expect(await geometry()).toMatchObject({ left: before.left, top: before.top });
    expect(Math.abs((await geometry()).y - before.y)).toBeLessThanOrEqual(1);

    // Check pixels, not just computed backdrop size: Chromium may clip even an oversized backdrop.
    for (const x of [1, 1390, 1438]) {
      const bytes = await page.screenshot({ clip: { x, y: 430, width: 1, height: 1 } });
      const rgba = await page.evaluate(async data => {
        const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      }, bytes.toString('base64'));
      expect(rgba[0]).toBeLessThan(200);
      expect(rgba[1]).toBeLessThan(200);
      expect(rgba[2]).toBeLessThan(200);
    }

    await page.keyboard.press('Escape');
    await expect(page.locator('#motion-modal')).not.toBeVisible();
    await expect.poll(() => page.locator('html').evaluate(html => html.style.scrollbarGutter)).toBe(gutter);
    await expect.poll(() => page.locator('html').evaluate(html => [html.style.paddingLeft, html.style.paddingRight])).toEqual(['', '']);
  });
}

test('default containment keeps the classic scrollbar and viewport layout', async ({ page }) => {
  await page.route(/https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  await page.goto('/site-dist/', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: 'html::-webkit-scrollbar { width: 15px }' });
  const opener = page.locator('[data-nl-open="motion-modal"]');
  await opener.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const state = () => page.evaluate(() => ({
    width: document.documentElement.clientWidth, overflow: document.documentElement.style.overflowY
  }));
  const before = await state();
  expect(before.width).toBeLessThan(1440);
  await opener.click();
  const dialog = page.locator('#motion-modal');
  await expect(dialog).toBeVisible();
  expect(await state()).toEqual(before);
  expect(await dialog.evaluate(node => {
    const backdrop = getComputedStyle(node, '::backdrop');
    return [getComputedStyle(node).overscrollBehaviorY, backdrop.overflowY, backdrop.overscrollBehaviorY];
  })).toEqual(['contain', 'hidden', 'contain']);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toHaveAttribute('data-nl-contained', '');
  expect(await state()).toEqual(before);
});
