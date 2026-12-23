import { open as openDialog, drawerExit, release } from './core.js';
import { isTopDialog } from './dialog-sessions.js';
import { createGalleryCarousel } from './gallery-carousel.js';
import { createGalleryShell, galleryAppearance, guardNestedEscape, readGalleryLink } from './gallery-shell.js';
import { afterGalleryExit, stopGalleryPlayers } from './gallery-exit.js';

// Shared by ESM and classic-script builds, including repeated script loads.
const registry = globalThis[Symbol.for('nano-lightbox.instances')] ||= { scopes: new Map() };
const galleries = globalThis[Symbol.for('nano-lightbox.gallery')] ||= { active: null };
const defaults = { close: 'Close gallery', previous: 'Previous slide', next: 'Next slide', original: 'Open original', gallery: 'Media gallery', unavailable: 'Media unavailable', slide: 'Slide' };

export function getScope(root) { return registry.scopes.get(root); }

export function createScope(root) {
  if (!(root instanceof Element)) throw new TypeError('Scope root must be an Element');
  if (getScope(root)) return getScope(root);
  const controllers = new Map();
  const cleanups = new Set();
  const events = new AbortController();
  let destroyed = false;
  const scope = {
    get root() { return root; },
    get state() { return destroyed ? 'destroyed' : 'ready'; },
    modal(element, options = {}) { return register(element, options, false); },
    gallery(element, options = {}) { return register(element, options, true); },
    addCleanup(fn) {
      if (typeof fn !== 'function') throw new TypeError('Cleanup must be a function');
      if (destroyed) fn(); else cleanups.add(fn);
      return () => cleanups.delete(fn);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      events.abort();
      for (const controller of [...controllers.values()].reverse()) controller.destroy();
      const errors = [];
      for (const cleanup of cleanups) { try { cleanup(); } catch (error) { errors.push(error); } }
      cleanups.clear();
      registry.scopes.delete(root);
      root = null;
      if (errors.length) throw new AggregateError(errors, 'Scope cleanup failed');
    }
  };
  function register(element, options, gallery) {
    if (destroyed) throw new Error('Scope is destroyed');
    if (!(element instanceof Element) || !root.contains(element)) throw new TypeError('Controller element must belong to its scope');
    if (!gallery && !(element instanceof HTMLDialogElement)) throw new TypeError('Modal must be a dialog');
    if (controllers.has(element)) return controllers.get(element);
    const controller = createController(scope, element, options, gallery, () => controllers.delete(element), owns);
    controllers.set(element, controller);
    return controller;
  }
  function owns(node, container) {
    for (let current = node; current; current = current.parentElement) {
      if (current === container) return true;
      if (controllers.has(current) || (current !== root && getScope(current))) return false;
    }
    return false;
  }
  root.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target.closest?.('[data-nl-open], [data-nl-close], a');
    if (!target) return;
    // The nearest scope owns the event.
    for (let node = target; node && node !== root; node = node.parentElement) if (getScope(node)) return;
    if (target.hasAttribute('data-nl-close')) {
      const controller = controllers.get(target.closest('dialog'));
      if (controller) { event.preventDefault(); controller.close('button'); }
    } else if (target.hasAttribute('data-nl-open')) {
      const dialog = [...controllers.keys()].find(node => node instanceof HTMLDialogElement && node.id === target.dataset.nlOpen);
      if (dialog) { event.preventDefault(); controllers.get(dialog).open(target); }
    } else if (!target.download && (!target.target || target.target === '_self')) {
      for (let node = target; node; node = node.parentElement) {
        const controller = controllers.get(node);
        if (controller?.isGallery && controller.matches(target)) {
          event.preventDefault(); controller.open(target); break;
        }
        if (node === root) break;
      }
    }
  }, { signal: events.signal });
  registry.scopes.set(root, scope);
  return scope;
}

