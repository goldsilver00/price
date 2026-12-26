/* LH ข้อมูลกลาง — ซิงก์ข้อมูลของโปรแกรมผ่าน Google Apps Script (Drive ของร้าน)
 * ตั้งค่าครั้งเดียวต่อเครื่อง ใช้ได้กับทุกโปรแกรมในเว็บนี้
 * โปรแกรมเรียกใช้ด้วย LHSync.attach({...}).start()  แล้วเรียก .changed() ทุกครั้งที่บันทึก
 */
(function () {
  'use strict';
  // ← URL ของ Apps Script (Web app /exec) ถ้าใส่ไว้ตรงนี้ แต่ละเครื่องจะกรอกแค่รหัสเชื่อมต่อ
  const DEFAULT_URL = 'https://script.google.com/macros/s/AKfycbze3a_D5y_zsHzYv50vQA6RRuTZyFNvW-Cw6Ii_7c35Ku5xsAlrzQJUGg5A6_swcxTW8g/exec';
  const CFG_KEY = 'lh-sync-cfg';
  const POLL_MS = 60000, PUSH_DELAY = 1500;

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const cfg = () => store.get(CFG_KEY, {}) || {};
  const saveCfg = c => store.set(CFG_KEY, c);
  const endpoint = () => cfg().url || DEFAULT_URL;
  const configured = () => !!(endpoint() && cfg().key);
  function deviceName() {
    const c = cfg();
    if (!c.device) {
      c.device = (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'มือถือ' : 'คอม') + '-' + Math.random().toString(36).slice(2, 6);
      saveCfg(c);
    }
    return c.device;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function fmt(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    return d.toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function errText(c) {
    return ({
      bad_key: 'รหัสเชื่อมต่อไม่ถูกต้อง',
      not_configured: 'ยังไม่ได้ตั้งรหัสเชื่อมต่อ',
      bad_app: 'ชื่อโปรแกรมไม่ถูกต้อง',
      network: 'เชื่อมต่อไม่ได้ (ไม่มีอินเทอร์เน็ต หรือ URL ไม่ถูกต้อง)'
    })[c] || ('เกิดข้อผิดพลาด: ' + c);
  }

  async function call(body, override) {
    const url = (override && override.url) || endpoint();
    const key = (override && override.key) || cfg().key;
    if (!url || !key) { const e = new Error(errText('not_configured')); e.code = 'not_configured'; throw e; }
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 30000);
    let j;
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // text/plain = ไม่ต้อง preflight
        body: JSON.stringify(Object.assign({ key, device: deviceName() }, body)),
        signal: ctrl.signal
      });
      j = await r.json();
    } catch (e) {
      const x = new Error(errText('network')); x.code = 'network'; throw x;
    } finally { clearTimeout(t); }
    if (!j.ok && !j.conflict) { const e = new Error(errText(j.error)); e.code = j.error; throw e; }
    return j;
  }

  /* ---------- ปุ่มสถานะ + หน้าตั้งค่า ---------- */
  let pill = null, lastStatus = { s: 'off', msg: '' };
  const handles = [];
  function css() {
    if (document.getElementById('lhs-css')) return;
    const st = document.createElement('style'); st.id = 'lhs-css';
    st.textContent = `
      #lhs-pill{position:fixed;left:14px;bottom:14px;z-index:400;font:500 13px/1.2 system-ui,'Segoe UI',Tahoma,sans-serif;
        padding:8px 13px;border-radius:999px;border:1px solid rgba(0,0,0,.12);cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.15);
        background:#fff;color:#444;max-width:calc(100vw - 120px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #lhs-pill.ok{background:#e8f5ec;color:#1f6b3e;border-color:#b5dcc3}
      #lhs-pill.busy{background:#eef3fb;color:#2b5a96;border-color:#c3d4ee}
      #lhs-pill.off{background:#fff4e0;color:#8a5300;border-color:#f0d29a}
      #lhs-pill.error{background:#fdecea;color:#a3261b;border-color:#f3b8b1}
      @media (max-width:600px){#lhs-pill{max-width:calc(100vw - 250px);font-size:12px;padding:7px 11px}}
      @media print{#lhs-pill,#lhs-modal{display:none!important}}
      #lhs-modal{position:fixed;inset:0;z-index:1000;background:rgba(20,10,10,.5);display:flex;align-items:center;justify-content:center;padding:16px}
      #lhs-modal .box{background:#fff;color:#222;border-radius:16px;max-width:440px;width:100%;padding:22px 20px;
        font:15px/1.5 system-ui,'Segoe UI',Tahoma,sans-serif;box-shadow:0 14px 40px rgba(0,0,0,.3)}
      #lhs-modal h3{margin:0 0 6px;font-size:18px;color:#6d0c13}
      #lhs-modal p{margin:0 0 12px;font-size:13.5px;color:#666}
      #lhs-modal label{display:block;font-size:13px;color:#666;margin:10px 0 4px}
      #lhs-modal input{width:100%;box-sizing:border-box;padding:10px 12px;font:inherit;border:1px solid #ccc;border-radius:10px}
      #lhs-modal .row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:16px}
      #lhs-modal button{font:inherit;padding:9px 16px;border-radius:10px;border:1px solid #ccc;background:#fff;cursor:pointer}
      #lhs-modal button.p{background:#6d0c13;color:#ffde59;border-color:#6d0c13;font-weight:600}
      #lhs-modal .msg{min-height:20px;font-size:13.5px;margin-top:8px}
      #lhs-modal .msg.err{color:#a3261b} #lhs-modal .msg.ok{color:#1f6b3e}
      #lhs-modal .stat{background:#f6f3ee;border-radius:10px;padding:10px 12px;font-size:13.5px;margin-bottom:6px}`;
    document.head.appendChild(st);
  }
  function ensurePill() {
    if (pill || !document.body) return;
    css();
    pill = document.createElement('div'); pill.id = 'lhs-pill';
    pill.title = 'ข้อมูลกลาง (Google Drive ของร้าน)';
    pill.onclick = openSetup;
    document.body.appendChild(pill);
    paint();
  }
  function paint() {
    if (!pill) return;
    const { s, msg } = lastStatus;
    const text = {
      off: '☁ ยังไม่เชื่อมต่อข้อมูลกลาง — กดเพื่อตั้งค่า',
      busy: '☁ กำลังซิงก์…',
      pending: '☁ รอบันทึกขึ้นคลาวด์…',
      ok: '☁ ซิงก์แล้ว' + (msg ? ' ' + new Date(msg).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) : ''),
      error: '⚠ ซิงก์ไม่สำเร็จ — ข้อมูลยังอยู่ในเครื่องนี้'
    }[s] || s;
    pill.textContent = text;
    pill.className = s === 'pending' ? 'busy' : s;
    if (s === 'error' && msg) pill.title = msg;
  }
  function status(s, msg) { lastStatus = { s, msg: msg || '' }; paint(); }

  function openSetup() {
    css();
    const old = document.getElementById('lhs-modal'); if (old) old.remove();
    const m = document.createElement('div'); m.id = 'lhs-modal';
    const c = cfg();
    const stat = configured()
      ? `<div class="stat">เชื่อมต่ออยู่ · เครื่องนี้ชื่อ <b>${esc(deviceName())}</b><br>สถานะ: ${esc(pill ? pill.textContent : '')}${lastStatus.s === 'error' && lastStatus.msg ? '<br><span style="color:#a3261b">' + esc(lastStatus.msg) + '</span>' : ''}</div>`
      : '';
    m.innerHTML = `<div class="box">
      <h3>☁ ข้อมูลกลางของร้าน</h3>
      <p>เชื่อมต่อครั้งเดียวต่อเครื่อง แล้วทุกโปรแกรมในเว็บนี้ (50 ทวิ, เงินเดือน, ลิงก์ที่เพิ่มในเมนู) จะเห็นข้อมูลชุดเดียวกันทุกเครื่อง</p>
      ${stat}
      ${DEFAULT_URL ? '' : `<label>URL ของ Apps Script (ลงท้ายด้วย /exec)</label><input id="lhs-url" value="${esc(c.url || '')}" placeholder="https://script.google.com/macros/s/.../exec">`}
      <label>รหัสเชื่อมต่อของร้าน</label><input id="lhs-key" type="password" value="${esc(c.key || '')}" autocomplete="off">
      <label>ชื่อเครื่องนี้ (ไว้ดูว่าใครแก้ล่าสุด)</label><input id="lhs-dev" value="${esc(deviceName())}">
      <div class="msg" id="lhs-msg"></div>
      <div class="row">
        ${configured() ? '<button id="lhs-off">เลิกเชื่อมต่อเครื่องนี้</button><button id="lhs-now">ซิงก์เดี๋ยวนี้</button>' : ''}
        <button id="lhs-close">ปิด</button>
        <button class="p" id="lhs-save">${configured() ? 'บันทึก' : 'เชื่อมต่อ'}</button>
      </div></div>`;
    document.body.appendChild(m);
    const $ = id => m.querySelector('#' + id);
    const msg = (t, ok) => { const x = $('lhs-msg'); x.textContent = t; x.className = 'msg ' + (ok ? 'ok' : 'err'); };
    $('lhs-close').onclick = () => m.remove();
    m.onclick = e => { if (e.target === m) m.remove(); };
    if ($('lhs-off')) $('lhs-off').onclick = () => {
      if (!confirm('เลิกเชื่อมต่อข้อมูลกลางในเครื่องนี้? (ข้อมูลบนคลาวด์ยังอยู่ครบ)')) return;
      const n = cfg(); delete n.key; saveCfg(n); status('off'); m.remove();
    };
    if ($('lhs-now')) $('lhs-now').onclick = () => { m.remove(); handles.forEach(h => h.sync()); };
    $('lhs-save').onclick = async () => {
      const url = DEFAULT_URL || ($('lhs-url').value || '').trim();
      const key = ($('lhs-key').value || '').trim();
      const dev = ($('lhs-dev').value || '').trim().slice(0, 40);
      if (!url || !/^https?:\/\//.test(url)) return msg('กรุณาใส่ URL ให้ถูกต้อง');
      if (!key) return msg('กรุณาใส่รหัสเชื่อมต่อ');
      msg('กำลังทดสอบการเชื่อมต่อ…', true);
      try {
        await call({ action: 'ping' }, { url, key });
      } catch (e) { return msg(e.message); }
      const n = cfg(); n.url = DEFAULT_URL ? '' : url; n.key = key; if (dev) n.device = dev; saveCfg(n);
      msg('เชื่อมต่อสำเร็จ ✓', true);
      setTimeout(() => { m.remove(); handles.forEach(h => h.sync()); }, 600);
    };
  }

  function downloadJson(name, obj) {
    try {
      const b = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    } catch (e) {}
  }

  /* ---------- ต่อเข้ากับโปรแกรม ----------
   * o.app      ชื่อข้อมูล เช่น 'wht'
   * o.label    ชื่อที่แสดง
   * o.read()   คืนข้อมูลปัจจุบันในเครื่อง
   * o.write(d) แทนที่ข้อมูลในเครื่องด้วยข้อมูลจากคลาวด์ แล้วแสดงผลใหม่
   * o.isEmpty() เครื่องนี้ยังไม่มีข้อมูลจริงหรือไม่
   * o.encode / o.decode (ไม่บังคับ) แปลงข้อมูลก่อนส่ง/หลังรับ เช่น เข้ารหัส
   */
  function attach(o) {
    const VK = 'lh-sync-ver-' + o.app, DK = 'lh-sync-dirty-' + o.app;
    const enc = o.encode || (async x => x), dec = o.decode || (async x => x);
    let started = false, busy = false, timer = null, applying = false, again = false;
    const ver = () => Number(store.get(VK, 0)) || 0;
    const setVer = v => store.set(VK, v);
    const dirty = () => !!store.get(DK, false);
    const setDirty = v => store.set(DK, !!v);
    const backupLocal = () => downloadJson('สำรองก่อนซิงก์ ' + o.label + ' ' + new Date().toISOString().slice(0, 10) + '.json', o.read());

    async function applyRemote(r) {
      const obj = await dec(r.data);
      applying = true;
      try { o.write(obj); } finally { applying = false; }
      setVer(r.version); setDirty(false);
      status('ok', r.updated);
    }
    async function push(force) {
      if (!configured()) { status('off'); return; }
      if (busy) { again = true; return; }
      busy = true; status('busy');
      try {
        const data = await enc(o.read());
        const r = await call({ action: 'put', app: o.app, baseVersion: ver(), force: !!force, data });
        busy = false;
        if (r.conflict) return await resolveConflict();
        setVer(r.version); setDirty(false); status('ok', r.updated);
      } catch (e) {
        busy = false; status(e.code === 'not_configured' ? 'off' : 'error', e.message);
      }
      if (again) { again = false; if (dirty()) push(false); }
    }
    async function resolveConflict() {
      let r;
      try { r = await call({ action: 'get', app: o.app }); } catch (e) { status('error', e.message); return; }
      const useRemote = confirm(
        `ข้อมูล "${o.label}" ถูกแก้จากอีกเครื่อง (${r.by || 'ไม่ทราบชื่อ'} เมื่อ ${fmt(r.updated)}) ` +
        `ขณะที่เครื่องนี้ก็มีการแก้ไขที่ยังไม่ได้ส่งขึ้นคลาวด์\n\n` +
        `ตกลง = ใช้ข้อมูลล่าสุดจากคลาวด์ (ที่แก้ในเครื่องนี้จะถูกดาวน์โหลดเก็บเป็นไฟล์สำรอง)\n` +
        `ยกเลิก = ส่งข้อมูลของเครื่องนี้ขึ้นไปแทน`);
      try {
        if (useRemote) { backupLocal(); await applyRemote(r); }
        else await push(true);
      } catch (e) { status('error', e.message); }
    }
    async function sync() {
      if (!started) return;
      if (!configured()) { status('off'); return; }
      if (busy) return;
      busy = true; status('busy');
      let r;
      try { r = await call({ action: 'get', app: o.app }); }
      catch (e) { busy = false; status(e.code === 'not_configured' ? 'off' : 'error', e.message); return; }
      busy = false;
      try {
        if (r.data == null) {                       // คลาวด์ยังว่าง
          if (!o.isEmpty()) return await push(true);        // ส่งข้อมูลเครื่องนี้ขึ้นไปเป็นชุดแรก
          setVer(r.version); status('ok', r.updated); return;
        }
        if (r.version === ver()) {                  // ตรงกับที่เครื่องนี้รู้
          if (dirty()) return await push(false);
          status('ok', r.updated); return;
        }
        if (ver() === 0 && !o.isEmpty()) {          // เครื่องนี้มีข้อมูลของตัวเอง และเพิ่งเชื่อมต่อครั้งแรก
          const useRemote = confirm(
            `พบข้อมูล "${o.label}" ทั้งในเครื่องนี้และบนคลาวด์ (คลาวด์อัปเดตล่าสุด ${fmt(r.updated)} โดย ${r.by || '-'})\n\n` +
            `ตกลง = ใช้ข้อมูลจากคลาวด์ (แนะนำ — ข้อมูลเดิมของเครื่องนี้จะถูกดาวน์โหลดเก็บเป็นไฟล์สำรอง)\n` +
            `ยกเลิก = ใช้ข้อมูลของเครื่องนี้ ส่งขึ้นไปแทนบนคลาวด์`);
          if (useRemote) { backupLocal(); return await applyRemote(r); }
          return await push(true);
        }
        if (dirty()) return await resolveConflict();
        return await applyRemote(r);                      // คลาวด์ใหม่กว่า → ใช้ของคลาวด์
      } catch (e) { status('error', e.message); }
    }
    function changed() {
      if (!started || applying) return;
      setDirty(true);
      if (!configured()) { status('off'); return; }
      status('pending');
      clearTimeout(timer);
      timer = setTimeout(() => { timer = null; push(false); }, PUSH_DELAY);
    }
    // opts.forcePush: ส่งข้อมูลเครื่องนี้ขึ้นไปแทนคลาวด์ทันที (ใช้ตอนเริ่มใหม่หลังลืมรหัส)
    function start(opts) {
      started = true; ensurePill();
      return (opts && opts.forcePush) ? push(true) : sync();
    }
    const h = { start, sync, changed, push, isDirty: dirty, read: o.read };
    handles.push(h);
    return h;
  }

  // เช็กข้อมูลใหม่จากเครื่องอื่นเมื่อกลับมาที่หน้านี้ และทุก 1 นาที
  function refreshAll() {
    if (document.hidden) return;
    handles.forEach(h => { if (!h.isDirty()) h.sync(); });
  }
  document.addEventListener('visibilitychange', refreshAll);
  window.addEventListener('online', () => handles.forEach(h => h.sync()));
  setInterval(refreshAll, POLL_MS);
  window.addEventListener('beforeunload', e => {
    if (configured() && (lastStatus.s === 'pending' || lastStatus.s === 'busy')) { e.preventDefault(); e.returnValue = ''; }
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensurePill); else ensurePill();

  window.LHSync = { attach, call, configured, openSetup, status, deviceName };
})();
