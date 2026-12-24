import { test, expect } from '@playwright/test';

test('modal only loads core, restores scroll and focus through every close route', async ({ page }) => {
  const scripts = [];
  page.on('request', req => { if (req.resourceType() === 'script') scripts.push(req.url()); });
  await page.goto('/examples/modal.html');
  const trigger = page.getByRole('button', { name: 'Открыть форму' });
  await page.locator('#contact').evaluate(node => node.setAttribute('data-nl-return-focus', ''));
  await trigger.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  await trigger.click();
  const dialog = page.locator('dialog');
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate(node => node.contains(document.activeElement))).toBe(false);
  await page.keyboard.press('Tab');
  await expect.poll(() => dialog.evaluate(node => ({
    inside: node.contains(document.activeElement),
    element: document.activeElement.tagName
  }))).toMatchObject({ inside: true });
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).not.toBeVisible();
  await expect(page.locator('dialog')).not.toHaveAttribute('autofocus', '');
  await expect(page.locator('dialog')).not.toHaveAttribute('tabindex', '-1');
  await expect(trigger).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
  await page.locator('input').evaluate(input => { input.autofocus = true; });
  await trigger.click();
  await expect(page.locator('input')).toBeFocused();
  await page.locator('input').fill('Test');
  await page.getByRole('button', { name: 'Отправить' }).click();
  await expect(page.locator('dialog')).not.toBeVisible();
  expect(await page.locator('dialog').evaluate(dialog => dialog.returnValue)).toBe('send');
  await trigger.click();
  await page.mouse.click(1, 1);
  await expect(page.locator('dialog')).not.toBeVisible();
  await trigger.click();
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(page.locator('dialog')).not.toBeVisible();
  expect(scripts.some(url => /gallery|thumbs|providers/.test(url))).toBe(false);
  expect(scripts).toHaveLength(2);
});

test('mobile modal and drawer fit the visible viewport above the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/examples/modal.html');
  await page.evaluate(() => {
    const viewport = Object.assign(new EventTarget(), { height: innerHeight, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: viewport });
  });
  const trigger = page.getByRole('button', { name: 'Открыть форму' });
  const dialog = page.locator('dialog');
  await dialog.evaluate(node => node.setAttribute('data-nl-return-focus', ''));
  await trigger.click();
  const centered = await dialog.boundingBox();
  expect(centered.y + centered.height / 2).toBeCloseTo(422, 0);
  await dialog.evaluate(node => { node.dataset.nlMobilePosition = 'top'; });
  await expect.poll(async () => (await dialog.boundingBox()).y).toBe(16);
  await dialog.evaluate(node => {
    node.querySelector('input').focus({ preventScroll: true });
    const spacer = document.createElement('div');
    spacer.style.height = '400px';
    node.querySelector('form').before(spacer);
    Object.assign(visualViewport, { height: 300, offsetTop: 100 });
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await expect.poll(() => dialog.evaluate(node => {
    const field = node.querySelector('input').getBoundingClientRect();
    const panel = node.getBoundingClientRect();
    return panel.top === 116 && panel.bottom <= 384 &&
      field.top >= panel.top && field.bottom <= panel.bottom && node.scrollTop > 0;
  })).toBe(true);
  await page.evaluate(() => {
    Object.assign(visualViewport, { height: innerHeight, offsetTop: 0 });
    visualViewport.dispatchEvent(new Event('scroll'));
  });
  await expect.poll(async () => (await dialog.boundingBox()).y).toBe(16);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(dialog).not.toHaveAttribute('style', /--_nl-/);

  await page.goto('/examples/menu.html');
  await page.getByRole('button', { name: 'Меню', exact: true }).click();
  const drawer = page.locator('#menu');
  await expect(drawer).toBeVisible();
  await expect.poll(() => drawer.evaluate(node => node.contains(document.activeElement))).toBe(false);
  await page.evaluate(() => {
    const viewport = Object.assign(new EventTarget(), { height: 300, offsetTop: 100, scale: 1 });
    const current = window.visualViewport;
    for (const name of ['height', 'offsetTop']) Object.defineProperty(current, name, { value: viewport[name] });
    current.dispatchEvent(new Event('resize'));
  });
  await expect.poll(async () => {
    const { y, height } = await drawer.boundingBox();
    return { y, height };
  }).toEqual({ y: 100, height: 300 });
  await page.keyboard.press('Escape');
  await expect(drawer).not.toHaveAttribute('style', /--_nl-/);
});

