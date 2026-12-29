/** Where the choice of light or dark mode is kept (see `theme-choice.ts`). */
export const THEME_KEY = 'mm.theme';

/**
 * Inline script for `<head>`: puts a stored choice on `<html data-theme>` before the first paint,
 * so a page never flashes in the other mode. The tokens do the rest (packages/ui tokens.css).
 */
export const THEME_BOOT = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}})();`;
