// Native close releases focus and modality immediately. Keep the generated
// panel connected only for transitions on the dialog and its backdrop.
export function afterGalleryExit(dialog, done) {
  dialog.inert = true;
  const transitions = getComputedStyle(dialog).display === 'none' ? [] :
    dialog.getAnimations({ subtree: true }).filter(animation =>
      animation.transitionProperty && animation.effect.target === dialog
    );
  if (transitions.length) Promise.allSettled(transitions.map(animation => animation.finished)).then(done);
  else done();
}

export function stopGalleryPlayers(dialog) {
  for (const iframe of dialog.querySelectorAll('iframe')) iframe.remove();
  for (const video of dialog.querySelectorAll('video')) video.pause();
}
