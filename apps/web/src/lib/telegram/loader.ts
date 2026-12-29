import { TELEGRAM_WEB_APP_SCRIPT_URL } from './webapp';

/** Fired on `window` when Telegram's script has loaded, or has failed or taken too long. */
export const TELEGRAM_SETTLED_EVENT = 'mm:telegram';
/** After this the shop goes on as in a browser; a script that arrives later still counts. */
const GIVE_UP_MS = 8000;

/**
 * Inline script for `<head>`: loads Telegram's Mini App script only where the page may be a Mini
 * App (launch parameters in the URL or kept from an earlier page of this tab, Telegram's own
 * bridge, or a frame). In a plain browser it is never requested: as an ordinary blocking script it
 * held the first paint back for over a second, for a feature those visitors do not have.
 *
 * While it loads, `window.__mmTelegram` is `'loading'` and {@link isTelegramPending} is true, so
 * nobody is treated as signed out before Telegram has had its say.
 */
export const TELEGRAM_LOADER = `(function(){
var w=window,inside=true;
try{inside=/tgWebApp/.test(location.hash)||!!w.TelegramWebviewProxy||w.parent!==w||(sessionStorage.getItem('__telegram__initParams')||'').indexOf('tgWebAppData')!==-1}catch(e){}
if(!inside)return;
w.__mmTelegram='loading';
function settle(){w.__mmTelegram='settled';w.dispatchEvent(new Event('${TELEGRAM_SETTLED_EVENT}'))}
var s=document.createElement('script');
s.src='${TELEGRAM_WEB_APP_SCRIPT_URL}';
s.onload=s.onerror=settle;
document.head.appendChild(s);
setTimeout(function(){if(w.__mmTelegram==='loading')settle()},${GIVE_UP_MS});
})();`;

/** True while Telegram's script is on its way: not yet known whether this is a Mini App. */
export function isTelegramPending(): boolean {
  return typeof window !== 'undefined' && window.__mmTelegram === 'loading';
}

export function onTelegramSettled(listener: () => void): () => void {
  window.addEventListener(TELEGRAM_SETTLED_EVENT, listener);
  return () => window.removeEventListener(TELEGRAM_SETTLED_EVENT, listener);
}
