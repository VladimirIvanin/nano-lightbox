import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => { await page.goto('/examples/instances.html'); });

test('file input cancel bubbles without dismissing a scoped modal', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dialog = document.querySelector('#preview-a');
    const modal = NanoLightbox.getScope(dialog.closest('section')).modal(dialog);
    const input = document.createElement('input');
    input.type = 'file';
    dialog.append(input);
    const reasons = [];
    modal.on('close', event => reasons.push(event.detail.reason));
    await modal.open();
    const fileCancel = input.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
    const stayed = dialog.open;
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    return { fileCancel, stayed, reasons, open: dialog.open };
  });
  expect(result).toEqual({ fileCancel: true, stayed: true, reasons: ['cancel'], open: false });
});

test('indexed refresh uses the whole container independently of focus', async ({ page }) => {
  const results = await page.evaluate(async () => {
    const root = document.querySelector('section');
    const container = root.querySelector('.photos');
    const gallery = NanoLightbox.getScope(root).gallery(container);
    const links = [...container.querySelectorAll('a')];
    links[1].dataset.nlGallery = 'other';
    const results = [];
    for (const focused of [root.querySelector('[data-nl-open]'), links[1]]) {
      focused.focus();
      await gallery.open(0);
      const extra = links[0].cloneNode(true);
      container.prepend(extra);
      gallery.refresh();
      const refreshed = [gallery.state, gallery.items.length, gallery.index];
      gallery.close();
      results.push([...refreshed, document.activeElement === focused]);
      extra.remove();
    }
    await gallery.open(links[1]);
    gallery.refresh();
    results.push([gallery.state, gallery.items.length, gallery.items[0]?.element === links[1]]);
    gallery.close();
    links[1].dataset.nlGallery = '';
    await gallery.open(links[1]);
    gallery.refresh();
    results.push([gallery.state, gallery.items.length, gallery.items[0]?.element === links[1]]);
    return results;
  });
  expect(results).toEqual([['open', 3, 1, true], ['open', 3, 1, true], ['open', 1, true], ['open', 1, true]]);
});

test('an immediate reopen has its own pending promise', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const root = document.querySelector('section');
    const gallery = NanoLightbox.getScope(root).gallery(root.querySelector('.photos'));
    const first = gallery.open(0);
    gallery.close();
    const second = gallery.open(1);
    const duplicate = gallery.open(0);
    return [first === second, await first, second === duplicate, await second, gallery.state, gallery.index];
  });
  expect(result).toEqual([false, false, true, true, 'open', 1]);
});

test('an opening canceled from beforeopen cannot reset its replacement', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const root = document.querySelector('section');
    const gallery = NanoLightbox.getScope(root).gallery(root.querySelector('.photos'));
    let replacement;
    gallery.on('beforeopen', () => {
      gallery.close();
      replacement = gallery.open(1);
    }, { once: true });
    const first = await gallery.open(0);
    return [first, await replacement, gallery.state, gallery.index];
  });
  expect(result).toEqual([false, true, 'open', 1]);
});

test('held and repeated Escape respect a scoped beforeclose veto', async ({ page }) => {
  await page.evaluate(() => {
    const dialog = document.querySelector('#preview-a');
    const modal = NanoLightbox.getScope(dialog.closest('section')).modal(dialog);
    window.reasons = [];
    window.unblock = modal.on('beforeclose', event => {
      reasons.push(event.detail.reason);
      event.preventDefault();
    });
    modal.on('close', event => reasons.push('closed:' + event.detail.reason));
  });
  await page.locator('[data-nl-open="preview-a"]').click();
  await page.keyboard.down('Escape');
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  await expect(page.locator('#preview-a[open]')).toBeVisible();
  expect(await page.evaluate(() => reasons)).toEqual(['cancel']);
  await page.keyboard.press('Escape');
  await expect(page.locator('#preview-a[open]')).toBeVisible();
  expect(await page.evaluate(() => reasons)).toEqual(['cancel', 'cancel']);
  await page.evaluate(() => unblock());
  await page.keyboard.press('Escape');
  await expect(page.locator('#preview-a[open]')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => reasons)).toEqual(['cancel', 'cancel', 'closed:cancel']);
});