test('drawer closes on navigation and desktop breakpoint', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/examples/menu.html');
  await page.getByRole('button', { name: 'Меню', exact: true }).click();
  await page.locator('#menu a[href="#contacts"]').click();
  await expect(page.locator('#menu')).not.toBeVisible();
  await expect(page).toHaveURL(/#contacts$/);
  await page.getByRole('button', { name: 'Меню', exact: true }).click();
  await page.setViewportSize({ width: 1000, height: 800 });
  await expect(page.locator('#menu')).not.toBeVisible();
});

test('gallery opens in the middle, synchronizes native scroll, thumbnails and resize', async ({ page }) => {
  await page.goto('/examples/gallery.html');
  await page.locator('main a').nth(1).evaluate(node => node.setAttribute('data-nl-return-focus', ''));
  await page.locator('main a').nth(1).click();
  const gallery = page.locator('.nl-gallery');
  await expect(gallery).toBeVisible();
  await expect(gallery.locator('[aria-live]')).toHaveText('2 / 6');
  await expect(gallery.locator('.nl-slide:not([inert]) img')).toHaveCount(1);
  await expect(gallery.locator('.nl-thumbs [aria-current="true"]')).toHaveAttribute('aria-label', 'Slide 2');
  // Exercise scrolling before resizing: WebKit may still be re-snapping after a resize.
  await gallery.locator('.nl-track').evaluate(track => { track.scrollLeft = 0; });
  await expect(gallery.locator('[aria-live]')).toHaveText('1 / 6');
  await gallery.getByRole('button', { name: 'Slide 2', exact: true }).click();
  await expect(gallery.locator('[aria-live]')).toHaveText('2 / 6');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => gallery.locator('.nl-track').evaluate(track => Math.abs(track.scrollLeft - track.clientWidth))).toBeLessThan(2);
  await expect(gallery.locator('[aria-live]')).toHaveText('2 / 6');
  await page.keyboard.press('Escape');
  await expect(gallery).toHaveCount(0);
  await expect(page.locator('main a').nth(1)).toBeFocused();
  await page.getByText('Одиночное изображение').click();
  await expect(gallery.locator('.nl-thumbs')).toHaveCount(0);
  await expect(gallery.getByRole('button', { name: 'Next slide' })).not.toBeVisible();
});

test('players are lazy and removed after switching or closing', async ({ page }) => {
  await page.route('https://**/*', route => route.fulfill({ body: '', contentType: 'text/html' }));
  await page.goto('/examples/gallery.html');
  await expect(page.locator('iframe, video')).toHaveCount(0);
  await page.locator('main a').nth(2).click();
  await expect(page.locator('video')).toHaveCount(1);
  await page.getByRole('button', { name: 'Next slide' }).click();
  await expect(page.locator('video')).toHaveCount(0);
  await expect(page.locator('iframe')).toHaveCount(1);
  await expect(page.locator('iframe')).toHaveAttribute('src', /youtube-nocookie/);
  await page.getByRole('button', { name: 'Close gallery' }).click();
  await expect(page.locator('iframe')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.style.overflowY)).toBe('');
});

test('modifier clicks preserve original navigation', async ({ page }) => {
  await page.goto('/examples/gallery.html');
  const prevented = await page.locator('main a').first().evaluate(link => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    link.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
  await expect(page.locator('.nl-gallery')).toHaveCount(0);
});

test('core handles nested locks and immediate close-reopen', async ({ page }) => {
  await page.goto('/examples/modal.html');
  await page.evaluate(async () => {
    const { open, close } = await import('/dist/core.js');
    const first = document.getElementById('contact');
    first.dataset.nlScrollLock = 'true';
    open(first);
    close(first);
    open(first);
    const second = document.createElement('dialog');
    second.id = 'nested';
    second.innerHTML = '<button>Nested</button>';
    document.body.append(second);
    open(second);
  });
  await expect(page.locator('#contact')).toBeVisible();
  await page.waitForTimeout(80);
  expect(await page.evaluate(() => document.documentElement.style.overflowY)).toBe('hidden');
  await page.keyboard.press('Escape');
  await expect(page.locator('#nested')).not.toBeVisible();
  expect(await page.evaluate(() => document.documentElement.style.overflowY)).toBe('hidden');
  await page.keyboard.press('Escape');
  await expect(page.locator('#contact')).not.toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.overflowY)).toBe('');
});

