import { shared } from './dialog-sessions.js';
const { sessions } = shared;

function lockStyle(style, properties) {
  const saved = properties.map(([name, value]) => {
    const previous = style[name];
    const priority = style.getPropertyPriority(name);
    style.setProperty(name, value);
    return [name, previous, priority, style[name]];
  });
  return () => {
    for (const [name, previous, priority, locked] of saved) {
      if (style[name] === locked && !style.getPropertyPriority(name)) {
        style.setProperty(name, previous, priority);
      }
    }
  };
}

// On iOS a fixed body can collapse the viewport behind the browser toolbar.
// Keep the body in flow and stop vertical touch scroll at the top dialog's edge.
function lockTouch() {
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  let x, y;
  document.addEventListener('touchstart', event => {
    const touch = event.touches.length === 1 && event.touches[0];
    x = touch ? touch.clientX : undefined;
    y = touch ? touch.clientY : undefined;
  }, { ...options, passive: true });
  document.addEventListener('touchmove', event => {
    if (!event.cancelable || event.touches.length !== 1 || y === undefined) return;
    const touch = event.touches[0];
    const dx = x - touch.clientX;
    const dy = y - touch.clientY;
    x = touch.clientX;
    y = touch.clientY;
    if (!dy || Math.abs(dy) < Math.abs(dx)) return;
    const dialog = [...sessions.keys()].reverse().find(item => item.open);
    const path = event.composedPath();
    const end = path.indexOf(dialog);
    for (let i = 0; i <= end; i++) {
      const node = path[i];
      if (!(node instanceof Element)) continue;
      const max = node.scrollHeight - node.clientHeight;
      if (max > 1 && /^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY)
        && (dy > 0 ? node.scrollTop < max - 1 : node.scrollTop > 1)) return;
    }
    event.preventDefault();
  }, { ...options, passive: false });
  return () => controller.abort();
}

