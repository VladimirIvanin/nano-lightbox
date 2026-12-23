const shared = globalThis[Symbol.for('nano-lightbox.core')] ||= { sessions: new Map() };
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

export function release(dialog) {
  const session = sessions.get(dialog);
  if (!sessions.delete(dialog)) return;
  session.controller.abort();
  if (!sessions.size) {
    shared.removals?.disconnect();
    shared.saved();
  }
  if (!sessions.size || [...sessions.keys()].pop().contains(session.opener)) session.opener?.focus({ preventScroll: true });
}

export function open(dialog, opener = document.activeElement) {
  if (dialog.open) return;
  release(dialog);
  const x = scrollX;
  const y = scrollY;
  // Focus the dialog itself unless its markup opts in to a descendant.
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
  catch (error) { restoreFocusAttributes(); throw error; }
  if (!dialog.isConnected) dialog.close();
  if (!dialog.open) { restoreFocusAttributes(); return; }
  if (!sessions.size) {
    const { body, documentElement: root } = document;
    const padding = parseFloat(getComputedStyle(body).paddingRight) + innerWidth - root.clientWidth;
    const restoreBody = lockStyle(body.style, [
      ['position', 'fixed'], ['top', -y + 'px'], ['left', -x + 'px'], ['width', '100%'],
      ['box-sizing', 'border-box'], ['padding-right', padding + 'px']
    ]);
    const restoreRoot = lockStyle(root.style, [['overflow-x', 'hidden'], ['overflow-y', 'hidden']]);
    shared.saved = () => {
      restoreBody();
      restoreRoot();
      scrollTo({ left: x, top: y, behavior: 'instant' });
    };
    shared.removals ||= new MutationObserver(() => {
      for (const dialog of sessions.keys()) if (!dialog.isConnected) close(dialog);
    });
    shared.removals.observe(document, { childList: true, subtree: true });
  }
  const controller = new AbortController();
  const options = { signal: controller.signal };
  sessions.set(dialog, { opener, controller });
  if (focusDialog) options.signal.addEventListener('abort', restoreFocusAttributes, { once: true });
  if (dialog.matches('[data-nl-modal], [data-nl-drawer]')) fitViewport(dialog, options);
  dialog.addEventListener('close', () => { if (!dialog.open) release(dialog); }, options);
  if (!dialog.hasAttribute('closedby')) dialog.setAttribute('closedby', 'any');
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
  if (focusDialog && document.activeElement !== dialog) dialog.focus({ preventScroll: true });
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

export function close(dialog, value) {
  dialog.close(value);
  release(dialog);
}