test('scroll lock releases only declarations it still owns', async ({ page }) => {
  await page.goto('/examples/modal.html');
  const result = await page.evaluate(async () => {
    const { open, close } = await import('/dist/core.js');
    const body = document.body.style;
    const root = document.documentElement.style;
    const parent = document.querySelector('dialog');
    const child = document.createElement('dialog');
    const leaf = document.createElement('dialog');
    parent.append(child);
    child.append(leaf);
    body.setProperty('position', 'relative', 'important');
    body.setProperty('overflow-y', 'hidden');
    root.setProperty('overflow-x', 'clip', 'important');
    root.setProperty('overflow-y', 'auto');
    for (const dialog of [parent, child, leaf]) open(dialog, null, { scrollLock: true });
    body.setProperty('overflow-y', 'auto');
    body.setProperty('--shop', 'updated');
    root.setProperty('overflow-y', 'scroll', 'important');
    root.setProperty('--theme', 'updated');
    close(leaf);
    const childStillLocked = root.overflowX;
    close(child);
    const stillLocked = root.overflowX;
    close(parent);
    return {
      childStillLocked, stillLocked,
      bodyPosition: [body.position, body.getPropertyPriority('position')],
      bodyOverflow: body.overflowY,
      rootOverflowX: [root.overflowX, root.getPropertyPriority('overflow-x')],
      rootOverflowY: [root.overflowY, root.getPropertyPriority('overflow-y')],
      variables: [body.getPropertyValue('--shop'), root.getPropertyValue('--theme')],
    };
  });
  expect(result).toEqual({
    childStillLocked: 'hidden', stillLocked: 'hidden', bodyPosition: ['relative', 'important'], bodyOverflow: 'auto',
    rootOverflowX: ['clip', 'important'], rootOverflowY: ['scroll', 'important'], variables: ['updated', 'updated'],
  });
});

for (const api of ['auto', 'instances']) {
  test(`${api} nested gallery protects the parent from Escape and key repeat`, async ({ page }) => {
    await page.goto(api === 'auto' ? '/examples/gallery.html' : '/examples/instances.html');
    await page.evaluate(async api => {
      const parent = document.createElement('dialog');
      parent.innerHTML = '<a href="/examples/assets/one.svg" data-nl-gallery data-nl-return-focus>Nested photo</a>';
      document.body.append(parent);
      const link = parent.querySelector('a');
      if (api === 'instances') NanoLightbox.createScope(parent).gallery(parent);
      const { open, close } = await import('/dist/core.js');
      open(parent, document.body, { scrollLock: true });
      let outerEscapes = 0;
      window.outerEscapes = () => outerEscapes;
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && parent.open) {
          outerEscapes++;
          close(parent);
        }
      }, true);
    }, api);
    const photo = page.getByText('Nested photo', { exact: true });
    await photo.click();
    await expect(page.locator('dialog.nl-gallery[open]')).toBeVisible();
    await page.keyboard.down('Escape');
    await expect(page.locator('dialog.nl-gallery')).toHaveCount(0);
    await expect(photo).toBeFocused();
    await page.keyboard.down('Escape');
    expect(await page.evaluate(() => [window.outerEscapes(), document.documentElement.style.overflowY])).toEqual([0, 'hidden']);
    await page.keyboard.up('Escape');
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => [window.outerEscapes(), document.documentElement.style.overflowY])).toEqual([1, '']);
  });
}

test('backdrop fallback ignores drags and respects closedby', async ({ page }) => {
  await page.addInitScript(() => {
    delete HTMLDialogElement.prototype.closedBy;
    // Hide the attribute from the browser as well as removing JS reflection.
    // Deleting closedBy alone leaves native light-dismiss enabled in Chromium.
    for (const method of ['getAttribute', 'setAttribute', 'hasAttribute']) {
      const original = Element.prototype[method];
      HTMLDialogElement.prototype[method] = function (name, ...args) {
        return original.call(this, name.toLowerCase() === 'closedby' ? 'data-test-closedby' : name, ...args);
      };
    }
  });
  await page.goto('/examples/modal.html');
  await page.getByRole('button', { name: 'Открыть форму' }).click();
  const dialog = page.locator('dialog');
  expect(await dialog.evaluate(element => 'closedBy' in element)).toBe(false);
  expect(await dialog.evaluate(element => Element.prototype.getAttribute.call(element, 'closedby'))).toBeNull();
  const rect = await dialog.boundingBox();
  await page.mouse.move(rect.x + 5, rect.y + 5);
  await page.mouse.down();
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  await dialog.evaluate(element => element.setAttribute('closedby', 'closerequest'));
  await page.mouse.click(1, 1);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button', { name: 'Открыть форму' }).click();
  await dialog.evaluate(element => element.setAttribute('closedby', 'none'));
  expect(await dialog.evaluate(element => {
    const file = document.createElement('input');
    file.type = 'file';
    element.append(file);
    return file.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
  })).toBe(true);
  await page.mouse.click(1, 1);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await dialog.evaluate(element => {
    element.setAttribute('closedby', 'AnY');
    element.addEventListener('cancel', event => event.preventDefault(), { once: true });
  });
  await page.mouse.click(1, 1);
  await expect(dialog).toBeVisible();
  await page.mouse.click(1, 1);
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button', { name: 'Открыть форму' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
});

