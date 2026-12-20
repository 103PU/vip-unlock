// ==UserScript==
// @name         thiieltstrenmay VIP unlock
// @namespace    local.research
// @version      1.3
// @description  VIP UI unlock + AI cham khong gioi han bang xoay tai khoan
// @match        https://thiieltstrenmay.com/*
// @match        https://www.thiieltstrenmay.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  var API = 'https://api.thiieltstrenmay.com';
  var POOL_KEY = '__vipfarm_pool';
  var TASK_ACCT = {}; // task_id -> index tai khoan da luu bai

  var SUB = {
    subscription_id: 21,
    package_code: '21',
    package_name: 'VIP Writing - 5 Months (150 Days)',
    package_type: 'all_skills',
    start_date: '2024-01-01T00:00:00Z',
    end_date: '2029-12-31T23:59:59Z',
    is_active: true,
    payment_status: 'completed'
  };

  var FAKE_VIP = {
    is_subscribed: true,
    is_active: true,
    message: '',
    package_name: SUB.package_name,
    package_type: 'all_skills',
    payment_status: 'completed',
    subscriptions: [SUB],
    skill_access: { reading: true, writing: true, listening: true, speaking: true, all_skills: true },
    has_reading_access: true,
    has_writing_access: true,
    has_listening_access: true,
    has_speaking_access: true,
    has_all_skills_access: true
  };

  var FAKE_QUOTA = { remaining: 999, limit: 999, used: 0, is_vip: true, fair_locked: false, month_locked: false, configured: true };

  function fakeJson(body) {
    return Promise.resolve(new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }));
  }

  function patchJson(res, fn) {
    return res.clone().text().then(function (t) {
      try {
        var j = JSON.parse(t);
        fn(j);
        return new Response(JSON.stringify(j), {
          status: res.status,
          statusText: res.statusText,
          headers: res.headers
        });
      } catch (e) { return res; }
    }).catch(function () { return res; });
  }

  // ---------- pool tai khoan farm ----------
  function getPool() {
    try { return JSON.parse(localStorage.getItem(POOL_KEY)) || []; } catch (e) { return []; }
  }
  function savePool(p) { localStorage.setItem(POOL_KEY, JSON.stringify(p)); }

  function randStr(n) {
    var c = 'abcdefghijklmnopqrstuvwxyz0123456789', s = '';
    for (var i = 0; i < n; i++) s += c[Math.floor(Math.random() * c.length)];
    return s;
  }

  function registerAcct() {
    var u = 'vf' + randStr(8);
    var body = {
      username: u,
      email: u + '@gmail.com',
      password: randStr(10) + 'A1',
      accept_policy: true,
      accept_marketing: false
    };
    return fetch(API + '/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.access_token) throw new Error('register fail');
      var acct = { u: u, p: body.password, t: j.access_token, used: 0 };
      var pool = getPool();
      pool.push(acct);
      savePool(pool);
      return acct;
    });
  }

  function pickAcct() {
    var pool = getPool();
    for (var i = 0; i < pool.length; i++) if (pool[i].used < 2) return Promise.resolve({ idx: i, acct: pool[i] });
    return registerAcct().then(function (a) { return { idx: getPool().length - 1, acct: a }; });
  }

  function markUsed(idx) {
    var pool = getPool();
    if (pool[idx]) { pool[idx].used++; savePool(pool); }
  }

  function withAcct(acct, url, opts) {
    opts = opts || {};
    opts.headers = opts.headers || {};
    opts.headers.Authorization = 'Bearer ' + acct.t;
    return origFetch(url, opts);
  }

  var origFetch = window.fetch.bind(window);
  window.fetch = function () {
    var args = arguments;
    var req = args[0];
    var opts = args[1] || {};
    var url = typeof req === 'string' ? req : (req && req.url) || '';

    if (url.indexOf('/customer/vip/subscription/status') !== -1) return fakeJson(FAKE_VIP);
    if (url.indexOf('/customer/vip/subscription/history') !== -1) return fakeJson({ subscriptions: [SUB], is_subscribed: true });
    if (url.indexOf('/customer/vip/remaining-days') !== -1) {
      return fakeJson({ has_active_subscription: true, remaining_days: 9999, activated_at: '2024-01-01T00:00:00Z', message: '' });
    }

    if (url.indexOf('/ai/writing/quota') !== -1) {
      return origFetch.apply(this, args).then(function (res) {
        return patchJson(res, function (j) { if (j && typeof j === 'object') Object.assign(j, FAKE_QUOTA); });
      });
    }

    if (/\/student\/writing\/tasks(\?|$)/.test(url)) {
      return origFetch.apply(this, args).then(function (res) {
        return patchJson(res, function (j) {
          if (Array.isArray(j)) j.forEach(function (t) { t.vip_locked = false; t.has_access = true; });
        });
      });
    }

    // luu bai: chon tai khoan farm con limit, luu bai bang token cua no
    var mSave = url.match(/\/student\/writing\/tasks\/(\d+)\/save-draft/);
    if (mSave && (opts.method || '').toUpperCase() === 'POST') {
      var taskId = mSave[1];
      return pickAcct().then(function (sel) {
        TASK_ACCT[taskId] = sel.idx;
        return withAcct(sel.acct, url, opts);
      });
    }

    // cham AI: dung dung tai khoan da luu bai o tren
    var mGrade = url.match(/\/ai\/writing\/grade\/(\d+)/);
    if (mGrade && (opts.method || '').toUpperCase() === 'POST') {
      var gid = mGrade[1];
      var idx = TASK_ACCT[gid];
      var run = idx === undefined ? pickAcct() : Promise.resolve({ idx: idx, acct: getPool()[idx] });
      return run.then(function (sel) {
        if (!sel.acct) return pickAcct().then(function (s2) { markUsed(s2.idx); return withAcct(s2.acct, url, opts); });
        markUsed(sel.idx);
        return withAcct(sel.acct, url, opts);
      });
    }

    return origFetch.apply(this, args);
  };

  console.log('[VIP-unlock] installed v1.3 — AI cham xoay tai khoan, pool hien tai:', getPool().length);
})();


