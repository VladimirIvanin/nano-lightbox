import { test, expect } from '@playwright/test';

test('GitHub Pages subdirectory loads documentation, size data and browser example', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  await page.goto('/site-dist/');
  await expect(page).toHaveTitle('Nano Lightbox — документация');
  const { gzipBytes: { core } } = await (await page.request.get('/site-dist/dist/sizes.json')).json();
  await expect(page.locator('[data-size="core"]').first()).toHaveText(core < 1024 ? `${core} B` : `${(core / 1024).toFixed(2)} KiB`);
  await page.getByRole('button', { name: /Открыть модалку/ }).click();
  await expect(page.locator('#demo-modal')).toBeVisible();
  await expect(page.locator('#demo-modal')).toHaveAttribute('data-nl-motion', 'slide-up');
  const close = page.locator('#demo-modal').getByRole('button', { name: 'Закрыть окно' });
  const button = await close.boundingBox();
  const icon = await close.locator('svg').boundingBox();
  expect(icon.x + icon.width / 2).toBeCloseTo(button.x + button.width / 2, 0);
  expect(icon.y + icon.height / 2).toBeCloseTo(button.y + button.height / 2, 0);
  await close.click();
  await expect(page.locator('#demo-modal')).not.toBeVisible();
  await page.getByRole('link', { name: 'Инстансы', exact: true }).click();
  await page.getByText('Фото A1', { exact: true }).click();
  await expect(page.locator('.nl-gallery [aria-live]')).toHaveText('1 / 2');
  expect(errors).toEqual([]);
});

test('parameters navigation leads to a working example with nested dialogs', async ({ page }) => {
  await page.goto('/site-dist/');
  await page.getByRole('navigation', { name: 'Разделы документации' }).getByRole('link', { name: 'Параметры' }).click();
  await expect(page).toHaveURL(/#parameters$/);
  const section = page.locator('#parameters');
  await expect(section.getByRole('heading', { name: 'Параметры' })).toBeVisible();
  await expect(section.getByRole('heading', { name: 'Порядок слоёв' })).toBeVisible();
  const example = await section.locator('.code-block code').textContent();
  await page.route('**/site-dist/parameters-example.html', route => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: `<!doctype html><meta charset="utf-8">${example}`
  }));
  await page.goto('/site-dist/parameters-example.html');
  await page.getByRole('button', { name: 'Открыть подробности' }).click();
  const details = page.locator('#details');
  await expect(details).toHaveAttribute('closedby', 'closerequest');
  await expect(details).toHaveCSS('--nl-duration', '240ms');
  const photo = page.getByRole('link', { name: 'Открыть фото' });
  await photo.click();
  const gallery = page.locator('dialog.details-gallery[open]');
  await expect(gallery).toHaveAttribute('data-nl-theme', 'dark');
  await expect(gallery).toHaveAttribute('data-nl-motion', 'slide-up');
  await expect(gallery).toHaveCSS('--nl-surface', '#172033');
  await gallery.getByRole('button', { name: 'Close gallery' }).click();
  await expect(photo).toBeFocused();
  await expect(details).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Открыть навигацию' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#navigation')).toBeVisible();
  await page.getByRole('button', { name: 'Закрыть панель' }).click();
  await expect(page.locator('#navigation')).toBeHidden();
});

test('mobile docs show the package version and restore the canvas after overlays', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 320, height: 740 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  try {
    await page.goto('/site-dist/');
    const version = page.locator('.site-header .version');
    const gitHub = page.getByRole('link', { name: 'GitHub ↗', exact: true }).first();
    await expect(version).toBeVisible();
    await expect(version).toHaveText(/^[0-9]+\.[0-9]+\.[0-9]+/);
    const [badge, link] = await Promise.all([version.boundingBox(), gitHub.boundingBox()]);
    expect(badge.x + badge.width).toBeLessThan(link.x);
    expect(link.x + link.width).toBeLessThanOrEqual(320);

    const root = page.locator('html');
    await expect(root).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await page.getByRole('button', { name: /Открыть модалку/ }).click();
    await expect(root).toHaveCSS('background-color', 'rgb(136, 140, 148)');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await page.locator('#demo-modal').getByRole('button', { name: 'Закрыть окно' }).click();
    await expect(root).toHaveCSS('background-color', 'rgb(255, 255, 255)');

    await page.locator('a[data-nl-gallery]').first().click();
    await expect(root).toHaveCSS('background-color', 'rgb(16, 17, 18)');
    await page.getByRole('button', { name: 'Close gallery' }).click();
    await expect(root).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  } finally { await page.close(); }
});