test('gallery opens without focusing a control and covers the page viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/examples/gallery.html');
  const links = page.locator('main a[data-nl-gallery]');
  const gallery = page.locator('dialog.nl-gallery');
  await links.first().click();
  await expect(gallery).toBeVisible();
  await expect.poll(() => gallery.evaluate(node => node.contains(document.activeElement))).toBe(false);
  await expect(gallery.locator('button[autofocus]')).toHaveCount(0);
  for (const size of [{ width: 390, height: 700 }, { width: 760, height: 390 }]) {
    await page.setViewportSize(size);
    await expect.poll(() => gallery.boundingBox()).toEqual({ x: 0, y: 0, ...size });
  }
  await page.keyboard.press('ArrowRight');
  await expect(gallery.locator('.nl-count')).toHaveText('2 / 6');
  await page.keyboard.press('Tab');
  await expect.poll(() => gallery.evaluate(node => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(gallery).toHaveCount(0);
});

test('explicit focus restoration is opt-in in core, auto gallery and scoped controllers', async ({ page }) => {
  await page.goto('/examples/modal.html');
  const results = await page.evaluate(async () => {
    const { open, close } = await import('/dist/core.js');
    const { openGallery } = await import('/dist/gallery.js');
    const { createScope } = await import('/dist/instances.js');
    const root = document.createElement('section');
    root.innerHTML = '<button>Modal trigger</button><dialog><input></dialog><a href="/examples/assets/one.svg">Gallery trigger</a>';
    document.body.append(root);
    const [trigger, dialog, link] = root.children;
    const calls = [];
    // Count library calls, not the browser’s internal native restoration.
    trigger.focus = () => calls.push('modal');
    link.focus = () => calls.push('gallery');
    const record = fn => { calls.length = 0; fn(); return calls.slice(); };
    const results = [
      record(() => { open(dialog, trigger); close(dialog); }),
      record(() => { open(dialog, trigger, { returnFocus: true }); close(dialog); })
    ];
    dialog.dataset.nlReturnFocus = '';
    results.push(record(() => { open(dialog, trigger, { returnFocus: false }); close(dialog); }));
    results.push(record(() => { open(dialog, trigger); close(dialog); }));
    delete dialog.dataset.nlReturnFocus;
    const controller = createScope(root).modal(dialog);
    await controller.open(trigger);
    results.push(record(() => controller.close()));
    controller.setOptions({ returnFocus: true });
    await controller.open(trigger);
    results.push(record(() => controller.close()));
    // Programmatic auto gallery uses the same lookup as a clicked gallery link.
    link.dataset.nlGallery = '';
    root.append(link);
    createScope(root).destroy();
    for (const options of [{}, { returnFocus: true }]) {
      const gallery = await openGallery(link, options);
      results.push(record(() => close(gallery)));
      // Auto-gallery's native close listener releases its single active slot.
      await new Promise(resolve => gallery.addEventListener('close', resolve, { once: true }));
    }
    return results;
  });
  expect(results).toEqual([[], ['modal'], [], ['modal'], [], ['modal'], [], ['gallery']]);
});

