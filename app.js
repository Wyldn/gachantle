"use strict";
/* ===== Gachantle — daily gacha puzzle gauntlet ===== */

// ---------- tiny helpers ----------
const $ = s => document.querySelector(s);
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
function mulberry32(a) {
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
function shuffle(rng, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const sampleN = (rng, arr, n) => shuffle(rng, arr).slice(0, n);
function fmtTime(sec) {
  const neg = sec < 0; sec = Math.abs(sec);
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return (neg ? "-" : "") + m + ":" + String(s).padStart(2, "0");
}
const fmtAdj = a => (a > 0 ? "+" : a < 0 ? "−" : "±") + Math.abs(a) + "s";
const adjCls = a => a > 0 ? "pos" : a < 0 ? "neg" : "zero";

// ---------- daily seed ----------
const EPOCH = new Date(2026, 6, 16); // puzzle #1 = 2026-07-17 (local)
function dayNum() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((today - EPOCH) / 86400000);
}
const rngFor = (day, key) => mulberry32((Math.imul(day, 2654435761) ^ hashStr(key)) >>> 0);

// ---------- storage ----------
const STORE_KEY = "gachantle_v1";
function loadStore() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}
function saveStore(st) { localStorage.setItem(STORE_KEY, JSON.stringify(st)); }

// ---------- derived data ----------
const WORDLE_POOL = CHARS.filter(c => /^[A-Za-z]{4,7}$/.test(c.n));
const WHODLE_GAMES = ["genshin", "hsr", "zzz", "wuwa", "ak", "ba", "nikke", "limbus"];
const WHODLE_POOL = CHARS.filter(c => WHODLE_GAMES.includes(c.g));
const gameName = k => GAMES[k].name;

// =====================================================
//                    GAME MODULES
// =====================================================
const GAME_DEFS = [];

// ---------- 1. Namedle (character wordle) ----------
GAME_DEFS.push({
  key: "namedle", icon: "🔤", name: "Namedle",
  desc: "Guess the gacha character's name. Green = right spot, yellow = wrong spot.",
  skipAfter: 45,
  build(rng) { return { target: pick(rng, WORDLE_POOL) }; },
  mount(box, pz, api) {
    const target = pz.target.n.toUpperCase();
    const len = target.length, MAX = 6;
    let cur = "", row = 0, done = false;
    const keyState = {};

    box.appendChild(el("div", "ghead",
      `<div class="gname">🔤 Namedle</div><div class="gdesc">A gacha character name — ${len} letters, 6 tries. Any letters allowed.</div>`));
    const grid = el("div", "wgrid");
    const rows = [];
    for (let r = 0; r < MAX; r++) {
      const wr = el("div", "wrow"); const tiles = [];
      for (let i = 0; i < len; i++) { const t = el("div", "wtile"); wr.appendChild(t); tiles.push(t); }
      grid.appendChild(wr); rows.push(tiles);
    }
    box.appendChild(grid);

    const kb = el("div", "kb");
    const KROWS = ["QWERTYUIOP", "ASDFGHJKL", "#ZXCVBNM<"];
    const keyEls = {};
    KROWS.forEach(kr => {
      const rowEl = el("div", "kbrow");
      for (const ch of kr) {
        const b = el("button", "key" + (ch === "#" || ch === "<" ? " wide" : ""),
          ch === "#" ? "ENTER" : ch === "<" ? "⌫" : ch);
        b.onclick = () => press(ch === "#" ? "Enter" : ch === "<" ? "Backspace" : ch);
        rowEl.appendChild(b);
        if (ch !== "#" && ch !== "<") keyEls[ch] = b;
      }
      kb.appendChild(rowEl);
    });
    box.appendChild(kb);

    function paint() {
      rows[row].forEach((t, i) => {
        t.textContent = cur[i] || "";
        t.className = "wtile" + (cur[i] ? " filled" : "");
      });
    }
    function evaluate(guess) {
      const res = Array(len).fill("x");
      const remain = {};
      for (let i = 0; i < len; i++) if (guess[i] !== target[i]) remain[target[i]] = (remain[target[i]] || 0) + 1;
      for (let i = 0; i < len; i++) {
        if (guess[i] === target[i]) res[i] = "g";
        else if (remain[guess[i]]) { res[i] = "y"; remain[guess[i]]--; }
      }
      return res;
    }
    function press(k) {
      if (done) return;
      if (k === "Backspace") { cur = cur.slice(0, -1); paint(); return; }
      if (k === "Enter") {
        if (cur.length !== len) return;
        const res = evaluate(cur);
        res.forEach((r, i) => {
          rows[row][i].classList.add(r);
          const ch = cur[i];
          const rank = { x: 0, y: 1, g: 2 };
          if (!keyState[ch] || rank[r] > rank[keyState[ch]]) {
            keyState[ch] = r;
            if (keyEls[ch]) keyEls[ch].className = "key " + r;
          }
        });
        if (cur === target) {
          done = true;
          const g = row + 1;
          const adj = g <= 3 ? -15 : g === 4 ? -5 : g === 5 ? 5 : 15;
          api.finish(adj, `Solved in ${g}`, `${pz.target.n} — ${gameName(pz.target.g)}`);
          return;
        }
        row++; cur = "";
        if (row >= MAX) {
          done = true;
          api.finish(45, "Out of guesses", `It was ${pz.target.n} — ${gameName(pz.target.g)}`);
        }
        return;
      }
      if (/^[A-Za-z]$/.test(k) && cur.length < len) { cur += k.toUpperCase(); paint(); }
    }
    const onKey = e => { if (!e.ctrlKey && !e.metaKey && !e.altKey) press(e.key); };
    window.addEventListener("keydown", onKey);
    api.onCleanup(() => window.removeEventListener("keydown", onKey));
  },
});

