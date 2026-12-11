/* Deterministic frame renderer for the preview MP4.
 * Mirrors ae/template.jsx: same spec, same layout, same timings.
 * window.TIMELINE is injected by render.js; renderFrame(t) draws time t (seconds). */
(function () {
  const TL = window.TIMELINE;
  const W = 1920, H = 1080;
  const PAL = TL.palette;
  const col = (n) => PAL[n] || n;

  // ---------- easing / tween helpers
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = {
    out: (p) => 1 - Math.pow(1 - p, 3),
    expo: (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p)),
    inout: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    back: (p) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
    lin: (p) => p,
  };
  function tw(t, t0, d, a, b, e) { const p = clamp((t - t0) / d, 0, 1); return a + (b - a) * (ease[e || "expo"])(p); }
  function outFade(el, t) { // exit used by spec "out_t"
    if (el.out_t == null) return { o: 1, y: 0 };
    const p = clamp((t - el.out_t) / 0.3, 0, 1);
    return { o: 1 - ease.out(p), y: -40 * ease.out(p) };
  }
  const div = (cls, parent, html) => { const d = document.createElement("div"); if (cls) d.className = cls; if (html != null) d.innerHTML = html; (parent || document.body).appendChild(d); return d; };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  function center(d, x, y, extra) { d.style.left = x + "px"; d.style.top = y + "px"; d.style.transform = "translate(-50%,-50%) " + (extra || ""); }

  function fmt(v, dec, pre, suf) {
    const neg = v < 0; v = Math.abs(v);
    const p = v.toFixed(dec).split(".");
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "-" : "") + (pre || "") + p.join(".") + (suf || "");
  }

  // ---------- builders: each returns update(t) (t = scene-local seconds)
  const B = {};

  B.kicker = (root, el) => {
    const k = div("kicker body", root);
    if (el.icon) k.innerHTML = `<span style="width:54px;height:54px;border-radius:50%;background:#060A14;display:inline-flex;align-items:center;justify-content:center;margin-left:18px;margin-right:-30px"><img src="../brand/icons/${el.icon}.png" style="width:34px;height:34px"></span>`;
    k.insertAdjacentHTML("beforeend", esc(el.text)); div("acc", k);
    k.style.right = "110px"; k.style.top = (120 - 36) + "px";
    return (t) => {
      const o = outFade(el, t);
      const sx = tw(t, el.t, 0.45, 0, 1, "expo");
      k.style.transform = `translateY(${o.y}px) scaleX(${sx})`;
      k.style.opacity = o.o;
      k.style.color = `rgba(6,10,20,${tw(t, el.t + 0.2, 0.25, 0, 1, "out")})`;
    };
  };

  function wordsSpan(d, text) {
    const ws = text.split(" ");
    d.innerHTML = ws.map((w) => `<span class="w">${esc(w)}</span>`).join(" ");
    return Array.from(d.querySelectorAll(".w"));
  }
  function revealWords(spans, t, t0, dur, rise) {
    const n = spans.length;
    spans.forEach((s, i) => {
      const st = t0 + (i / Math.max(1, n)) * dur * 0.75;
      const p = clamp((t - st) / 0.45, 0, 1), e = ease.expo(p);
      s.style.opacity = e;
      s.style.transform = `translateY(${(1 - e) * rise}px) scale(${0.8 + 0.2 * e})`;
      s.style.filter = p < 1 ? `blur(${(1 - e) * 18}px)` : "none";
    });
  }

  B.headline = (root, el) => {
    const size = (el.size || 1) * 118, y = (el.y || 0.4) * H;
    const d = div("abs headline c", root); d.style.fontSize = size + "px"; d.style.color = col(el.color || "white");
    const spans = wordsSpan(d, el.text);
    let fit = 1;
    return (t) => {
      if (fit === 1 && d.offsetWidth > W * 0.88) fit = (W * 0.88) / d.offsetWidth;
      const o = outFade(el, t);
      const s = fit * (tw(t, el.t, 0.9, 0.96, 1, "out") * (1 + 0.03 * clamp((t - el.t - 0.9) / 5.1, 0, 1)));
      center(d, W / 2, y + o.y, `scale(${s})`);
      d.style.opacity = o.o;
      revealWords(spans, t, el.t, 0.85, 80);
    };
  };

  function ring(root, x, y, t0, color) {
    const r = div("abs", root); r.style.width = r.style.height = "200px"; r.style.borderRadius = "50%"; r.style.border = `10px solid ${color}`; r.style.mixBlendMode = "screen";
    return (t) => { const s = tw(t, t0, 0.6, 0.3, 4.2, "expo"); center(r, x, y, `scale(${s})`); r.style.opacity = t < t0 ? 0 : tw(t, t0, 0.6, 0.9, 0, "out"); };
  }
  function popScale(t, t0, from) {
    if (t < t0) return from;
    if (t < t0 + 0.22) return tw(t, t0, 0.22, from, 1.08, "out");
    return tw(t, t0 + 0.22, 0.16, 1.08, 1, "inout");
  }

  B.counter = (root, el) => {
    const y = (el.y || 0.47) * H, c = col(el.color || "red");
    const n = div("abs num c", root); n.style.fontSize = "210px"; n.style.color = c;
    n.style.textShadow = `0 12px 50px rgba(0,0,0,.85), 0 0 40px ${c}88`;
    let arrow = null;
    if (el.arrow) {
      arrow = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      arrow.setAttribute("width", "92"); arrow.setAttribute("height", "92"); arrow.setAttribute("viewBox", "-46 -46 92 92"); arrow.classList.add("abs");
      const pts = el.arrow === "down" ? "-46,-28 46,-28 0,37" : "-46,28 46,28 0,-37";
      arrow.innerHTML = `<polygon points="${pts}" fill="${c}"/>`; root.appendChild(arrow);
    }
    const lb = el.label ? div("abs body c", root, esc(el.label)) : null;
    if (lb) { lb.style.fontSize = "54px"; lb.style.color = col("white"); lb.style.textShadow = "0 6px 20px rgba(0,0,0,.8)"; }
    const rg = ring(root, W / 2, y, el.t + 0.05, c);
    return (t) => {
      const o = outFade(el, t);
      const v = tw(t, el.t, 1.2, el.from, el.to, "inout");
      n.textContent = el.display && t >= el.t + 1.25 ? el.display : fmt(v, el.decimals || 0, el.prefix, el.suffix);
      const s = popScale(t, el.t, 0.6);
      center(n, W / 2, y + o.y, `scale(${s})`);
      n.style.opacity = (t < el.t ? 0 : tw(t, el.t, 0.12, 0, 1, "lin")) * o.o;
      if (arrow) {
        const x = W / 2 + (n.offsetWidth / 2) * s + 80;
        center(arrow, x, y + Math.sin(t * 6) * 6 + o.y, `scale(${popScale(t, el.t + 0.15, 0)})`);
        arrow.style.opacity = (t < el.t + 0.15 ? 0 : 1) * o.o;
      }
      if (lb) { const p = tw(t, el.t + 0.25, 0.5, 0, 1); center(lb, W / 2, y + 150 + (1 - p) * 40 + o.y); lb.style.opacity = p * o.o; }
      rg(t);
    };
  };

  B.rate = (root, el) => {
    const y = (el.y || 0.52) * H;
    const left = div("abs num c", root, el.from.toFixed(2) + "%"); left.style.fontSize = "110px"; left.style.color = col("muted");
    const arr = div("abs num c", root, "←"); arr.style.fontSize = "100px"; arr.style.color = col("gold");
    const right = div("abs num c", root); right.style.fontSize = "150px"; right.style.color = col("gold"); right.style.textShadow = `0 0 40px ${col("gold")}99, 0 10px 40px rgba(0,0,0,.8)`;
    const gauge = div("abs", root); gauge.style.width = "1100px"; gauge.style.height = "22px"; gauge.style.borderRadius = "11px"; gauge.style.background = "rgba(245,247,251,.18)"; gauge.style.overflow = "hidden";
    const fill = div("", gauge); fill.style.cssText = `position:absolute;right:0;top:0;bottom:0;border-radius:11px;background:${col("gold")}`;
    const lb = div("abs body c", root, esc(el.label + "   •   " + el.note)); lb.style.fontSize = "44px"; lb.style.color = col("white");
    const gy = y + 130;
    return (t) => {
      const o = outFade(el, t);
      const a = (t0, dx, d) => { const p = tw(t, t0, d, 0, 1); return { x: (1 - p) * dx, o: clamp((t - t0) / 0.2, 0, 1) }; };
      let s = a(el.t, 120, 0.5); center(left, W / 2 + 330 + s.x, y + o.y); left.style.opacity = s.o * o.o;
      s = a(el.t + 0.15, 60, 0.4); center(arr, W / 2 + s.x, y + o.y); arr.style.opacity = s.o * o.o;
      right.textContent = fmt(tw(t, el.t + 0.3, 1.2, el.from, el.to, "inout"), 2, "", "%");
      center(right, W / 2 - 340, y + o.y, `scale(${popScale(t, el.t + 0.3, 0.7)})`); right.style.opacity = (t < el.t + 0.3 ? 0 : 1) * o.o;
      const fw = t < el.t + 0.6 ? tw(t, el.t, 0.6, 0, el.from / 5) : tw(t, el.t + 0.6, 0.9, el.from / 5, el.to / 5);
      fill.style.width = fw * 100 + "%";
      center(gauge, W / 2, gy + o.y); gauge.style.opacity = clamp((t - el.t) / 0.2, 0, 1) * o.o;
      s = a(el.t + 0.5, 0, 0.5); const p = tw(t, el.t + 0.5, 0.5, 0, 1); center(lb, W / 2, gy + 80 + (1 - p) * 30 + o.y); lb.style.opacity = p * o.o;
    };
  };

  B.pill = (root, el) => {
    const y = (el.y || 0.66) * H, c = col(el.color || "gold");
    const p = div("pill body", root); p.style.borderColor = c; p.style.fontSize = "58px"; p.style.color = col("white");
    const side = div("side", p); side.style.background = c;
    const tx = div("", p, esc(el.text));
    const dots = [];
    for (let i = 0; i < (el.dots || 0); i++) { const d = div("dot", p); d.style.background = c; dots.push(d); }
    return (t) => {
      const o = outFade(el, t);
      const sx = tw(t, el.t, 0.45, 0, 1, "expo");
      center(p, W / 2, y + o.y, `scaleX(${sx})`);
      p.style.opacity = (t < el.t ? 0 : 1) * o.o;
      tx.style.opacity = tw(t, el.t + 0.2, 0.25, 0, 1, "out");
      dots.forEach((d, i) => { d.style.transform = `scale(${popScale(t, el.t + 0.45 + i * 0.15, 0)})`; });
    };
  };

  B.cards = (root, el) => {
    const n = el.items.length, cw = 470, gap = 48, total = n * cw + (n - 1) * gap, y = (el.y || 0.47) * H;
    const cards = el.items.map((it, i) => {
      const c = div("card", root);
      const top = div("top", c); top.style.background = col(it.color);
      div("nm body", c, esc(it.name)); div("vl num", c, esc(it.value));
      const up = it.chg[0] !== "-";
      const ch = div("ch num", c, (up ? "▲ " : "▼ ") + esc(it.chg.replace("-", "").replace("+", "")));
      ch.style.color = col(it.color); ch.style.textShadow = `0 0 25px ${col(it.color)}99`;
      return { c, ch, x: W / 2 + total / 2 - cw / 2 - i * (cw + gap), up };
    });
    return (t) => {
      const o = outFade(el, t);
      cards.forEach((k, i) => {
        const t0 = el.t + i * 0.14, p = tw(t, t0, 0.6, 0, 1);
        center(k.c, k.x, y + (1 - p) * 140 + o.y, `rotate(${(1 - p) * (k.up ? -6 : 6)}deg)`);
        k.c.style.opacity = clamp((t - t0) / 0.2, 0, 1) * o.o;
        k.ch.style.opacity = clamp((t - t0 - 0.35) / 0.15, 0, 1);
      });
    };
  };

  B.chart = (root, el) => {
    const cw = 1300, ch = 118, y = (el.y || 0.8) * H, c = col(el.color || "red");
    const n = el.points.length;
    const pts = el.points.map((v, j) => [-cw / 2 + j * (cw / (n - 1)), (0.5 - v) * ch * 2]);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", cw); svg.setAttribute("height", ch * 2); svg.setAttribute("viewBox", `${-cw / 2} ${-ch} ${cw} ${ch * 2}`);
    svg.classList.add("abs");
    const d = "M" + pts.map((p) => p.join(",")).join(" L");
    let grid = ""; for (let k = 0; k < 4; k++) grid += `<line x1="${-cw / 2}" x2="${cw / 2}" y1="${-ch + k * ch * 0.66}" y2="${-ch + k * ch * 0.66}" stroke="rgba(245,247,251,.15)" stroke-width="1.5"/>`;
    svg.innerHTML = `<defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".35"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>${grid}
      <path class="area" d="${d} L${cw / 2},${ch} L${-cw / 2},${ch} Z" fill="url(#ag)"/>
      <path class="line" d="${d}" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 12px ${c})"/>
      <circle class="dot" r="13" fill="${c}"/><circle class="halo" r="13" fill="none" stroke="${c}" stroke-width="4"/>`;
    root.appendChild(svg);
    const line = svg.querySelector(".line"), area = svg.querySelector(".area"), dot = svg.querySelector(".dot"), halo = svg.querySelector(".halo");
    const L = line.getTotalLength ? 0 : 0;
    const last = pts[n - 1];
    dot.setAttribute("cx", last[0]); dot.setAttribute("cy", last[1]); halo.setAttribute("cx", last[0]); halo.setAttribute("cy", last[1]);
    const lb = div("abs body c", root, esc(el.label)); lb.style.fontSize = "44px"; lb.style.color = c;
    return (t) => {
      const o = outFade(el, t);
      const len = line.getTotalLength();
      line.style.strokeDasharray = len; line.style.strokeDashoffset = len * (1 - tw(t, el.t, 1.4, 0, 1, "inout"));
      area.style.opacity = tw(t, el.t + 0.6, 0.9, 0, 1, "out");
      center(svg, W / 2, y + o.y); svg.style.opacity = clamp((t - el.t) / 0.15, 0, 1) * o.o;
      const ds = popScale(t, el.t + 1.4, 0); dot.setAttribute("r", 13 * ds);
      const ph = (t * 1.6) % 1; halo.setAttribute("r", 13 * (1 + ph * 2.2) * (ds > 0 ? 1 : 0)); halo.style.opacity = 1 - ph;
      const p = tw(t, el.t + 1.1, 0.4, 0, 1); center(lb, W / 2 + cw / 2 - 200, y - ch - 10 + (1 - p) * 20 + o.y); lb.style.opacity = p * o.o;
    };
  };

  B.ring = (root, el) => {
    const y = (el.y || 0.6) * H, c = col(el.color || "red"), D = 300, x = W / 2 + 430;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", D + 40); svg.setAttribute("height", D + 40); svg.setAttribute("viewBox", `${-(D + 40) / 2} ${-(D + 40) / 2} ${D + 40} ${D + 40}`); svg.classList.add("abs");
    const C = Math.PI * D;
    svg.innerHTML = `<circle r="${D / 2}" fill="none" stroke="rgba(245,247,251,.15)" stroke-width="26"/>
      <circle class="pg" r="${D / 2}" fill="none" stroke="${c}" stroke-width="26" stroke-dasharray="${C}" transform="rotate(-90)" stroke-linecap="butt" style="filter:drop-shadow(0 0 14px ${c})"/>`;
    root.appendChild(svg);
    const pg = svg.querySelector(".pg");
    const num = div("abs num c", root); num.style.fontSize = "96px"; num.style.color = col("white");
    const lb = div("abs headline c", root); lb.style.fontSize = "84px"; lb.style.color = col("white");
    const spans = wordsSpan(lb, el.label); let fit = 1;
    return (t) => {
      const o = outFade(el, t);
      const v = tw(t, el.t, 1.2, 0, el.value, "inout");
      pg.style.strokeDashoffset = C * (1 - v / 100);
      const s = popScale(t, el.t, 0.6);
      center(svg, x, y + o.y, `scale(${s})`); svg.style.opacity = (t < el.t ? 0 : 1) * o.o;
      num.textContent = fmt(v, 0, "", "%"); center(num, x, y + o.y, `scale(${s})`); num.style.opacity = (t < el.t ? 0 : 1) * o.o;
      if (fit === 1 && lb.offsetWidth > 820) fit = 820 / lb.offsetWidth;
      center(lb, W / 2 - 250, y + o.y, `scale(${fit})`); lb.style.opacity = o.o;
      revealWords(spans, t, el.t + 0.2, 0.8, 60);
    };
  };

  B.equation = (root, el) => {
    const y = (el.y || 0.4) * H, c = col(el.color || "gold");
    const a = div("abs headline c", root, esc(el.left)); a.style.fontSize = "104px"; a.style.color = col("white");
    const ar = div("abs num c", root, "←"); ar.style.fontSize = "120px"; ar.style.color = c;
    const b = div("abs headline c", root, esc(el.right)); b.style.fontSize = "104px"; b.style.color = c;
    return (t) => {
      const o = outFade(el, t);
      const sl = (d, t0, x, dx, dur) => { const p = tw(t, t0, dur, 0, 1); center(d, x + (1 - p) * dx, y + o.y); d.style.opacity = clamp((t - t0) / 0.2, 0, 1) * o.o; };
      sl(a, el.t, W / 2 + 430, 160, 0.55);
      const nudge = t > el.t + 0.7 ? -18 * Math.sin(clamp((t - el.t - 0.7) / 0.6, 0, 1) * Math.PI) : 0;
      sl(ar, el.t + 0.25, W / 2 + nudge, 80, 0.45);
      sl(b, el.t + 0.45, W / 2 - 430, 160, 0.55);
    };
  };

  B.bars = (root, el) => {
    const y0 = (el.y || 0.72) * H, bw = 760, bh = 64;
    const maxV = Math.max(...el.items.map((i) => Math.abs(i.value)));
    const rows = el.items.map((it, j) => {
      const y = y0 + j * 110, c = col(it.color);
      const nm = div("abs body c", root, esc(it.name)); nm.style.fontSize = "50px"; nm.style.color = col("white");
      const bar = div("abs", root); bar.style.cssText += `height:${bh}px;border-radius:12px;background:${c};box-shadow:0 0 25px ${c}88;transform-origin:100% 50%`;
      const vt = div("abs body", root, esc(it.text)); vt.style.fontSize = "44px"; vt.style.color = c;
      return { nm, bar, vt, y, it, t0: el.t + j * 0.25 };
    });
    return (t) => {
      const o = outFade(el, t);
      rows.forEach((r) => {
        let p = tw(t, r.t0, 0.45, 0, 1); center(r.nm, W / 2 + 560 + (1 - p) * 80, r.y + o.y); r.nm.style.opacity = clamp((t - r.t0) / 0.2, 0, 1) * o.o;
        const w = bw * Math.abs(r.it.value) / maxV * tw(t, r.t0 + 0.1, 0.8, 0, 1);
        r.bar.style.width = w + "px"; r.bar.style.left = (W / 2 + 340 - w) + "px"; r.bar.style.top = (r.y - bh / 2 + o.y) + "px"; r.bar.style.opacity = o.o;
        r.vt.style.left = "auto"; r.vt.style.right = (W - (W / 2 + 340 - bw - 30)) + "px"; r.vt.style.top = (r.y + o.y) + "px"; r.vt.style.transform = "translateY(-50%)";
        r.vt.style.opacity = clamp((t - r.t0 - 0.7) / 0.3, 0, 1) * o.o;
      });
    };
  };

  B.timeline = (root, el) => {
    const y = (el.y || 0.4) * H, lw = 1400, xFor = (h) => W / 2 + lw / 2 - (h - 13) / 5 * lw, hours = [14.5, 16.5];
    const axis = div("abs", root); axis.style.cssText += `height:6px;background:rgba(245,247,251,.6);border-radius:3px;transform-origin:100% 50%`;
    const marks = el.marks.map((mk, i) => {
      const c = col(mk.color), x = xFor(hours[i]);
      const dot = div("abs", root); dot.style.cssText += `width:40px;height:40px;border-radius:50%;background:${c};box-shadow:0 0 30px ${c}`;
      const stem = div("abs", root); stem.style.cssText += `width:5px;height:110px;background:${c}`;
      const tm = div("abs num c", root, esc(mk.time)); tm.style.fontSize = "74px"; tm.style.color = c;
      const lb = div("abs body c", root, esc(mk.label)); lb.style.fontSize = "40px"; lb.style.color = col("white");
      return { dot, stem, tm, lb, x, t0: el.t + 0.6 + i * 0.7 };
    });
    const x1 = xFor(hours[0]), x2 = xFor(hours[1]), tb = el.t + 2.1;
    const gap = div("abs", root); gap.style.cssText += `height:12px;border-radius:6px;background:rgba(255,59,78,.7)`;
    const gl = div("abs headline c", root, "ساعتين"); gl.style.fontSize = "64px"; gl.style.color = col("red");
    const note = div("abs body c", root, esc(el.note)); note.style.fontSize = "38px"; note.style.color = col("muted");
    return (t) => {
      const o = outFade(el, t);
      const aw = lw * tw(t, el.t, 0.8, 0, 1, "inout"); axis.style.width = aw + "px"; axis.style.left = (W / 2 + lw / 2 - aw) + "px"; axis.style.top = (y - 3 + o.y) + "px"; axis.style.opacity = o.o;
      marks.forEach((m) => {
        const s = popScale(t, m.t0, 0);
        center(m.dot, m.x, y + o.y, `scale(${s})`); m.dot.style.opacity = (t < m.t0 ? 0 : 1) * o.o;
        center(m.stem, m.x, y - 60 + o.y, `scaleY(${s})`); m.stem.style.opacity = (t < m.t0 ? 0 : 1) * o.o;
        center(m.tm, m.x, y - 170 + o.y, `scale(${popScale(t, m.t0 + 0.1, 0.5)})`); m.tm.style.opacity = (t < m.t0 + 0.1 ? 0 : 1) * o.o;
        const p = tw(t, m.t0 + 0.2, 0.45, 0, 1); center(m.lb, m.x, y + 80 + (1 - p) * 30 + o.y); m.lb.style.opacity = p * o.o;
      });
      const gw = (Math.abs(x1 - x2) - 60) * tw(t, tb, 0.6, 0, 1); gap.style.width = gw + "px"; center(gap, (x1 + x2) / 2, y + o.y); gap.style.opacity = o.o;
      center(gl, (x1 + x2) / 2, y - 60 + o.y, `scale(${popScale(t, tb + 0.3, 0.4)})`); gl.style.opacity = (t < tb + 0.3 ? 0 : 1) * o.o;
      const p = tw(t, el.t + 0.4, 0.4, 0, 1); center(note, W / 2, y + 160 + (1 - p) * 20 + o.y); note.style.opacity = p * o.o;
    };
  };

  B.question = (root, el) => {
    const q = div("abs headline c", root, "؟"); q.style.fontSize = "900px"; q.style.color = col("red"); q.style.textShadow = "none";
    const d = div("abs headline c", root); d.style.fontSize = "96px"; d.style.color = col(el.color || "white");
    const spans = wordsSpan(d, el.text); let fit = 1;
    return (t) => {
      if (fit === 1 && d.offsetWidth > W * 0.86) fit = (W * 0.86) / d.offsetWidth;
      center(d, W / 2, H * 0.5, `scale(${fit})`);
      revealWords(spans, t, el.t, 1.4, 90);
      center(q, W / 2, H * 0.52, `scale(${tw(t, el.t, 4, 0.7, 1, "out")})`); q.style.opacity = tw(t, el.t, 0.6, 0, 0.18, "out");
    };
  };

  const LOGO = new Image(); LOGO.src = "../" + TL.brand.logo;
  const LOGOG = new Image(); LOGOG.src = "../" + TL.brand.logo_gold;
  // draw the logo "pixel-built": rendered at `blocks` px wide, then scaled up with no smoothing
  function drawMosaic(cv, img, blocks, alpha) {
    const ctx = cv.getContext("2d"); ctx.clearRect(0, 0, cv.width, cv.height);
    if (!img.complete || !img.naturalWidth) return;
    const bw = Math.max(2, Math.round(blocks)), bh = Math.max(2, Math.round(blocks / TL.brand.logo_aspect));
    const tmp = drawMosaic.tmp || (drawMosaic.tmp = document.createElement("canvas")); tmp.width = bw; tmp.height = bh;
    const tc = tmp.getContext("2d"); tc.imageSmoothingEnabled = true; tc.clearRect(0, 0, bw, bh); tc.drawImage(img, 0, 0, bw, bh);
    ctx.imageSmoothingEnabled = false; ctx.globalAlpha = alpha; ctx.drawImage(tmp, 0, 0, cv.width, cv.height); ctx.globalAlpha = 1;
  }

  B.endcard = (root, el) => {
    const hgt = 330, wdt = Math.round(hgt * TL.brand.logo_aspect), y = (el.y || 0.3) * H;
    const halo = div("abs", root); halo.style.cssText += `width:520px;height:520px;border-radius:50%;background:radial-gradient(circle, rgba(255,194,26,.35) 0%, rgba(255,194,26,0) 65%)`;
    const ringA = div("abs", root); ringA.style.cssText += `width:420px;height:420px;border-radius:50%;border:3px solid rgba(255,194,26,.7)`;
    const cv = document.createElement("canvas"); cv.width = wdt; cv.height = hgt; cv.className = "abs"; cv.style.filter = "drop-shadow(0 0 24px rgba(255,255,255,.55)) drop-shadow(0 0 60px rgba(255,194,26,.45))"; root.appendChild(cv);
    return (t) => {
      const p = clamp((t - el.t) / 1.1, 0, 1);
      drawMosaic(cv, LOGO, 6 + Math.pow(p, 2.2) * (wdt - 6), t < el.t ? 0 : clamp((t - el.t) / 0.15, 0, 1));
      center(cv, W / 2, y, `scale(${popScale(t, el.t, 0.7)})`);
      center(halo, W / 2, y, `scale(${tw(t, el.t, 1.2, 0.4, 1)})`); halo.style.opacity = tw(t, el.t, 0.8, 0, 1) * (0.75 + 0.25 * Math.sin(t * 2.4));
      const rp = ((t - el.t) * 0.6) % 1; center(ringA, W / 2, y, `scale(${0.75 + rp * 0.6})`); ringA.style.opacity = t < el.t + 0.6 ? 0 : 0.7 * (1 - rp);
    };
  };

  B.disclaimer = (root, el) => {
    const a = div("abs body c", root, esc(el.text)); a.style.fontSize = "40px"; a.style.color = col("gold");
    const b = div("abs body c", root, esc(el.sources)); b.style.fontSize = "30px"; b.style.color = col("muted");
    return (t) => {
      const yy = (el.y || 0.66) * H;
      let p = tw(t, el.t, 0.5, 0, 1); center(a, W / 2, yy + (1 - p) * 30); a.style.opacity = p;
      p = tw(t, el.t + 0.2, 0.5, 0, 1); center(b, W / 2, yy + 66 + (1 - p) * 30); b.style.opacity = p;
    };
  };

  // ---------- scenes
  const scenesRoot = document.getElementById("scenes");
  const impacts = [];
  const scenes = TL.scenes.map((sc, idx) => {
    const root = div("scene", scenesRoot);
    const img = document.createElement("img"); img.className = "photo"; img.src = "../images/" + sc.image; root.appendChild(img);
    const wash = div("wash", root); wash.style.background = col(sc.tint);
    div("darkramp", root); div("vignette", root);
    const sweep = div("sweep", root); sweep.style.background = col(sc.tint);
    const ups = sc.elements.map((el) => {
      if (el.type === "kicker") el.icon = sc.icon;
      if (el.type === "counter" || el.type === "ring") impacts.push(sc.start + el.t);
      return B[el.type] ? B[el.type](root, el) : () => {};
    });
    const dir = idx % 2 === 0 ? 1 : -1;
    return {
      sc, root, img, sweep, ups,
      draw(lt) {
        const p = lt / sc.dur;
        const s = 1.04 + 0.12 * p;
        img.style.transform = `translate(-50%,-50%) translate(${(30 - 60 * p) * dir}px, ${10 - 20 * p}px) scale(${s})`;
        sweep.style.left = (-0.3 * W + 1.6 * W * p - 0.175 * W) + "px";
        ups.forEach((u) => u(lt));
      },
    };
  });

  // ---------- globals
  const tick = document.querySelector("#ticker .track");
  tick.innerHTML = TL.ticker.map((k) => `<span>${esc(k[0])}&nbsp;&nbsp;<span style="color:#F5F7FB">${esc(k[1])}</span>&nbsp;&nbsp;<span style="color:${col(k[3])}">${esc(k[2])}</span></span>`).join('&nbsp;&nbsp;&nbsp;&nbsp;<span style="color:#FFC21A">•</span>&nbsp;&nbsp;&nbsp;&nbsp;');
  tick.innerHTML += '&nbsp;&nbsp;&nbsp;&nbsp;<span style="color:#FFC21A">•</span>&nbsp;&nbsp;&nbsp;&nbsp;' + tick.innerHTML;
  const tagEl = document.querySelector("#ticker .tag");
  tagEl.innerHTML = '<span class="pulse" style="display:inline-block;width:14px;height:14px;border-radius:50%;background:#fff;margin-left:12px"></span>مباشر';
  const pulse = tagEl.querySelector(".pulse");
  const bugEl = document.getElementById("bug");
  bugEl.innerHTML = `<img src="../${TL.brand.logo}" style="height:52px;margin-left:16px;filter:drop-shadow(0 0 8px rgba(255,194,26,.6))">` + esc(TL.brand.bug_text);
  const bug = bugEl, prog = document.getElementById("progress"), flashEl = document.getElementById("flash");
  const grain = document.getElementById("grain"), gctx = grain.getContext("2d");
  const grainFrames = [];
  for (let f = 0; f < 6; f++) {
    const id = gctx.createImageData(960, 540);
    for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    grainFrames.push(id);
  }
  // seeded random (deterministic per frame)
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  // ---- FX filter (motion blur + RGB split) on the scene stack
  const scenesEl = document.getElementById("scenes");
  const fxBlur = document.getElementById("fxblur"), fxR = document.getElementById("fxr"), fxB = document.getElementById("fxb");
  function setFX(mb, rgb) {
    if (mb < 0.5 && rgb < 0.5) { scenesEl.style.filter = "none"; return; }
    fxBlur.setAttribute("stdDeviation", mb.toFixed(1) + " 0");
    fxR.setAttribute("dx", rgb.toFixed(1)); fxB.setAttribute("dx", (-rgb).toFixed(1));
    scenesEl.style.filter = "url(#fx)";
  }

  // ---- glitch bars
  const glitchEl = document.getElementById("glitch");
  const gbars = []; for (let i = 0; i < 9; i++) gbars.push(div("", glitchEl));
  function drawGlitch(amt, f) {
    gbars.forEach((b, i) => {
      if (amt <= 0 || rnd(f * 13 + i) > 0.25 + amt * 0.6) { b.style.opacity = 0; return; }
      const y = rnd(f * 7 + i * 3) * H, h = 6 + rnd(f * 5 + i) * 70;
      b.style.top = y + "px"; b.style.height = h + "px";
      b.style.background = ["#29C6FF", "#FF3B4E", "#F5F7FB", "#FFC21A"][i % 4];
      b.style.opacity = (0.25 + 0.5 * rnd(f + i * 11)) * amt;
      b.style.transform = `translateX(${(rnd(f * 3 + i) - 0.5) * 300 * amt}px)`;
    });
  }

  // ---- particles (dust / embers / bokeh)
  const pcv = document.getElementById("parts"), pctx = pcv.getContext("2d");
  const P = []; for (let i = 0; i < 90; i++) P.push({ x: rnd(i) * W, y: rnd(i + 100) * H, s: 1.5 + rnd(i + 200) * 4, v: 12 + rnd(i + 300) * 40, ph: rnd(i + 400) * 6.28, big: i < 10 });
  function drawParticles(T, tint) {
    pctx.clearRect(0, 0, W, H);
    P.forEach((p) => {
      const y = ((p.y - T * p.v) % H + H) % H, x = p.x + Math.sin(T * 0.6 + p.ph) * 30;
      const a = (0.35 + 0.35 * Math.sin(T * 2 + p.ph)) * (p.big ? 0.22 : 0.8);
      const r = p.big ? 30 + p.s * 12 : p.s;
      const g = pctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, tint + Math.round(a * 255).toString(16).padStart(2, "0")); g.addColorStop(1, tint + "00");
      pctx.fillStyle = g; pctx.beginPath(); pctx.arc(x, y, r, 0, 6.29); pctx.fill();
    });
  }

  // ---- light leak
  const leak = document.getElementById("leak");

  // ---- captions (word by word)
  const capsEl = document.getElementById("caps");
  let capKey = null, capSpans = [];
  function drawCaps(sc, lt, T) {
    const c = T < TL.brand.intro ? null : (sc.caps || []).find((k) => lt >= k.t0 && lt < k.t1);
    if (!c) { capsEl.style.opacity = 0; capKey = null; return; }
    if (capKey !== c) { capKey = c; capsEl.innerHTML = c.words.map((w) => `<span>${esc(w.w)}</span>`).join(""); capSpans = Array.from(capsEl.children); }
    capsEl.style.opacity = 1;
    const enter = clamp((lt - c.t0) / 0.12, 0, 1);
    capsEl.style.transform = `translateY(${(1 - ease.out(enter)) * 30}px) scale(${0.9 + 0.1 * ease.back(enter)})`;
    let cur = -1; c.words.forEach((w, i) => { if (lt >= w.t - 0.03) cur = i; });
    capSpans.forEach((sp, i) => {
      sp.className = i === cur ? "on" : "";
      const k = i === cur ? clamp((lt - c.words[i].t) / 0.12, 0, 1) : 1;
      sp.style.transform = i === cur ? `scale(${1 + 0.16 * Math.sin(Math.PI * k) + 0.06})` : "scale(1)";
      sp.style.opacity = i <= cur ? 1 : 0.55;
    });
  }

  // ---- cold open (hook montage)
  const cold = document.getElementById("cold"), cImg = cold.querySelector("img"), cBig = cold.querySelector(".big"), cSub = cold.querySelector(".sub");
  const CO = TL.coldopen || [];
  CO.forEach((c) => { const im = new Image(); im.src = "../images/" + c.img; });
  function drawCold(T) {
    const IT = TL.brand.intro;
    if (T >= IT || !CO.length) { cold.style.display = "none"; return 0; }
    cold.style.display = "block";
    let k = 0; CO.forEach((c, i) => { if (T >= c.t) k = i; });
    const c = CO[k], lt = T - c.t;
    const src = "../images/" + c.img; if (cImg.getAttribute("src") !== src) cImg.setAttribute("src", src);
    const z = 1.25 - 0.12 * ease.out(clamp(lt / 0.3, 0, 1));
    cImg.style.transform = `translate(-50%,-50%) scale(${z}) rotate(${(k - 1) * 1.5}deg)`;
    cBig.textContent = c.text; cBig.style.color = col(c.color);
    const s = lt < 0.06 ? 1.7 - 0.7 * (lt / 0.06) : 1 - 0.03 * clamp((lt - 0.06) / 0.2, 0, 1);
    const sh = lt < 0.15 ? (1 - lt / 0.15) * 22 : 0;
    cBig.style.transform = `translate(-50%,-50%) translate(${Math.sin(T * 90) * sh}px,${Math.cos(T * 80) * sh}px) scale(${s})`;
    cSub.textContent = c.sub; cSub.style.transform = `translate(-50%,-50%) scale(${0.9 + 0.1 * ease.back(clamp((lt - 0.03) / 0.12, 0, 1))})`;
    cSub.style.opacity = clamp((lt - 0.03) / 0.05, 0, 1);
    const out = clamp((T - (IT - 0.12)) / 0.12, 0, 1);
    cold.style.opacity = 1 - out;
    return lt < 0.08 ? 1 - lt / 0.08 : (out > 0 ? out : 0);
  }

  window.renderFrame = function (T) {
    const F = Math.round(T * 30);
    let active = null, ai = -1;
    scenes.forEach((s, i) => {
      const on = T >= s.sc.start && T < s.sc.start + s.sc.dur + (i === scenes.length - 1 ? 1 : 0);
      s.root.style.display = on ? "block" : "none";
      if (on) { active = s; ai = i; }
    });
    let mb = 0, rgb = 0, gl = 0, flash = 0, flashCol = "#ffffff";
    if (active) {
      const sc = active.sc, lt = T - sc.start, toEnd = sc.start + sc.dur - T;
      const next = scenes[ai + 1] ? scenes[ai + 1].sc : null;
      active.draw(lt);
      let z = 1, tx = 0, rot = 0;
      // handheld camera drift
      tx += Math.sin(T * 0.9) * 6 + Math.sin(T * 2.3) * 2; let ty = Math.cos(T * 0.7) * 5 + Math.sin(T * 1.9) * 2; rot = Math.sin(T * 0.5) * 0.25;
      // transition IN
      const tr = sc.trans;
      if (tr === "whip" && lt < 0.32) { const p = ease.expo(lt / 0.32); tx += (1 - p) * W * 0.6; mb = Math.max(mb, (1 - p) * 90); }
      if (tr === "zoom" || tr === "flash" || tr === "cold") { z *= tw(lt, 0, 0.45, 1.22, 1, "expo"); mb = Math.max(mb, tw(lt, 0, 0.25, 10, 0, "out")); }
      if (tr === "glitch" && lt < 0.32) { const p = 1 - lt / 0.32; rgb = Math.max(rgb, 34 * p); gl = Math.max(gl, p); tx += (rnd(F) - 0.5) * 60 * p; z *= 1.04; }
      if (tr === "flash" && lt < 0.35) { flash = Math.max(flash, 1 - lt / 0.35); }
      if (ai > 0 && lt < 0.4) { flashCol = col(sc.tint); flash = Math.max(flash, (lt < 0.06 ? lt / 0.06 : 1 - (lt - 0.06) / 0.34) * 0.45); }
      // transition OUT (into the next scene)
      if (next && toEnd < 0.18) {
        const p = 1 - toEnd / 0.18;
        if (next.trans === "whip") { tx -= ease.out(p) * W * 0.6; mb = Math.max(mb, p * 90); }
        if (next.trans === "zoom" || next.trans === "flash") { z *= 1 + 0.35 * p * p; mb = Math.max(mb, p * 14); }
        if (next.trans === "glitch") { rgb = Math.max(rgb, 30 * p); gl = Math.max(gl, p); }
      }
      // impacts: shake + chromatic aberration
      let a = 0; impacts.forEach((I) => { const d = T - I; if (d > 0 && d < 0.45) a = Math.max(a, 1 - d / 0.45); });
      tx += Math.sin(T * 85) * 26 * a; ty += Math.cos(T * 70) * 16 * a; rgb = Math.max(rgb, 16 * a); z *= 1 + 0.03 * a;
      active.root.style.transform = `translate(${tx}px, ${ty}px) rotate(${rot}deg) scale(${z * 1.015})`;
      active.root.style.filter = "none";
      active.root.style.opacity = 1;
      drawCaps(sc, lt, T);
      drawParticles(T, col(sc.tint));
      // light leak on cuts + slow ambient drift
      const lk = ai > 0 ? clamp(1 - lt / 0.9, 0, 1) : 0;
      leak.style.background = `radial-gradient(ellipse 40% 50% at ${30 + 50 * rnd(ai + 1) + lt * 6}% ${35 + 20 * Math.sin(T * 0.4)}%, ${col(sc.tint)}cc 0%, #ff8a2a55 35%, transparent 70%)`;
      leak.style.opacity = 0.16 + 0.55 * lk;
    }
    // cold open
    const cf = drawCold(T);
    if (T < TL.brand.intro) { rgb = Math.max(rgb, 26 * cf + 6); gl = Math.max(gl, cf * 0.9); flash = Math.max(flash, cf * 0.85); flashCol = cf && T > 0.7 ? "#ffffff" : col("red"); }
    setFX(mb, rgb);
    drawGlitch(gl, F);
    flashEl.style.background = flashCol; flashEl.style.opacity = flash;
    const tw2 = tick.offsetWidth / 2;
    tick.style.right = "auto"; tick.style.left = (-tw2 + ((T * 110) % tw2)) + "px";
    pulse.style.opacity = 0.3 + 0.7 * Math.abs(Math.sin(T * 3));
    bug.style.opacity = tw(T, TL.brand.intro, 0.5, 0, 1, "out");
    prog.style.width = (100 * T / TL.duration) + "%";
    gctx.putImageData(grainFrames[F % grainFrames.length], 0, 0);
  };

  window.stageReady = Promise.all([
    document.fonts.load('100px "Lalezar"'), document.fonts.load('900 100px "Alexandria"'), document.fonts.load('900 100px "Cairo"'),
    new Promise((r) => { if (LOGO.complete) r(); else LOGO.onload = LOGO.onerror = r; }),
    new Promise((r) => { if (LOGOG.complete) r(); else LOGOG.onload = LOGOG.onerror = r; }),
    ...Array.from(document.images).map((im) => (im.complete ? Promise.resolve() : new Promise((r) => { im.onload = im.onerror = r; }))),
  ]).then(() => document.fonts.ready);
})();