// WebKit can re-hit-test a touch click after light-dismiss closes the modal
// on pointerup. Keep a guard for that gesture, not for the next deliberate tap.
function guardTouchClick(dialog, down) {
  if (!down.isTrusted || !down.isPrimary || down.pointerType !== 'touch') return;
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  const stop = () => controller.abort();
  let lifted = false;
  window.addEventListener('pointerdown', stop, options);
  window.addEventListener('pointercancel', stop, options);
  window.addEventListener('pointerup', event => {
    if (event.pointerId === down.pointerId) {
      lifted = true;
      setTimeout(stop, 750);
    }
  }, options);
  window.addEventListener('click', event => {
    if (!event.isTrusted || !event.detail) return;
    stop();
    if (lifted && (!dialog.open || !dialog.isConnected) && !event.composedPath().includes(dialog)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, options);
}

export function release(dialog) {
  const session = sessions.get(dialog);
  if (!sessions.delete(dialog)) return;
  session.controller.abort();
  dialog.removeAttribute('data-nl-closing');
  dialog.removeAttribute('data-nl-contained');
  if (!sessions.size) shared.removals?.disconnect();
  if (shared.saved && ![...sessions.values()].some(session => session.scrollLock !== false)) {
    const restore = shared.saved;
    shared.saved = null;
    restore();
  }
  if (!sessions.size || [...sessions.keys()].pop().contains(session.opener)) session.opener?.focus({ preventScroll: true });
}

export function open(dialog, opener = document.activeElement, {
  returnFocus = dialog.hasAttribute('data-nl-return-focus') && dialog.dataset.nlReturnFocus !== 'false',
  scrollLock = dialog.hasAttribute('data-nl-scroll-lock') && dialog.dataset.nlScrollLock !== 'false'
} = {}) {
  if (dialog.open) {
    if (sessions.has(dialog)) sessions.get(dialog).exit = null;
    dialog.removeAttribute('data-nl-closing');
    return;
  }
  release(dialog);
  const x = scrollX;
  const y = scrollY;
  // Keep the native opening steps from focusing the first field implicitly.
  const focusDialog = !dialog.hasAttribute('autofocus') &&
    !Array.from(dialog.querySelectorAll('[autofocus]')).some(node => node.closest('dialog') === dialog);
  const addTabIndex = focusDialog && !dialog.hasAttribute('tabindex');
  const restoreFocusAttributes = () => {
    if (focusDialog) dialog.removeAttribute('autofocus');
    if (addTabIndex && dialog.tabIndex === -1) dialog.removeAttribute('tabindex');
  };
  if (focusDialog) dialog.setAttribute('autofocus', '');
  if (addTabIndex) dialog.tabIndex = -1;
  try { dialog.showModal(); }
  finally { restoreFocusAttributes(); }
  if (!dialog.isConnected) dialog.close();
  if (!dialog.open) return;
  dialog.setAttribute('data-nl-contained', '');
  if (scrollLock && !shared.saved) {
    const root = document.documentElement;
    const { platform, maxTouchPoints } = navigator;
    const touch = /^(iPhone|iPad|iPod)$/.test(platform) || (platform === 'MacIntel' && maxTouchPoints > 1);
    // Reserve the lost layout width as padding, not a viewport gutter: Chromium
    // clips the top-layer backdrop to the gutter, even with a wider backdrop.
    const reserved = !touch && getComputedStyle(root).scrollbarGutter?.startsWith('stable');
    const before = !touch && (reserved || innerWidth > root.clientWidth) && root.getBoundingClientRect();
    const properties = [['overflow-x', 'hidden'], ['overflow-y', 'hidden']];
    if (reserved) properties.push(['scrollbar-gutter', 'auto']);
    const restoreTouch = touch && lockTouch();
    const restoreRoot = lockStyle(root.style, properties);
    let restorePadding;
    if (before) {
      const after = root.getBoundingClientRect();
      const gap = after.width - before.width;
      if (gap > 0) {
        const left = Math.min(gap, Math.max(0, before.left - after.left));
        const css = getComputedStyle(root);
        restorePadding = lockStyle(root.style, [
          ...(left ? [['padding-left', (parseFloat(css.paddingLeft) + left) + 'px']] : []),
          ...(gap > left ? [['padding-right', (parseFloat(css.paddingRight) + gap - left) + 'px']] : [])
        ]);
      }
    }
    shared.saved = () => {
      if (restoreTouch) restoreTouch();
      restorePadding?.();
      restoreRoot();
      scrollTo({ left: x, top: y, behavior: 'instant' });
    };
  }
  if (!sessions.size) {
    shared.removals ||= new MutationObserver(() => {
      for (const dialog of sessions.keys()) if (!dialog.isConnected) close(dialog);
    });
    shared.removals.observe(document, { childList: true, subtree: true });
  }
  const controller = new AbortController();
  const options = { signal: controller.signal };
  sessions.set(dialog, { opener: returnFocus ? opener : null, controller, scrollLock });
  if (dialog.matches('[data-nl-modal], [data-nl-drawer]')) fitViewport(dialog, options);
  dialog.addEventListener('pointerdown', event => guardTouchClick(dialog, event), { ...options, capture: true });
  dialog.addEventListener('close', () => { if (!dialog.open) release(dialog); }, options);
  if (!dialog.hasAttribute('closedby')) dialog.setAttribute('closedby', 'any');
  if (dialog.matches('[data-nl-drawer], [data-nl-animate-close]')) dialog.addEventListener('cancel', event => {
    if (event.target !== dialog || !event.isTrusted || event.defaultPrevented ||
        dialog.getAttribute('closedby')?.toLowerCase() === 'none') return;
    if (drawerExit(dialog, () => closeNow(dialog))) event.preventDefault();
  }, options);
  if (!('closedBy' in dialog)) {
    const mode = () => dialog.getAttribute('closedby')?.toLowerCase();
    const outside = event => {
      const rect = dialog.getBoundingClientRect();
      return event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom);
    };
    let pressed = null;
    dialog.addEventListener('cancel', event => { if (event.target === dialog && mode() === 'none') event.preventDefault(); }, options);
    dialog.addEventListener('pointerdown', event => { pressed = event.button === 0 && outside(event) ? event.pointerId : null; }, options);
    dialog.addEventListener('pointerup', event => {
      if (pressed === event.pointerId && outside(event) && mode() === 'any' && dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) close(dialog);
      pressed = null;
    }, options);
    dialog.addEventListener('pointercancel', () => { pressed = null; }, options);
  }
  if (focusDialog && dialog.contains(document.activeElement)) document.activeElement.blur();
}

function fitViewport(dialog, options) {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const { style } = dialog;
  let frame = 0;
  function resize() {
    frame = 0;
    if (!dialog.open) return;
    const top = Math.max(0, viewport.offsetTop);
    const height = Math.min(viewport.height, innerHeight - top);
    const constrained = viewport.scale === 1 && height > 0 && innerHeight - height >= 1;
    const bottom = innerHeight - top - height;
    style.setProperty('--_nl-top', constrained ? top + 'px' : '');
    style.setProperty('--_nl-bottom', constrained ? bottom + 'px' : '');
    style.setProperty('--_nl-height', constrained ? height + 'px' : '');
    const field = document.activeElement;
    if (!constrained || field?.closest('dialog') !== dialog ||
        !field.matches('input, textarea, [contenteditable]')) return;
    const box = field.getBoundingClientRect();
    const panel = dialog.getBoundingClientRect();
    // Scroll within the dialog without panning the page again on iOS.
    const start = panel.top + dialog.clientTop + 4;
    const end = start + dialog.clientHeight - 8;
    if (box.top < start) dialog.scrollTop += Math.floor(box.top - start);
    else if (box.bottom > end) dialog.scrollTop += Math.ceil(box.bottom - end);
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(resize); };
  viewport.addEventListener('resize', schedule, options);
  viewport.addEventListener('scroll', schedule, options);
  dialog.addEventListener('focusin', schedule, options);
  options.signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    for (const name of ['--_nl-top', '--_nl-bottom', '--_nl-height']) style.removeProperty(name);
  }, { once: true });
  resize();
}

// Keep an explicitly animated dialog (or a legacy drawer) modal until CSS
// exit settles. A release or reopen invalidates this callback.
export function drawerExit(dialog, done) {
  const session = sessions.get(dialog);
  if (!session || !dialog.open || !dialog.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches ||
      (!dialog.hasAttribute('data-nl-animate-close') &&
       (!dialog.hasAttribute('data-nl-drawer') || CSS.supports('overlay', 'auto')))) return false;
  if (dialog.hasAttribute('data-nl-closing')) return true;
  getComputedStyle(dialog).transform;
  dialog.setAttribute('data-nl-closing', '');
  const animations = dialog.getAnimations().filter(animation => animation.transitionProperty === 'transform' || animation.transitionProperty === 'opacity');
  if (!animations.length) {
    dialog.removeAttribute('data-nl-closing');
    return false;
  }
  session.exit = animations;
  Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
    if (sessions.get(dialog) === session && session.exit === animations && dialog.open) done();
  });
  return true;
}

export function close(dialog, value) {
  if (!drawerExit(dialog, () => closeNow(dialog, value))) closeNow(dialog, value);
}

function closeNow(dialog, value) {
  dialog.close(value);
  release(dialog);
}