// ---------- 2. Whodle (guess from clues) ----------
GAME_DEFS.push({
  key: "whodle", icon: "🕵️", name: "Whodle",
  desc: "A mystery character. Clues reveal with each wrong guess.",
  skipAfter: 45,
  build(rng) { return { target: pick(rng, WHODLE_POOL) }; },
  mount(box, pz, api) {
    const t = pz.target;
    const clues = [
      ["Game", gameName(t.g)],
      ["Type", t.t],
      ["Gender", t.s === "F" ? "Female" : t.s === "M" ? "Male" : "—"],
      ["Debut", "~" + t.y],
      ["Starts with", t.n[0]],
      ["Name length", t.n.length + " characters"],
    ];
    const MAXG = 8;
    let guesses = 0, done = false;

    box.appendChild(el("div", "ghead",
      `<div class="gname">🕵️ Whodle</div><div class="gdesc">Who is it? Each wrong guess reveals another clue. ${MAXG} guesses max.</div>`));
    const cluesEl = el("div", "clues");
    box.appendChild(cluesEl);
    function paintClues() {
      cluesEl.innerHTML = "";
      const shown = Math.min(guesses + 1, clues.length);
      clues.forEach(([k, v], i) => {
        cluesEl.appendChild(i < shown
          ? el("span", "clue", `${k}: <b>${v}</b>`)
          : el("span", "clue locked", `${k}: ???`));
      });
    }
    paintClues();

    const gbox = el("div", "guessbox");
    const input = el("input"); input.placeholder = "Type a character name…"; input.autocomplete = "off";
    const sugg = el("div", "sugg"); sugg.style.display = "none";
    gbox.appendChild(input); gbox.appendChild(sugg);
    box.appendChild(gbox);
    const wrongsEl = el("div", "wrongs");
    box.appendChild(wrongsEl);

    let hot = null;
    function refreshSugg() {
      const q = input.value.trim().toLowerCase();
      sugg.innerHTML = ""; hot = null;
      if (!q) { sugg.style.display = "none"; return; }
      const m = CHARS.filter(c => c.n.toLowerCase().includes(q));
      m.sort((a, b) => (b.n.toLowerCase().startsWith(q)) - (a.n.toLowerCase().startsWith(q)));
      m.slice(0, 8).forEach((c, i) => {
        const b = el("button", i === 0 ? "hot" : "", `<span>${c.n}</span><span class="sg">${gameName(c.g)}</span>`);
        b.onclick = () => submit(c);
        sugg.appendChild(b);
        if (i === 0) hot = c;
      });
      sugg.style.display = m.length ? "" : "none";
    }
    input.addEventListener("input", refreshSugg);
    input.addEventListener("keydown", e => { if (e.key === "Enter" && hot) submit(hot); });

    function submit(c) {
      if (done) return;
      guesses++;
      input.value = ""; sugg.style.display = "none"; hot = null;
      if (c.n === t.n) {
        done = true;
        const adj = [-15, -10, -6, -3][guesses - 1] ?? -1;
        api.finish(adj, `Got it in ${guesses} ${guesses === 1 ? "guess" : "guesses"}`, `${t.n} — ${gameName(t.g)}`);
        return;
      }
      wrongsEl.appendChild(el("span", null, "✗ " + c.n));
      if (guesses >= MAXG) {
        done = true;
        api.finish(45, "Out of guesses", `It was ${t.n} — ${gameName(t.g)}`);
        return;
      }
      paintClues();
    }
    setTimeout(() => input.focus(), 50);
  },
});