test('removing nested scoped and auto dialogs releases their sessions', async ({ page }) => {
  const result = await page.evaluate(async () => {
    await import('/dist/auto.js');
    const root = document.querySelector('section');
    const dialog = root.querySelector('dialog');
    const modal = NanoLightbox.getScope(root).modal(dialog);
    const opener = document.createElement('button');
    opener.dataset.nlOpen = 'auto-dialog';
    const outer = document.createElement('dialog');
    outer.id = 'auto-dialog';
    outer.dataset.nlScrollLock = 'true';
    outer.append(opener);
    document.body.append(outer);
    opener.click();
    const reasons = [];
    modal.on('close', event => reasons.push(event.detail.reason));
    await modal.open();
    dialog.remove();
    await new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
    const nested = [modal.state, document.documentElement.style.overflowY, reasons];
    outer.remove();
    await new Promise(resolve => outer.addEventListener('close', resolve, { once: true }));
    return [nested, document.documentElement.style.overflowY];
  });
  expect(result).toEqual([['closed', 'hidden', ['native']], '']);
});

test('held Escape closes only the top modal and the next press reaches its native parent', async ({ page }) => {
  await page.evaluate(async () => {
    const root = document.querySelector('section');
    const outer = document.createElement('dialog');
    const opener = document.createElement('button');
    outer.id = 'native-parent';
    outer.append(opener);
    document.body.append(outer);
    outer.showModal();
    await NanoLightbox.getScope(root).modal(root.querySelector('dialog')).open(opener);
  });
  await page.keyboard.down('Escape');
  await expect(page.locator('#preview-a[open]')).toHaveCount(0);
  await page.keyboard.down('Escape');
  await expect(page.locator('#native-parent[open]')).toBeVisible();
  await page.keyboard.up('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('#native-parent[open]')).toHaveCount(0);
});

test('native requestClose preserves its value and native close bypasses beforeclose', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dialog = document.querySelector('#preview-a');
    const modal = NanoLightbox.getScope(dialog.closest('section')).modal(dialog);
    const reasons = [];
    const close = () => new Promise(resolve => modal.on('close', event => resolve(event.detail.reason), { once: true }));
    await modal.open();
    if (dialog.requestClose) {
      const requested = close();
      dialog.requestClose('requested');
      reasons.push([await requested, dialog.returnValue]);
      await modal.open();
    }
    modal.on('beforeclose', event => event.preventDefault());
    const native = close();
    dialog.close('manual');
    return [!!dialog.requestClose, reasons, await native, dialog.returnValue];
  });
  expect(result).toEqual([result[0], result[0] ? [['cancel', 'requested']] : [], 'native', 'manual']);
});

test('Escape dismisses a native popover before its scoped modal', async ({ page }) => {
  test.skip(!await page.evaluate(() => 'showPopover' in HTMLElement.prototype));
  await page.locator('[data-nl-open="preview-a"]').click();
  await page.evaluate(() => {
    const popover = document.createElement('div');
    popover.popover = 'auto';
    popover.textContent = 'Popover inside modal';
    document.querySelector('#preview-a').append(popover);
    popover.showPopover();
  });
  await page.keyboard.press('Escape');
  await expect(page.getByText('Popover inside modal')).toBeHidden();
  await expect(page.locator('#preview-a')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#preview-a')).toBeHidden();
});

test('compact and scoped videos use the image poster and replacement emits one native close', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { openGallery } = await import('/dist/gallery.js');
    const compactLink = document.createElement('a');
    compactLink.href = '/examples/assets/video.mp4';
    compactLink.innerHTML = '<img src="/examples/assets/one.svg" alt="Poster">';
    document.body.append(compactLink);
    const root = document.querySelector('section');
    const container = document.createElement('div');
    root.append(container);
    const scopedLink = compactLink.cloneNode(true);
    scopedLink.dataset.nlGallery = '';
    container.append(scopedLink);
    const gallery = NanoLightbox.getScope(root).gallery(container);
    const compact = await openGallery(compactLink);
    const compactPoster = compact.querySelector('video').getAttribute('poster');
    const closes = [];
    const closed = new Promise(resolve => compact.addEventListener('close', event => {
      closes.push(event.isTrusted);
      resolve();
    }));
    await gallery.open(scopedLink);
    await closed;
    const scopedPoster = gallery.dialog.querySelector('video').getAttribute('poster');
    scopedLink.dataset.nlThumb = '/examples/assets/two.svg';
    gallery.refresh();
    const explicitPoster = gallery.dialog.querySelector('video').getAttribute('poster');
    return [compactPoster, scopedPoster, explicitPoster, closes];
  });
  expect(result).toEqual([
    expect.stringMatching(/\/one\.svg$/), expect.stringMatching(/\/one\.svg$/), '/examples/assets/two.svg', [true]
  ]);
});
