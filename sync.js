// Only ciphertext and a separate, derived write credential leave this device.
globalThis.LedgerSync = (() => {
  'use strict';
  const endpoint = 'https://ledger-sync-p7t3x.hippop3c.chatgpt.site/v1/data';
  const utf8 = str => new TextEncoder().encode(str);
  const encode = bytes => {
    let result = '';
    for (let i = 0; i < bytes.length; i += 8192)
      result += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(result).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  };
  const decode = text => Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')), c => c.charCodeAt(0));
  const fail = (code, text) => { throw Object.assign(new Error(text), {code}); };
  const badKey = () => fail('denied','專屬連結無效。請重新掃描電腦上的配對卡。');
  const invalid = () => fail('damaged','帳本無法驗證，已停止更新以保護原紀錄。');
  const conflict = () => fail('conflict','另一台裝置已更新。請關閉表單並核對最新紀錄，再儲存。');
  const params = info => ({name:'HKDF',hash:'SHA-256',salt:utf8('ledger-v1'),info:utf8(info)});
  const aes = (iv, rev) => ({name:'AES-GCM',iv,additionalData:utf8('ledger-v1:'+rev)});

  async function connect(secret) {
    if (!/^[\w-]{43}$/.test(secret) || encode(decode(secret)) !== secret) badKey();
    const subtle = crypto.subtle;
    const root = await subtle.importKey('raw',decode(secret),'HKDF',false,['deriveBits','deriveKey']);
    const key = encode(new Uint8Array(await subtle.deriveBits(params('read-write'),root,256)));
    const localKey = await subtle.deriveKey(params('encryption'),root,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);

    async function request(data) {
      const timer = new AbortController();
      const timeout = setTimeout(() => timer.abort(),20000);
      let res, reply;
      try {
        res = await fetch(endpoint,{
          method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
          referrerPolicy:'no-referrer',signal:timer.signal,headers:{'Content-Type':'text/plain;charset=UTF-8'},
          body:JSON.stringify({...data,key})
        });
        reply = await res.json();
      } catch {
        fail('network','同步中斷。請檢查網路連線後再試。');
      } finally { clearTimeout(timeout); }
      if (res.status === 403) badKey();
      if (res.status === 409) conflict();
      if (res.status === 413) fail('size','已達帳本容量上限，請先匯出備份。');
      if (!res.ok || !reply?.ok) fail('network','同步服務暫時無法連線。請稍後再試。');
      if (!Number.isSafeInteger(reply.revision) || reply.revision < 0) invalid();
      return reply;
    }

    async function seal(next) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encrypted = new Uint8Array(await subtle.encrypt(aes(iv,next.revision),localKey,utf8(JSON.stringify(next))));
      const body = new Uint8Array(iv.length + encrypted.length);
      body.set(iv); body.set(encrypted,iv.length);
      return encode(body);
    }

    async function read(previous) {
      const {cipher,revision,unchanged} = await request({op:'read',revision:previous?.revision});
      if (previous && previous.revision > revision) invalid();
      if (!revision) fail('empty','尚未建立帳本。');
      if (previous && unchanged && revision === previous.revision) return previous;
      try {
        const bytes = decode(cipher);
        const data = await subtle.decrypt(aes(bytes.subarray(0,12),revision),localKey,bytes.subarray(12));
        const book = JSON.parse(new TextDecoder().decode(data));
        if (book.revision === revision) return LedgerOps.validate(book);
      } catch {}
      invalid();
    }

    async function save(book, operation) {
      const next = LedgerOps.apply(book, operation);
      const cipher = await seal(next);
      if (cipher.length > 1500000) fail('size','已達帳本容量上限，請先匯出備份。');
      try {
        const result = await request({op:'write',revision:book.revision,cipher});
        if (result.revision !== next.revision) invalid();
      } catch (error) {
        if (error.code !== 'network') throw error;
        // If the acknowledgement was lost, verify the exact ciphertext before offering a retry.
        let latest;
        try { latest = await request({op:'read'}); }
        catch { fail('uncertain','尚未確認是否儲存。請關閉表單並重新連線，核對紀錄後再新增。'); }
        if (latest.revision === book.revision) throw error;
        if (latest.revision !== next.revision || latest.cipher !== cipher) conflict();
      }
      return next;
    }
    return Object.freeze({read,save});
  }
  return Object.freeze({connect});
})();
