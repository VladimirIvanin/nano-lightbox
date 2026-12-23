import { test, expect } from '@playwright/test';

async function openGallery(page, api, index = 0) {
  await page.goto(api === 'auto' ? '/examples/gallery.html' : '/examples/instances.html');
  await page.route('https://**/*', route => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.evaluate(async ({ api, index }) => {
    const root = document.createElement('section');
    root.setAttribute('data-nl-thumbs', '');
    document.body.append(root);
    const items = ['one.svg', 'two.svg', 'lake.jpg', 'mountain.jpg', 'landscape.jpg', 'one.svg', 'two.svg', 'lake.jpg']
      .map((name, i) => ({ src: '/examples/assets/' + name, caption: String(i) }));
    items.splice(4, 0, { src: 'https://youtu.be/M7lc1UVf-VE' }, { src: '/clip.mp4' });
    for (const { src, caption } of items) {
      const link = document.createElement('a');
      link.href = src;
      link.dataset.nlGallery = 'carousel-test';
      link.dataset.nlCaption = caption || '';
      root.append(link);
    }
    window.changes = [];
    window.controllerChanges = [];
    let dialog;
    if (api === 'auto') {
      const { openGallery } = await import('/dist/gallery.js');
      dialog = await openGallery(root.children[index]);
    } else {
      const controller = NanoLightbox.createScope(root).gallery(root, { thumbs: true });
      controller.on('change', ({ detail }) => controllerChanges.push([detail.index, controller.index]));
      await controller.open(index);
      controllerChanges.length = 0;
      dialog = document.querySelector('.nl-gallery');
    }
    dialog.addEventListener('nl:change', ({ detail }) => changes.push(detail.index));
  }, { api, index });
  return page.locator('.nl-gallery');
}

function snapOffset(track, index) {
  return track.evaluate((node, i) => Math.abs(node.scrollLeft - i * node.clientWidth), index);
}

for (const api of ['auto', 'instances']) {
  test.describe(`${api} with motion`, () => {
    test.use({ reducedMotion: 'no-preference' });

    test('buttons, keyboard and thumbs keep photos in view and announce each selection once', async ({ page }) => {
      const gallery = await openGallery(page, api);
      const track = gallery.locator('.nl-track');
      const photo = i => track.locator('.nl-slide').nth(i).locator('img');
      await expect(photo(0)).toHaveJSProperty('complete', true);
      await expect(photo(1)).toHaveJSProperty('complete', true);
      await expect(photo(3)).toHaveCount(0);
      await track.evaluate(node => {
        window.framesInMotion = [];
        node.addEventListener('scroll', () => {
          if (node.scrollLeft > 2 && node.scrollLeft < node.clientWidth - 2) {
            framesInMotion.push([...node.children].slice(0, 2).map(slide => slide.querySelector('img')?.naturalWidth > 0));
          }
        });
      });
      await gallery.getByRole('button', { name: 'Next slide' }).click();
      await expect.poll(() => snapOffset(track, 1)).toBeLessThan(2);
      const frames = await page.evaluate(() => framesInMotion);
      expect(frames.length).toBeGreaterThan(0);
      expect(frames.every(frame => frame.every(Boolean))).toBe(true);

      await gallery.locator('.nl-slide:not([inert]) .nl-original').focus();
      await page.keyboard.press('ArrowRight');
      await expect(gallery.getByRole('button', { name: 'Close gallery' })).toBeFocused();
      await expect.poll(() => snapOffset(track, 2)).toBeLessThan(2);
      await gallery.getByRole('button', { name: 'Slide 1', exact: true }).click();
      await expect.poll(() => snapOffset(track, 0)).toBeLessThan(2);
      await expect(gallery.locator('.nl-track iframe, .nl-track video')).toHaveCount(0);
      await expect(gallery.locator('.nl-slide:not([inert])')).toHaveCount(1);
      await expect(photo(2)).toHaveCount(0);
      expect(await page.evaluate(() => changes)).toEqual([1, 2, 0]);
      if (api === 'instances') expect(await page.evaluate(() => controllerChanges)).toEqual([[1, 1], [2, 2], [0, 0]]);
    });

    test('scrolling prepares slides before snap and interruption selects the actual slide', async ({ page }) => {
      const gallery = await openGallery(page, api, 1);
      const track = gallery.locator('.nl-track');
      await expect.poll(() => snapOffset(track, 1)).toBeLessThan(2);
      const result = await track.evaluate(async node => {
        // Hold the track between snap points to exercise the same scroll path as a drag.
        node.style.scrollSnapType = 'none';
        node.dispatchEvent(new Event('touchstart', { bubbles: true }));
        const scrolled = new Promise(resolve => node.addEventListener('scroll', resolve, { once: true }));
        node.scrollTo({ left: node.clientWidth * 1.65, behavior: 'instant' });
        await scrolled;
        const prepared = Boolean(node.children[2].querySelector('img'));
        const inert = node.children[2].inert;
        node.style.scrollSnapType = '';
        node.scrollTo({ left: node.clientWidth * 2, behavior: 'instant' });
        const end = new Event('touchend', { bubbles: true });
        Object.defineProperty(end, 'touches', { value: [] });
        node.dispatchEvent(end);
        return { prepared, inert };
      });
      expect(result).toEqual({ prepared: true, inert: true });
      await expect(gallery.locator('.nl-count')).toHaveText('3 / 10');
      await track.evaluate(node => {
        const next = node.closest('dialog').querySelector('.nl-next');
        next.click();
        next.click();
        // A subsequent native scroll can interrupt the latest smooth request.
        node.scrollTo({ left: node.clientWidth, behavior: 'instant' });
      });
      await expect(gallery.locator('.nl-count')).toHaveText('2 / 10');
      await expect(gallery.locator('.nl-thumbs [aria-current="true"]')).toHaveAttribute('aria-label', 'Slide 2');
      await expect(gallery.locator('iframe, video')).toHaveCount(0);
      expect(await page.evaluate(() => changes)).toEqual([2, 3, 4, 1]);
      if (api === 'instances') expect(await page.evaluate(() => controllerChanges)).toEqual([[2, 2], [3, 3], [4, 4], [1, 1]]);
    });
  });

  test(`${api} keeps navigation instant with reduced motion`, async ({ page }) => {
    const gallery = await openGallery(page, api, 1);
    const offset = await gallery.locator('.nl-track').evaluate(node => {
      node.closest('dialog').querySelector('.nl-next').click();
      return Math.abs(node.scrollLeft - 2 * node.clientWidth);
    });
    expect(offset).toBeLessThan(2);
    await expect(gallery.locator('.nl-count')).toHaveText('3 / 10');
    expect(await page.evaluate(() => changes)).toEqual([2]);
  });
}

test.describe('native touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });

  test('a held swipe leaves selection unchanged until the track snaps', async ({ browserName, page, context }) => {
    test.skip(browserName !== 'chromium', 'Touch gesture injection uses the Chromium DevTools Protocol');
    const gallery = await openGallery(page, 'auto');
    const track = gallery.locator('.nl-track');
    const box = await track.boundingBox();
    const touch = await context.newCDPSession(page);
    const y = Math.round(box.y + box.height / 3);
    const start = Math.round(box.x + box.width - 16);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start, y }] });
    for (let distance = 48; distance <= 288; distance += 48) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start - distance, y }] });
    }
    await expect.poll(() => track.evaluate(node => node.scrollLeft / node.clientWidth)).toBeGreaterThan(0.5);
    // Keep the finger down longer than the scroll inactivity timer.
    await page.waitForTimeout(170);
    await expect(gallery.locator('.nl-count')).toHaveText('1 / 10');
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(gallery.locator('.nl-count')).toHaveText('2 / 10');
    expect(await page.evaluate(() => changes)).toEqual([1]);
  });

  test('a swipe over the image changes the fade slide without closing the overlay', async ({ browserName, page, context }) => {
    test.skip(browserName !== 'chromium', 'Touch gesture injection uses the Chromium DevTools Protocol');
    await page.goto('/examples/gallery.html');
    await page.getByRole('link', { name: 'Галерея поверх страницы' }).tap();
    const gallery = page.locator('.overlay-gallery[open]');
    const image = gallery.locator('.nl-slide:not([inert]) img');
    const box = await image.boundingBox();
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    const touch = await context.newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 100, y }] });
    await expect(gallery.locator('.nl-count')).toHaveText('1 / 3');
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(gallery.locator('.nl-count')).toHaveText('2 / 3');
  });
});
