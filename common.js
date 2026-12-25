// Shared by the lock page and the service worker (a classic script, so both can load it).
/* global self */
self.shelf = (() => {
  const text = new TextEncoder();
  const store = (mode, act) => new Promise((ok, no) => {
    const open = indexedDB.open('shelf-lock', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('keys', mode), r = act(tx.objectStore('keys'));
      tx.oncomplete = () => { open.result.close(); ok(r?.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); no(tx.error); };
    };
  });
  const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

  return {
    base: '/artifact-shelf/',
    /** Capitals, extra spaces and hyphens in the password don't matter. */
    tidy: (p) => p.normalize('NFKC').toLowerCase().replace(/[\s\-\u2010-\u2015]+/g, ' ').trim(),
    async keyFrom(password, lock) {
      const raw = await crypto.subtle.importKey('raw', text.encode(this.tidy(password)), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(lock.salt), iterations: lock.rounds }, raw, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    },
    /** Sealed files are a 12-byte nonce, then gzip inside AES-GCM. Throws if the key is wrong. */
    async open(key, sealed) {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.slice(0, 12) }, key, sealed.slice(12));
      return new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    },
    async list(key) {
      const r = await fetch(`${this.base}list.bin`, { cache: 'no-store' });
      if (!r.ok) throw new Error(`list ${r.status}`);
      const sealed = await r.arrayBuffer();
      try { return JSON.parse(new TextDecoder().decode(await this.open(key, sealed))); } catch { return null; }
    },
    savedKey: () => store('readonly', (s) => s.get('key')),
    saveKey: (key) => store('readwrite', (s) => s.put(key, 'key')),
    forget: () => store('readwrite', (s) => s.delete('key')),
  };
})();