// ---------- 3. Origins (which game?) ----------
GAME_DEFS.push({
  key: "origins", icon: "🏠", name: "Origins",
  desc: "8 characters. Name the game each one is from.",
  skipAfter: 30,
  build(rng) {
    const keys = sampleN(rng, Object.keys(GAMES).filter(k => CHARS.some(c => c.g === k)), 8);
    return {
      rounds: keys.map(k => {
        const c = pick(rng, CHARS.filter(ch => ch.g === k));
        const decoys = sampleN(rng, Object.keys(GAMES).filter(g => g !== k), 3);
        return { c, opts: shuffle(rng, [k, ...decoys]) };
      }),
    };
  },
  mount(box, pz, api) {
    let i = 0, ok = 0, bad = 0;
    box.appendChild(el("div", "ghead",
      `<div class="gname">🏠 Origins</div><div class="gdesc">Which game is this character from?</div>`));
    const info = el("div", "roundinfo");
    const nameEl = el("div", "bigname");
    const ch = el("div", "choices");
    const bar = el("div", "scorebar");
    box.appendChild(info); box.appendChild(nameEl); box.appendChild(ch); box.appendChild(bar);

    function round() {
      const r = pz.rounds[i];
      info.textContent = `Round ${i + 1} / 8`;
      bar.textContent = `✔ ${ok}   ✘ ${bad}`;
      nameEl.textContent = r.c.n;
      ch.innerHTML = "";
      r.opts.forEach(g => {
        const b = el("button", "choice", gameName(g));
        b.onclick = () => {
          [...ch.children].forEach(x => { x.disabled = true; });
          if (g === r.c.g) { b.classList.add("correct"); ok++; }
          else {
            b.classList.add("wrong"); bad++;
            [...ch.children].find(x => x.textContent === gameName(r.c.g)).classList.add("correct");
          }
          setTimeout(next, 650);
        };
        ch.appendChild(b);
      });
    }
    function next() {
      i++;
      if (i >= pz.rounds.length) {
        const adj = ok === 8 ? -20 : -2 * ok + 4 * bad;
        api.finish(adj, `${ok}/8 correct`);
        return;
      }
      round();
    }
    round();
  },
});

// ---------- 4. Odd One Out ----------
GAME_DEFS.push({
  key: "oddone", icon: "🎯", name: "Odd One Out",
  desc: "Three are from the same game. Click the impostor.",
  skipAfter: 30,
  build(rng) {
    const rounds = [];
    const bigGames = Object.keys(GAMES).filter(k => CHARS.filter(c => c.g === k).length >= 3);
    for (let r = 0; r < 3; r++) {
      const a = pick(rng, bigGames);
      const others = Object.keys(GAMES).filter(k => k !== a && CHARS.some(c => c.g === k));
      const b = pick(rng, others);
      const trio = sampleN(rng, CHARS.filter(c => c.g === a), 3);
      const odd = pick(rng, CHARS.filter(c => c.g === b));
      rounds.push({ items: shuffle(rng, [...trio, odd]), odd, a });
    }
    return { rounds };
  },
  mount(box, pz, api) {
    let i = 0, ok = 0;
    box.appendChild(el("div", "ghead",
      `<div class="gname">🎯 Odd One Out</div><div class="gdesc">Three share a game — one doesn't. Find it.</div>`));
    const info = el("div", "roundinfo");
    const ch = el("div", "choices");
    box.appendChild(info); box.appendChild(ch);

    function round() {
      const r = pz.rounds[i];
      info.textContent = `Round ${i + 1} / 3`;
      ch.innerHTML = "";
      r.items.forEach(c => {
        const b = el("button", "choice", c.n);
        b.onclick = () => {
          [...ch.children].forEach(x => { x.disabled = true; });
          if (c.n === r.odd.n) { b.classList.add("correct"); ok++; }
          else {
            b.classList.add("wrong");
            [...ch.children].find(x => x.textContent === r.odd.n).classList.add("correct");
          }
          info.textContent = `The trio was from ${gameName(r.a)} — odd one: ${r.odd.n} (${gameName(r.odd.g)})`;
          setTimeout(next, 1100);
        };
        ch.appendChild(b);
      });
    }
    function next() {
      i++;
      if (i >= 3) {
        const bad = 3 - ok;
        api.finish(-4 * ok + 8 * bad, `${ok}/3 correct`);
        return;
      }
      round();
    }
    round();
  },
});

