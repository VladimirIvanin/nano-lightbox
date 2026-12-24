import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const { version: packageVersion } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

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
  const example = await section.locator('.code-block code').filter({ hasText: /id="details"/ }).textContent();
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
    await expect(version).toHaveText(packageVersion);
    await expect(page.locator(".page-footer span")).toHaveText(`Nano Lightbox · ${packageVersion}`);
    await expect(page.getByRole('link', { name: /Последний релиз/ })).toHaveAttribute('href', 'https://github.com/VladimirIvanin/nano-lightbox/releases/latest');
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

test('the documentation menu and custom modal use their configured transitions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 790 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/site-dist/');
  await page.locator('[data-nl-open=demo-menu]').first().click();
  const menu = page.locator('#demo-menu');
  await expect(menu).toBeVisible();
  expect(await menu.evaluate(node => getComputedStyle(node).transitionDuration)).toBe('0.28s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(menu).toHaveCSS('transition-duration', '0s');
  await menu.getByRole('button', { name: 'Закрыть меню' }).click();
  await expect(menu).not.toBeVisible();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: /Открыть модалку/ }).click();
  const basic = page.locator('#demo-modal');
  await expect(basic).toHaveCSS('transition-duration', '0.18s');
  await expect(basic).toHaveCSS('--nl-enter-from', '');
  await basic.getByRole('button', { name: 'Закрыть окно' }).click();
  await expect(basic).not.toBeVisible();
  await page.getByRole('button', { name: 'Попробовать свою анимацию' }).click();
  const modal = page.locator('#motion-modal');
  await expect(modal).toHaveCSS('transition-duration', '0.3s');
  await expect(modal).toHaveCSS('--nl-enter-from', 'translateY(20%) scale(.9)');
  await expect(modal).toHaveCSS('--nl-exit-to', 'translateY(20%) scale(.9)');
  expect(await modal.evaluate(node => getComputedStyle(node, '::backdrop').transitionTimingFunction)).toBe('ease-in-out');
  await modal.getByRole('button', { name: 'Закрыть окно' }).click();
  await expect(modal).toHaveCSS('transition-duration', '0.3s');
});

test('custom modal fades its backdrop before releasing the top layer', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 790 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/site-dist/');
  const modal = page.locator('#motion-modal');
  await modal.evaluate(dialog => {
    dialog.style.setProperty('--nl-enter-duration', '0ms');
    dialog.style.setProperty('--nl-exit-duration', '30s');
    dialog.dataset.nlScrollLock = 'true';
  });

  for (const action of ['button', 'form', 'backdrop', 'Escape']) {
    await page.getByRole('button', { name: 'Попробовать свою анимацию' }).click();
    await expect(modal).toBeVisible();
    if (action === 'button') await modal.getByRole('button', { name: 'Закрыть окно' }).click();
    if (action === 'form') await modal.getByRole('button', { name: 'Готово' }).click();
    if (action === 'backdrop') await page.mouse.click(10, 775);
    if (action === 'Escape') await page.keyboard.press('Escape');
    await expect(modal).toHaveAttribute('data-nl-closing', '');
    await expect(modal).toHaveAttribute('open', '');
    const state = await modal.evaluate(dialog => {
      const transitions = dialog.getAnimations({ subtree: true });
      for (const transition of transitions) transition.currentTime = 15000;
      const backdrop = Number(getComputedStyle(dialog, '::backdrop').opacity);
      const locked = document.documentElement.style.overflowY === 'hidden';
      for (const transition of transitions) transition.finish();
      return { backdrop, locked };
    });
    expect(state.backdrop).toBeGreaterThan(0);
    expect(state.backdrop).toBeLessThan(1);
    expect(state.locked).toBe(true);
    await expect(modal).not.toHaveAttribute('open', '');
    await expect.poll(() => page.evaluate(() => document.documentElement.style.overflowY)).toBe('');
    if (action === 'form') expect(await modal.evaluate(dialog => dialog.returnValue)).toBe('done');
  }
});

test('documentation loads styles and closing script from the same cache revision', async ({ page }) => {
  const paths = [
    'dist/core.css', 'dist/gallery.css', 'dist/thumbs.css', 'docs/docs.css',
    'dist/auto.js', 'docs/docs.js', 'dist/core.js', 'dist/sizes.json',
  ];
  const requests = new Map();
  page.on('request', request => {
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/site-dist\//, '');
    if (paths.includes(path)) requests.set(path, url.searchParams.get('v'));
  });
  await page.goto('/site-dist/');
  await expect.poll(() => requests.size).toBe(paths.length);
  const versions = [...new Set(requests.values())];
  expect(versions).toHaveLength(1);
  expect(versions[0]).toMatch(/^[a-f0-9]{12}$/);
});