test('iOS backdrop comparator switches the same dialog between distinct rendering paths', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/site-dist/examples/ios-backdrop.html');
  await page.getByLabel('body: 100% (длинная страница)').check();
  await page.evaluate(() => scrollTo(0, 500));
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  const height = await page.evaluate(() => document.scrollingElement.scrollHeight);
  const dialog = page.locator('#check');
  const modes = [
    ['native', '', '', 'none'], ['nano', 'fixed', 'hidden', 'none'], ['absolute', '', '', 'block'],
    ['lock', 'fixed', 'hidden', 'none'], ['absolute-lock', 'fixed', 'hidden', 'block'],
    ['overflow-lock', '', 'hidden', 'none'], ['fixed-lock', 'fixed', '', 'none'],
    ['dvh-lock', 'fixed', 'hidden', 'none'], ['gesture-lock', '', 'hidden', 'none'],
  ];
  for (const [mode, lock, overflow, shade] of modes) {
    const y = await page.evaluate(() => scrollY);
    await page.locator('nav button[data-mode="' + mode + '"]').click();
    await expect(dialog).toHaveAttribute('open', '');
    await expect(dialog).toHaveAttribute('data-mode', mode);
    await expect(page.locator('#page-shade')).toHaveCSS('display', shade);
    expect(await page.evaluate(() => document.body.style.position)).toBe(lock);
    expect(await page.evaluate(() => document.documentElement.style.overflowY)).toBe(overflow);
    await expect(dialog.locator('output')).toContainText('100dvh: 740 px');
    if (shade === 'block') {
      const bounds = await page.locator('#page-shade').boundingBox();
      expect(bounds.height).toBe(height);
      expect(bounds.y + bounds.height).toBeGreaterThanOrEqual(740);
      expect(await dialog.evaluate(node => getComputedStyle(node, '::backdrop').backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    }
    if (lock === 'fixed' && mode !== 'nano') {
      expect(await page.evaluate(() => document.body.style.top)).toBe(-y + 'px');
    }
    if (mode === 'dvh-lock') {
      expect(await dialog.evaluate(node => getComputedStyle(node, '::backdrop').height)).toBe('740px');
    }
    await dialog.getByRole('button', { name: 'Закрыть' }).click();
    await expect(dialog).not.toHaveAttribute('open', '');
    await expect.poll(() => page.evaluate(() => document.body.style.position)).toBe('');
    await expect.poll(() => page.evaluate(() => document.documentElement.style.overflowY)).toBe('');
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
  }
});

test('iOS gesture comparator blocks backdrop and scroll chaining but not internal scrolling or zoom', async ({ page }) => {
  await page.goto('/site-dist/examples/ios-backdrop.html');
  await page.locator('button[data-mode=gesture-lock]').click();
  const result = await page.evaluate(async () => {
    const dialog = document.querySelector('#check');
    const box = document.querySelector('#gesture-sample');
    const gesture = (target, endY, fingers = 1) => {
      const touch = (type, y) => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'touches', { value: Array.from({ length: fingers }, () => ({ clientY: y })) });
        return target.dispatchEvent(event);
      };
      touch('touchstart', 100);
      return touch('touchmove', endY);
    };
    const backdrop = gesture(dialog, 60);
    const inside = gesture(box, 60);
    box.scrollTop = box.scrollHeight;
    const edge = gesture(box, 60);
    const zoom = gesture(dialog, 60, 2);
    const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
    dialog.close();
    await closed;
    const afterClose = gesture(document.body, 60);
    return { backdrop, inside, edge, zoom, afterClose };
  });
  expect(result).toEqual({ backdrop: false, inside: true, edge: false, zoom: true, afterClose: true });
});

test('iOS gesture comparator dismisses on backdrop click or Escape and releases the lock', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/site-dist/examples/ios-backdrop.html');
  await page.evaluate(() => scrollTo(0, 400));
  const y = await page.evaluate(() => scrollY);
  const trigger = page.locator('button[data-mode=gesture-lock]');
  const dialog = page.locator('#check');
  await trigger.click();
  await expect(dialog).toHaveAttribute('closedby', 'any');
  await dialog.getByRole('heading').click();
  await expect(dialog).toHaveAttribute('open', '');
  await page.mouse.click(10, 720);
  await expect(dialog).not.toHaveAttribute('open', '');
  await expect.poll(() => page.evaluate(() => document.documentElement.style.overflowY)).toBe('');
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
  await trigger.click();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toHaveAttribute('open', '');
  await expect.poll(() => page.evaluate(() => document.documentElement.style.overflowY)).toBe('');
});
