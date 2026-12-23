declare global {
  var NanoLightbox: typeof import('./instances.js');
  interface Window {
    NanoLightbox: typeof NanoLightbox;
  }
}

export {};
