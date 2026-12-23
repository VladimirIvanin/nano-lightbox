import { open, close, release } from './core.js';
import { createGalleryCarousel } from './gallery-carousel.js';
import { createGalleryShell, galleryAppearance, guardGalleryEscape } from './gallery-shell.js';
import { afterGalleryExit, stopGalleryPlayers } from './gallery-exit.js';

let active;
let opening = false;
const galleries = globalThis[Symbol.for('nano-lightbox.gallery')] ||= { active: null };

export async function openGallery(trigger, options = {}) {
  if (opening || active?.open) return;
  opening = true;
  try {
    const group = trigger.dataset.nlGallery;
    const scopes = globalThis[Symbol.for('nano-lightbox.instances')]?.scopes;
    const links = group ? [...document.querySelectorAll('a[data-nl-gallery]')].filter(link => link.dataset.nlGallery === group && ![...(scopes?.keys() || [])].some(root => root.contains(link))) : [trigger];
    const index = links.indexOf(trigger);
    if (index < 0) throw new Error('Gallery trigger must be in the document');
    const lifetime = new AbortController();
    const events = { signal: lifetime.signal };
    const dialog = document.createElement('dialog');
    dialog.className = 'nl-gallery';
    dialog.setAttribute('aria-label', trigger.dataset.nlLabel || 'Media gallery');
    const shell = createGalleryShell(dialog, galleryAppearance(trigger, options), {
      close: 'Close gallery', previous: 'Previous slide', next: 'Next slide'
    }, { dismiss, previous: () => carousel.go(carousel.index - 1), next: () => carousel.go(carousel.index + 1) }, links.length, lifetime.signal);
    const items = links.map(link => ({
      src: link.href, type: link.dataset.nlType, embed: link.dataset.nlEmbed,
      alt: link.dataset.nlAlt || link.querySelector('img')?.alt,
      caption: link.dataset.nlCaption, thumb: link.dataset.nlThumb
    }));
    let updateThumbs = () => {};
    if (trigger.closest('[data-nl-thumbs]')) {
      const { createThumbs } = await import('./thumbs.js');
      updateThumbs = createThumbs(dialog.querySelector('.nl-thumbs-slot') || dialog, links, index => carousel.go(index));
    }
    if (galleries.active && !galleries.active.close('replace')) return;
    const carousel = createGalleryCarousel(dialog, shell, items, {
      updateThumbs,
      change: index => dialog.dispatchEvent(new CustomEvent('nl:change', { detail: { index } }))
    });
    const session = { close: dismiss, parent: trigger.closest('dialog[open]') };
    function dismiss() {
      if (dialog.open) close(dialog);
      finish();
      return true;
    }
    function finish() {
      if (lifetime.signal.aborted) return;
      lifetime.abort();
      release(dialog);
      carousel.stop();
      if (active === dialog) active = undefined;
      if (galleries.active === session) galleries.active = null;
      stopGalleryPlayers(dialog);
      afterGalleryExit(dialog, () => {
        carousel.destroy();
        dialog.remove();
      });
    }
    document.body.append(dialog);
    open(dialog, trigger);
    active = dialog;
    galleries.active = session;
    dialog.addEventListener('close', () => { if (!dialog.open) finish(); }, events);
    session.parent?.addEventListener('close', dismiss, events);
    guardGalleryEscape(dialog, trigger);
    carousel.go(index);
    return dialog;
  } finally {
    opening = false;
  }
}