test('iPad-style touch lock keeps the body in flow and only lets the top dialog scroll', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 });
  });
  await page.goto('/examples/modal.html');
  const result = await page.evaluate(async () => {
    const { open, close } = await import('/dist/core.js');
    document.body.style.minHeight = '240vh';
    document.documentElement.style.setProperty('overflow-y', 'auto', 'important');
    scrollTo(0, 300);
    const before = scrollY;
    const add = (options) => {
      const dialog = document.createElement('dialog');
      dialog.innerHTML = '<div style="height:80px;overflow:auto"><div style="height:320px">Scroll</div></div>';
      document.body.append(dialog);
      open(dialog, null, options);
      return dialog;
    };
    const gesture = (target, y = 40, x = 0, fingers = 1) => {
      const send = (type, clientX, clientY) => {
        const event = new Event(type, { bubbles: true, composed: true, cancelable: true });
        Object.defineProperty(event, 'touches', { value: Array(fingers).fill({ clientX, clientY }) });
        return target.dispatchEvent(event);
      };
      send('touchstart', 100, 100);
      return send('touchmove', 100 - x, 100 - y);
    };
    const unlocked = add();
    const optedOut = gesture(document.body) && document.documentElement.style.overflowY === 'auto';
    close(unlocked);
    const parent = add({ scrollLock: true });
    const child = add();
    const box = child.firstElementChild;
    const noFixed = document.body.style.position === '';
    const rootHidden = document.documentElement.style.overflowY === 'hidden';
    const background = gesture(document.body);
    const lowerDialog = gesture(parent.firstElementChild);
    const inside = gesture(box);
    box.scrollTop = box.scrollHeight;
    const bottom = gesture(box);
    const up = gesture(box, -40);
    const zoom = gesture(child, 40, 0, 2);
    const horizontal = gesture(child, 0, 60);
    close(child);
    const parentStillLocked = !gesture(document.body) && gesture(parent.firstElementChild);
    close(parent);
    return {
      optedOut, noFixed, rootHidden, background, lowerDialog, inside, bottom, up, zoom, horizontal, parentStillLocked,
      after: gesture(document.body), before, restored: scrollY,
      rootStyle: document.documentElement.style.overflowY,
      rootPriority: document.documentElement.style.getPropertyPriority('overflow-y'),
    };
  });
  expect(result.before).toBe(300);
  expect(result).toEqual({
    optedOut: true, noFixed: true, rootHidden: true, background: false, lowerDialog: false, inside: true, bottom: false,
    up: true, zoom: true, horizontal: true, parentStillLocked: true, after: true,
    before: 300, restored: 300, rootStyle: 'auto', rootPriority: 'important',
  });
});

test('scroll lock belongs to the windows that request it', async ({ page }) => {
  await page.goto('/examples/modal.html');
  const result = await page.evaluate(async () => {
    const { open, close } = await import('/dist/core.js');
    const root = document.documentElement.style;
    const add = () => document.body.appendChild(document.createElement('dialog'));
    const parent = add(), child = add(), leaf = add();
    parent.dataset.nlScrollLock = 'false';
    const states = [];
    const check = () => states.push(root.overflowY);
    open(parent);
    check();
    const modal = parent.matches(':modal');
    open(child, null, { scrollLock: true });
    check();
    open(leaf, null, { scrollLock: false });
    check();
    close(child);
    check();
    close(leaf);
    check();
    close(parent);
    open(parent, null, { scrollLock: true });
    open(child, null, { scrollLock: false });
    check();
    close(child);
    check();
    close(parent);
    check();
    return { modal, states };
  });
  expect(result).toEqual({ modal: true, states: ['', 'hidden', 'hidden', '', '', 'hidden', 'hidden', ''] });
});

test('static and scoped galleries can opt out of scroll lock', async ({ page }) => {
  await page.goto('/examples/modal.html');
  const result = await page.evaluate(async () => {
    const { close } = await import('/dist/core.js');
    const { openGallery } = await import('/dist/gallery.js');
    const { createScope } = await import('/dist/instances.js');
    const root = document.createElement('section');
    root.innerHTML = '<a href="/examples/assets/one.svg" data-nl-gallery>Photo</a>';
    document.body.append(root);
    const link = root.firstElementChild;
    const states = [];
    const check = (dialog) => states.push([dialog.matches(':modal'), document.documentElement.style.overflowY]);
    const checkAuto = async options => {
      const dialog = await openGallery(link, options);
      check(dialog);
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
      close(dialog);
      await closed;
    };
    await checkAuto({});
    root.dataset.nlScrollLock = 'true';
    await checkAuto({});
    await checkAuto({ scrollLock: false });
    const scope = createScope(root);
    const gallery = scope.gallery(root, { scrollLock: false });
    await gallery.open(0);
    check(gallery.dialog);
    gallery.close();
    gallery.setOptions({ scrollLock: true });
    await gallery.open(0);
    check(gallery.dialog);
    scope.destroy();
    return states;
  });
  expect(result).toEqual([[true, ''], [true, 'hidden'], [true, ''], [true, ''], [true, 'hidden']]);
});
