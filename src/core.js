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
  dialog.showModal();
  if (!dialog.isConnected) { dialog.close(); return; }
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
}

export function close(dialog, value) {
  dialog.close(value);
  release(dialog);
}
