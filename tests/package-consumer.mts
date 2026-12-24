import 'nano-lightbox';
import 'nano-lightbox/core.css';
import 'nano-lightbox/gallery.css';
import 'nano-lightbox/thumbs.css';
import 'nano-lightbox/browser-build/nano-lightbox.css';
import 'nano-lightbox/browser-build/nano-lightbox.min.js';
import 'nano-lightbox/nano-lightbox.js';
import { close, open, release } from 'nano-lightbox/core';
import { openGallery } from 'nano-lightbox/gallery';
import { createScope, getScope, type GalleryItem, type Scope } from 'nano-lightbox/instances';
import { resolveMedia, type ResolvedMedia } from 'nano-lightbox/providers';
import { createThumbs } from 'nano-lightbox/thumbs';

const dialog = document.createElement('dialog');
const link = document.createElement('a');
const root = document.createElement('section');
open(dialog, link, { scrollLock: false });
close(dialog, 'done');
release(dialog);
const compact = await openGallery(link, { motion: 'slide-down', transition: 'fade', loop: true, scrollLock: false });
compact?.addEventListener('nl:change', event => event.detail.index.toFixed());
compact?.addEventListener('close', event => event.preventDefault());
const media: ResolvedMedia = resolveMedia(link.href);
createThumbs(dialog, [link], index => index.toFixed())(0);

const scope: Scope = createScope(root);
const found: Scope | undefined = getScope(root);
const modal = scope.modal(dialog, { closedby: 'any', scrollLock: false });
const opened: boolean = await modal.open(link);
const items: readonly GalleryItem[] = [{ src: media.src }];
const gallery = scope.gallery(root, { thumbs: true, items });
gallery.setOptions({ items: null, scrollLock: true });
gallery.setItems(items);
gallery.on('change', event => {
  event.detail.controller.goTo(event.detail.index);
  event.detail.item?.src.toUpperCase();
});
gallery.on('beforeclose', event => {
  if (event.detail.reason === 'cancel') event.preventDefault();
}, { once: true, signal: new AbortController().signal });
gallery.off('error');
await gallery.open(0);
const classic: Scope = NanoLightbox.createScope(root);
const fromWindow: Scope | undefined = window.NanoLightbox.getScope(root);

// @ts-expect-error Modal controllers accept opener elements.
await modal.open(0);
// @ts-expect-error A media item requires its source.
gallery.setItems([{ caption: 'Missing source' }]);
// @ts-expect-error Controller subscriptions use known event names.
gallery.on('unknown', () => {});
