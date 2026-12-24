import type { GalleryAppearance, GalleryDialog } from './gallery.js';

export type ControllerState = 'closed' | 'opening' | 'open' | 'destroyed';
export type CloseMode = 'any' | 'closerequest' | 'none';

export interface GalleryLabels {
  close: string;
  previous: string;
  next: string;
  original: string;
  gallery: string;
  unavailable: string;
  slide: string;
}

export interface ModalOptions {
  closedby?: CloseMode;
  returnFocus?: boolean;
  scrollLock?: boolean;
  labels?: Partial<GalleryLabels>;
}

export interface GalleryItem {
  src: string;
  type?: string;
  embed?: string;
  caption?: string;
  alt?: string;
  thumb?: string;
  element?: HTMLAnchorElement;
}

export interface GalleryOptions extends ModalOptions, GalleryAppearance {
  thumbs?: boolean;
  selector?: string;
  items?: readonly GalleryItem[] | null;
}

export interface ControllerEventDetail<Controller> {
  controller: Controller;
  scope: Scope;
  dialog: HTMLDialogElement | null;
  index: number;
  item: GalleryItem | undefined;
  element: GalleryItem['element'];
  reason?: string;
  error?: unknown;
}

export interface ControllerEvents<Controller> {
  beforeopen: ControllerEventDetail<Controller>;
  open: ControllerEventDetail<Controller>;
  change: ControllerEventDetail<Controller>;
  beforeclose: ControllerEventDetail<Controller> & { reason: string };
  close: ControllerEventDetail<Controller> & { reason: string };
  destroy: ControllerEventDetail<Controller>;
  error: ControllerEventDetail<Controller> & { error: unknown };
}

export interface SubscriptionOptions {
  once?: boolean;
  signal?: AbortSignal;
}

interface Controller<Options, Input> {
  readonly state: ControllerState;
  readonly dialog: HTMLDialogElement | null;
  readonly index: number;
  readonly items: GalleryItem[];
  readonly parent: HTMLDialogElement | null | undefined;
  open(input?: Input): Promise<boolean>;
  close(reason?: string): boolean;
  setOptions(options: Options): void;
  on<Name extends keyof ControllerEvents<this>>(name: Name,
    handler: (event: CustomEvent<ControllerEvents<this>[Name]>) => void,
    options?: SubscriptionOptions): () => void;
  off<Name extends keyof ControllerEvents<this>>(name: Name,
    handler?: (event: CustomEvent<ControllerEvents<this>[Name]>) => void): void;
  destroy(): void;
}

export interface ModalController extends Controller<ModalOptions, Element> {
  readonly isGallery: false;
}

export interface GalleryController extends Controller<GalleryOptions, number | HTMLAnchorElement> {
  readonly isGallery: true;
  readonly dialog: GalleryDialog | null;
  goTo(index: number): void;
  next(): void;
  prev(): void;
  refresh(): void;
  setItems(items: readonly GalleryItem[]): void;
}

export interface Scope {
  readonly root: Element | null;
  readonly state: 'ready' | 'destroyed';
  modal(dialog: HTMLDialogElement, options?: ModalOptions): ModalController;
  gallery(container: Element, options?: GalleryOptions): GalleryController;
  addCleanup(cleanup: () => void): () => boolean;
  destroy(): void;
}

export function createScope(root: Element): Scope;
export function getScope(root: Element): Scope | undefined;
