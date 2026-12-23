import { isTopDialog } from './dialog-sessions.js';
import { resolveMedia } from './providers.js';

export function createGalleryCarousel(dialog, shell, items, { updateThumbs, change, error, labels = {} }) {
  const { track, caption, dismiss, fade, loop, updateControls } = shell;
  const slides = items.map(() => {
    const slide = document.createElement('div');
    slide.className = 'nl-slide';
    slide.setAttribute('inert', '');
    track.append(slide);
    return slide;
  });
  const mounted = new Map();
  const abort = new AbortController();
  let current = -1;
  let width, timer, touching = false;

  function prepare(index, active = false) {
    const slide = slides[index];
    const { src, type, embed, alt, thumb, caption } = items[index];
    let record = mounted.get(index);
    if (!record) {
      record = {};
      mounted.set(index, record);
      try {
        record.media = resolveMedia(src, { type, embed });
      } catch (cause) {
        record.failure = cause;
        slide.textContent = labels.unavailable || 'Media unavailable';
      }
      if (record.media || !error) {
        const link = document.createElement('a');
        link.className = 'nl-original';
        link.href = src;
        link.textContent = labels.original || 'Open original';
        link.target = '_blank';
        link.rel = 'noopener';
        if (['http:', 'https:'].includes(link.protocol)) slide.append(link);
      }
    }
    const media = record.media;
    if (!media || record.node || (!active && media.type !== 'image')) return;
    const node = document.createElement(media.type === 'image' ? 'img' : media.type);
    if (media.type === 'image') {
      node.alt = alt || '';
      node.draggable = false;
      node.onerror = () => {
        if (abort.signal.aborted || !node.parentNode) return;
        slide.textContent = labels.unavailable || 'Image unavailable';
        record.failure = new Error('Image unavailable');
        if (index === current) error?.(record.failure);
      };
    } else if (media.type === 'video') {
      node.controls = true;
      node.playsInline = true;
      node.preload = 'metadata';
      if (thumb) node.poster = thumb;
    } else {
      node.title = caption || labels.gallery || 'Video player';
      node.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
      node.allowFullscreen = true;
    }
    node.src = media.src;
    slide.prepend(node);
    record.node = node;
  }

  function warm(index) {
    for (let i = Math.max(0, index - 1); i <= Math.min(items.length - 1, index + 1); i++) prepare(i);
  }

  function removePlayer(record) {
    const player = record.node;
    if (!player || player.tagName === 'IMG') return;
    if (player.tagName === 'VIDEO') {
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    player.remove();
    record.node = null;
  }

  function trim(keep, outgoing) {
    for (const [index, record] of mounted) {
      if (index === keep) continue;
      removePlayer(record);
      if (index !== outgoing && Math.abs(index - keep) > 1) {
        slides[index].replaceChildren();
        mounted.delete(index);
      }
    }
  }

  function activate(index) {
    if (current >= 0) {
      const outgoing = slides[current];
      if (outgoing.contains(document.activeElement)) dismiss.focus({ preventScroll: true });
      outgoing.setAttribute('inert', '');
      const record = mounted.get(current);
      if (record.node?.tagName === 'IFRAME') removePlayer(record);
      else if (record.node?.tagName === 'VIDEO') record.node.pause();
    }
    current = index;
    slides[index].removeAttribute('inert');
    caption.textContent = items[index].caption || '';
    updateControls(index);
    updateThumbs(index);
  }

  function finish(outgoing) {
    trim(current, outgoing);
    prepare(current, true);
  }

  function notify(index, announce) {
    change(index, announce, mounted.get(index).failure);
  }

  function nearest() {
    return Math.max(0, Math.min(items.length - 1, Math.round(track.scrollLeft / width)));
  }

  function settle() {
    if (touching || !width || !dialog.open) return;
    const index = nearest();
    const changed = index !== current;
    if (changed) activate(index);
    finish();
    if (changed) notify(index, true);
  }

  function waitForSnap() {
    clearTimeout(timer);
    timer = setTimeout(settle, 140);
  }

  function scroll(instant) {
    width = track.clientWidth;
    const left = current * width;
    track.scrollTo({ left, behavior: instant ? 'instant' : 'auto' });
    if (instant || Math.abs(track.scrollLeft - left) <= 1) { clearTimeout(timer); finish(); }
    else waitForSnap();
  }

  function go(index, announce = true) {
    if (abort.signal.aborted || !dialog.open || !Number.isInteger(index) || !slides[index] || index === current) return;
    const previous = current;
    activate(index);
    warm(index);
    // Keep the outgoing image mounted during the fade, even on a thumbnail jump.
    if (fade) finish(previous);
    else scroll(previous < 0);
    notify(index, announce);
  }

  function step(offset, from = current) {
    const index = from + offset;
    go(loop ? (index + items.length) % items.length : index);
  }

  const events = { signal: abort.signal };
  let observer;
  if (!fade) {
    track.addEventListener('scroll', () => {
      if (!width || !dialog.open) return;
      const index = nearest();
      warm(index);
      const player = mounted.get(current).node;
      if (index !== current && player?.tagName === 'VIDEO') player.pause();
      waitForSnap();
    }, events);
    // Pointer events are canceled as soon as the browser takes over a touch scroll.
    track.addEventListener('touchstart', () => { touching = true; }, { ...events, passive: true });
    const endTouch = event => {
      if (!touching || event.touches.length) return;
      touching = false;
      waitForSnap();
    };
    for (const type of ['touchend', 'touchcancel']) window.addEventListener(type, endTouch, events);
    observer = new ResizeObserver(() => {
      if (current >= 0 && dialog.open && track.clientWidth !== width) scroll(true);
    });
    observer.observe(track);
  }
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || !isTopDialog(dialog) ||
        event.composedPath().some(node => node !== dialog && node instanceof HTMLDialogElement && node.open)) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target.closest?.('input, textarea, select, video, iframe, [contenteditable]')) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      step(event.key === 'ArrowRight' ? 1 : -1);
    }
  }, events);
  function stop() {
    abort.abort();
    observer?.disconnect();
    clearTimeout(timer);
  }
  return {
    get index() { return current; },
    go, step,
    stop,
    destroy() {
      stop();
      trim(Infinity);
    }
  };
}