// ---------- 5. Timeline (release order) ----------
GAME_DEFS.push({
  key: "timeline", icon: "📅", name: "Timeline",
  desc: "Click the games in order of global release, earliest first.",
  skipAfter: 45,
  build(rng) {
    let picked;
    for (let tries = 0; tries < 50; tries++) {
      picked = sampleN(rng, Object.keys(GAMES), 5);
      const years = picked.map(k => GAMES[k].year);
      if (new Set(years).size === 5) break;
    }
    return { keys: shuffle(rng, picked) };
  },
  mount(box, pz, api) {
    let locked = 0, misses = 0;
    const remaining = new Set(pz.keys);
    box.appendChild(el("div", "ghead",
      `<div class="gname">📅 Timeline</div><div class="gdesc">Click the games in global release order — earliest first.</div>`));
    const wrap = el("div", "tl-slots");
    box.appendChild(wrap);
    const bar = el("div", "scorebar", "Misses: 0");
    box.appendChild(bar);

    pz.keys.forEach(k => {
      const card = el("button", "tl-card",
        `<span>${gameName(k)}</span><span class="yr"></span>`);
      card.onclick = () => {
        if (!remaining.has(k)) return;
        const minYear = Math.min(...[...remaining].map(r => GAMES[r].year));
        if (GAMES[k].year === minYear) {
          remaining.delete(k);
          locked++;
          card.classList.add("locked"); card.disabled = true;
          card.querySelector(".yr").textContent = `#${locked} · ${GAMES[k].year}`;
          if (remaining.size === 0) {
            const adj = misses === 0 ? -12 : Math.min(30, misses * 6);
            api.finish(adj, misses === 0 ? "Perfect order" : `${misses} miss${misses > 1 ? "es" : ""}`);
          }
        } else {
          misses++;
          bar.textContent = "Misses: " + misses;
          card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake");
        }
      };
      wrap.appendChild(card);
    });
  },
});

// ---------- 6. Pull Rush (memory) ----------
GAME_DEFS.push({
  key: "pullrush", icon: "💎", name: "Pull Rush",
  desc: "A 10-pull flashes by. How many golds and purples did you see?",
  skipAfter: 30,
  build(rng) {
    const gold = 1 + Math.floor(rng() * 3);           // 1–3
    const purple = 2 + Math.floor(rng() * 3);         // 2–4
    const colors = shuffle(rng, [
      ...Array(gold).fill("gold"),
      ...Array(purple).fill("purple"),
      ...Array(10 - gold - purple).fill("blue"),
    ]);
    return { gold, purple, colors };
  },
  mount(box, pz, api) {
    box.appendChild(el("div", "ghead",
      `<div class="gname">💎 Pull Rush</div><div class="gdesc">Memorize the 10-pull. You have 3 seconds.</div>`));
    const gems = el("div", "gems");
    pz.colors.forEach(c => gems.appendChild(el("div", "gem " + c)));
    box.appendChild(gems);
    const barWrap = el("div", null, `<div class="flashbar" style="width:100%;max-width:300px"></div>`);
    box.appendChild(barWrap);
    const bar = barWrap.querySelector(".flashbar");

    const SHOW = 3000, t0 = Date.now();
    const int = setInterval(() => {
      const left = Math.max(0, 1 - (Date.now() - t0) / SHOW);
      bar.style.width = (left * 100) + "%";
      if (left <= 0) { clearInterval(int); hide(); }
    }, 80);
    api.onCleanup(() => clearInterval(int));

    function hide() {
      gems.remove(); barWrap.remove();
      const form = el("div", "pr-form");
      form.appendChild(el("div", "hiddenbox", "The pull is gone… what did you see?"));
      const mk = label => {
        const row = el("div", "pr-row", `<span>${label}</span>`);
        const inp = el("input", "numin"); inp.type = "number"; inp.min = 0; inp.max = 10; inp.value = "";
        row.appendChild(inp);
        form.appendChild(row);
        return inp;
      };
      const gIn = mk("🟡 Gold (S-rank):");
      const pIn = mk("🟣 Purple (A-rank):");
      const sub = el("button", "bigbtn", "Submit");
      sub.style.fontSize = "15px"; sub.style.padding = "10px 30px";
      sub.onclick = () => {
        const g = parseInt(gIn.value, 10), p = parseInt(pIn.value, 10);
        const right = (g === pz.gold) + (p === pz.purple);
        const adj = right === 2 ? -10 : right === 1 ? -2 : 10;
        api.finish(adj, right === 2 ? "Perfect recall" : `${right}/2 correct`,
          `It was ${pz.gold} gold, ${pz.purple} purple`);
      };
      form.appendChild(sub);
      box.appendChild(form);
      gIn.focus();
    }
  },
});

