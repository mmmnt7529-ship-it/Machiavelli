/*
 * build_bourse_video.jsx
 * ---------------------------------------------------------------
 * Builds the full "stock market recap" project in After Effects:
 * the main comp, one precomp per scene, Arabic kinetic typography,
 * counters, charts, cards, ticker, transitions, voiceover, music and SFX.
 *
 * How to use:
 *   1) Install the fonts in /fonts (Lalezar, Alexandria Black, Cairo Black).
 *   2) Edit > Preferences > Type > Text Engine Options >
 *      "South Asian and Middle Eastern"  (required for joined Arabic letters).
 *   3) File > Scripts > Run Script File...  and pick this file.
 *      (Keep the folder layout: ae/, images/, voiceover/, audio/, fonts/.)
 *
 * Every number/text lives in SPEC (generated from spec_source.py).
 * Everything is created as normal layers + keyframes, so you can tweak
 * any animation in the Graph Editor afterwards.
 * Written for After Effects 2022+ (works on CC 2019+; RTL paragraph
 * direction is applied automatically on AE 2024+).
 */
#target aftereffects

(function () {

var SPEC = {"fps": 30, "w": 1920, "h": 1080, "duration": 116.6, "palette": {"bg": "#060A14", "navy": "#0B1630", "gold": "#FFC21A", "red": "#FF3B4E", "green": "#00E08A", "cyan": "#29C6FF", "white": "#F5F7FB", "muted": "#9AA7BF"}, "fonts": {"display": "Lalezar-Regular", "number": "Alexandria-Black", "body": "Cairo-Black"}, "ticker": [["\u062f\u0627\u0648 \u062c\u0648\u0646\u0632", "49,148", "\u25bc 3.13%", "red"], ["S&P 500", "7,046", "\u25bc 2.91%", "red"], ["\u0646\u0627\u0633\u062f\u0627\u0643", "23,334", "\u25bc 3.03%", "red"], ["EGX30", "50,725", "\u25bc 0.44%", "red"], ["EGX70", "17,062", "\u25b2 0.27%", "green"], ["\u0627\u0644\u0641\u0627\u064a\u062f\u0629 \u0627\u0644\u0623\u0645\u0631\u064a\u0643\u064a\u0629", "4.00\u20134.25%", "\u25b2 0.25%", "gold"], ["\u0628\u0631\u0646\u062a", "< 90$", "\u25bc", "red"], ["\u0627\u0644\u062a\u0636\u062e\u0645 \u0627\u0644\u0623\u0645\u0631\u064a\u0643\u064a", "3.7%", "\u0633\u0646\u0648\u064a", "gold"]], "brand": {"logo": "brand/logo_white.png", "logo_gold": "brand/logo_gold.png", "logo_aspect": 0.6332288401253918, "intro": 1.45, "bug_text": "\u0645\u0644\u062e\u0635 \u0627\u0644\u0628\u0648\u0631\u0635\u0629"}, "scenes": [{"id": "s01_hook", "icon": "bolt", "start": 0.0, "dur": 15.7, "tint": "red", "image": "s01_hook.jpg", "vo_start": 1.7, "vo_dur": 13.656, "elements": [{"type": "kicker", "at": "\u0642\u0631\u0627\u0631", "text": "\u0645\u0644\u062e\u0635 \u0627\u0644\u0628\u0648\u0631\u0635\u0629  |  9 \u2013 10 \u062f\u064a\u0633\u0645\u0628\u0631 2026", "t": 1.696}, {"type": "headline", "at": "\u0642\u0631\u0627\u0631", "text": "\u0642\u0631\u0627\u0631 \u0648\u0627\u062d\u062f \u0641\u064a \u0648\u0627\u0634\u0646\u0637\u0646", "color": "white", "size": 1.25, "y": 0.34, "t": 1.696}, {"type": "counter", "at": "\u062f\u0627\u0648", "from": 0, "to": -1586, "decimals": 0, "suffix": "", "label": "\u0646\u0642\u0637\u0629 \u062e\u0633\u0631\u0647\u0627 \u062f\u0627\u0648 \u062c\u0648\u0646\u0632 \u0641\u064a \u064a\u0648\u0645 \u0648\u0627\u062d\u062f", "color": "red", "arrow": "down", "y": 0.58, "out": "\u0627\u0644\u0645\u0641\u0627\u062c\u0623\u0629", "t": 6.351, "out_t": 9.637}, {"type": "headline", "at": "\u0627\u0644\u0645\u0641\u0627\u062c\u0623\u0629", "text": "\u0648\u0627\u0644\u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0645\u0635\u0631\u064a\u0629... \u0644\u0633\u0647 \u0645\u0627 \u0634\u0627\u0641\u062a\u0634 \u0627\u0644\u0635\u062f\u0645\u0629!", "color": "gold", "size": 1.0, "y": 0.64, "t": 9.887}]}, {"id": "s02_fed", "icon": "fed", "start": 15.7, "dur": 13.5, "tint": "gold", "image": "s02_fed.jpg", "vo_start": 15.95, "vo_dur": 12.912, "elements": [{"type": "kicker", "at": "\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621", "text": "\u0627\u0644\u0641\u064a\u062f\u0631\u0627\u0644\u064a \u0627\u0644\u0623\u0645\u0631\u064a\u0643\u064a  \u2022  \u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621 9 \u062f\u064a\u0633\u0645\u0628\u0631", "t": 0.248}, {"type": "headline", "at": "\u0631\u0641\u0639", "text": "\u0631\u0641\u0639 \u0627\u0644\u0641\u0627\u064a\u062f\u0629 \u0631\u0628\u0639 \u0641\u064a \u0627\u0644\u0645\u064a\u0629", "color": "white", "size": 1.1, "y": 0.3, "t": 2.364}, {"type": "rate", "at": "\u0644\u0623\u0631\u0628\u0639\u0629", "from": 4.0, "to": 4.25, "label": "\u0646\u0637\u0627\u0642 \u0627\u0644\u0641\u0627\u064a\u062f\u0629 \u0627\u0644\u062c\u062f\u064a\u062f", "note": "\u0628\u0627\u0644\u0625\u062c\u0645\u0627\u0639  12 \u2013 0", "y": 0.52, "out": "\u0644\u0645\u0651\u062d", "t": 4.084, "out_t": 6.894}, {"type": "pill", "at": "\u0644\u0645\u0651\u062d", "text": "\u0632\u064a\u0627\u062f\u062a\u064a\u0646 \u0643\u0645\u0627\u0646 \u0645\u062a\u0648\u0642\u0639\u064a\u0646 \u0641\u064a 2027", "color": "red", "dots": 2, "y": 0.55, "t": 7.144}, {"type": "headline", "at": "\u064a\u0639\u0646\u064a", "text": "\u0627\u0644\u0641\u0644\u0648\u0633 \u0647\u062a\u063a\u0644\u0649 \u0623\u0643\u062a\u0631", "color": "gold", "size": 0.9, "y": 0.76, "t": 10.77}]}, {"id": "s03_wallst", "icon": "wallst", "start": 29.2, "dur": 17.866666666666667, "tint": "red", "image": "s03_wallst.jpg", "vo_start": 29.45, "vo_dur": 17.28, "elements": [{"type": "kicker", "at": "\u0627\u0644\u062e\u0645\u064a\u0633", "text": "\u0648\u0648\u0644 \u0633\u062a\u0631\u064a\u062a  \u2022  \u0627\u0644\u062e\u0645\u064a\u0633 10 \u062f\u064a\u0633\u0645\u0628\u0631", "t": 0.25}, {"type": "pill", "at": "\u0627\u0644\u062a\u0636\u062e\u0645", "text": "\u0627\u0644\u062a\u0636\u062e\u0645 \u0627\u0644\u0623\u0645\u0631\u064a\u0643\u064a 3.7% \u0633\u0646\u0648\u064a\u064b\u0627", "color": "gold", "y": 0.25, "out": "\u0623\u0633\u0648\u0623", "t": 1.382, "out_t": 12.108}, {"type": "cards", "at": "\u062f\u0627\u0648", "items": [{"name": "\u062f\u0627\u0648 \u062c\u0648\u0646\u0632", "value": "49,148.59", "chg": "-3.13%", "color": "red"}, {"name": "S&P 500", "value": "7,046.57", "chg": "-2.91%", "color": "red"}, {"name": "\u0646\u0627\u0633\u062f\u0627\u0643", "value": "23,334.34", "chg": "-3.03%", "color": "red"}], "y": 0.48, "t": 10.2}, {"type": "chart", "at": "\u0648\u0642\u0639", "points": [0.62, 0.66, 0.6, 0.7, 0.67, 0.72, 0.69, 0.55, 0.42, 0.3, 0.22], "color": "red", "label": "\u0645\u0633\u0627\u0631 \u062f\u0627\u0648 \u062c\u0648\u0646\u0632 \u064a\u0648\u0645 \u0627\u0644\u062e\u0645\u064a\u0633", "y": 0.8, "t": 10.841}, {"type": "pill", "at": "\u0623\u0633\u0648\u0623", "text": "\u0623\u0633\u0648\u0623 \u064a\u0648\u0645 \u0645\u0646 \u0623\u0648\u0644 \u0646\u0648\u0641\u0645\u0628\u0631", "color": "red", "y": 0.25, "t": 12.358}]}, {"id": "s04_ai", "icon": "ai", "start": 47.067, "dur": 9.8, "tint": "cyan", "image": "s04_ai.jpg", "vo_start": 47.317, "vo_dur": 9.216, "elements": [{"type": "kicker", "at": "\u0648\u0642\u0644\u0642", "text": "\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064a", "t": 0.25}, {"type": "headline", "at": "\u0627\u0644\u0630\u0643\u0627\u0621", "text": "\u0642\u0644\u0642 \u0627\u0644\u0640 AI \u0631\u062c\u0639 \u062a\u0627\u0646\u064a", "color": "white", "size": 1.15, "y": 0.3, "t": 0.677}, {"type": "pill", "at": "\u0625\u0646\u0641\u064a\u062f\u064a\u0627", "text": "\u0633\u0647\u0645 Nvidia \u0642\u0631\u0628 \u0623\u0642\u0644 \u0645\u0633\u062a\u0648\u0649 \u0644\u0647 \u0641\u064a 2026", "color": "red", "y": 0.56, "out": "\u0648\u062a\u0633\u0639\u064a\u0646", "t": 2.344, "out_t": 5.812}, {"type": "ring", "at": "\u0648\u062a\u0633\u0639\u064a\u0646", "value": 95, "label": "\u0645\u0646 \u0623\u0633\u0647\u0645 S&P 500 \u0642\u0641\u0644\u062a \u0628\u0627\u0644\u0644\u0648\u0646 \u0627\u0644\u0623\u062d\u0645\u0631", "color": "red", "y": 0.62, "t": 6.062}]}, {"id": "s05_gold", "icon": "gold", "start": 56.867, "dur": 8.966666666666667, "tint": "gold", "image": "s05_gold.jpg", "vo_start": 57.117, "vo_dur": 8.352, "elements": [{"type": "kicker", "at": "\u0648\u0627\u0644\u062f\u0647\u0628", "text": "\u0627\u0644\u0630\u0647\u0628", "t": 0.245}, {"type": "equation", "at": "\u0641\u0644\u0645\u0627", "left": "\u0641\u0627\u064a\u062f\u0629 \u0623\u0639\u0644\u0649", "right": "\u0636\u063a\u0637 \u0639\u0644\u0649 \u0627\u0644\u062f\u0647\u0628", "color": "gold", "y": 0.32, "t": 2.935}, {"type": "counter", "at": "\u0648\u0627\u0644\u0623\u0648\u0646\u0635\u0629", "from": 3850, "to": 3700, "decimals": 0, "prefix": "~", "suffix": "$", "label": "\u0623\u0648\u0646\u0635\u0629 \u0627\u0644\u0630\u0647\u0628 \u0628\u0639\u062f \u0627\u0644\u0642\u0631\u0627\u0631", "color": "gold", "arrow": "down", "y": 0.6, "t": 4.719}]}, {"id": "s06_oil", "icon": "oil", "start": 65.833, "dur": 9.633333333333333, "tint": "cyan", "image": "s06_oil.jpg", "vo_start": 66.083, "vo_dur": 9.024, "elements": [{"type": "kicker", "at": "\u0627\u0644\u0628\u062a\u0631\u0648\u0644", "text": "\u0627\u0644\u0628\u062a\u0631\u0648\u0644  \u2022  \u0645\u0636\u064a\u0642 \u0647\u0631\u0645\u0632", "t": 0.246}, {"type": "headline", "at": "\u0631\u063a\u0645", "text": "\u062a\u0648\u062a\u0631 \u0641\u064a \u0647\u0631\u0645\u0632... \u0648\u0627\u0644\u0628\u062a\u0631\u0648\u0644 \u0628\u064a\u0646\u0632\u0644\u061f!", "color": "white", "size": 1.0, "y": 0.3, "t": 1.803}, {"type": "counter", "at": "\u0628\u0631\u0646\u062a", "from": 97, "to": 89.9, "decimals": 1, "prefix": "< ", "suffix": "$", "label": "\u062e\u0627\u0645 \u0628\u0631\u0646\u062a \u0644\u0644\u0628\u0631\u0645\u064a\u0644", "color": "red", "arrow": "down", "display": "< 90$", "y": 0.56, "t": 4.452}, {"type": "pill", "at": "\u0645\u0631\u0627\u0647\u0646", "text": "\u0627\u0644\u0633\u0648\u0642 \u0645\u0631\u0627\u0647\u0646 \u0639\u0644\u0649 \u0641\u0627\u0626\u0636 \u0641\u064a \u0627\u0644\u0645\u0639\u0631\u0648\u0636", "color": "cyan", "y": 0.84, "t": 6.974}]}, {"id": "s07_egypt", "icon": "egypt", "start": 75.467, "dur": 15.766666666666667, "tint": "gold", "image": "s07_egypt.jpg", "vo_start": 75.717, "vo_dur": 15.168, "elements": [{"type": "kicker", "at": "\u0648\u0625\u062d\u0646\u0627", "text": "\u0627\u0644\u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0645\u0635\u0631\u064a\u0629  \u2022  9 \u064810 \u062f\u064a\u0633\u0645\u0628\u0631", "t": 0.565}, {"type": "counter", "at": "\u062e\u0633\u0631\u062a", "from": 0, "to": -42.6, "decimals": 1, "suffix": "", "label": "\u0645\u0644\u064a\u0627\u0631 \u062c\u0646\u064a\u0647 \u062e\u0633\u0627\u0631\u0629 \u0627\u0644\u0642\u064a\u0645\u0629 \u0627\u0644\u0633\u0648\u0642\u064a\u0629 \u0641\u064a \u062c\u0644\u0633\u062a\u064a\u0646", "color": "red", "arrow": "down", "y": 0.45, "out": "\u0625\u064a", "t": 2.826, "out_t": 6.211}, {"type": "cards", "at": "\u0625\u064a", "items": [{"name": "EGX30", "value": "50,725", "chg": "-0.44%", "color": "red"}, {"name": "EGX70", "value": "17,062", "chg": "+0.27%", "color": "green"}], "y": 0.38, "t": 6.461}, {"type": "bars", "at": "\u0627\u0644\u0623\u062c\u0627\u0646\u0628", "items": [{"name": "\u0627\u0644\u0623\u062c\u0627\u0646\u0628", "value": -449.7, "text": "\u0635\u0627\u0641\u064a \u0628\u064a\u0639 450 \u0645\u0644\u064a\u0648\u0646 \u062c\u0646\u064a\u0647", "color": "red"}, {"name": "\u0627\u0644\u0645\u0635\u0631\u064a\u064a\u0646 \u0648\u0627\u0644\u0639\u0631\u0628", "value": 449.7, "text": "\u0635\u0627\u0641\u064a \u0634\u0631\u0627\u0621", "color": "green"}], "y": 0.7, "t": 9.506}]}, {"id": "s08_twist", "icon": "clock", "start": 91.233, "dur": 17.1, "tint": "red", "image": "s08_twist.jpg", "vo_start": 91.483, "vo_dur": 16.488, "elements": [{"type": "kicker", "at": "\u062e\u062f", "text": "\u0627\u0644\u0646\u0642\u0637\u0629 \u0627\u0644\u0644\u064a \u0645\u062d\u062f\u0634 \u0648\u0627\u062e\u062f \u0628\u0627\u0644\u0647 \u0645\u0646\u0647\u0627", "t": 0.57}, {"type": "timeline", "at": "\u0627\u062a\u0646\u064a\u0646", "marks": [{"time": "2:30 \u0645", "label": "\u0625\u063a\u0644\u0627\u0642 \u0627\u0644\u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0645\u0635\u0631\u064a\u0629", "color": "gold"}, {"time": "4:30 \u0645", "label": "\u0627\u0641\u062a\u062a\u0627\u062d \u0648\u0648\u0644 \u0633\u062a\u0631\u064a\u062a\u2026 \u0648\u0627\u0644\u0627\u0646\u0647\u064a\u0627\u0631", "color": "red"}], "note": "\u0628\u062a\u0648\u0642\u064a\u062a \u0627\u0644\u0642\u0627\u0647\u0631\u0629  \u2022  \u0627\u0644\u062e\u0645\u064a\u0633 10 \u062f\u064a\u0633\u0645\u0628\u0631", "y": 0.4, "out": "\u0627\u0644\u0633\u0624\u0627\u0644", "t": 3.017, "out_t": 10.153}, {"type": "headline", "at": "\u0627\u0644\u0635\u062f\u0645\u0629", "text": "\u0627\u0644\u0635\u062f\u0645\u0629 \u0644\u0633\u0647 \u0645\u0627 \u0627\u062a\u0633\u0639\u0651\u0631\u062a\u0634 \u0639\u0646\u062f\u0646\u0627", "color": "gold", "size": 1.0, "y": 0.76, "out": "\u0627\u0644\u0633\u0624\u0627\u0644", "t": 7.882, "out_t": 10.153}, {"type": "question", "at": "\u0627\u0644\u0633\u0624\u0627\u0644", "text": "\u0627\u0644\u0623\u062d\u062f: \u0627\u0644\u0623\u062c\u0627\u0646\u0628 \u0647\u064a\u0643\u0645\u0651\u0644\u0648\u0627 \u0628\u064a\u0639\u061f \u0648\u0644\u0627 \u0627\u0644\u0645\u062d\u0644\u064a \u0647\u064a\u0635\u062f \u0627\u0644\u0636\u0631\u0628\u0629\u061f", "color": "white", "t": 10.403}]}, {"id": "s09_outro", "icon": "bell", "start": 108.333, "dur": 8.266666666666667, "tint": "gold", "image": "s09_outro.jpg", "vo_start": 108.583, "vo_dur": 6.48, "elements": [{"type": "endcard", "at": "\u062a\u0627\u0628\u0639\u0646\u0627", "y": 0.3, "t": 0.25}, {"type": "headline", "at": "\u062a\u0641\u0647\u0645", "text": "\u0627\u0641\u0647\u0645 \u0627\u0644\u0633\u0648\u0642... \u0642\u0628\u0644 \u0645\u0627 \u064a\u062a\u062d\u0631\u0643", "color": "white", "size": 1.0, "y": 0.6, "t": 1.137}, {"type": "disclaimer", "at": "\u062a\u062d\u0644\u064a\u0644", "text": "\u0627\u0644\u0645\u062d\u062a\u0648\u0649 \u062a\u062d\u0644\u064a\u0644\u064a \u0648\u0644\u064a\u0633 \u062a\u0648\u0635\u064a\u0629 \u0628\u0627\u0644\u0634\u0631\u0627\u0621 \u0623\u0648 \u0627\u0644\u0628\u064a\u0639", "sources": "\u0627\u0644\u0645\u0635\u0627\u062f\u0631: CNBC \u2022 CBS News \u2022 Yahoo Finance \u2022 \u0645\u0628\u0627\u0634\u0631 \u2022 \u0623\u0645\u0648\u0627\u0644 \u0627\u0644\u063a\u062f \u2022 \u0627\u0644\u064a\u0648\u0645 \u0627\u0644\u0633\u0627\u0628\u0639", "y": 0.76, "t": 4.11}]}]};

// ------------------------------------------------------------------ setup
var ROOT = new File($.fileName).parent.parent;          // bourse-video/
var W = SPEC.w, H = SPEC.h, FPS = SPEC.fps, DUR = SPEC.duration;
var K = W / 1920;                                       // layout scale
var PAL = SPEC.palette, FONTS = SPEC.fonts, BRAND = SPEC.brand;
var FRAME = 1 / FPS;

function hex(h) {
    h = h.replace("#", "");
    return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255];
}
function C(name) { return hex(PAL[name] || name); }

// side table for per-layer metadata (no expando properties on AE host objects)
var META = [];
function M(l) {
    for (var i = 0; i < META.length; i++) if (META[i].l === l) return META[i].d;
    var d = {}; META.push({ l: l, d: d }); return d;
}

function fileIn(rel) { var f = new File(ROOT.fsName + "/" + rel); return f.exists ? f : null; }

var FOOT = {};      // import each file once
var FOLDER_BRAND = null;
function importFile(f, folder) {
    if (FOOT[f.fsName]) return FOOT[f.fsName];
    var io = new ImportOptions(f);
    var it = app.project.importFile(io);
    if (folder) it.parentFolder = folder;
    FOOT[f.fsName] = it;
    return it;
}
function addFootage(comp, rel, name) {
    var f = fileIn(rel);
    if (!f) return null;
    var l = comp.layers.add(importFile(f, FOLDER_BRAND));
    l.name = name || rel;
    return l;
}
// pixel-build reveal (Mosaic blocks coarse -> fine), matches the logo's pixel-art look
function pixelBuild(l, t, d, maxBlocks) {
    try {
        var mo = l.property("ADBE Effect Parade").addProperty("ADBE Mosaic");
        keys(mo.property("ADBE Mosaic-0001"), [[t, 4], [t + d, maxBlocks]], 60);
        keys(mo.property("ADBE Mosaic-0002"), [[t, 6], [t + d, Math.round(maxBlocks / BRAND.logo_aspect)]], 60);
        try { mo.property("ADBE Mosaic-0003").setValue(1); } catch (e) {}   // sharp colors
    } catch (e) {}
}

// ------------------------------------------------------------- keyframes
function easeDims(p) {
    var t = p.propertyValueType;
    if (t == PropertyValueType.TwoD) return 2;
    if (t == PropertyValueType.ThreeD) return 3;
    return 1;
}
function easeAll(p, infIn, infOut) {
    for (var k = 1; k <= p.numKeys; k++) {
        var n = easeDims(p), a = [], b = [];
        for (var d = 0; d < n; d++) { a.push(new KeyframeEase(0, infIn)); b.push(new KeyframeEase(0, infOut)); }
        try { p.setTemporalEaseAtKey(k, a, b); }
        catch (e) { try { p.setTemporalEaseAtKey(k, [new KeyframeEase(0, infIn)], [new KeyframeEase(0, infOut)]); } catch (e2) {} }
    }
}
// keys(prop, [[t,v],[t,v]...], influence)
function keys(p, list, inf) {
    for (var i = 0; i < list.length; i++) p.setValueAtTime(list[i][0], list[i][1]);
    easeAll(p, inf || 80, inf || 80);
    return p;
}

// --------------------------------------------------------------- text
function setText(layer, str, font, size, color, opts) {
    opts = opts || {};
    var sp = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var td = sp.value;
    try { td.resetCharStyle(); td.resetParagraphStyle(); } catch (e) {}
    td.text = str;
    td.font = font;
    td.fontSize = size;
    td.applyFill = true;
    td.fillColor = color;
    td.applyStroke = false;
    td.tracking = opts.tracking || 0;
    if (opts.leading) { try { td.autoLeading = false; td.leading = opts.leading; } catch (e) {} }
    td.justification = opts.justify || ParagraphJustification.CENTER_JUSTIFY;
    try { td.direction = ParagraphDirection.DIRECTION_RIGHT_TO_LEFT; } catch (e) {}   // AE 2024+
    sp.setValue(td);
    return layer;
}
function centerAnchor(layer, t) {
    var r = layer.sourceRectAtTime(t || 0, false);
    layer.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([r.left + r.width / 2, r.top + r.height / 2]);
    return r;
}
function addText(comp, str, font, size, color, x, y, opts) {
    var l = comp.layers.addText(str);
    setText(l, str, font, size, color, opts);
    var r = centerAnchor(l);
    l.property("ADBE Transform Group").property("ADBE Position").setValue([x, y]);
    l.motionBlur = true;
    M(l).w = r.width; M(l).h = r.height;
    return l;
}
function dropShadow(layer, opacity, dist, soft) {
    var fx = layer.property("ADBE Effect Parade").addProperty("ADBE Drop Shadow");
    fx.property("ADBE Drop Shadow-0002").setValue(opacity === undefined ? 180 : opacity);   // opacity 0-255
    fx.property("ADBE Drop Shadow-0003").setValue(180);                                      // direction
    fx.property("ADBE Drop Shadow-0004").setValue(dist === undefined ? 8 * K : dist);
    fx.property("ADBE Drop Shadow-0005").setValue(soft === undefined ? 30 * K : soft);
    return fx;
}
function glow(layer, radius, intensity) {
    try {
        var g = layer.property("ADBE Effect Parade").addProperty("ADBE Glo2");
        g.property("ADBE Glo2-0002").setValue(60);            // threshold %
        g.property("ADBE Glo2-0003").setValue(radius || 30);  // radius
        g.property("ADBE Glo2-0004").setValue(intensity || 0.8);
    } catch (e) {}
}

// Word-by-word kinetic reveal (rise + blur + fade), works with Arabic (based on words)
function wordReveal(layer, t, dur, rise) {
    var anims = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    var an = anims.addProperty("ADBE Text Animator");
    an.name = "Reveal";
    var ps = an.property("ADBE Text Animator Properties");
    ps.addProperty("ADBE Text Position 3D").setValue([0, (rise || 70) * K, 0]);
    ps.addProperty("ADBE Text Opacity").setValue(0);
    try { ps.addProperty("ADBE Text Blur").setValue([18, 18]); } catch (e) {}
    try { ps.addProperty("ADBE Text Scale 3D").setValue([80, 80, 100]); } catch (e) {}
    var sel = an.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
    var adv = sel.property("ADBE Text Range Advanced");
    try { adv.property("ADBE Text Range Type2").setValue(3); } catch (e) {}   // based on: words
    try { adv.property("ADBE Text Range Shape").setValue(2); } catch (e) {}   // ramp up -> soft cascade
    try { adv.property("ADBE Text Levels Max Ease").setValue(60); adv.property("ADBE Text Levels Min Ease").setValue(60); } catch (e) {}
    keys(sel.property("ADBE Text Percent Offset"), [[t, -100], [t + (dur || 0.7), 100]], 70);
    return an;
}

// ------------------------------------------------------------- shapes
function addShapeLayer(comp, name) {
    var l = comp.layers.addShape();
    l.name = name || "Shape";
    l.motionBlur = true;
    return l;
}
function shapeGroup(layer, name) {
    var g = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    g.name = name || "Group";
    return g;
}
function gContents(g) { return g.property("ADBE Vectors Group"); }
function addRect(g, w, h, round) {
    var r = gContents(g).addProperty("ADBE Vector Shape - Rect");
    r.property("ADBE Vector Rect Size").setValue([w, h]);
    r.property("ADBE Vector Rect Roundness").setValue(round || 0);
    return r;
}
function addEllipse(g, w, h) {
    var e = gContents(g).addProperty("ADBE Vector Shape - Ellipse");
    e.property("ADBE Vector Ellipse Size").setValue([w, h || w]);
    return e;
}
function addPathShape(g, pts, closed) {
    var p = gContents(g).addProperty("ADBE Vector Shape - Group");
    var s = new Shape(); s.vertices = pts; s.closed = !!closed;
    p.property("ADBE Vector Shape").setValue(s);
    return p;
}
function addFill(g, color, opacity) {
    var f = gContents(g).addProperty("ADBE Vector Graphic - Fill");
    f.property("ADBE Vector Fill Color").setValue(color);
    if (opacity !== undefined) f.property("ADBE Vector Fill Opacity").setValue(opacity);
    return f;
}
function addStroke(g, color, width, opacity) {
    var s = gContents(g).addProperty("ADBE Vector Graphic - Stroke");
    s.property("ADBE Vector Stroke Color").setValue(color);
    s.property("ADBE Vector Stroke Width").setValue(width);
    if (opacity !== undefined) s.property("ADBE Vector Stroke Opacity").setValue(opacity);
    try { s.property("ADBE Vector Stroke Line Cap").setValue(2); s.property("ADBE Vector Stroke Line Join").setValue(2); } catch (e) {}
    return s;
}
function addTrim(g) { return gContents(g).addProperty("ADBE Vector Filter - Trim"); }
function triangle(g, size, down) {
    var s = size, pts = down ? [[-s, -s * 0.6], [s, -s * 0.6], [0, s * 0.8]] : [[-s, s * 0.6], [s, s * 0.6], [0, -s * 0.8]];
    return addPathShape(g, pts, true);
}
function T(l) { return l.property("ADBE Transform Group"); }
function P(l) { return T(l).property("ADBE Position"); }
function S(l) { return T(l).property("ADBE Scale"); }
function O(l) { return T(l).property("ADBE Opacity"); }
function R(l) { return T(l).property("ADBE Rotate Z"); }

function fadeOut(l, t, d) {
    if (t === undefined || t === null) return;
    d = d || 0.35;
    keys(O(l), [[t, O(l).valueAtTime(t, false)], [t + d, 0]], 70);
    if (!l.parent && !P(l).expressionEnabled) { var p = P(l).valueAtTime(t, false); keys(P(l), [[t, p], [t + d, [p[0], p[1] - 40 * K]]], 70); }
}

// pop in: scale 0 -> overshoot -> 100 with fade
function popIn(l, t, from) {
    keys(S(l), [[t, [from || 40, from || 40]], [t + 0.22, [108, 108]], [t + 0.38, [100, 100]]], 70);
    keys(O(l), [[t, 0], [t + 0.12, 100]], 60);
}
function slideIn(l, t, dx, dy, d) {
    var p = P(l).value;
    keys(P(l), [[t, [p[0] + (dx || 0), p[1] + (dy || 0)]], [t + (d || 0.55), p]], 88);
    keys(O(l), [[t, 0], [t + 0.2, 100]], 50);
}

// ----------------------------------------------------- scene backgrounds
function background(comp, sc, folder) {
    var f = fileIn("images/" + sc.image);
    var l;
    if (f) {
        var item = importFile(f, folder);
        l = comp.layers.add(item);
        var sc0 = Math.max(W / item.width, H / item.height) * 100;
        // Ken Burns: slow push-in + drift, alternating direction per scene
        var dir = (sc.__index % 2 === 0) ? 1 : -1;
        keys(S(l), [[0, [sc0 * 1.04, sc0 * 1.04]], [sc.dur, [sc0 * 1.16, sc0 * 1.16]]], 15);
        keys(P(l), [[0, [W / 2 + 30 * K * dir, H / 2 + 10 * K]], [sc.dur, [W / 2 - 30 * K * dir, H / 2 - 10 * K]]], 15);
    } else {
        // procedural fallback so the project still renders without images
        l = comp.layers.addSolid(C("navy"), "BG (put images/" + sc.image + ")", W, H, 1, sc.dur);
        try { l.property("ADBE Effect Parade").addProperty("ADBE Fractal Noise"); } catch (e) {}
        var tint = l.property("ADBE Effect Parade").addProperty("ADBE Tint");
        tint.property("ADBE Tint-0001").setValue(C("bg"));
        tint.property("ADBE Tint-0002").setValue(C(sc.tint));
    }
    l.name = "BG Photo";
    l.motionBlur = false;

    // color grade: tint wash
    var wash = comp.layers.addSolid(C(sc.tint), "Tint Wash", W, H, 1, sc.dur);
    wash.blendingMode = BlendingMode.SOFT_LIGHT;
    O(wash).setValue(35);

    // darken: vertical ramp multiply (keeps the top of the photo, darkens under the text)
    var dark = comp.layers.addSolid([0, 0, 0], "Dark Ramp", W, H, 1, sc.dur);
    var ramp = dark.property("ADBE Effect Parade").addProperty("ADBE Ramp");
    ramp.property("ADBE Ramp-0001").setValue([W / 2, 0]);
    ramp.property("ADBE Ramp-0002").setValue([0.55, 0.55, 0.6]);
    ramp.property("ADBE Ramp-0003").setValue([W / 2, H]);
    ramp.property("ADBE Ramp-0004").setValue([0.04, 0.05, 0.08]);
    dark.blendingMode = BlendingMode.MULTIPLY;

    // vignette
    var vig = comp.layers.addSolid([0, 0, 0], "Vignette", W, H, 1, sc.dur);
    var m = vig.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
    var sh = new Shape();
    var rx = W * 0.62, ry = H * 0.66, cx = W / 2, cy = H / 2, kk = 0.5523;
    sh.vertices = [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
    sh.inTangents = [[-rx * kk, 0], [0, -ry * kk], [rx * kk, 0], [0, ry * kk]];
    sh.outTangents = [[rx * kk, 0], [0, ry * kk], [-rx * kk, 0], [0, -ry * kk]];
    sh.closed = true;
    m.property("ADBE Mask Shape").setValue(sh);
    m.property("ADBE Mask Feather").setValue([320 * K, 320 * K]);
    m.inverted = true;
    O(vig).setValue(75);

    // moving light sweep (adds life to still photos)
    var sweep = comp.layers.addSolid(C(sc.tint), "Light Sweep", Math.round(W * 0.35), H * 2, 1, sc.dur);
    sweep.blendingMode = BlendingMode.ADD;
    R(sweep).setValue(18);
    var sm = sweep.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
    var sr = new Shape(), sw = Math.round(W * 0.35);
    sr.vertices = [[0, 0], [sw, 0], [sw, H * 2], [0, H * 2]]; sr.closed = true;
    sm.property("ADBE Mask Shape").setValue(sr);
    sm.property("ADBE Mask Feather").setValue([260 * K, 0]);
    O(sweep).setValue(9);
    keys(P(sweep), [[0, [-W * 0.3, H / 2]], [sc.dur, [W * 1.3, H / 2]]], 10);
}

// ------------------------------------------------------ element builders
var B = {};
var UID = 0;

B.kicker = function (comp, el) {
    var txt = addText(comp, el.text, FONTS.body, 40 * K, C("bg"), 0, 0);
    var icoW = el.icon ? 72 * K : 0;
    var padX = 44 * K, h = 72 * K, w = M(txt).w + padX * 2 + icoW;
    var pill = addShapeLayer(comp, "Kicker");
    var g = shapeGroup(pill, "pill");
    addRect(g, w, h, h / 2); addFill(g, C("gold"));
    var bar = shapeGroup(pill, "accent");
    addRect(bar, 10 * K, h, 5 * K); addFill(bar, C("red"));
    bar.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([w / 2 + 22 * K, 0]);
    var x = W - 110 * K - w / 2, y = 120 * K;
    P(pill).setValue([x, y]);
    txt.parent = pill; P(txt).setValue([-icoW / 2, 0]);
    var extra = [];
    if (el.icon) {
        var cg = shapeGroup(pill, "icon circle"); addEllipse(cg, 54 * K); addFill(cg, C("bg"));
        cg.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([w / 2 - padX / 2 - 27 * K, 0]);
        var ic = addFootage(comp, "brand/icons/" + el.icon + ".png", "Icon " + el.icon);
        if (ic) {
            S(ic).setValue([34 * K / 256 * 100, 34 * K / 256 * 100]);
            ic.parent = pill; P(ic).setValue([w / 2 - padX / 2 - 27 * K, 0]);
            keys(R(ic), [[el.t + 0.15, -90], [el.t + 0.6, 0]], 85);
            keys(O(ic), [[el.t + 0.15, 0], [el.t + 0.35, 100]], 50);
            extra.push(ic);
        }
    }
    // wipe from the right (RTL)
    keys(S(pill), [[el.t, [0, 100]], [el.t + 0.45, [100, 100]]], 90);
    T(pill).property("ADBE Anchor Point").setValue([w / 2, 0]);
    P(pill).setValue([x + w / 2, y]);
    keys(O(txt), [[el.t + 0.2, 0], [el.t + 0.45, 100]], 50);
    M(pill).out = [pill, txt].concat(extra);
    return pill;
};

B.headline = function (comp, el) {
    var size = (el.size || 1) * 118 * K;
    var y = (el.y || 0.40) * H;
    var l = addText(comp, el.text, FONTS.display, size, C(el.color || "white"), W / 2, y, { leading: size * 1.15 });
    // auto-fit to 88% width
    if (M(l).w > W * 0.88) { var f = (W * 0.88) / M(l).w * 100; S(l).setValue([f, f]); }
    dropShadow(l, 200, 10 * K, 40 * K);
    wordReveal(l, el.t, 0.85, 80);
    // subtle continuous drift (premium feel)
    var s = S(l).value;
    keys(S(l), [[el.t, [s[0] * 0.96, s[1] * 0.96]], [el.t + 0.9, s], [el.t + 6, [s[0] * 1.03, s[1] * 1.03]]], 40);
    M(l).out = [l];
    return l;
};

function counterExpr(el) {
    var dec = el.decimals || 0;
    var pre = (el.prefix || "").replace(/"/g, '\\"'), suf = (el.suffix || "").replace(/"/g, '\\"');
    var disp = el.display ? ('if (time >= ' + (el.t + 1.25) + ') "' + el.display.replace(/"/g, '\\"') + '"; else ') : "";
    return disp + '{ var v = effect("Count")("ADBE Slider Control-0001").value; var neg = v < 0; v = Math.abs(v);' +
        ' var s = v.toFixed(' + dec + '); var p = s.split("."); p[0] = p[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, ",");' +
        ' (neg ? "-" : "") + "' + pre + '" + p.join(".") + "' + suf + '"; }';
}

function addCounter(comp, el, x, y, size, color) {
    var sample = (el.prefix || "") + "-" + Math.abs(el.to).toFixed(el.decimals || 0) + (el.suffix || "");
    var l = addText(comp, sample, FONTS.number, size, color, x, y);
    l.name = "Counter " + (++UID);
    var sl = l.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
    sl.name = "Count";
    keys(sl.property("ADBE Slider Control-0001"), [[el.t, el.from], [el.t + 1.2, el.to]], 85);
    l.property("ADBE Text Properties").property("ADBE Text Document").expression = counterExpr(el);
    // re-center anchor on the final value each frame
    T(l).property("ADBE Anchor Point").expression = "var r = sourceRectAtTime(time, false); [r.left + r.width/2, r.top + r.height/2];";
    return l;
}

function impactRing(comp, x, y, t, color) {
    var ring = addShapeLayer(comp, "Impact Ring");
    var g = shapeGroup(ring, "ring");
    addEllipse(g, 200 * K); addStroke(g, color, 10 * K);
    P(ring).setValue([x, y]);
    keys(S(ring), [[t, [30, 30]], [t + 0.6, [420, 420]]], 80);
    keys(O(ring), [[t, 90], [t + 0.6, 0]], 40);
    ring.blendingMode = BlendingMode.ADD;
    return ring;
}

B.counter = function (comp, el) {
    var y = (el.y || 0.47) * H, color = C(el.color || "red");
    var num = addCounter(comp, el, W / 2, y, 210 * K, color);
    dropShadow(num, 200, 12 * K, 50 * K);
    glow(num, 40, 0.6);
    popIn(num, el.t, 60);
    var out = [num];
    if (el.arrow) {
        var a = addShapeLayer(comp, "Arrow");
        var g = shapeGroup(a, "tri"); triangle(g, 46 * K, el.arrow === "down"); addFill(g, color);
        // put the arrow just to the right of the number (Arabic reading side)
        P(a).setValue([W / 2 + 430 * K, y]);
        P(a).expression = "var n = thisComp.layer(\"" + num.name + "\"); var r = n.sourceRectAtTime(time,false); var s = n.transform.scale[0]/100; [n.transform.position[0] + (r.width/2)*s + 80*" + K + ", n.transform.position[1] + Math.sin(time*6)*6*" + K + "];";
        popIn(a, el.t + 0.15, 0);
        out.push(a);
    }
    if (el.label) {
        var lb = addText(comp, el.label, FONTS.body, 54 * K, C("white"), W / 2, y + 150 * K);
        dropShadow(lb, 160, 6 * K, 20 * K);
        slideIn(lb, el.t + 0.25, 0, 40 * K, 0.5);
        out.push(lb);
    }
    out.push(impactRing(comp, W / 2, y, el.t + 0.05, color));
    M(num).out = out;
    M(num).impact = el.t;
    return num;
};

B.rate = function (comp, el) {
    var y = (el.y || 0.52) * H, out = [];
    var left = addText(comp, el.from.toFixed(2) + "%", FONTS.number, 110 * K, C("muted"), W / 2 + 330 * K, y);
    slideIn(left, el.t, 120 * K, 0, 0.5);
    out.push(left);
    var arrow = addText(comp, "\u2190", FONTS.number, 100 * K, C("gold"), W / 2, y);   // points to the new value (RTL)
    slideIn(arrow, el.t + 0.15, 60 * K, 0, 0.4);
    out.push(arrow);
    var right = addCounter(comp, { t: el.t + 0.3, from: el.from, to: el.to, decimals: 2, suffix: "%" }, W / 2 - 340 * K, y, 150 * K, C("gold"));
    glow(right, 40, 0.7); popIn(right, el.t + 0.3, 70);
    out.push(right);
    // gauge
    var gw = 1100 * K, gh = 22 * K, gy = y + 130 * K;
    var gauge = addShapeLayer(comp, "Rate Gauge");
    var track = shapeGroup(gauge, "track"); addRect(track, gw, gh, gh / 2); addFill(track, C("white"), 18);
    var fillG = shapeGroup(gauge, "fill"); var fr = addRect(fillG, gw, gh, gh / 2); addFill(fillG, C("gold"));
    // fill grows from right to left: 0..5% scale, 4.00 -> 4.25
    var fs = fillG.property("ADBE Vector Transform Group");
    fs.property("ADBE Vector Anchor").setValue([-gw / 2, 0]);
    fs.property("ADBE Vector Position").setValue([-gw / 2, 0]);
    keys(fs.property("ADBE Vector Scale"), [[el.t, [0, 100]], [el.t + 0.6, [el.from / 5 * 100, 100]], [el.t + 1.5, [el.to / 5 * 100, 100]]], 85);
    P(gauge).setValue([W / 2, gy]);
    R(gauge).setValue(180);   // mirror so it fills from the right (RTL)
    keys(O(gauge), [[el.t, 0], [el.t + 0.2, 100]], 50);
    out.push(gauge);
    var lb = addText(comp, el.label + "   \u2022   " + el.note, FONTS.body, 44 * K, C("white"), W / 2, gy + 80 * K);
    slideIn(lb, el.t + 0.5, 0, 30 * K, 0.5);
    out.push(lb);
    M(left).out = out;
    return left;
};

B.pill = function (comp, el) {
    var y = (el.y || 0.66) * H, color = C(el.color || "gold");
    var txt = addText(comp, el.text, FONTS.body, 58 * K, C("white"), 0, 0);
    var padX = 60 * K, h = 104 * K, extra = el.dots ? (el.dots * 44 * K + 20 * K) : 0, w = M(txt).w + padX * 2 + extra;
    var pill = addShapeLayer(comp, "Pill");
    var bg = shapeGroup(pill, "bg"); addRect(bg, w, h, 22 * K); addFill(bg, C("bg"), 78);
    var bd = shapeGroup(pill, "border"); addRect(bd, w, h, 22 * K); addStroke(bd, color, 4 * K);
    var side = shapeGroup(pill, "side"); addRect(side, 14 * K, h, 7 * K); addFill(side, color);
    side.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([w / 2 - 7 * K, 0]);
    if (el.dots) {
        for (var i = 0; i < el.dots; i++) {
            var d = shapeGroup(pill, "dot" + i); addEllipse(d, 26 * K); addFill(d, color);
            d.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([-w / 2 + padX * 0.7 + i * 44 * K, 0]);
            keys(d.property("ADBE Vector Transform Group").property("ADBE Vector Scale"), [[el.t + 0.45 + i * 0.15, [0, 0]], [el.t + 0.65 + i * 0.15, [130, 130]], [el.t + 0.8 + i * 0.15, [100, 100]]], 70);
        }
    }
    P(pill).setValue([W / 2, y]);
    txt.parent = pill; P(txt).setValue([el.dots ? extra / 2 : 0, 0]);
    keys(S(pill), [[el.t, [0, 100]], [el.t + 0.45, [100, 100]]], 90);
    keys(O(pill), [[el.t, 0], [el.t + 0.1, 100]], 50);
    keys(O(txt), [[el.t + 0.2, 0], [el.t + 0.45, 100]], 50);
    dropShadow(pill, 160, 10 * K, 40 * K);
    M(pill).out = [pill, txt];
    return pill;
};

B.cards = function (comp, el) {
    var n = el.items.length, cw = 470 * K, ch = 300 * K, gap = 48 * K;
    var total = n * cw + (n - 1) * gap, y = (el.y || 0.47) * H, out = [];
    for (var i = 0; i < n; i++) {
        var it = el.items[i], col = C(it.color);
        var x = W / 2 + total / 2 - cw / 2 - i * (cw + gap);   // first card on the right (RTL)
        var card = addShapeLayer(comp, "Card " + it.name);
        var bg = shapeGroup(card, "glass"); addRect(bg, cw, ch, 26 * K); addFill(bg, C("bg"), 82);
        var bd = shapeGroup(card, "edge"); addRect(bd, cw, ch, 26 * K); addStroke(bd, C("white"), 2 * K, 25);
        var top = shapeGroup(card, "topline"); addRect(top, cw - 52 * K, 8 * K, 4 * K); addFill(top, col);
        top.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([0, -ch / 2 + 4 * K]);
        P(card).setValue([x, y]);
        var t0 = el.t + i * 0.14;
        var name = addText(comp, it.name, FONTS.body, 46 * K, C("muted"), 0, 0); name.parent = card; P(name).setValue([0, -80 * K]);
        var val = addText(comp, it.value, FONTS.number, 66 * K, C("white"), 0, 0); val.parent = card; P(val).setValue([0, 5 * K]);
        var up = it.chg.charAt(0) !== "-";
        var chg = addText(comp, (up ? "\u25B2 " : "\u25BC ") + it.chg.replace("-", "").replace("+", ""), FONTS.number, 56 * K, col, 0, 0);
        chg.parent = card; P(chg).setValue([0, 92 * K]);
        glow(chg, 25, 0.6);
        keys(P(card), [[t0, [x, y + 140 * K]], [t0 + 0.6, [x, y]]], 88);
        keys(O(card), [[t0, 0], [t0 + 0.2, 100]], 50);
        keys(R(card), [[t0, up ? -6 : 6], [t0 + 0.6, 0]], 80);
        // numbers flash in after the card lands
        keys(O(chg), [[t0 + 0.35, 0], [t0 + 0.5, 100]], 50);
        dropShadow(card, 170, 16 * K, 50 * K);
        out.push(card, name, val, chg);
    }
    M(out[0]).out = out;
    return out[0];
};

B.chart = function (comp, el) {
    var cw = 1300 * K, ch = 140 * K, y = (el.y || 0.80) * H, col = C(el.color || "red");
    var pts = [], n = el.points.length;
    // x: left -> right in time order, y: 0..1 mapped to +ch..-ch
    for (var j = 0; j < n; j++) pts.push([-cw / 2 + j * (cw / (n - 1)), (0.5 - el.points[j]) * ch * 2]);
    var c = addShapeLayer(comp, "Line Chart");
    var area = shapeGroup(c, "area");
    var ap = pts.slice(0); ap.push([cw / 2, ch]); ap.push([-cw / 2, ch]);
    addPathShape(area, ap, true); addFill(area, col, 22);
    var line = shapeGroup(c, "line");
    addPathShape(line, pts, false); addStroke(line, col, 9 * K);
    var tr = addTrim(line);
    keys(tr.property("ADBE Vector Trim End"), [[el.t, 0], [el.t + 1.4, 100]], 60);
    var am = area.property("ADBE Vector Transform Group").property("ADBE Vector Group Opacity");
    keys(am, [[el.t + 0.6, 0], [el.t + 1.5, 100]], 50);
    var grid = shapeGroup(c, "grid");
    for (var k = 0; k < 4; k++) { var gl = addPathShape(grid, [[-cw / 2, -ch + k * ch * 0.66], [cw / 2, -ch + k * ch * 0.66]], false); }
    addStroke(grid, C("white"), 1.5 * K, 15);
    P(c).setValue([W / 2, y]);
    glow(c, 30, 0.7);
    keys(O(c), [[el.t, 0], [el.t + 0.15, 100]], 50);
    var lb = addText(comp, el.label, FONTS.body, 44 * K, col, W / 2 + cw / 2 - 200 * K, y - ch - 10 * K);
    slideIn(lb, el.t + 1.1, 0, 20 * K, 0.4);
    // end dot that pulses
    var dot = addShapeLayer(comp, "Chart End Dot");
    var dg = shapeGroup(dot, "dot"); addEllipse(dg, 26 * K); addFill(dg, col);
    var dr = shapeGroup(dot, "halo"); addEllipse(dr, 26 * K); addStroke(dr, col, 4 * K);
    dr.property("ADBE Vector Transform Group").property("ADBE Vector Scale").expression = "var s = 100 + ((time*1.6) % 1)*220; [s, s];";
    dr.property("ADBE Vector Transform Group").property("ADBE Vector Group Opacity").expression = "100 - ((time*1.6) % 1)*100;";
    var last = pts[n - 1];
    P(dot).setValue([W / 2 + last[0], y + last[1]]);
    popIn(dot, el.t + 1.4, 0);
    M(c).out = [c, lb, dot];
    return c;
};

B.ring = function (comp, el) {
    var y = (el.y || 0.60) * H, col = C(el.color || "red"), d = 300 * K;
    var r = addShapeLayer(comp, "Ring");
    var tg = shapeGroup(r, "track"); addEllipse(tg, d); addStroke(tg, C("white"), 26 * K, 15);
    var pg = shapeGroup(r, "progress"); addEllipse(pg, d); addStroke(pg, col, 26 * K);
    var tr = addTrim(pg);
    keys(tr.property("ADBE Vector Trim End"), [[el.t, 0], [el.t + 1.2, el.value]], 85);
    P(r).setValue([W / 2 + 430 * K, y]);
    glow(r, 30, 0.6);
    popIn(r, el.t, 60);
    var num = addCounter(comp, { t: el.t, from: 0, to: el.value, decimals: 0, suffix: "%" }, W / 2 + 430 * K, y, 96 * K, C("white"));
    popIn(num, el.t, 60);
    var lb = addText(comp, el.label, FONTS.display, 84 * K, C("white"), W / 2 - 250 * K, y, { justify: ParagraphJustification.CENTER_JUSTIFY });
    if (M(lb).w > 820 * K) { var f = 820 * K / M(lb).w * 100; S(lb).setValue([f, f]); }
    dropShadow(lb, 190, 8 * K, 30 * K);
    wordReveal(lb, el.t + 0.2, 0.8, 60);
    M(r).out = [r, num, lb];
    M(r).impact = el.t;
    return r;
};

B.equation = function (comp, el) {
    var y = (el.y || 0.40) * H, col = C(el.color || "gold");
    var a = addText(comp, el.left, FONTS.display, 104 * K, C("white"), W / 2 + 430 * K, y);
    var arr = addText(comp, "\u2190", FONTS.number, 120 * K, col, W / 2, y);
    var b = addText(comp, el.right, FONTS.display, 104 * K, col, W / 2 - 430 * K, y);
    dropShadow(a, 190, 8 * K, 30 * K); dropShadow(b, 190, 8 * K, 30 * K);
    slideIn(a, el.t, 160 * K, 0, 0.55);
    slideIn(arr, el.t + 0.25, 80 * K, 0, 0.45);
    keys(P(arr), [[el.t + 0.7, [W / 2, y]], [el.t + 1.0, [W / 2 - 18 * K, y]], [el.t + 1.3, [W / 2, y]]], 60);
    slideIn(b, el.t + 0.45, 160 * K, 0, 0.55);
    M(a).out = [a, arr, b];
    return a;
};

B.bars = function (comp, el) {
    var y0 = (el.y || 0.72) * H, out = [], maxV = 0, bw = 760 * K, bh = 64 * K;
    for (var i = 0; i < el.items.length; i++) maxV = Math.max(maxV, Math.abs(el.items[i].value));
    for (var j = 0; j < el.items.length; j++) {
        var it = el.items[j], col = C(it.color), y = y0 + j * 110 * K, t0 = el.t + j * 0.25;
        var name = addText(comp, it.name, FONTS.body, 50 * K, C("white"), W / 2 + 560 * K, y);
        slideIn(name, t0, 80 * K, 0, 0.45);
        var bar = addShapeLayer(comp, "Bar " + it.name);
        var g = shapeGroup(bar, "bar"); addRect(g, bw, bh, 12 * K); addFill(g, col);
        var gt = g.property("ADBE Vector Transform Group");
        gt.property("ADBE Vector Anchor").setValue([bw / 2, 0]);     // grow from the right edge (RTL)
        gt.property("ADBE Vector Position").setValue([bw / 2, 0]);
        keys(gt.property("ADBE Vector Scale"), [[t0 + 0.1, [0, 100]], [t0 + 0.9, [Math.abs(it.value) / maxV * 100, 100]]], 85);
        P(bar).setValue([W / 2 + 380 * K - bw, y]);
        glow(bar, 25, 0.5);
        var vt = addText(comp, it.text, FONTS.body, 44 * K, col, W / 2 - 40 * K, y);
        T(vt).property("ADBE Anchor Point").expression = "var r = sourceRectAtTime(time,false); [r.left + r.width, r.top + r.height/2];";
        P(vt).setValue([W / 2 + 380 * K - bw - 30 * K, y]);
        keys(O(vt), [[t0 + 0.7, 0], [t0 + 1.0, 100]], 50);
        out.push(name, bar, vt);
    }
    M(out[0]).out = out;
    return out[0];
};

B.timeline = function (comp, el) {
    var y = (el.y || 0.40) * H, lw = 1400 * K, out = [];
    // scale: 13:00 (right) -> 18:00 (left), RTL
    function xFor(hh) { return W / 2 + lw / 2 - (hh - 13) / 5 * lw; }
    var axis = addShapeLayer(comp, "Time Axis");
    var g = shapeGroup(axis, "axis"); addPathShape(g, [[lw / 2, 0], [-lw / 2, 0]], false); addStroke(g, C("white"), 6 * K, 60);
    var tr = addTrim(g); keys(tr.property("ADBE Vector Trim End"), [[el.t, 0], [el.t + 0.8, 100]], 70);
    P(axis).setValue([W / 2, y]);
    out.push(axis);
    var hours = [14.5, 16.5];
    for (var i = 0; i < el.marks.length; i++) {
        var mk = el.marks[i], col = C(mk.color), x = xFor(hours[i]), t0 = el.t + 0.6 + i * 0.7;
        var dot = addShapeLayer(comp, "Mark " + mk.time);
        var dg = shapeGroup(dot, "dot"); addEllipse(dg, 40 * K); addFill(dg, col);
        var stem = shapeGroup(dot, "stem"); addRect(stem, 5 * K, 110 * K, 2 * K); addFill(stem, col);
        stem.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([0, -60 * K]);
        P(dot).setValue([x, y]); popIn(dot, t0, 0); glow(dot, 30, 0.8);
        var tm = addText(comp, mk.time, FONTS.number, 74 * K, col, x, y - 170 * K); popIn(tm, t0 + 0.1, 50);
        var lb = addText(comp, mk.label, FONTS.body, 40 * K, C("white"), x, y + 80 * K); slideIn(lb, t0 + 0.2, 0, 30 * K, 0.45);
        out.push(dot, tm, lb);
    }
    // gap bracket "2 hours"
    var x1 = xFor(hours[0]), x2 = xFor(hours[1]), tb = el.t + 2.1;
    var br = addShapeLayer(comp, "Gap");
    var bg = shapeGroup(br, "gap"); addRect(bg, Math.abs(x1 - x2) - 60 * K, 12 * K, 6 * K); addFill(bg, C("red"), 70);
    P(br).setValue([(x1 + x2) / 2, y]);
    keys(S(br), [[tb, [0, 100]], [tb + 0.6, [100, 100]]], 85);
    var gl = addText(comp, "\u0633\u0627\u0639\u062A\u064A\u0646", FONTS.display, 64 * K, C("red"), (x1 + x2) / 2, y - 60 * K);   // "\u0633\u0627\u0639\u062A\u064A\u0646"
    popIn(gl, tb + 0.3, 40);
    out.push(br, gl);
    var note = addText(comp, el.note, FONTS.body, 38 * K, C("muted"), W / 2, y + 160 * K);
    slideIn(note, el.t + 0.4, 0, 20 * K, 0.4);
    out.push(note);
    M(axis).out = out;
    return axis;
};

B.question = function (comp, el) {
    var l = addText(comp, el.text, FONTS.display, 96 * K, C(el.color || "white"), W / 2, 0.50 * H, { leading: 120 * K });
    if (M(l).w > W * 0.86) { var f = (W * 0.86) / M(l).w * 100; S(l).setValue([f, f]); }
    dropShadow(l, 210, 10 * K, 40 * K);
    wordReveal(l, el.t, 1.4, 90);
    // big "?" behind
    var q = addText(comp, "\u061F", FONTS.display, 900 * K, C("red"), W / 2, 0.52 * H);
    q.moveAfter(l);
    keys(O(q), [[el.t, 0], [el.t + 0.6, 18]], 60);
    keys(S(q), [[el.t, [70, 70]], [el.t + 4, [100, 100]]], 30);
    M(l).out = [l, q];
    return l;
};

B.endcard = function (comp, el) {
    var y = (el.y || 0.30) * H, hgt = 330 * K, out = [];
    var halo = comp.layers.addSolid(C("gold"), "Logo Halo", Math.round(560 * K), Math.round(560 * K), 1, comp.duration);
    var hm = halo.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
    var r = 280 * K, kk = 0.5523, sh = new Shape();
    sh.vertices = [[r, 0], [2 * r, r], [r, 2 * r], [0, r]];
    sh.inTangents = [[-r * kk, 0], [0, -r * kk], [r * kk, 0], [0, r * kk]];
    sh.outTangents = [[r * kk, 0], [0, r * kk], [-r * kk, 0], [0, -r * kk]];
    sh.closed = true; hm.property("ADBE Mask Shape").setValue(sh); hm.property("ADBE Mask Feather").setValue([220 * K, 220 * K]);
    halo.blendingMode = BlendingMode.ADD; P(halo).setValue([W / 2, y]);
    keys(O(halo), [[el.t, 0], [el.t + 0.8, 45]], 50);
    O(halo).expression = "value * (0.8 + 0.2*Math.sin(time*2.4))";
    out.push(halo);
    var ring = addShapeLayer(comp, "Logo Ring");
    var rg = shapeGroup(ring, "ring"); addEllipse(rg, 420 * K); addStroke(rg, C("gold"), 3 * K, 70);
    P(ring).setValue([W / 2, y]);
    S(ring).expression = "var p = Math.max(0, (time - " + (el.t + 0.6) + ")*0.6) % 1; [75 + p*60, 75 + p*60]";
    O(ring).expression = "time < " + (el.t + 0.6) + " ? 0 : 70*(1 - ((time - " + (el.t + 0.6) + ")*0.6) % 1)";
    out.push(ring);
    var logo = addFootage(comp, BRAND.logo, "LOGO");
    if (logo) {
        var sc = hgt / 1914 * 100;
        P(logo).setValue([W / 2, y]);
        keys(S(logo), [[el.t, [sc * 0.7, sc * 0.7]], [el.t + 0.22, [sc * 1.08, sc * 1.08]], [el.t + 0.38, [sc, sc]]], 70);
        keys(O(logo), [[el.t, 0], [el.t + 0.15, 100]], 50);
        pixelBuild(logo, el.t, 1.1, 200);
        glow(logo, 45, 1.0);
        out.push(logo);
    }
    M(ring).out = out;
    return ring;
};

B.disclaimer = function (comp, el) {
    var yy = (el.y || 0.66) * H;
    var a = addText(comp, el.text, FONTS.body, 40 * K, C("gold"), W / 2, yy);
    var b = addText(comp, el.sources, FONTS.body, 30 * K, C("muted"), W / 2, yy + 66 * K);
    slideIn(a, el.t, 0, 30 * K, 0.5); slideIn(b, el.t + 0.2, 0, 30 * K, 0.5);
    M(a).out = [a, b];
    return a;
};

// --------------------------------------------------------------- scenes
function buildScene(sc, idx, folder, imgFolder) {
    sc.__index = idx;
    var comp = app.project.items.addComp(("0" + (idx + 1)).slice(-2) + "_" + sc.id, W, H, 1, sc.dur, FPS);
    comp.parentFolder = folder;
    comp.motionBlur = true;
    comp.shutterAngle = 220;
    comp.bgColor = C("bg");
    background(comp, sc, imgFolder);

    var built = [];
    for (var i = 0; i < sc.elements.length; i++) {
        var el = sc.elements[i];
        if (el.type === "kicker") el.icon = sc.icon;
        if (!B[el.type]) continue;
        var l = B[el.type](comp, el);
        built.push({ el: el, l: l });
    }
    // exits: each element leaves on the word given by "out" in the spec (resolved to out_t)
    for (var a = 0; a < built.length; a++) {
        var ea = built[a].el;
        if (ea.out_t === undefined || ea.out_t === null) continue;
        var lst = M(built[a].l).out || [built[a].l];
        for (var q = 0; q < lst.length; q++) fadeOut(lst[q], ea.out_t, 0.3);
    }
    return { comp: comp, built: built };
}

// --------------------------------------------------------- global layers
function buildTicker(main) {
    var h = 64 * K, y = H - h / 2;
    var band = addShapeLayer(main, "Ticker Band");
    var g = shapeGroup(band, "band"); addRect(g, W, h, 0); addFill(g, C("bg"), 92);
    var line = shapeGroup(band, "line"); addRect(line, W, 4 * K, 0); addFill(line, C("gold"));
    line.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([0, -h / 2]);
    P(band).setValue([W / 2, y]);
    var tag = addShapeLayer(main, "Ticker Tag");
    var tg = shapeGroup(tag, "tag"); addRect(tg, 250 * K, h, 0); addFill(tg, C("red"));
    P(tag).setValue([W - 125 * K, y]);
    var tagTxt = addText(main, "\u0645\u0628\u0627\u0634\u0631", FONTS.body, 34 * K, C("white"), W - 125 * K, y);   // "\u0645\u0628\u0627\u0634\u0631 \u25CF"
    tagTxt.property("ADBE Transform Group").property("ADBE Opacity").expression = "50 + 50*Math.abs(Math.sin(time*3))";
    var s = "";
    for (var i = 0; i < SPEC.ticker.length; i++) {
        var tk = SPEC.ticker[i];
        s += tk[0] + "  " + tk[1] + "  " + tk[2] + "        \u2022        ";
    }
    s = s + s;
    var tt = addText(main, s, FONTS.number, 32 * K, C("white"), 0, y, { justify: ParagraphJustification.LEFT_JUSTIFY });
    var r = tt.sourceRectAtTime(0, false);
    T(tt).property("ADBE Anchor Point").setValue([r.left, r.top + r.height / 2]);
    // scrolls left -> right (Arabic reading flow), loops seamlessly
    P(tt).expression = "var w = " + (r.width / 2) + "; var x = -w + ((time*110*" + K + ") % w); [x, " + y + "];";
    // keep the scroll under the red tag
    tag.moveToBeginning(); tagTxt.moveToBeginning();
    return [band, tt, tag, tagTxt];
}

function buildBug(main) {
    var t = addText(main, BRAND.bug_text, FONTS.display, 48 * K, C("white"), 0, 0);
    var r = t.sourceRectAtTime(0, false);
    var lw = 52 * K * BRAND.logo_aspect + 16 * K, bw = r.width + 70 * K + lw;
    var box = addShapeLayer(main, "Bug");
    var g = shapeGroup(box, "box"); addRect(g, bw, 78 * K, 14 * K); addFill(g, C("bg"), 80);
    var a = shapeGroup(box, "accent"); addRect(a, 10 * K, 78 * K, 5 * K); addFill(a, C("gold"));
    a.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([-bw / 2 + 5 * K, 0]);
    P(box).setValue([90 * K + bw / 2, 110 * K]);
    t.parent = box; P(t).setValue([-lw / 2, 0]);
    var lg = addFootage(main, BRAND.logo, "Bug Logo");
    if (lg) {
        var ls = 52 * K / 1914 * 100;
        S(lg).setValue([ls, ls]);
        lg.parent = box; P(lg).setValue([bw / 2 - 20 * K - 52 * K * BRAND.logo_aspect / 2, 0]);
        glow(lg, 12, 0.6);
    }
    keys(O(box), [[BRAND.intro - 0.1, 0], [BRAND.intro + 0.4, 100]], 60);
    if (lg) keys(O(lg), [[BRAND.intro - 0.1, 0], [BRAND.intro + 0.4, 100]], 60);
    // progress bar (retention device)
    var pb = addShapeLayer(main, "Progress");
    var pg = shapeGroup(pb, "bar"); addRect(pg, W, 6 * K, 0); addFill(pg, C("gold"));
    var tr = pg.property("ADBE Vector Transform Group");
    tr.property("ADBE Vector Anchor").setValue([W / 2, 0]);
    tr.property("ADBE Vector Position").setValue([W / 2, 0]);
    tr.property("ADBE Vector Scale").expression = "[100*time/thisComp.duration, 100]";
    P(pb).setValue([W / 2, 3 * K]);
    return [box, pb];
}

function buildIntro(main, folder) {
    var d = BRAND.intro;
    var c = app.project.items.addComp("00_LOGO_STING", W, H, 1, d, FPS);
    c.parentFolder = folder; c.motionBlur = true;
    var bg = c.layers.addSolid(C("bg"), "Sting BG", W, H, 1, d);
    var rmp = bg.property("ADBE Effect Parade").addProperty("ADBE Ramp");
    rmp.property("ADBE Ramp-0001").setValue([W / 2, H * 0.45]); rmp.property("ADBE Ramp-0002").setValue(hex("#13213F"));
    rmp.property("ADBE Ramp-0003").setValue([W / 2 + W * 0.45, H * 0.45]); rmp.property("ADBE Ramp-0004").setValue(C("bg"));
    try { rmp.property("ADBE Ramp-0005").setValue(2); } catch (e) {}   // radial
    var hgt = 460 * K, sc = hgt / 1914 * 100, y = H / 2 - 40 * K;
    // gold RGB-split ghost (glitch at ~0.9s)
    var gh = addFootage(c, BRAND.logo_gold, "Logo Glitch");
    if (gh) {
        P(gh).setValue([W / 2, y]); S(gh).setValue([sc, sc]); gh.blendingMode = BlendingMode.ADD;
        keys(O(gh), [[0.84, 0], [0.86, 90], [1.04, 90], [1.06, 0]], 33);
        P(gh).expression = "time > 0.85 && time < 1.05 ? value + [14*Math.sin(time*120), 0] : value";
        pixelBuild(gh, 0, 0.9, 200);
    }
    var lg = addFootage(c, BRAND.logo, "LOGO");
    if (lg) {
        P(lg).setValue([W / 2, y]);
        keys(S(lg), [[0, [sc * 0.85, sc * 0.85]], [0.9, [sc, sc]], [d - 0.3, [sc, sc]], [d, [sc * 1.5, sc * 1.5]]], 80);
        keys(O(lg), [[0, 0], [0.12, 100]], 50);
        pixelBuild(lg, 0, 0.9, 200);
        glow(lg, 60, 1.2);
    }
    // scan line + underline
    var scan = addShapeLayer(c, "Scan");
    var sg = shapeGroup(scan, "line"); addRect(sg, W, 3 * K, 0); addFill(sg, C("gold"));
    keys(P(scan), [[0, [W / 2, 0]], [0.9, [W / 2, H]]], 30);
    keys(O(scan), [[0.9, 100], [0.95, 0]], 50);
    glow(scan, 25, 1);
    var ul = addShapeLayer(c, "Underline");
    var ug = shapeGroup(ul, "line"); addRect(ug, 420 * K, 4 * K, 2 * K); addFill(ug, C("gold"));
    P(ul).setValue([W / 2, y + hgt / 2 + 30 * K]);
    keys(S(ul), [[0.5, [0, 100]], [1.0, [100, 100]]], 85);
    var l = main.layers.add(c);
    l.startTime = 0;
    keys(O(l), [[d - 0.3, 100], [d, 0]], 60);
    return l;
}

function flash(main, t, color) {
    var f = main.layers.addSolid(color || [1, 1, 1], "Flash", W, H, 1, 0.5);
    f.startTime = t - 0.08;
    f.blendingMode = BlendingMode.ADD;
    keys(O(f), [[t - 0.08, 0], [t, 55], [t + 0.25, 0]], 50);
    return f;
}

function addAudio(main, rel, t, gainDb, folder, name) {
    var f = fileIn(rel);
    if (!f) return null;
    var it = importFile(f, folder);
    var l = main.layers.add(it);
    l.startTime = t;
    if (name) l.name = name;
    if (gainDb) { try { l.property("ADBE Audio Group").property("ADBE Audio Levels").setValue([gainDb, gainDb]); } catch (e) {} }
    return l;
}

// ----------------------------------------------------------------- main
function checkFonts() {
    var miss = [];
    try {
        if (app.fonts && app.fonts.getFontsByPostScriptName) {
            for (var k in FONTS) { if (app.fonts.getFontsByPostScriptName(FONTS[k]).length === 0) miss.push(FONTS[k]); }
        }
    } catch (e) {}
    if (miss.length) alert("Install these fonts from the /fonts folder, then run the script again:\n\n" + miss.join("\n"));
    return miss.length === 0;
}

function main() {
    if (!SPEC) { alert("SPEC is empty. Run build_spec.py first."); return; }
    if (!checkFonts()) return;
    app.beginUndoGroup("Build Bourse Video");
    if (!app.project) app.newProject();

    var root = app.project.items.addFolder("BOURSE_VIDEO");
    var fScenes = app.project.items.addFolder("Scenes"); fScenes.parentFolder = root;
    var fImg = app.project.items.addFolder("Images"); fImg.parentFolder = root;
    var fAud = app.project.items.addFolder("Audio"); fAud.parentFolder = root;
    FOLDER_BRAND = app.project.items.addFolder("Brand"); FOLDER_BRAND.parentFolder = root;

    var main = app.project.items.addComp("BOURSE_MAIN_1080p", W, H, 1, DUR, FPS);
    main.parentFolder = root;
    main.motionBlur = true;
    main.bgColor = C("bg");

    var sceneLayers = [], impacts = [];
    for (var i = 0; i < SPEC.scenes.length; i++) {
        var sc = SPEC.scenes[i];
        var res = buildScene(sc, i, fScenes, fImg);
        var l = main.layers.add(res.comp);
        l.startTime = sc.start;
        l.motionBlur = true;
        sceneLayers.push(l);
        for (var b = 0; b < res.built.length; b++) if (M(res.built[b].l).impact !== undefined) impacts.push(sc.start + M(res.built[b].l).impact);
        // cut-in: punch zoom + blur settle
        var t = sc.start;
        keys(S(l), [[t, [118, 118]], [t + 0.45, [100, 100]]], 90);
        var bl = l.property("ADBE Effect Parade").addProperty("ADBE Box Blur2");
        keys(bl.property("ADBE Box Blur2-0001"), [[t, 40], [t + 0.3, 0]], 70);
        if (i > 0) flash(main, t, C(sc.tint));
        else keys(O(l), [[0, 0], [0.5, 100]], 60);
        // punch shake on impacts handled below
    }
    // camera shake on big numbers (adjustment layer)
    var adj = main.layers.addSolid([1, 1, 1], "Shake + Grade (adjustment)", W, H, 1, DUR);
    adj.adjustmentLayer = true;
    var tfx = adj.property("ADBE Effect Parade").addProperty("ADBE Geometry2");   // Transform effect
    var imp = "[" + impacts.join(",") + "]";
    tfx.property("ADBE Geometry2-0002").expression =
        "var I = " + imp + "; var a = 0; for (var i = 0; i < I.length; i++) { var d = time - I[i]; if (d > 0 && d < 0.45) a = Math.max(a, 26*" + K + "*(1 - d/0.45)); }" +
        " value + [Math.sin(time*85)*a, Math.cos(time*70)*a*0.6];";
    var noise = adj.property("ADBE Effect Parade").addProperty("ADBE Noise");
    noise.property("ADBE Noise-0001").setValue(3.5);   // film grain %
    try { noise.property("ADBE Noise-0002").setValue(false); } catch (e) {}   // mono grain

    buildTicker(main);
    buildBug(main);
    buildIntro(main, fScenes);

    // audio
    addAudio(main, "voiceover/vo_full.wav", 0, 0, fAud, "VO");
    var mus = addAudio(main, "audio/music_bed.wav", 0, -3, fAud, "Music Bed");
    for (var s2 = 1; s2 < SPEC.scenes.length; s2++) addAudio(main, "audio/sfx_whoosh.wav", SPEC.scenes[s2].start - 0.35, -4, fAud, "SFX Whoosh");
    for (var m = 0; m < impacts.length; m++) addAudio(main, "audio/sfx_impact.wav", impacts[m] - 0.02, -3, fAud, "SFX Impact");

    // render queue entry (H.264 on AE 2023+, otherwise default template)
    try {
        var rq = app.project.renderQueue.items.add(main);
        var om = rq.outputModule(1);
        try { om.applyTemplate("H.264 - Match Render Settings - 15 Mbps"); } catch (e) {}
        om.file = new File(ROOT.fsName + "/render/bourse_recap.mp4");
    } catch (e) {}

    main.openInViewer();
    app.endUndoGroup();
    alert("Done! " + SPEC.scenes.length + " scenes, " + DUR.toFixed(1) + "s.\nMain comp: BOURSE_MAIN_1080p");
}

main();
})();
