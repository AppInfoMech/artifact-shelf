/* global shelf */
const form = document.querySelector('form'), field = document.getElementById('password');
const button = document.querySelector('button'), note = document.getElementById('note');
const say = (t) => { note.textContent = t; };

async function enter() {
  await navigator.serviceWorker.register(`${shelf.base}sw.js`, { scope: shelf.base, updateViaCache: 'none' });
  await navigator.serviceWorker.ready;
  // Guards against going round in circles if this browser never lets the worker answer.
  const tries = +(sessionStorage.getItem('tries') || 0);
  if (tries > 2) { sessionStorage.removeItem('tries'); say('The password is right, but this browser did not open the site. Close this tab and open the link again.'); return; }
  sessionStorage.setItem('tries', tries + 1);
  location.reload();
}

async function start() {
  if (!('serviceWorker' in navigator) || !globalThis.crypto?.subtle || !globalThis.DecompressionStream) {
    form.hidden = true;
    say('This browser window cannot open the site. Use a normal, not private, window in a current version of Chrome, Edge, Firefox or Safari.');
    return;
  }
  const key = await shelf.savedKey().catch(() => null);
  if (key && await shelf.list(key).catch(() => null)) { form.hidden = true; say('Opening…'); await enter(); return; }
  sessionStorage.removeItem('tries');
  button.disabled = false;
  field.focus();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!field.value.trim()) { say('Type the password first.'); return; }
  button.disabled = true;
  say('Checking…');
  try {
    const r = await fetch(`${shelf.base}lock.json`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`lock ${r.status}`);
    const key = await shelf.keyFrom(field.value, await r.json());
    if (await shelf.list(key)) {
      await shelf.saveKey(key);
      sessionStorage.removeItem('tries');
      say('Opening…');
      await enter();
    } else { say('That password does not match. Check it and try again.'); field.select(); }
  } catch (error) {
    console.error(error);
    say('The site did not load. Check your connection and try again. If this is a private window, use a normal one.');
  }
  button.disabled = false;
});
start().catch((error) => { console.error(error); say('This browser window cannot open the site. Use a normal, not private, window.'); });