// ---------- 7. Emojidle ----------
GAME_DEFS.push({
  key: "emojidle", icon: "😀", name: "Emojidle",
  desc: "Three emoji describe a character. Pick who it is.",
  skipAfter: 30,
  build(rng) {
    const puzzles = sampleN(rng, EMOJI_PUZZLES, 3);
    return {
      rounds: puzzles.map(([name, emo]) => {
        const decoys = sampleN(rng, EMOJI_PUZZLES.map(p => p[0]).filter(n => n !== name), 5);
        return { name, emo, opts: shuffle(rng, [name, ...decoys]) };
      }),
    };
  },
  mount(box, pz, api) {
    let i = 0, ok = 0;
    box.appendChild(el("div", "ghead",
      `<div class="gname">😀 Emojidle</div><div class="gdesc">Which character do the emoji describe?</div>`));
    const info = el("div", "roundinfo");
    const emoEl = el("div", "bigname");
    const ch = el("div", "choices");
    box.appendChild(info); box.appendChild(emoEl); box.appendChild(ch);

    function round() {
      const r = pz.rounds[i];
      info.textContent = `Round ${i + 1} / 3`;
      emoEl.textContent = r.emo;
      ch.innerHTML = "";
      r.opts.forEach(n => {
        const b = el("button", "choice", n);
        b.onclick = () => {
          [...ch.children].forEach(x => { x.disabled = true; });
          if (n === r.name) { b.classList.add("correct"); ok++; }
          else {
            b.classList.add("wrong");
            [...ch.children].find(x => x.textContent === r.name).classList.add("correct");
          }
          setTimeout(next, 800);
        };
        ch.appendChild(b);
      });
    }
    function next() {
      i++;
      if (i >= 3) {
        const bad = 3 - ok;
        api.finish(-4 * ok + 6 * bad, `${ok}/3 correct`);
        return;
      }
      round();
    }
    round();
  },
});

// ---------- 8. Pity Math ----------
GAME_DEFS.push({
  key: "pitymath", icon: "🧮", name: "Pity Math",
  desc: "One quick pity-counter brain teaser. Exact answer only.",
  skipAfter: 45,
  build(rng) {
    const kind = Math.floor(rng() * 3);
    if (kind === 0) {
      const hard = pick(rng, [80, 90]);
      const at = 10 + Math.floor(rng() * (hard - 30));
      return { q: `Hard pity is <b>${hard}</b>. You're <b>${at}</b> pulls in without a 5★. How many more pulls until the guarantee?`, a: hard - at };
    }
    if (kind === 1) {
      const pulls = 20 + Math.floor(rng() * 180);
      const have = pulls * 160 + Math.floor(rng() * 160);
      return { q: `A pull costs <b>160</b> gems and you've saved <b>${have.toLocaleString()}</b>. How many full pulls can you afford?`, a: pulls };
    }
    const a = 30 + Math.floor(rng() * 50);
    const b = 30 + Math.floor(rng() * 60);
    return { q: `You lost the 50/50 at <b>${a}</b> pity, then hit the rate-up at <b>${b}</b> pity. How many pulls did that take in total?`, a: a + b };
  },
  mount(box, pz, api) {
    box.appendChild(el("div", "ghead",
      `<div class="gname">🧮 Pity Math</div><div class="gdesc">One shot. Do the gacha math.</div>`));
    const qEl = el("div", "bigname"); qEl.style.fontSize = "17px"; qEl.style.fontWeight = "500"; qEl.innerHTML = pz.q;
    box.appendChild(qEl);
    const form = el("div", "pr-form");
    const inp = el("input", "numin"); inp.type = "number"; inp.placeholder = "Answer";
    inp.style.maxWidth = "200px"; inp.style.textAlign = "center";
    const sub = el("button", "bigbtn", "Lock in");
    sub.style.fontSize = "15px"; sub.style.padding = "10px 30px";
    const go = () => {
      const v = parseInt(inp.value, 10);
      if (Number.isNaN(v)) return;
      if (v === pz.a) api.finish(-10, "Correct!", `Answer: ${pz.a}`);
      else api.finish(15, "Wrong", `Answer was ${pz.a}, you said ${v}`);
    };
    sub.onclick = go;
    inp.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
    form.appendChild(inp); form.appendChild(sub);
    box.appendChild(form);
    setTimeout(() => inp.focus(), 50);
  },
});

