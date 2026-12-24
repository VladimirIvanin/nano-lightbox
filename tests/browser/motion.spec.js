import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'no-preference' });

test.beforeEach(async ({ page }) => {
  await page.route('**/motion-test.html', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html>
      <link rel="stylesheet" href="/dist/core.css">
      <link rel="stylesheet" href="/dist/gallery.css">
      <style>dialog { --nl-duration: 300ms; }</style>
      <button data-nl-open="modal">Open</button>
      <dialog id="modal" data-nl-modal data-nl-return-focus aria-label="Example">
        <form method="dialog"><button value="done">Done</button></form>
      </dialog>
      <section data-nl-motion="slide-down" data-nl-return-focus>
        <a href="/examples/assets/one.svg" data-nl-gallery="motion">Photo</a>
        <a href="/motion-clip.mp4" data-nl-gallery="motion">Video</a>
      </section>
      <script type="module" src="/dist/auto.js"></script>`
  }));
  await page.goto('/motion-test.html');
});

test('panel and backdrop animate on entry with native form close and exit fallback', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dialog = document.querySelector('#modal');
    const opener = document.querySelector('[data-nl-open]');
    const entrySupported = 'CSSStartingStyleRule' in window;
    const exitSupported = CSS.supports('overlay', 'auto');
    const samples = [];
    for (const motion of ['scale', 'slide-up', 'slide-down']) {
      dialog.dataset.nlMotion = motion;
      opener.focus();
      opener.click();
      const entries = dialog.getAnimations({ subtree: true });
      const panel = entries.find(animation => animation.transitionProperty === 'transform');
      const start = new DOMMatrix(panel?.effect.getKeyframes()[0].transform);
      const backdropIn = getComputedStyle(dialog, '::backdrop').opacity;
      await Promise.all(entries.map(animation => animation.finished));
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
      dialog.querySelector('button').click();
      const exits = dialog.getAnimations({ subtree: true });
      const exitPanel = exits.find(animation => animation.transitionProperty === 'transform');
      const end = new DOMMatrix(exitPanel?.effect.getKeyframes().at(-1).transform);
      const backdropOut = getComputedStyle(dialog, '::backdrop').opacity;
      const displayedOnExit = getComputedStyle(dialog).display !== 'none';
      await closed;
      samples.push({
        open: dialog.open, value: dialog.returnValue, focus: document.activeElement === opener,
        start: [start.a, Math.sign(start.f)], end: [end.a, Math.sign(end.f)],
        backdropIn, backdropOut, displayedOnExit
      });
      await Promise.all(exits.map(animation => animation.finished));
    }
    return { entrySupported, exitSupported, samples };
  });
  for (const [index, sample] of result.samples.entries()) {
    expect(sample).toMatchObject({ open: false, value: 'done', focus: true });
    if (result.entrySupported) {
      expect(sample.start[0]).toBeLessThan(1);
      expect(sample.start[1]).toBe([0, 1, -1][index]);
      expect(Number(sample.backdropIn)).toBeLessThan(1);
    }
    expect(sample.displayedOnExit).toBe(result.exitSupported);
    if (result.exitSupported) {
      expect(sample.end[0]).toBeLessThan(1);
      expect(sample.end[1]).toBe([0, 1, -1][index]);
      if (result.entrySupported) expect(sample.end).toEqual(sample.start);
      expect(Number(sample.backdropOut)).toBeGreaterThan(0);
    }
  }
});

for (const api of ['auto', 'scoped']) {
  test(`${api} gallery preserves its exit and can reopen immediately`, async ({ page }) => {
    if (api === 'scoped') await page.evaluate(async () => {
      const { createScope } = await import('/dist/instances.js');
      const section = document.querySelector('section');
      window.gallery = createScope(section).gallery(section, { motion: 'scale' });
    });
    const link = page.getByText('Photo', { exact: true });
    await link.click();
    const dialog = page.locator('.nl-gallery[open]');
    await expect(dialog).toHaveAttribute('data-nl-motion', api === 'auto' ? 'slide-down' : 'scale');
    await expect(dialog.locator('img')).toBeVisible();
    await dialog.evaluate(element => Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished)));

    const result = await dialog.evaluate(async (element, api) => {
      let nativeCloses = 0;
      element.addEventListener('close', () => nativeCloses++);
      const closed = new Promise(resolve => element.addEventListener('close', resolve, { once: true }));
      element.querySelector('.nl-next').click();
      const mountedDuringScroll = Boolean(element.querySelector('video'));
      if (api === 'scoped') element.querySelector('.nl-dismiss').click();
      else element.close();
      await closed;
      const transitions = element.getAnimations({ subtree: true });
      const result = {
        supported: CSS.supports('overlay', 'auto'),
        nativeCloses,
        connected: element.isConnected,
        image: Boolean(element.querySelector('img')),
        mountedDuringScroll,
        locked: document.documentElement.style.overflowY,
        openerFocused: document.activeElement.textContent === 'Photo'
      };
      document.querySelector('section a').click();
      await Promise.allSettled(transitions.map(animation => animation.finished));
      return result;
    }, api);

    expect(result).toMatchObject({ nativeCloses: 1, locked: '', openerFocused: true, mountedDuringScroll: false });
    expect(result.connected).toBe(result.supported);
    if (result.supported) expect(result.image).toBe(true);
    await expect(dialog).toHaveCount(1);
    await expect(page.locator('.nl-gallery')).toHaveCount(1);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.keyboard.press('Escape');
    await expect(page.locator('.nl-gallery')).toHaveCount(0);
    await expect(link).toBeFocused();
  });
}

for (const api of ['auto', 'scoped']) {
  test(`${api} drawer animates out without overlay transitions`, async ({ page }) => {
    await page.addInitScript(() => {
      const supports = CSS.supports.bind(CSS);
      CSS.supports = (...args) => args[0] === 'overlay' ? false : supports(...args);
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/examples/menu.html');
    const trigger = page.getByRole('button', { name: 'Меню', exact: true });
    const drawer = page.locator('#menu');
    await drawer.evaluate(node => {
      node.dataset.nlReturnFocus = '';
      node.dataset.nlScrollLock = 'true';
    });
    if (api === 'scoped') await page.evaluate(async () => {
      const { createScope } = await import('/dist/instances.js');
      window.drawerController = createScope(document.body).modal(document.querySelector('#menu'));
    });
    await trigger.click();
    const result = await drawer.evaluate(async dialog => {
      await Promise.allSettled(dialog.getAnimations().map(animation => animation.finished));
      let closes = 0;
      dialog.addEventListener('close', () => closes++);
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
      dialog.querySelector('[data-nl-close]').click();
      const transform = dialog.getAnimations().find(animation => animation.transitionProperty === 'transform');
      if (transform) transform.currentTime = transform.effect.getTiming().duration / 2;
      const during = {
        open: dialog.open, locked: document.documentElement.style.overflowY,
        toLeft: Boolean(transform && dialog.getBoundingClientRect().left < -1)
      };
      await closed;
      return { during, open: dialog.open, closes, closing: dialog.hasAttribute('data-nl-closing') };
    });
    expect(result).toEqual({ during: { open: true, locked: 'hidden', toLeft: true },
      open: false, closes: 1, closing: false });
    await expect(trigger).toBeFocused();
    await expect.poll(() => page.evaluate(() => document.documentElement.style.overflowY)).toBe('');
    await trigger.click();
    await page.keyboard.press('Escape');
    await expect(drawer).not.toBeVisible();
    await expect(trigger).toBeFocused();

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await trigger.click();
    const openAfterClick = await drawer.evaluate(dialog => {
      dialog.querySelector('[data-nl-close]').click();
      return dialog.open;
    });
    expect(openAfterClick).toBe(false);
  });
}

test('custom CSS selects a different transform, duration and easing for each phase', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dialog = document.querySelector('#modal');
    const opener = document.querySelector('[data-nl-open]');
    Object.assign(dialog.dataset, { nlMotion: 'scale' });
    for (const [part, value] of Object.entries({
      'enter-from': 'translateY(14px) scale(.96)', 'enter-duration': '320ms', 'enter-ease': 'ease-out',
      'exit-to': 'translateY(6px) scale(.985)', 'exit-duration': '180ms', 'exit-ease': 'ease-in',
      'backdrop-enter-ease': 'ease-in-out', 'backdrop-exit-ease': 'linear',
    })) dialog.style.setProperty('--nl-' + part, value);
    const read = () => {
      const transition = dialog.getAnimations().find(animation => animation.transitionProperty === 'transform');
      return {
        frames: transition?.effect.getKeyframes().map(frame => frame.transform),
        time: transition?.effect.getTiming().duration,
        ease: getComputedStyle(dialog).transitionTimingFunction,
        backdrop: getComputedStyle(dialog, '::backdrop').transitionDuration,
        backdropEase: getComputedStyle(dialog, '::backdrop').transitionTimingFunction,
      };
    };
    opener.click();
    const entry = read();
    await Promise.allSettled(dialog.getAnimations({ subtree: true }).map(animation => animation.finished));
    dialog.close();
    const exit = read();
    return { entry, exit, startingStyle: 'CSSStartingStyleRule' in window, overlay: CSS.supports('overlay', 'auto') };
  });

  expect(result.entry).toMatchObject({ ease: 'ease-out', backdrop: '0.32s', backdropEase: 'ease-in-out' });
  expect(result.exit).toMatchObject({ ease: 'ease-in', backdrop: '0.18s', backdropEase: 'linear' });
  if (result.startingStyle) {
    expect(result.entry.time).toBe(320);
    expect(result.entry.frames[0]).toMatch(/14/);
    expect(result.entry.frames[0]).toMatch(/0\.96/);
  }
  if (result.overlay) {
    expect(result.exit.time).toBe(180);
    expect(result.exit.frames.at(-1)).toMatch(/6/);
    expect(result.exit.frames.at(-1)).toMatch(/0\.985/);
  }
});

test('drawer fallback waits for an opacity-only custom exit', async ({ page }) => {
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (...args) => args[0] === 'overlay' ? false : supports(...args);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/examples/menu.html');
  await page.locator('#menu').evaluate(dialog => dialog.dataset.nlScrollLock = 'true');
  await page.getByRole('button', { name: 'Меню', exact: true }).click();
  const result = await page.locator('#menu').evaluate(async dialog => {
    dialog.style.setProperty('--nl-exit-to', 'none');
    dialog.style.setProperty('--nl-exit-duration', '220ms');
    await Promise.allSettled(dialog.getAnimations().map(animation => animation.finished));
    const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
    dialog.querySelector('[data-nl-close]').click();
    const transitions = dialog.getAnimations().map(animation => animation.transitionProperty);
    const held = dialog.open && document.documentElement.style.overflowY === 'hidden';
    await closed;
    return { transitions, held, open: dialog.open };
  });
  expect(result.transitions).toContain('opacity');
  expect(result.transitions).not.toContain('transform');
  expect(result).toMatchObject({ held: true, open: false });
});
