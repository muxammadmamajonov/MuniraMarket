let locks = 0;
let previous = '';

/**
 * Stops the page behind a dialog from scrolling; the returned function gives it back. Counted, not
 * saved per dialog: one dialog may open while another is still closing (the address sheet opens the
 * map), and the later one would otherwise "restore" the lock of the first and freeze the page.
 */
export function lockPageScroll(): () => void {
  if (locks === 0) {
    previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  locks += 1;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    locks -= 1;
    if (locks === 0) document.body.style.overflow = previous;
  };
}