// =====================================================
//                    RUN FRAMEWORK
// =====================================================
const run = {
  active: false, practice: null, day: 0,
  idx: 0, adjust: 0, results: [], startTs: 0,
  hudInt: null, cleanups: [], gameStart: 0, finishing: false,
};

function clearScreen() { $("#screen").innerHTML = ""; }
function runCleanups() { run.cleanups.forEach(f => { try { f(); } catch {} }); run.cleanups = []; }

function startRun(practiceKey) {
  runCleanups();
  run.active = true;
  run.practice = practiceKey || null;
  run.day = dayNum();
  run.idx = 0; run.adjust = 0; run.results = []; run.finishing = false;
  run.startTs = Date.now();
  run.order = practiceKey ? [GAME_DEFS.find(g => g.key === practiceKey)] : GAME_DEFS;
  nextGame(true);
}

function elapsedSec() { return (Date.now() - run.startTs) / 1000; }

function buildHud() {
  const hud = el("div", "hud");
  hud.innerHTML = `
    <div><div class="timer" id="hudTimer">0:00</div>
    <div class="adj" id="hudAdj">±0s</div></div>
    <div class="prog" id="hudProg"></div>
    <button class="skipbtn" id="hudSkip" disabled>Skip</button>`;
  return hud;
}
function updateHud() {
  const t = $("#hudTimer");
  if (!t) return;
  t.textContent = fmtTime(elapsedSec() + run.adjust);
  const a = $("#hudAdj");
  a.textContent = fmtAdj(Math.round(run.adjust));
  a.className = "adj " + adjCls(run.adjust);
  const g = run.order[run.idx];
  $("#hudProg").textContent = run.practice
    ? "Practice — " + g.name
    : `Game ${run.idx + 1} / ${run.order.length}`;
  const sk = $("#hudSkip");
  const waited = (Date.now() - run.gameStart) / 1000;
  const left = Math.ceil(g.skipAfter - waited);
  if (left > 0) { sk.disabled = true; sk.textContent = `Skip in ${left}s`; }
  else { sk.disabled = false; sk.textContent = "Skip (+90s)"; }
}

function nextGame(first) {
  runCleanups();
  if (run.hudInt) clearInterval(run.hudInt);
  if (run.idx >= run.order.length) { endRun(); return; }
  const g = run.order[run.idx];
  clearScreen();
  const screen = $("#screen");
  screen.appendChild(buildHud());
  const card = el("div", "gamecard");
  screen.appendChild(card);

  // brief interstitial (clock keeps running — same for everyone)
  card.appendChild(el("div", "interstitial",
    `<div class="gicon">${g.icon}</div>
     <div class="gnum">${run.practice ? "Practice" : "Game " + (run.idx + 1) + " of " + run.order.length}</div>
     <div class="gname">${g.name}</div>
     <div class="gdesc">${g.desc}</div>`));

  run.gameStart = Date.now();
  run.finishing = false;
  run.hudInt = setInterval(updateHud, 200);
  updateHud();
  $("#hudSkip").onclick = () => {
    if (run.finishing) return;
    run.finishing = true;
    run.adjust += 90;
    run.results.push({ key: g.key, name: g.name, icon: g.icon, adjust: 90, note: "Skipped", skipped: true });
    run.idx++;
    nextGame();
  };

  const seedRng = run.practice
    ? mulberry32((Math.random() * 4294967296) >>> 0)
    : rngFor(run.day, g.key);
  const pz = g.build(seedRng);

  setTimeout(() => {
    if (!run.active || run.order[run.idx] !== g || run.finishing) return;
    card.innerHTML = "";
    const api = {
      rng: seedRng,
      onCleanup: f => run.cleanups.push(f),
      finish: (adjust, note, reveal) => {
        if (run.finishing) return;
        run.finishing = true;
        run.adjust += adjust;
        run.results.push({ key: g.key, name: g.name, icon: g.icon, adjust, note });
        updateHud();
        const toast = el("div", "toast " + (adjust <= 0 ? "good" : "bad"),
          `${fmtAdj(adjust)} — ${note}${reveal ? "<br><span style='font-weight:400'>" + reveal + "</span>" : ""}`);
        card.appendChild(toast);
        toast.scrollIntoView({ block: "nearest" });
        setTimeout(() => { run.idx++; nextGame(); }, 1600);
      },
    };
    g.mount(card, pz, api);
  }, first ? 1600 : 1400);
}

