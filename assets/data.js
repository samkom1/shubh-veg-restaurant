/* Sample data for the invented restaurant "Shubh Veg". Nothing here is real.
   One list of bills is made for three branches and 70 days. Every number on the site is counted from that list,
   so the totals on all pages agree. The same day always gives the same bills. */
(function () {
  'use strict';
  const DAYS = 70, OPEN = 7 * 60, CLOSE = 22 * 60, NOW = 20 * 60 + 30, FAIL_AT = 17 * 60 + 10;   // the demo clock always stands at 8:30 PM
  const BRANCHES = [
    { id: 0, name: 'Garden Court', seats: 50, base: 142 },
    { id: 1, name: 'Temple Street', seats: 38, base: 112 },
    { id: 2, name: 'Market Square', seats: 64, base: 168 }
  ];
  // recipe: how much of each ingredient one portion uses. Only used for estimates.
  const MENU = [
    ['masala-dosa', 'Masala dosa', 'Dosa and idli', 90, 9, { rice: .09, urad: .03, potato: .12, ghee: .008, coconut: .04 }],
    ['neer-dosa', 'Neer dosa with coconut chutney', 'Dosa and idli', 80, 7, { rice: .11, coconut: .08 }],
    ['set-dosa', 'Set dosa', 'Dosa and idli', 85, 8, { rice: .12, urad: .03, coconut: .05 }],
    ['idli-vada', 'Idli vada sambar', 'Dosa and idli', 70, 5, { rice: .07, urad: .06, coconut: .04, veg: .05 }],
    ['buns', 'Mangalore buns', 'Snacks', 60, 6, { maida: .09, banana: 1, coconut: .03 }],
    ['goli-baje', 'Goli baje', 'Snacks', 65, 7, { maida: .08, coconut: .04 }],
    ['bisi-bele', 'Bisi bele bath', 'Meals', 110, 8, { rice: .08, veg: .1, ghee: .012 }],
    ['meals', 'Banana leaf meals', 'Meals', 180, 6, { rice: .16, veg: .22, coconut: .08, ghee: .01, leaf: 1 }],
    ['curd-rice', 'Curd rice', 'Meals', 85, 5, { rice: .09, milk: .12 }],
    ['sheera', 'Pineapple sheera', 'Sweets', 65, 5, { ghee: .025, milk: .05 }],
    ['gadbad', 'Gadbad ice cream', 'Sweets', 130, 4, { icecream: .16, milk: .03 }],
    ['coffee', 'Filter coffee', 'Drinks', 35, 3, { coffee: .009, milk: .12 }],
    ['kashaya', 'Kashaya', 'Drinks', 30, 3, { milk: .12 }],
    ['tender', 'Tender coconut', 'Drinks', 60, 2, {}],
    ['cane', 'Sugarcane juice', 'Drinks', 50, 3, {}]
  ].map(([id, name, cat, price, prep, recipe]) => ({ id, name, cat, price, prep, recipe }));
  const STOCK = [
    ['rice', 'Rice', 'kg', 'Supplier A', 8.5], ['urad', 'Urad dal', 'kg', 'Supplier A', 9], ['coconut', 'Coconut, grated', 'kg', 'Supplier B', 4.9], ['potato', 'Potatoes', 'kg', 'Supplier C', 7],
    ['veg', 'Mixed vegetables', 'kg', 'Supplier C', 6.2], ['maida', 'Maida', 'kg', 'Supplier A', 9.4], ['banana', 'Ripe bananas', 'pieces', 'Supplier C', 6.6], ['ghee', 'Ghee', 'kg', 'Supplier D', 11],
    ['milk', 'Milk', 'litres', 'Supplier D', 6.1], ['coffee', 'Coffee powder', 'kg', 'Supplier E', 4.3], ['leaf', 'Banana leaves', 'pieces', 'Supplier B', 7.4], ['icecream', 'Ice cream', 'kg', 'Supplier D', 9]
  ].map(([id, name, unit, supplier, days]) => ({ id, name, unit, supplier, days }));      // days: how long the last count would last
  const REORDER_DAYS = 2, COUNTED = -3;                                                    // last count: closing time three days ago
  const PAY = ['UPI', 'Card', 'Cash', 'Online platform'], CHANNEL = ['Eating in', 'Takeaway', 'Online order'];

  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = (r, list) => { let sum = 0; for (const x of list) sum += x; let v = r() * sum; for (let i = 0; i < list.length; i++) if ((v -= list[i]) < 0) return i; return list.length - 1; };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dateOf = d => { const x = new Date(today); x.setDate(x.getDate() + d); return x; }, dayNumber = d => { const x = dateOf(d); return Math.round(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5); };
  // how busy each hour is, from 7 in the morning to 9 at night
  const HOURS = [5, 9, 10, 6, 4, 9, 13, 9, 4, 7, 9, 7, 11, 13, 8];
  const slot = h => h < 11 ? 0 : h < 15 ? 1 : h < 18 ? 2 : 3;
  //            dosa neer set idli buns goli bisi meal curd shee gadb coff kash tend cane
  const TASTE = [[14, 9, 8, 13, 8, 2, 1, 0, 0, 5, 0, 22, 4, 2, 0], [5, 4, 2, 2, 2, 2, 7, 20, 7, 3, 4, 7, 2, 5, 4], [7, 4, 2, 2, 9, 11, 1, 0, 0, 2, 7, 20, 5, 6, 6], [13, 9, 7, 5, 2, 4, 6, 7, 6, 3, 9, 10, 3, 2, 3]];

  const bills = [];
  for (const b of BRANCHES) for (let d = -DAYS + 1; d <= 0; d++) {
    const n = dayNumber(d), r = rng(n * 31 + b.id * 7919), week = dateOf(d).getDay(), busy = [1.28, .88, .9, .94, .98, 1.1, 1.3][week];
    const count = Math.round(b.base * busy * (1 + (d + 35) * .0016) * (.93 + r() * .14));
    for (let i = 0; i < count; i++) {
      const h = 7 + pick(r, HOURS), m = h * 60 + Math.floor(r() * 60), s = slot(h), q = rng(n * 977 + b.id * 131 + i * 17), channel = pick(q, [66, 20, 14]);
      if (d === 0 && m > NOW) continue;
      const lines = [], people = channel === 0 ? 1 + pick(q, [30, 42, 16, 12]) : 1 + pick(q, [50, 35, 15]);
      for (let k = 0; k < people + (q() < .55 ? 1 : 0); k++) { const it = pick(q, week === 0 || week === 6 ? TASTE[s].map((v, j) => MENU[j].id === 'gadbad' ? v * 1.7 : MENU[j].id === 'meals' ? v * 1.25 : v) : TASTE[s]), old = lines.find(l => l[0] === it); old ? old[1]++ : lines.push([it, 1]); }
      const gross = lines.reduce((a, [it, c]) => a + MENU[it].price * c, 0), odd = d === 0 && b.id === 0 && m > 17 * 60;                 // this evening one branch gives unusually many discounts and voids
      const disc = q() < (odd ? .22 : .06) ? Math.round(gross * (odd ? .2 : .1)) : 0, bad = q();
      const state = d === 0 && m > NOW - 38 && channel === 0 ? 'open' : bad < (odd ? .075 : .008) ? 'void' : bad > .996 ? 'refund' : 'closed';
      const slow = (h === 13 || h === 20 || h === 19) ? 4.5 : 0, dish = Math.max(...lines.map(l => MENU[l[0]].prep));
      bills.push({ b: b.id, d, m, id: `${'GTM'[b.id]}${String(n).slice(-4)}-${String(i + 1).padStart(3, '0')}`, lines, gross, disc, net: gross - disc, tax: Math.round((gross - disc) * .05), channel, pay: channel === 2 ? 3 : pick(q, [58, 17, 25]), state, serve: channel === 2 ? null : Math.round((dish + 3 + slow + (b.id === 2 ? 1.2 : 0) + q() * 5) * 10) / 10,
        guest: channel !== 2 && q() < .24 ? `${'GTM'[b.id]}-${1000 + Math.floor(Math.pow(q(), 1.7) * 420)}` : null });
    }
  }
  bills.sort((x, y) => x.d - y.d || x.m - y.m);
  // guests who took their permission back are never shown and never counted by name
  const optedOut = g => +g.slice(2) % 11 === 0; for (const x of bills) if (x.guest && optedOut(x.guest)) x.guest = null;

  const RANGES = { today: 'Today', yesterday: 'Yesterday', week: 'Last 7 days', month: 'Last 30 days' };
  const span = range => ({ today: [0, 0, -7, -7], yesterday: [-1, -1, -8, -8], week: [-7, -1, -14, -8], month: [-30, -1, -60, -31] })[range];
  const fmtDay = (d, long) => dateOf(d).toLocaleDateString('en-IN', long ? { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });

  /** Bills that have really arrived. A broken connection holds back everything after ten past five today. */
  function arrived(o, d0, d1, until) {
    const f = o.fail || {}; return bills.filter(x => x.d >= d0 && x.d <= d1 && (o.branch === 'all' || x.b === +o.branch) && !(until && x.d === d1 && x.m > until) && !(x.d === 0 && x.m > FAIL_AT && (f.pos || f.online && x.channel === 2)));
  }
  function sums(list) {
    const s = { net: 0, orders: 0, disc: 0, refunds: 0, refundCount: 0, voids: 0, voidValue: 0, open: 0, openValue: 0, tax: 0, gross: 0, pay: [0, 0, 0, 0], channel: [0, 0, 0], items: MENU.map(() => 0), itemNet: MENU.map(() => 0), hours: Array(15).fill(0), hourOrders: Array(15).fill(0), serve: 0, served: 0, guests: new Map(), bills: list };
    for (const x of list) {
      if (x.state === 'void') { s.voids++; s.voidValue += x.gross; continue; } if (x.state === 'open') { s.open++; s.openValue += x.net; continue; }
      const back = x.state === 'refund', net = back ? 0 : x.net; s.orders++; s.gross += x.gross; s.disc += x.disc; if (back) { s.refunds += x.net; s.refundCount++; } else s.tax += x.tax;
      s.net += net; s.pay[x.pay] += net; s.channel[x.channel] += net; const h = Math.floor(x.m / 60) - 7; s.hours[h] += net; s.hourOrders[h]++;
      if (!back) for (const [it, c] of x.lines) { s.items[it] += c; s.itemNet[it] += MENU[it].price * c * (x.net / x.gross); }
      if (x.serve !== null) { s.serve += x.serve; s.served++; } if (x.guest) s.guests.set(x.guest, (s.guests.get(x.guest) || 0) + 1);
    }
    s.aov = s.orders ? s.net / s.orders : 0; s.time = s.served ? s.serve / s.served : null; return s;
  }
  /** Everything for the chosen dates and branch, next to the period before it. */
  function view(o) {
    const [a, b, c, e] = span(o.range), isToday = o.range === 'today', f = o.fail || {}, cut = isToday ? (f.pos ? FAIL_AT : NOW) : 0;
    const now = sums(arrived(o, a, b)), before = sums(arrived(o, c, e, cut));
    if (isToday && f.kds) { const l = now.bills.filter(x => x.m <= FAIL_AT && x.serve !== null && (x.state === 'closed' || x.state === 'refund')); now.time = l.length ? l.reduce((t, x) => t + x.serve, 0) / l.length : null; now.partTime = true; }
    const label = a === b ? fmtDay(a, true) : `${fmtDay(a)} to ${fmtDay(b, true)}`, against = c === e ? `${fmtDay(c, true)}${isToday ? ', until the same time' : ''}` : `${fmtDay(c)} to ${fmtDay(e, true)}`;
    return { now, before, label, against, days: [a, b], daysBefore: [c, e] };
  }
  const series = (o, d0, d1) => { const out = []; for (let d = d0; d <= d1; d++) out.push({ d, label: fmtDay(d), ...pickNet(arrived(o, d, d)) }); return out; };
  const pickNet = l => { const s = sums(l); return { net: s.net, orders: s.orders, items: s.items, time: s.time }; };

  /** Stock: last count minus what the sold dishes should have used. An estimate, and named so. */
  function stock(o) {
    const list = o.branch === 'all' ? BRANCHES : [BRANCHES[+o.branch]];
    const per = list.map(br => { const only = { ...o, branch: br.id }, week = sums(arrived(only, -7, -1)).items, since = sums(arrived(only, COUNTED + 1, 0)).items, use = (items, id) => items.reduce((t, c, i) => t + c * (MENU[i].recipe[id] || 0), 0);
      return STOCK.map((g, i) => { const daily = use(week, g.id) / 7, typed = (o.counts || {})[`${br.id}:${g.id}`], twist = [0, .9, -.5][br.id] * (i % 3 === 0 ? 1 : .4), start = typed ? typed.value : daily * (g.days + twist), used = typed ? 0 : use(since, g.id), left = Math.max(0, start - used); return { ...g, branch: br, daily, start, used, left, daysLeft: daily ? left / daily : 99, typed: !!typed }; }); });
    return STOCK.map((g, i) => { const rows = per.map(p => p[i]), worst = rows.reduce((x, y) => y.daysLeft < x.daysLeft ? y : x), sum = k => rows.reduce((t, x) => t + x[k], 0); return { ...g, start: sum('start'), used: sum('used'), left: sum('left'), daily: sum('daily'), daysLeft: worst.daysLeft, worst, rows, low: worst.daysLeft < REORDER_DAYS, reorder: sum('daily') * REORDER_DAYS, typed: rows.every(x => x.typed) }; });
  }
  window.VEG = { BRANCHES, MENU, STOCK, PAY, CHANNEL, RANGES, REORDER_DAYS, COUNTED, NOW, FAIL_AT, bills, sums, arrived, view, series, stock, span, fmtDay, dateOf };
})();
