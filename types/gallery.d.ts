export interface GalleryAppearance {
  theme?: 'light' | 'dark';
  className?: string;
  template?: string | HTMLTemplateElement;
  motion?: 'scale' | 'slide-up' | 'slide-down';
  transition?: 'slide' | 'fade';
  loop?: boolean;
  returnFocus?: boolean;
  scrollLock?: boolean;
}

export interface GalleryDialog extends HTMLDialogElement {
  addEventListener: ((type: 'nl:change', listener: (event: CustomEvent<{ index: number }>) => void,
    options?: boolean | AddEventListenerOptions) => void) & HTMLDialogElement['addEventListener'];
}

export function openGallery(trigger: HTMLAnchorElement, options?: GalleryAppearance): Promise<GalleryDialog | undefined>;
