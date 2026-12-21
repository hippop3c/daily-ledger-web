// Shared ledger. Each edit is applied by the server against the revision on screen.
globalThis.LedgerSync = (() => {
  'use strict';
  const root = 'https://ledger-sync-p7t3x.hippop3c.chatgpt.site/v2/ledger';
  const fail = (code,message) => { throw Object.assign(new Error(message),{code}); };
  const conflict = () => fail('conflict','其他人或裝置已更新帳本。請關閉表單並核對最新紀錄。');

  async function request(data, previous) {
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),18000);
    const url = !data && previous ? root+'?since='+previous.revision : root;
    let response, value;
    try {
      response = await fetch(url, {
        method:data?'POST':'GET', mode:'cors', credentials:'omit', cache:'no-store',
        redirect:'error', referrerPolicy:'no-referrer', signal:controller.signal,
        ...(data?{headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(data)}:{})
      });
      value = await response.json();
    } catch {
      fail('network','同步中斷，請檢查網路後重試。');
    } finally { clearTimeout(timer); }
    if (response.status===409) conflict();
    if (response.status===413) fail('size','已達帳本容量上限，請先匯出備份。');
    if (response.status===400) fail('invalid','請確認金額、日期與娛樂城名稱。');
    if (!response.ok) fail('network','暫時無法連線，請稍後重試。');
    if (previous && value?.unchanged && value.revision===previous.revision) return previous;
    const current = LedgerOps.validate(value);
    if (previous && current.revision < previous.revision) fail('stale','尚未取得最新資料，請稍後重試。');
    return current;
  }

  async function save(book, op) {
    LedgerOps.apply(book,op);
    const data={...op, revision:book.revision,requestId:crypto.randomUUID()};
    try { return await request(data); }
    catch(error) {
      if (error.code!=='network') throw error;
      // Use the same request ID so a lost acknowledgement cannot duplicate a row.
      try { return await request(data); }
      catch(second){
        if (second.code!=='network') throw second;
        fail('uncertain','暫時無法確認是否儲存。請關閉表單並核對紀錄後再新增。');
      }
    }
  }
  return Object.freeze({read:previous=>request(null,previous), save});
})();
