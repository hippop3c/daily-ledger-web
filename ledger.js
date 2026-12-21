// Money is stored in integer hundredths. A split allocates a previously
// reported balance to a day without changing the original opening amount.
globalThis.LedgerOps = (() => {
  'use strict';
  const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const idOK = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v);
  const nameOK = v => typeof v === 'string' && v.length > 0 && v.length <= 35 &&
    v === v.trim() && !/^[=+\-@]|[<>\p{C}]/u.test(v);
  const normalized = v => v.normalize('NFKC').toLowerCase();
  const amountOK = n => Number.isSafeInteger(n) && Math.abs(n) <= 99999999999;
  const sequenceOK = n => Number.isSafeInteger(n) && n >= 0;
  const dayOK = v => typeof v === 'string' && /^20\d\d-\d\d-\d\d$/.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
  const periodOK = v => typeof v === 'string' && /^20\d\d(?:-0[1-9]|-1[0-2])?$/.test(v);
  const noteOK = v => typeof v === 'string' && v.length <= 120;
  function fail(message, code = 'invalid') {
    const error = new Error(message);
    error.code = code;
    throw error;
  }

  function validate(book) {
    if (!obj(book) || !sequenceOK(book.revision) || !Array.isArray(book.cities) ||
        !book.cities.length || book.cities.length > 250 || !Array.isArray(book.bases) ||
        !Array.isArray(book.rows)) fail('帳本資料格式有誤。');
    const cities = new Set(), names = new Set(), ids = new Set();
    const periods = new Set(), monthlyYears = new Set();
    for (const c of book.cities) {
      if (!obj(c) || !idOK(c.city) || cities.has(c.city) || !nameOK(c.name) ||
          names.has(normalized(c.name))) fail('娛樂城名稱或代碼有誤。');
      cities.add(c.city);
      names.add(normalized(c.name));
    }
    for (const b of book.bases) {
      if (!obj(b) || !cities.has(b.city) || !periodOK(b.date) || !amountOK(b.amount) ||
          (b.updated !== undefined && !sequenceOK(b.updated))) fail('原結餘格式有誤。');
      const key = b.city + ':' + b.date;
      const annual = b.city + ':' + b.date.slice(0, 4);
      if (periods.has(key) || periods.has(annual) ||
          (b.date.length === 4 && monthlyYears.has(annual))) fail('同一期間的原結餘重複。');
      periods.add(key);
      if (b.date.length > 4) monthlyYears.add(annual);
    }
    for (const r of book.rows) {
      if (!obj(r) || !idOK(r.id) || ids.has(r.id) || !cities.has(r.city) ||
          !dayOK(r.date) || !amountOK(r.amount) || !noteOK(r.note) ||
          typeof r.allocated !== 'boolean' || !sequenceOK(r.updated)) fail('每日紀錄格式有誤。');
      if (r.allocated && !periods.has(r.city + ':' + r.date.slice(0, 4)) &&
          !periods.has(r.city + ':' + r.date.slice(0, 7))) fail('當期沒有原結餘可拆分。');
      ids.add(r.id);
    }
    return book;
  }

  function apply(book, data) {
    validate(book);
    if (!obj(data)) fail('資料格式有誤。');
    if ('revision' in data && data.revision !== book.revision)
      fail('另一台裝置已更新，請先重新整理並核對後再儲存。', 'conflict');
    if (!sequenceOK(book.revision + 1)) fail('帳本版本已達上限。', 'limit');
    const {op, id, city, date, amount, note, allocated, name} = data;
    const next = {
      cities: book.cities.map(c => ({...c})),
      bases: book.bases.map(b => ({...b})),
      rows: book.rows.map(r => ({...r})),
      revision: book.revision + 1
    };
    const pos = next.rows.findIndex(r => r.id === id);
    const missing = () => fail('找不到該筆紀錄。', 'missing');
    switch (op) {
      case 'venue': {
        if (!nameOK(name) || next.cities.some(c => normalized(c.name) === normalized(name)))
          fail('請填寫不同的娛樂城名稱。');
        if (next.cities.length >= 250) fail('娛樂城數量已達上限。', 'limit');
        next.cities.push({city: globalThis.crypto.randomUUID(), name});
        break;
      }
      case 'remove':
        if (pos < 0) missing();
        next.rows.splice(pos, 1);
        break;
      case 'base': {
        const base = next.bases.find(b => b.date === date && b.city === city);
        if (!base || !amountOK(amount)) fail('找不到原結餘或金額有誤。');
        base.amount = amount;
        base.updated = Date.now();
        break;
      }
      case 'put': {
        if (!next.cities.some(c => c.city === city) || !dayOK(date) || !amountOK(amount) ||
            !noteOK(note) || typeof allocated !== 'boolean') fail('請確認娛樂城、日期、盈虧和備註。');
        if (id != null && pos < 0) missing();
        const entry = {id: id ?? globalThis.crypto.randomUUID(), city, date, amount,
          note: note.trim(), allocated, updated: Date.now()};
        if (pos < 0) next.rows.push(entry);
        else next.rows[pos] = entry;
        break;
      }
      default: fail('不支援此操作。');
    }
    return validate(next);
  }
  return Object.freeze({apply, validate});
})();