function endRun() {
  runCleanups();
  if (run.hudInt) clearInterval(run.hudInt);
  run.active = false;
  const total = elapsedSec() + run.adjust;
  const flawless = !run.practice &&
    run.results.every(r => !r.skipped && r.adjust < 0) && total < 300;

  if (!run.practice) {
    const st = loadStore();
    const day = run.day;
    if (st.lastDay !== day) {
      st.streak = (st.lastDay === day - 1) ? (st.streak || 0) + 1 : 1;
      st.played = (st.played || 0) + 1;
      st.lastDay = day;
      st.lastResult = {
        total, flawless,
        rows: run.results.map(r => ({ icon: r.icon, name: r.name, adjust: r.adjust, note: r.note })),
      };
      if (st.bestTotal == null || total < st.bestTotal) st.bestTotal = total;
      saveStore(st);
    }
  }
  showResults(total, run.results, flawless, run.practice);
}

function showResults(total, results, flawless, practice) {
  clearScreen();
  const s = $("#screen");
  const wrap = el("div", "results");
  wrap.appendChild(el("div", "daynum", practice ? "Practice run" : "Gachantle #" + run.day));
  wrap.appendChild(el("div", "finaltime", fmtTime(total)));
  if (flawless) wrap.appendChild(el("div", "flawless", "✨ FLAWLESS ✨"));
  const br = el("div", "breakdown");
  results.forEach(r => {
    br.appendChild(el("div", "br-row",
      `<span>${r.icon} ${r.name}</span><span class="d">${r.note}</span>
       <span class="br-adj ${adjCls(r.adjust)}">${fmtAdj(r.adjust)}</span>`));
  });
  wrap.appendChild(br);

  if (!practice) {
    const share = el("button", "bigbtn", "Share result 📋");
    share.style.fontSize = "16px";
    share.onclick = () => {
      const lines = [
        `Gachantle #${run.day} — ${fmtTime(total)}${flawless ? " ✨FLAWLESS✨" : ""}`,
        ...results.map(r => `${r.icon} ${r.name}: ${fmtAdj(r.adjust)}`),
      ];
      navigator.clipboard.writeText(lines.join("\n")).then(() => {
        share.textContent = "Copied! ✔";
        setTimeout(() => (share.textContent = "Share result 📋"), 1500);
      });
    };
    wrap.appendChild(share);
  }
  const home = el("button", "subbtn", "Back to home");
  home.onclick = showHome;
  wrap.appendChild(home);
  s.appendChild(wrap);
}

// =====================================================
//                    HOME / SHELL
// =====================================================
function showHome() {
  runCleanups();
  if (run.hudInt) clearInterval(run.hudInt);
  run.active = false;
  clearScreen();
  const s = $("#screen");
  const st = loadStore();
  const day = dayNum();
  const home = el("div", "home");

  home.appendChild(el("div", "biglogo", "Gachantle"));
  home.appendChild(el("div", "tagline", "The daily gacha-game puzzle gauntlet.<br>8 mini-games, one timer. Lower is better."));
  home.appendChild(el("div", "daynum", "Gachantle #" + day));

  if (st.lastDay === day && st.lastResult) {
    const d = el("div", "donecard");
    d.appendChild(el("div", null, `<b>Today's run:</b> <span style="color:var(--gold);font-weight:800">${fmtTime(st.lastResult.total)}</span>${st.lastResult.flawless ? " ✨" : ""}`));
    const share = el("button", "subbtn", "Share result 📋");
    share.onclick = () => {
      const lines = [
        `Gachantle #${day} — ${fmtTime(st.lastResult.total)}${st.lastResult.flawless ? " ✨FLAWLESS✨" : ""}`,
        ...st.lastResult.rows.map(r => `${r.icon} ${r.name}: ${fmtAdj(r.adjust)}`),
      ];
      navigator.clipboard.writeText(lines.join("\n")).then(() => {
        share.textContent = "Copied! ✔";
        setTimeout(() => (share.textContent = "Share result 📋"), 1500);
      });
    };
    d.appendChild(share);
    const again = el("button", "linkish", "Run again (unranked)");
    again.onclick = () => startRun();
    d.appendChild(again);
    home.appendChild(d);
  } else {
    const go = el("button", "bigbtn", "Run the Gauntlet");
    go.onclick = () => startRun();
    home.appendChild(go);
  }

  const help = el("button", "subbtn", "How to play");
  help.onclick = showHelp;
  home.appendChild(help);

  home.appendChild(el("div", "statcard", `
    <div class="stat"><span class="v">${st.streak || 0}</span><span class="k">Streak</span></div>
    <div class="stat"><span class="v">${st.bestTotal != null ? fmtTime(st.bestTotal) : "—"}</span><span class="k">Best</span></div>
    <div class="stat"><span class="v">${st.played || 0}</span><span class="k">Runs</span></div>`));

  home.appendChild(el("div", "tagline", "Practice a game:"));
  const gl = el("div", "gamelist");
  GAME_DEFS.forEach(g => {
    const chip = el("button", "gamechip", `${g.icon} ${g.name}`);
    chip.onclick = () => startRun(g.key);
    gl.appendChild(chip);
  });
  home.appendChild(gl);
  s.appendChild(home);
}

