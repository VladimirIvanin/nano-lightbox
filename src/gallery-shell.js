import { isTopDialog } from './dialog-sessions.js';

export function guardNestedEscape(dialog, trigger, onEscape, shieldParent = true) {
  if (!trigger?.closest('dialog[open], [role="dialog"][aria-modal="true"]')) return;
  const lifetime = new AbortController();
  const capture = { capture: true, signal: lifetime.signal };
  let escapeHeld = false;
  function releaseEscape() {
    escapeHeld = false;
    if (!dialog.open) lifetime.abort();
  }
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (escapeHeld && event.repeat) {
      event.preventDefault();
    } else {
      if (!dialog.open) { releaseEscape(); return; }
      const focusedDialog = event.composedPath().find(node => node instanceof HTMLDialogElement && node.open);
      if (focusedDialog !== dialog && (focusedDialog || !isTopDialog(dialog))) return;
      escapeHeld = true;
      onEscape?.(event);
    }
    // A nested gallery also shields the host's own Escape handler.
    if (shieldParent) event.stopImmediatePropagation();
  }, capture);
  window.addEventListener('keyup', event => {
    if (event.key === 'Escape' && escapeHeld) {
      if (shieldParent) event.stopImmediatePropagation();
      releaseEscape();
    }
  }, capture);
  window.addEventListener('blur', releaseEscape, { signal: lifetime.signal });
  dialog.addEventListener('close', () => {
    // A held Escape can still repeat after the gallery has closed.
    if (!escapeHeld) lifetime.abort();
  }, { once: true });
}

export function readGalleryLink(link) {
  const image = link.querySelector('img');
  const { nlType: type, nlEmbed: embed, nlCaption: caption, nlAlt, nlThumb } = link.dataset;
  return { src: link.href, type, embed, caption, alt: nlAlt || image?.alt,
    thumb: nlThumb || image?.currentSrc || image?.src, element: link };
}

// Both entry points use the same chrome; templates replace only this shell.
export function createGalleryShell(dialog, options, labels, actions, length, signal) {
  const template = typeof options.template === 'string' ? document.querySelector(options.template) : options.template;
  if (options.template && !(template instanceof HTMLTemplateElement)) throw new TypeError('Gallery template must be a <template> or its selector');
  if (template) dialog.append(template.content.cloneNode(true));
  else dialog.innerHTML = `<div class="nl-toolbar"><span class="nl-count"></span><button class="nl-dismiss"></button></div><div class="nl-stage"><div class="nl-track"></div><button class="nl-previous"></button><button class="nl-next"></button></div><div class="nl-footer"><span class="nl-caption"></span></div>`;
  const parts = {};
  for (const name of ['track', 'caption', 'count', 'dismiss', 'previous', 'next']) {
    const nodes = dialog.querySelectorAll(`.nl-${name}`);
    if (nodes.length !== 1) throw new TypeError(`Gallery template needs exactly one .nl-${name}`);
    parts[name] = nodes[0];
  }
  if (parts.track.childElementCount) throw new TypeError('Gallery template track must be empty');
  const paths = { dismiss: 'm6 6 12 12M6 18 18 6', previous: 'm15 6-6 6 6 6', next: 'm9 6 6 6-6 6' };
  for (const name of ['dismiss', 'previous', 'next']) {
    const button = parts[name];
    if (!(button instanceof HTMLButtonElement)) throw new TypeError(`.nl-${name} must be a button`);
    button.type = 'button';
    const label = labels[name === 'dismiss' ? 'close' : name];
    button.setAttribute('aria-label', label);
    button.title = label;
    if (!button.innerHTML.trim()) button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${paths[name]}"/></svg>`;
    button.addEventListener('click', actions[name], { signal });
  }
  parts.previous.hidden = parts.next.hidden = length === 1;
  parts.count.setAttribute('aria-live', 'polite');
  parts.count.setAttribute('aria-atomic', 'true');
  const fade = options.transition === 'fade';
  const loop = options.loop && length > 1;
  // The dialog fills the viewport, including the area outside a narrow stage.
  let pressed;
  const empty = target => target === dialog || target === parts.track || target.matches('.nl-stage, .nl-slide');
  dialog.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || event.isPrimary) pressed = event.button === 0 ? event : null;
  }, { signal });
  dialog.addEventListener('pointercancel', () => { pressed = null; }, { signal });
  dialog.addEventListener('pointerup', event => {
    const start = pressed;
    if (start?.pointerId !== event.pointerId) return;
    pressed = null;
    const x = event.clientX - start.clientX;
    const y = event.clientY - start.clientY;
    if (fade && start.pointerType === 'touch' && parts.track.contains(start.target) &&
      !start.target.closest('video, iframe') && Math.abs(x) >= 40 && Math.abs(x) > Math.abs(y)) {
      (x < 0 ? actions.next : actions.previous)();
    } else if (empty(start.target) && empty(event.target) && Math.hypot(x, y) < 8 &&
      dialog.getAttribute('closedby')?.toLowerCase() === 'any' && dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) actions.dismiss();
  }, { signal });
  if (options.className) dialog.classList.add(...options.className.trim().split(/\s+/).filter(Boolean));
  dialog.dataset.nlTheme = options.theme || 'dark';
  if (options.motion) dialog.dataset.nlMotion = options.motion;
  if (fade) dialog.dataset.nlTransition = 'fade';
  return { ...parts, fade, loop, updateControls(index) {
    const focused = document.activeElement;
    parts.count.textContent = `${index + 1} / ${length}`;
    parts.previous.disabled = !loop && index === 0;
    parts.next.disabled = !loop && index === length - 1;
    // Disabling the focused edge button otherwise drops keyboard navigation
    // outside the dialog in Chromium and Firefox.
    if (focused === parts.previous && focused.disabled) (parts.next.disabled ? parts.dismiss : parts.next).focus({ preventScroll: true });
    if (focused === parts.next && focused.disabled) (parts.previous.disabled ? parts.dismiss : parts.previous).focus({ preventScroll: true });
  } };
}

export function galleryAppearance(trigger, options = {}) {
  const inherited = {};
  for (const name of ['theme', 'template', 'class', 'motion', 'transition']) {
    inherited[name === 'class' ? 'className' : name] = trigger.closest(`[data-nl-${name}]`)?.getAttribute(`data-nl-${name}`);
  }
  const loop = trigger.closest('[data-nl-loop]');
  inherited.loop = !!loop && loop.dataset.nlLoop !== 'false';
  const focus = trigger.closest('[data-nl-return-focus]');
  inherited.returnFocus = !!focus && focus.dataset.nlReturnFocus !== 'false';
  const lock = trigger.closest('[data-nl-scroll-lock]');
  inherited.scrollLock = !!lock && lock.dataset.nlScrollLock !== 'false';
  return { ...inherited, ...options };
}