function createController(scope, container, initial, isGallery, unregister, owns) {
  let options = { closedby: 'any', returnFocus: true, selector: 'a[data-nl-gallery]', ...initial, labels: { ...initial.labels }, ...(initial.items ? { items: initial.items.map(item => ({ ...item })) } : {}) };
  let applied, dialog = isGallery ? null : container, state = 'closed', pending, generation = 0;
  let items = [], index = -1, trigger, selection, parent, view, lifecycle, nativeCancel;
  const exits = new Set();
  let listeners = new Map();
  const target = new EventTarget();
  const controller = {
    isGallery,
    get state() { return state; },
    get dialog() { return dialog; },
    get index() { return index; },
    get items() { return items.map(item => ({ ...item })); },
    get parent() { return parent; },
    matches(node) { return !options.items && node.matches(options.selector) && owns(node, container); },
    setOptions(next) {
      if (state === 'destroyed') return;
      options = { ...options, ...next, labels: { ...options.labels, ...next.labels } };
      if (next.items) options.items = next.items.map(item => ({ ...item }));
    },
    on(name, handler, settings = {}) {
      if (state === 'destroyed' || settings.signal?.aborted) return () => {};
      const remove = () => { target.removeEventListener(name, wrapped); settings.signal?.removeEventListener('abort', remove); listeners.get(name)?.delete(remove); };
      const wrapped = event => { if (settings.once) remove(); handler(event); };
      if (!listeners.has(name)) listeners.set(name, new Map());
      listeners.get(name).set(remove, handler);
      target.addEventListener(name, wrapped);
      settings.signal?.addEventListener('abort', remove, { once: true });
      return remove;
    },
    off(name, handler) { for (const [remove, fn] of listeners.get(name) || []) if (!handler || fn === handler) remove(); },
    open(input) {
      if (state === 'open' && !dialog.open) finish(nativeReason());
      if (pending) return pending;
      if (state === 'destroyed') return Promise.resolve(false);
      if (state === 'open') return Promise.resolve(true);
      const token = ++generation;
      state = 'opening';
      pending = Promise.resolve().then(() => {
        if (state !== 'opening' || token !== generation) return false;
        applied = { ...(isGallery ? galleryAppearance(input instanceof Element ? input : container, options) : options), labels: { ...defaults, ...options.labels } };
        selection = input instanceof Element ? input : undefined;
        trigger = selection || document.activeElement;
        if (isGallery) {
          items = readItems(selection);
          index = selection ? items.findIndex(item => item.element === selection) : (input ?? 0);
          if (!items.length || !Number.isInteger(index) || index < 0 || index >= items.length) { state = 'closed'; return false; }
        }
        const allowed = emit('beforeopen', {}, true);
        if (token !== generation) return false;
        if (!allowed) { state = 'closed'; return false; }
        const replaced = !isGallery || !galleries.active || galleries.active === controller || galleries.active.close('replace');
        if (token !== generation) return false;
        if (!replaced || !container.isConnected) { state = 'closed'; return false; }
        parent = trigger?.closest('dialog');
        lifecycle = new AbortController();
        if (isGallery) {
          dialog = document.createElement('dialog');
          dialog.className = 'nl-gallery';
          dialog.setAttribute('aria-label', applied.labels.gallery);
          document.body.append(dialog);
        }
        dialog.setAttribute('closedby', applied.closedby);
        dialog.addEventListener('cancel', event => {
          if (event.target !== dialog || event.defaultPrevented) return;
          if (dialog.getAttribute('closedby')?.toLowerCase() === 'none') { event.preventDefault(); return; }
          if (!event.isTrusted) {
            event.preventDefault();
            controller.close('cancel');
          } else if (canClose('cancel')) {
            if (drawerExit(dialog, () => finish('cancel'))) { event.preventDefault(); return; }
            nativeCancel = event;
            setTimeout(() => { if (nativeCancel === event && dialog?.open) nativeCancel = null; });
          } else event.preventDefault();
        }, { signal: lifecycle.signal });
        dialog.addEventListener('close', () => { if (!dialog?.open) finish(nativeReason()); }, { signal: lifecycle.signal });
        if (parent && parent !== dialog) parent.addEventListener('close', () => controller.close('parent', true), { signal: lifecycle.signal });
        if (isGallery) view = renderGallery(dialog, items, applied, changed, error => emit('error', { error }), () => controller.close('button'));
        const openingDialog = dialog;
        openDialog(openingDialog, applied.returnFocus ? trigger : null);
        if (token !== generation) { release(openingDialog); return false; }
        dialog.addEventListener('keydown', handleEscape, { signal: lifecycle.signal });
        // With no initial focus Escape can reach the window outside the dialog.
        window.addEventListener('keydown', event => {
          if (event.key === 'Escape' && !event.composedPath().includes(dialog)) handleEscape(event);
        }, { signal: lifecycle.signal });
        if (isGallery) guardNestedEscape(dialog, trigger, handleEscape);
        else if (parent && parent !== dialog) guardNestedEscape(dialog, trigger, undefined, false);
        state = 'open';
        if (isGallery) galleries.active = controller;
        emit('open');
        if (token === generation && state === 'open' && isGallery) view.go(index);
        return token === generation && state === 'open';
      }).catch(error => {
        if (token === generation && state !== 'destroyed') { finish('error'); emit('error', { error }); }
        return false;
      }).finally(() => { if (token === generation) pending = null; });
      return pending;
    },
    close(reason = 'api', force = false) {
      if (state === 'closed' || state === 'destroyed') return true;
      if (state === 'open' && !dialog.open) { finish(nativeReason()); return true; }
      if (!canClose(reason, force)) return false;
      if (!force && state === 'open' && drawerExit(dialog, () => finish(reason))) return true;
      finish(reason);
      return true;
    },
    destroy() {
      if (state === 'destroyed') return;
      controller.close('destroy', true);
      for (const remove of exits) remove();
      state = 'destroyed';
      emit('destroy');
      for (const name of listeners.keys()) controller.off(name);
      listeners.clear();
      unregister();
      unregister = null;
      container = dialog = trigger = parent = null;
      items = [];
      options = applied = null;
    }
  };
  function canClose(reason, force) {
    if (!force && !emit('beforeclose', { reason }, true)) return false;
    const child = galleries.active;
    return isGallery || child?.parent !== dialog || child.close('parent', force);
  }
  function nativeReason() {
    return nativeCancel && !nativeCancel.defaultPrevented ? 'cancel' : 'native';
  }
  function handleEscape(event) {
    if (event.key !== 'Escape' || !event.isTrusted || event.defaultPrevented || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const top = event.composedPath().find(node => node instanceof Element &&
      (node.matches('dialog[open]') || (node.popover && node.matches(':popover-open'))));
    if (top !== dialog && (top || !isTopDialog(dialog))) return;
    if ('popover' in dialog && [...dialog.querySelectorAll(':popover-open')].some(node => node.popover !== 'manual')) return;
    // Native close watchers can send a non-cancelable Escape after a veto.
    event.preventDefault();
    if (event.repeat || dialog.getAttribute('closedby')?.toLowerCase() === 'none') return;
    if (dialog.requestClose) {
      const current = dialog;
      current.requestClose();
      if (state === 'open' && dialog === current && !current.open) finish(nativeReason());
    } else dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  }
  function emit(name, detail = {}, cancelable = false) {
    return target.dispatchEvent(new CustomEvent(name, { cancelable, detail: { controller, scope, dialog, index, item: items[index], element: items[index]?.element, ...detail } }));
  }
  function readItems(input) {
    const settings = state === 'open' ? applied : options;
    if (settings.items) return settings.items.map(item => ({ ...item }));
    const group = input?.dataset.nlGallery;
    return [...container.querySelectorAll(settings.selector)]
      .filter(link => owns(link, container) && (!input || (group ? link.dataset.nlGallery === group : link === input)))
      .map(readGalleryLink);
  }
  function finish(reason) {
    if (state === 'closed' || state === 'destroyed') return;
    ++generation;
    pending = null;
    if (!isGallery && galleries.active?.parent === dialog) galleries.active.close('parent', true);
    const closedDialog = dialog;
    lifecycle?.abort();
    const closedView = view;
    view = null;
    state = 'closed';
    if (galleries.active === controller) galleries.active = null;
    if (isGallery) dialog = null;
    if (closedDialog) { if (closedDialog.open) closedDialog.close(); release(closedDialog); }
    if (isGallery && closedDialog) {
      closedView?.stop();
      stopGalleryPlayers(closedDialog);
      const remove = () => {
        if (!exits.delete(remove)) return;
        closedView?.destroy();
        closedDialog.remove();
      };
      exits.add(remove);
      if (reason === 'destroy' || reason === 'error') remove();
      else afterGalleryExit(closedDialog, remove);
    }
    parent = trigger = selection = nativeCancel = null;
    emit('close', { reason, dialog: closedDialog });
  }
  function select(next) {
    if (state === 'open' && next !== index) view.go(next);
  }
  function changed(next, announce, cause) {
    index = next;
    const selectedView = view;
    if (cause) emit('error', { error: cause });
    if (state !== 'open' || view !== selectedView || index !== next) return;
    dialog.dispatchEvent(new CustomEvent('nl:change', { detail: { index } }));
    if (announce && state === 'open' && view === selectedView && index === next) emit('change');
  }
  if (isGallery) Object.assign(controller, {
    goTo: select,
    next: () => { if (state === 'open') view.step(1, index); },
    prev: () => { if (state === 'open') view.step(-1, index); },
    refresh() {
      if (state === 'destroyed' || (state === 'open' ? applied.items : options.items)) return;
      const old = items[index]?.element;
      items = readItems(state === 'open' ? selection : undefined);
      rebuild(Math.max(0, items.findIndex(item => item.element === old)));
    },
    setItems(next) {
      if (state === 'destroyed') return;
      if (!Array.isArray(next)) throw new TypeError('Items must be an array');
      options.items = next.map(item => ({ ...item }));
      if (state === 'open') applied.items = options.items;
      items = options.items.map(item => ({ ...item }));
      rebuild(0);
    }
  });
  function rebuild(next) {
    if (state !== 'open') return;
    if (!items.length) { controller.close('empty', true); return; }
    const focused = document.activeElement;
    const focusRole = dialog.contains(focused) ? view.focusRole(focused) : null;
    index = next;
    view.destroy(); dialog.replaceChildren();
    view = renderGallery(dialog, items, applied, changed, error => emit('error', { error }), () => controller.close('button'));
    view.go(index, false);
    if (focusRole && state === 'open' && !dialog.contains(document.activeElement)) view.focus(focusRole);
    if (state === 'open') emit('change');
  }
  return controller;
}

function renderGallery(dialog, items, options, change, error, close) {
  const abort = new AbortController();
  const labels = options.labels;
  const button = (label, text, action) => {
    const node = document.createElement('button'); node.type = 'button'; node.textContent = text; node.setAttribute('aria-label', label);
    node.addEventListener('click', action, { signal: abort.signal }); return node;
  };
  const shell = createGalleryShell(dialog, options, labels, {
    dismiss: close, previous: () => carousel.step(-1), next: () => carousel.step(1)
  }, items.length, abort.signal);
  const { dismiss, previous, next } = shell;
  const thumbs = [];
  if (options.thumbs) {
    const strip = document.createElement('div'); strip.className = 'nl-thumbs';
    items.forEach((item, i) => {
      const node = button(`${labels.slide} ${i + 1}`, String(i + 1), () => carousel.go(i));
      if (item.thumb) { const img = document.createElement('img'); img.src = item.thumb; img.alt = ''; img.loading = 'lazy'; node.replaceChildren(img); }
      strip.append(node); thumbs.push(node);
    });
    (dialog.querySelector('.nl-thumbs-slot') || dialog).append(strip);
  }
  const carousel = createGalleryCarousel(dialog, shell, items, {
    labels, change, error,
    updateThumbs(index) {
      thumbs.forEach((node, i) => node.setAttribute('aria-current', String(i === index)));
      const thumb = thumbs[index];
      if (thumb) thumb.parentElement.scrollTo({ left: thumb.offsetLeft - thumb.parentElement.offsetLeft - (thumb.parentElement.clientWidth - thumb.clientWidth) / 2, behavior: 'instant' });
    }
  });
  function stop() {
    abort.abort();
    carousel.stop();
  }
  return {
    go: carousel.go,
    step: carousel.step,
    stop,
    focusRole(element) {
      if (element === previous) return 'previous';
      if (element === next) return 'next';
      if (thumbs.includes(element)) return 'thumb';
      return 'dismiss';
    },
    focus(role) {
      const candidates = { thumb: [thumbs[carousel.index]], previous: [previous, next], next: [next, previous] };
      const button = candidates[role]?.find(button => button && !button.disabled && !button.hidden) || dismiss;
      button.focus({ preventScroll: true });
    },
    destroy() { abort.abort(); carousel.destroy(); }
  };
}