// ---------- help ----------
function showHelp() {
  $("#modalBody").innerHTML = `
    <h2>How to Play Gachantle</h2>
    <p>A daily back-to-back gauntlet of <b>8 gacha-game mini-puzzles</b> with one overall timer.
    Everyone gets the same puzzles each day. Bonuses (<span class="neg">green</span>) lower your time,
    penalties (<span class="pos">red</span>) raise it. The clock never stops — even between games.</p>
    <p>You can skip most games after a wait for <span class="pos">+90s</span>.</p>
    <h3>🔤 Namedle</h3><p>Wordle, but the word is a gacha character. Solve in ≤3: <span class="neg">−15s</span>, in 4: <span class="neg">−5s</span>, in 5: <span class="pos">+5s</span>, in 6: <span class="pos">+15s</span>, fail: <span class="pos">+45s</span>.</p>
    <h3>🕵️ Whodle</h3><p>Guess the mystery character; every wrong guess reveals a clue (game, type, gender, debut, initial…). First-guess solve: <span class="neg">−15s</span>, scaling down. Fail after 8: <span class="pos">+45s</span>.</p>
    <h3>🏠 Origins</h3><p>8 characters — pick which game each is from. <span class="neg">−2s</span> per correct (<span class="neg">−20s</span> for a perfect 8), <span class="pos">+4s</span> per miss.</p>
    <h3>🎯 Odd One Out</h3><p>3 rounds; three characters share a game, one doesn't. <span class="neg">−4s</span> per catch, <span class="pos">+8s</span> per miss.</p>
    <h3>📅 Timeline</h3><p>Click 5 gacha games in global release order. Perfect: <span class="neg">−12s</span>, otherwise <span class="pos">+6s</span> per misclick.</p>
    <h3>💎 Pull Rush</h3><p>A 10-pull flashes for 3 seconds. Recall how many golds and purples. Both right: <span class="neg">−10s</span>, one: <span class="neg">−2s</span>, none: <span class="pos">+10s</span>.</p>
    <h3>😀 Emojidle</h3><p>3 rounds of emoji-described characters. <span class="neg">−4s</span> per correct, <span class="pos">+6s</span> per miss.</p>
    <h3>🧮 Pity Math</h3><p>One gacha arithmetic question, one attempt. Correct: <span class="neg">−10s</span>, wrong: <span class="pos">+15s</span>.</p>
    <h3>✨ FLAWLESS</h3><p>Finish under 5 minutes, take a bonus from <i>every</i> game, never skip. Good luck.</p>
    <p style="margin-top:14px;color:#5b6087">Fan-made and unaffiliated. Character data is approximate — it's a puzzle, not a wiki. Spot something wrong? It builds character (pun intended).</p>`;
  $("#modal").classList.remove("hidden");
}

// ---------- countdown ----------
function tickCountdown() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const ms = next - now;
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60;
  $("#countdown").textContent = `${h}h ${String(m).padStart(2, "0")}m`;
}

// ---------- boot ----------
$("#btnHelp").onclick = showHelp;
$("#footHelp").onclick = showHelp;
$("#footPractice").onclick = showHome;
$("#logoSmall").onclick = showHome;
$("#modalClose").onclick = () => $("#modal").classList.add("hidden");
$("#modal").addEventListener("click", e => { if (e.target === $("#modal")) $("#modal").classList.add("hidden"); });
setInterval(tickCountdown, 15000);
tickCountdown();
showHome();
