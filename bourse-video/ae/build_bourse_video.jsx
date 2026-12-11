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

var SPEC = {"fps": 30, "w": 1920, "h": 1080, "duration": 96.8, "palette": {"bg": "#060A14", "navy": "#0B1630", "gold": "#FFC21A", "red": "#FF3B4E", "green": "#00E08A", "cyan": "#29C6FF", "white": "#F5F7FB", "muted": "#9AA7BF"}, "fonts": {"display": "Lalezar-Regular", "number": "Alexandria-Black", "body": "Cairo-Black"}, "ticker": [["\u062f\u0627\u0648 \u062c\u0648\u0646\u0632", "49,148", "\u25bc 3.13%", "red"], ["S&P 500", "7,046", "\u25bc 2.91%", "red"], ["\u0646\u0627\u0633\u062f\u0627\u0643", "23,334", "\u25bc 3.03%", "red"], ["EGX30", "50,725", "\u25bc 0.44%", "red"], ["EGX70", "17,062", "\u25b2 0.27%", "green"], ["\u0627\u0644\u0641\u0627\u064a\u062f\u0629 \u0627\u0644\u0623\u0645\u0631\u064a\u0643\u064a\u0629", "4.00\u20134.25%", "\u25b2 0.25%", "gold"], ["\u0628\u0631\u0646\u062a", "< 90$", "\u25bc", "red"], ["\u0627\u0644\u062a\u0636\u062e\u0645 \u0627\u0644\u0623\u0645\u0631\u064a\u0643\u064a", "3.7%", "\u0633\u0646\u0648\u064a", "gold"]], "brand": {"logo": "brand/logo_white.png", "logo_gold": "brand/logo_gold.png", "logo_aspect": 0.6332288401253918, "intro": 0.9, "bug_text": "\u0645\u0644\u062e\u0635 \u0627\u0644\u0628\u0648\u0631\u0635\u0629"}, "coldopen": [{"t": 0.0, "img": "s03_wallst.jpg", "text": "-1,586", "sub": "\u0646\u0642\u0637\u0629", "color": "red"}, {"t": 0.22, "img": "s07_egypt.jpg", "text": "-42.6", "sub": "\u0645\u0644\u064a\u0627\u0631 \u062c\u0646\u064a\u0647", "color": "red"}, {"t": 0.44, "img": "s04_ai.jpg", "text": "95%", "sub": "\u0623\u062d\u0645\u0631", "color": "red"}], "scenes": [{"id": "s01_hook", "icon": "bolt", "start": 0.0, "dur": 11.266666666666667, "tint": "red", "image": "s01_hook.jpg", "vo_start": 1.15, "vo_dur": 9.768, "elements": [{"type": "kicker", "at": "\u0642\u0631\u0627\u0631", "text": "\u0645\u0644\u062e\u0635 \u0627\u0644\u0628\u0648\u0631\u0635\u0629  |  9 \u2013 10 \u062f\u064a\u0633\u0645\u0628\u0631 2026", "t": 1.05}, {"type": "headline", "at": "\u0642\u0631\u0627\u0631", "text": "\u0642\u0631\u0627\u0631 \u0648\u0627\u062d\u062f \u0641\u064a \u0648\u0627\u0634\u0646\u0637\u0646", "color": "white", "size": 1.25, "y": 0.34, "t": 1.05}, {"type": "counter", "at": "\u062f\u0627\u0648", "from": 0, "to": -1586, "decimals": 0, "suffix": "", "label": "\u0646\u0642\u0637\u0629 \u062e\u0633\u0631\u0647\u0627 \u062f\u0627\u0648 \u062c\u0648\u0646\u0632 \u0641\u064a \u064a\u0648\u0645 \u0648\u0627\u062d\u062f", "color": "red", "arrow": "down", "y": 0.58, "out": "\u0627\u0644\u0645\u0641\u0627\u062c\u0623\u0629", "t": 4.656, "out_t": 6.957}, {"type": "headline", "at": "\u0627\u0644\u0645\u0641\u0627\u062c\u0623\u0629", "text": "\u0648\u0627\u0644\u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0645\u0635\u0631\u064a\u0629... \u0644\u0633\u0647 \u0645\u0627 \u0634\u0627\u0641\u062a\u0634 \u0627\u0644\u0635\u062f\u0645\u0629!", "color": "gold", "size": 1.0, "y": 0.64, "t": 7.207}], "caps": [{"t0": 1.11, "t1": 2.012, "words": [{"w": "\u0642\u0631\u0627\u0631", "t": 1.15}, {"w": "\u0648\u0627\u062d\u062f", "t": 1.477}, {"w": "\u0641\u064a", "t": 1.804}]}, {"t0": 1.972, "t1": 3.374, "words": [{"w": "\u0648\u0627\u0634\u0646\u0637\u0646", "t": 2.012}, {"w": "\u0648\u0641\u064a", "t": 2.896}, {"w": "\u0623\u0642\u0644", "t": 3.135}]}, {"t0": 3.334, "t1": 4.411, "words": [{"w": "\u0645\u0646", "t": 3.374}, {"w": "\u062a\u0645\u0627\u0646\u064a\u0629", "t": 3.56}, {"w": "\u0648\u0623\u0631\u0628\u0639\u064a\u0646", "t": 3.959}]}, {"t0": 4.371, "t1": 5.287, "words": [{"w": "\u0633\u0627\u0639\u0629", "t": 4.411}, {"w": "\u062f\u0627\u0648", "t": 4.756}, {"w": "\u062c\u0648\u0646\u0632", "t": 4.995}]}, {"t0": 5.247, "t1": 6.217, "words": [{"w": "\u062e\u0633\u0631", "t": 5.287}, {"w": "\u0623\u0644\u0641", "t": 5.527}, {"w": "\u0648\u062e\u0645\u0633\u0645\u064a\u0629", "t": 5.766}]}, {"t0": 6.177, "t1": 7.307, "words": [{"w": "\u0648\u0633\u062a\u0629", "t": 6.217}, {"w": "\u0648\u062a\u0645\u0627\u0646\u064a\u0646", "t": 6.51}, {"w": "\u0646\u0642\u0637\u0629", "t": 6.961}]}, {"t0": 7.267, "t1": 9.403, "words": [{"w": "\u0648\u0627\u0644\u0645\u0641\u0627\u062c\u0623\u0629", "t": 7.307}, {"w": "\u0627\u0644\u0628\u0648\u0631\u0635\u0629", "t": 8.238}, {"w": "\u0627\u0644\u0645\u0635\u0631\u064a\u0629", "t": 8.788}]}, {"t0": 9.363, "t1": 10.342, "words": [{"w": "\u0644\u0633\u0647", "t": 9.403}, {"w": "\u0645\u0627", "t": 9.694}, {"w": "\u0634\u0627\u0641\u062a\u0634", "t": 9.921}]}, {"t0": 10.302, "t1": 11.192, "words": [{"w": "\u0627\u0644\u0635\u062f\u0645\u0629", "t": 10.342}]}], "trans": "cold"}, {"id": "s02_fed", "icon": "fed", "start": 11.267, "dur": 9.0, "tint": "gold", "image": "s02_fed.jpg", "vo_start": 11.517, "vo_dur": 8.4, "elements": [{"type": "kicker", "at": "\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621", "text": "\u0627\u0644\u0641\u064a\u062f\u0631\u0627\u0644\u064a \u0627\u0644\u0623\u0645\u0631\u064a\u0643\u064a  \u2022  \u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621 9 \u062f\u064a\u0633\u0645\u0628\u0631", "t": 0.15}, {"type": "headline", "at": "\u0631\u0641\u0639", "text": "\u0631\u0641\u0639 \u0627\u0644\u0641\u0627\u064a\u062f\u0629 \u0631\u0628\u0639 \u0641\u064a \u0627\u0644\u0645\u064a\u0629", "color": "white", "size": 1.1, "y": 0.3, "t": 1.523}, {"type": "rate", "at": "\u0644\u0623\u0631\u0628\u0639\u0629", "from": 4.0, "to": 4.25, "label": "\u0646\u0637\u0627\u0642 \u0627\u0644\u0641\u0627\u064a\u062f\u0629 \u0627\u0644\u062c\u062f\u064a\u062f", "note": "\u0628\u0627\u0644\u0625\u062c\u0645\u0627\u0639  12 \u2013 0", "y": 0.52, "out": "\u0644\u0645\u0651\u062d", "t": 2.806, "out_t": 4.314}, {"type": "pill", "at": "\u0644\u0645\u0651\u062d", "text": "\u0632\u064a\u0627\u062f\u062a\u064a\u0646 \u0643\u0645\u0627\u0646 \u0645\u062a\u0648\u0642\u0639\u064a\u0646 \u0641\u064a 2027", "color": "red", "dots": 2, "y": 0.55, "t": 4.564}, {"type": "headline", "at": "\u064a\u0639\u0646\u064a", "text": "\u0627\u0644\u0641\u0644\u0648\u0633 \u0647\u062a\u063a\u0644\u0649 \u0623\u0643\u062a\u0631", "color": "gold", "size": 0.9, "y": 0.76, "t": 6.887}], "caps": [{"t0": 0.21, "t1": 1.623, "words": [{"w": "\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621", "t": 0.25}, {"w": "\u0627\u0644\u0641\u064a\u062f\u0631\u0627\u0644\u064a", "t": 0.723}, {"w": "\u0627\u0644\u0623\u0645\u0631\u064a\u0643\u064a", "t": 1.195}]}, {"t0": 1.583, "t1": 2.411, "words": [{"w": "\u0631\u0641\u0639", "t": 1.623}, {"w": "\u0627\u0644\u0641\u0627\u064a\u062f\u0629", "t": 1.826}, {"w": "\u0631\u0628\u0639", "t": 2.208}]}, {"t0": 2.371, "t1": 3.244, "words": [{"w": "\u0641\u064a", "t": 2.411}, {"w": "\u0627\u0644\u0645\u064a\u0629", "t": 2.568}, {"w": "\u0644\u0623\u0631\u0628\u0639\u0629", "t": 2.906}]}, {"t0": 3.204, "t1": 3.986, "words": [{"w": "\u0648\u0631\u0628\u0639", "t": 3.244}, {"w": "\u0641\u064a", "t": 3.491}, {"w": "\u0627\u0644\u0645\u064a\u0629", "t": 3.649}]}, {"t0": 3.946, "t1": 5.393, "words": [{"w": "\u0648\u0628\u0627\u0644\u0625\u062c\u0645\u0627\u0639", "t": 3.986}, {"w": "\u0648\u0644\u0645\u062d", "t": 4.664}, {"w": "\u0644\u0632\u064a\u0627\u062f\u062a\u064a\u0646", "t": 4.931}]}, {"t0": 5.353, "t1": 6.147, "words": [{"w": "\u0643\u0645\u0627\u0646", "t": 5.393}, {"w": "\u0641\u064a", "t": 5.661}, {"w": "\u0623\u0644\u0641\u064a\u0646", "t": 5.831}]}, {"t0": 6.107, "t1": 7.332, "words": [{"w": "\u0633\u0628\u0639\u0629", "t": 6.147}, {"w": "\u0648\u0639\u0634\u0631\u064a\u0646", "t": 6.414}, {"w": "\u064a\u0639\u0646\u064a", "t": 6.987}]}, {"t0": 7.292, "t1": 8.917, "words": [{"w": "\u0627\u0644\u0641\u0644\u0648\u0633", "t": 7.332}, {"w": "\u0647\u062a\u063a\u0644\u0649", "t": 7.802}, {"w": "\u0623\u0643\u062a\u0631", "t": 8.21}]}], "trans": "glitch"}, {"id": "s03_wallst", "icon": "wallst", "start": 20.267, "dur": 14.433333333333334, "tint": "red", "image": "s03_wallst.jpg", "vo_start": 20.517, "vo_dur": 13.824, "elements": [{"type": "kicker", "at": "\u0627\u0644\u062e\u0645\u064a\u0633", "text": "\u0648\u0648\u0644 \u0633\u062a\u0631\u064a\u062a  \u2022  \u0627\u0644\u062e\u0645\u064a\u0633 10 \u062f\u064a\u0633\u0645\u0628\u0631", "t": 0.15}, {"type": "pill", "at": "\u0627\u0644\u062a\u0636\u062e\u0645", "text": "\u0627\u0644\u062a\u0636\u062e\u0645 \u0627\u0644\u0623\u0645\u0631\u064a\u0643\u064a 3.7% \u0633\u0646\u0648\u064a\u064b\u0627", "color": "gold", "y": 0.25, "out": "\u0623\u0633\u0648\u0623", "t": 0.68, "out_t": 9.679}, {"type": "cards", "at": "\u062f\u0627\u0648", "items": [{"name": "\u062f\u0627\u0648 \u062c\u0648\u0646\u0632", "value": "49,148.59", "chg": "-3.13%", "color": "red"}, {"name": "S&P 500", "value": "7,046.57", "chg": "-2.91%", "color": "red"}, {"name": "\u0646\u0627\u0633\u062f\u0627\u0643", "value": "23,334.34", "chg": "-3.03%", "color": "red"}], "y": 0.48, "t": 8.329}, {"type": "chart", "at": "\u0648\u0642\u0639", "points": [0.62, 0.66, 0.6, 0.7, 0.67, 0.72, 0.69, 0.55, 0.42, 0.3, 0.22], "color": "red", "label": "\u0645\u0633\u0627\u0631 \u062f\u0627\u0648 \u062c\u0648\u0646\u0632 \u064a\u0648\u0645 \u0627\u0644\u062e\u0645\u064a\u0633", "y": 0.745, "t": 8.829}, {"type": "pill", "at": "\u0623\u0633\u0648\u0623", "text": "\u0623\u0633\u0648\u0623 \u064a\u0648\u0645 \u0645\u0646 \u0623\u0648\u0644 \u0646\u0648\u0641\u0645\u0628\u0631", "color": "red", "y": 0.25, "t": 9.929}], "caps": [{"t0": 0.21, "t1": 1.529, "words": [{"w": "\u0627\u0644\u062e\u0645\u064a\u0633", "t": 0.25}, {"w": "\u0627\u0644\u062a\u0636\u062e\u0645", "t": 0.78}, {"w": "\u0637\u0644\u0639", "t": 1.248}]}, {"t0": 1.489, "t1": 2.558, "words": [{"w": "\u062a\u0644\u0627\u062a\u0629", "t": 1.529}, {"w": "\u0648\u0633\u0628\u0639\u0629", "t": 1.934}, {"w": "\u0645\u0646", "t": 2.339}]}, {"t0": 2.518, "t1": 3.747, "words": [{"w": "\u0639\u0634\u0631\u0629", "t": 2.558}, {"w": "\u0641\u064a", "t": 2.901}, {"w": "\u0627\u0644\u0645\u064a\u0629", "t": 3.119}]}, {"t0": 3.707, "t1": 5.325, "words": [{"w": "\u0632\u064a", "t": 3.747}, {"w": "\u0627\u0644\u062a\u0648\u0642\u0639\u0627\u062a", "t": 4.062}, {"w": "\u0628\u0633", "t": 5.009}]}, {"t0": 5.285, "t1": 7.391, "words": [{"w": "\u0627\u0644\u0631\u0633\u0627\u0644\u0629", "t": 5.325}, {"w": "\u0648\u0635\u0644\u062a", "t": 6.092}, {"w": "\u0627\u0644\u0641\u0627\u064a\u062f\u0629", "t": 6.938}]}, {"t0": 7.351, "t1": 8.429, "words": [{"w": "\u0645\u0634", "t": 7.391}, {"w": "\u0646\u0627\u0632\u0644\u0629", "t": 7.577}, {"w": "\u0642\u0631\u064a\u0628", "t": 7.923}]}, {"t0": 8.389, "t1": 9.154, "words": [{"w": "\u062f\u0627\u0648", "t": 8.429}, {"w": "\u062c\u0648\u0646\u0632", "t": 8.654}, {"w": "\u0648\u0642\u0639", "t": 8.929}]}, {"t0": 9.114, "t1": 10.029, "words": [{"w": "\u062a\u0644\u0627\u062a\u0629", "t": 9.154}, {"w": "\u0641\u064a", "t": 9.479}, {"w": "\u0627\u0644\u0645\u064a\u0629", "t": 9.654}]}, {"t0": 9.989, "t1": 10.704, "words": [{"w": "\u0623\u0633\u0648\u0623", "t": 10.029}, {"w": "\u064a\u0648\u0645", "t": 10.304}, {"w": "\u0645\u0646", "t": 10.529}]}, {"t0": 10.664, "t1": 11.578, "words": [{"w": "\u0623\u0648\u0644", "t": 10.704}, {"w": "\u0646\u0648\u0641\u0645\u0628\u0631", "t": 10.928}, {"w": "\u0648\u0625\u0633", "t": 11.353}]}, {"t0": 11.538, "t1": 12.503, "words": [{"w": "\u0622\u0646\u062f", "t": 11.578}, {"w": "\u0628\u064a", "t": 11.803}, {"w": "\u0648\u0627\u0644\u0646\u0627\u0633\u062f\u0627\u0643", "t": 11.978}]}, {"t0": 12.463, "t1": 13.478, "words": [{"w": "\u0646\u0632\u0644\u0648\u0627", "t": 12.503}, {"w": "\u062d\u0648\u0627\u0644\u064a", "t": 12.828}, {"w": "\u062a\u0644\u0627\u062a\u0629", "t": 13.153}]}, {"t0": 13.438, "t1": 14.327, "words": [{"w": "\u0641\u064a", "t": 13.478}, {"w": "\u0627\u0644\u0645\u064a\u0629", "t": 13.652}]}], "trans": "whip"}, {"id": "s04_ai", "icon": "ai", "start": 34.7, "dur": 8.533333333333333, "tint": "cyan", "image": "s04_ai.jpg", "vo_start": 34.95, "vo_dur": 7.92, "elements": [{"type": "kicker", "at": "\u0648\u0642\u0644\u0642", "text": "\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064a", "t": 0.15}, {"type": "headline", "at": "\u0627\u0644\u0630\u0643\u0627\u0621", "text": "\u0642\u0644\u0642 \u0627\u0644\u0640 AI \u0631\u062c\u0639 \u062a\u0627\u0646\u064a", "color": "white", "size": 1.15, "y": 0.3, "t": 0.447}, {"type": "pill", "at": "\u0625\u0646\u0641\u064a\u062f\u064a\u0627", "text": "\u0633\u0647\u0645 Nvidia \u0642\u0631\u0628 \u0623\u0642\u0644 \u0645\u0633\u062a\u0648\u0649 \u0644\u0647 \u0641\u064a 2026", "color": "red", "y": 0.56, "out": "\u0648\u062a\u0633\u0639\u064a\u0646", "t": 1.976, "out_t": 5.119}, {"type": "ring", "at": "\u0648\u062a\u0633\u0639\u064a\u0646", "value": 95, "label": "\u0645\u0646 \u0623\u0633\u0647\u0645 S&P 500 \u0642\u0641\u0644\u062a \u0628\u0627\u0644\u0644\u0648\u0646 \u0627\u0644\u0623\u062d\u0645\u0631", "color": "red", "y": 0.62, "t": 5.369}], "caps": [{"t0": 0.21, "t1": 1.519, "words": [{"w": "\u0648\u0642\u0644\u0642", "t": 0.25}, {"w": "\u0627\u0644\u0630\u0643\u0627\u0621", "t": 0.547}, {"w": "\u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064a", "t": 0.952}]}, {"t0": 1.479, "t1": 2.824, "words": [{"w": "\u0631\u062c\u0639", "t": 1.519}, {"w": "\u0625\u0646\u0641\u064a\u062f\u064a\u0627", "t": 2.076}, {"w": "\u0642\u0631\u0628\u062a", "t": 2.53}]}, {"t0": 2.784, "t1": 3.599, "words": [{"w": "\u0645\u0646", "t": 2.824}, {"w": "\u0623\u0642\u0644", "t": 3.011}, {"w": "\u0645\u0633\u062a\u0648\u0649", "t": 3.252}]}, {"t0": 3.559, "t1": 4.427, "words": [{"w": "\u0644\u064a\u0647\u0627", "t": 3.599}, {"w": "\u0641\u064a", "t": 3.893}, {"w": "\u0623\u0644\u0641\u064a\u0646", "t": 4.08}]}, {"t0": 4.387, "t1": 5.469, "words": [{"w": "\u0633\u062a\u0629", "t": 4.427}, {"w": "\u0648\u0639\u0634\u0631\u064a\u0646", "t": 4.668}, {"w": "\u0648\u062e\u0645\u0633\u0629", "t": 5.122}]}, {"t0": 5.429, "t1": 6.404, "words": [{"w": "\u0648\u062a\u0633\u0639\u064a\u0646", "t": 5.469}, {"w": "\u0641\u064a", "t": 5.87}, {"w": "\u0627\u0644\u0645\u064a\u0629", "t": 6.057}]}, {"t0": 6.364, "t1": 7.072, "words": [{"w": "\u0645\u0646", "t": 6.404}, {"w": "\u0623\u0633\u0647\u0645", "t": 6.591}, {"w": "\u0625\u0633", "t": 6.885}]}, {"t0": 7.032, "t1": 7.793, "words": [{"w": "\u0622\u0646\u062f", "t": 7.072}, {"w": "\u0628\u064a", "t": 7.312}, {"w": "\u0642\u0641\u0644\u062a", "t": 7.499}]}, {"t0": 7.753, "t1": 8.44, "words": [{"w": "\u0623\u062d\u0645\u0631", "t": 7.793}]}], "trans": "zoom"}, {"id": "s05_gold", "icon": "gold", "start": 43.233, "dur": 6.566666666666666, "tint": "gold", "image": "s05_gold.jpg", "vo_start": 43.483, "vo_dur": 5.976, "elements": [{"type": "kicker", "at": "\u0648\u0627\u0644\u062f\u0647\u0628", "text": "\u0627\u0644\u0630\u0647\u0628", "t": 0.15}, {"type": "equation", "at": "\u0641\u0644\u0645\u0627", "left": "\u0641\u0627\u064a\u062f\u0629 \u0623\u0639\u0644\u0649", "right": "\u0636\u063a\u0637 \u0639\u0644\u0649 \u0627\u0644\u062f\u0647\u0628", "color": "gold", "y": 0.32, "t": 1.914}, {"type": "counter", "at": "\u0648\u0627\u0644\u0623\u0648\u0646\u0635\u0629", "from": 3850, "to": 3700, "decimals": 0, "prefix": "~", "suffix": "$", "label": "\u0623\u0648\u0646\u0635\u0629 \u0627\u0644\u0630\u0647\u0628 \u0628\u0639\u062f \u0627\u0644\u0642\u0631\u0627\u0631", "color": "gold", "arrow": "down", "y": 0.6, "t": 3.446}], "caps": [{"t0": 0.21, "t1": 1.659, "words": [{"w": "\u0648\u0627\u0644\u062f\u0647\u0628", "t": 0.25}, {"w": "\u0645\u0627", "t": 1.112}, {"w": "\u0628\u064a\u062f\u064a\u0634", "t": 1.303}]}, {"t0": 1.619, "t1": 2.78, "words": [{"w": "\u0639\u0627\u064a\u062f", "t": 1.659}, {"w": "\u0641\u0644\u0645\u0627", "t": 2.014}, {"w": "\u0627\u0644\u0641\u0627\u064a\u062f\u0629", "t": 2.315}]}, {"t0": 2.74, "t1": 4.065, "words": [{"w": "\u062a\u0639\u0644\u0649", "t": 2.78}, {"w": "\u0628\u064a\u062a\u0636\u063a\u0637", "t": 3.081}, {"w": "\u0648\u0627\u0644\u0623\u0648\u0646\u0635\u0629", "t": 3.546}]}, {"t0": 4.025, "t1": 5.022, "words": [{"w": "\u0646\u0632\u0644\u062a", "t": 4.065}, {"w": "\u0644\u062d\u062f\u0648\u062f", "t": 4.366}, {"w": "\u062a\u0644\u0627\u062a", "t": 4.721}]}, {"t0": 4.982, "t1": 6.498, "words": [{"w": "\u0622\u0644\u0627\u0641", "t": 5.022}, {"w": "\u0648\u0633\u0628\u0639\u0645\u064a\u0629", "t": 5.323}, {"w": "\u062f\u0648\u0644\u0627\u0631", "t": 5.788}]}], "trans": "glitch"}, {"id": "s06_oil", "icon": "oil", "start": 49.8, "dur": 8.266666666666667, "tint": "cyan", "image": "s06_oil.jpg", "vo_start": 50.05, "vo_dur": 7.68, "elements": [{"type": "kicker", "at": "\u0627\u0644\u0628\u062a\u0631\u0648\u0644", "text": "\u0627\u0644\u0628\u062a\u0631\u0648\u0644  \u2022  \u0645\u0636\u064a\u0642 \u0647\u0631\u0645\u0632", "t": 0.15}, {"type": "headline", "at": "\u0631\u063a\u0645", "text": "\u062a\u0648\u062a\u0631 \u0641\u064a \u0647\u0631\u0645\u0632... \u0648\u0627\u0644\u0628\u062a\u0631\u0648\u0644 \u0628\u064a\u0646\u0632\u0644\u061f!", "color": "white", "size": 1.0, "y": 0.3, "t": 1.119}, {"type": "counter", "at": "\u0628\u0631\u0646\u062a", "from": 97, "to": 89.9, "decimals": 1, "prefix": "< ", "suffix": "$", "label": "\u062e\u0627\u0645 \u0628\u0631\u0646\u062a \u0644\u0644\u0628\u0631\u0645\u064a\u0644", "color": "red", "arrow": "down", "display": "< 90$", "y": 0.56, "t": 3.533}, {"type": "pill", "at": "\u0645\u0631\u0627\u0647\u0646", "text": "\u0627\u0644\u0633\u0648\u0642 \u0645\u0631\u0627\u0647\u0646 \u0639\u0644\u0649 \u0641\u0627\u0626\u0636 \u0641\u064a \u0627\u0644\u0645\u0639\u0631\u0648\u0636", "color": "cyan", "y": 0.8, "t": 5.978}], "caps": [{"t0": 0.21, "t1": 1.838, "words": [{"w": "\u0648\u0627\u0644\u0628\u062a\u0631\u0648\u0644", "t": 0.25}, {"w": "\u0631\u063a\u0645", "t": 1.219}, {"w": "\u062a\u0648\u062a\u0631", "t": 1.497}]}, {"t0": 1.798, "t1": 3.045, "words": [{"w": "\u0645\u0636\u064a\u0642", "t": 1.838}, {"w": "\u0647\u0631\u0645\u0632", "t": 2.178}, {"w": "\u0648\u062a\u0642\u0627\u0631\u064a\u0631", "t": 2.519}]}, {"t0": 3.005, "t1": 4.252, "words": [{"w": "\u0627\u0644\u0623\u0644\u063a\u0627\u0645", "t": 3.045}, {"w": "\u0628\u0631\u0646\u062a", "t": 3.633}, {"w": "\u0646\u0632\u0644", "t": 3.974}]}, {"t0": 4.212, "t1": 5.397, "words": [{"w": "\u062a\u062d\u062a", "t": 4.252}, {"w": "\u062a\u0633\u0639\u064a\u0646", "t": 4.531}, {"w": "\u062f\u0648\u0644\u0627\u0631", "t": 4.933}]}, {"t0": 5.357, "t1": 6.481, "words": [{"w": "\u0644\u0623\u0646", "t": 5.397}, {"w": "\u0627\u0644\u0633\u0648\u0642", "t": 5.676}, {"w": "\u0645\u0631\u0627\u0647\u0646", "t": 6.078}]}, {"t0": 6.441, "t1": 7.317, "words": [{"w": "\u0639\u0644\u0649", "t": 6.481}, {"w": "\u0641\u0627\u064a\u0636", "t": 6.759}, {"w": "\u0641\u064a", "t": 7.1}]}, {"t0": 7.277, "t1": 8.205, "words": [{"w": "\u0627\u0644\u0645\u0639\u0631\u0648\u0636", "t": 7.317}]}], "trans": "whip"}, {"id": "s07_egypt", "icon": "egypt", "start": 58.067, "dur": 13.366666666666667, "tint": "gold", "image": "s07_egypt.jpg", "vo_start": 58.317, "vo_dur": 12.768, "elements": [{"type": "kicker", "at": "\u0648\u0625\u062d\u0646\u0627", "text": "\u0627\u0644\u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0645\u0635\u0631\u064a\u0629  \u2022  9 \u064810 \u062f\u064a\u0633\u0645\u0628\u0631", "t": 0.356}, {"type": "counter", "at": "\u062e\u0633\u0631\u062a", "from": 0, "to": -42.6, "decimals": 1, "suffix": "", "label": "\u0645\u0644\u064a\u0627\u0631 \u062c\u0646\u064a\u0647 \u062e\u0633\u0627\u0631\u0629 \u0627\u0644\u0642\u064a\u0645\u0629 \u0627\u0644\u0633\u0648\u0642\u064a\u0629 \u0641\u064a \u062c\u0644\u0633\u062a\u064a\u0646", "color": "red", "arrow": "down", "y": 0.45, "out": "\u0625\u064a", "t": 2.155, "out_t": 5.173}, {"type": "cards", "at": "\u0625\u064a", "items": [{"name": "EGX30", "value": "50,725", "chg": "-0.44%", "color": "red"}, {"name": "EGX70", "value": "17,062", "chg": "+0.27%", "color": "green"}], "y": 0.38, "t": 5.423}, {"type": "bars", "at": "\u0627\u0644\u0623\u062c\u0627\u0646\u0628", "items": [{"name": "\u0627\u0644\u0623\u062c\u0627\u0646\u0628", "value": -449.7, "text": "\u0635\u0627\u0641\u064a \u0628\u064a\u0639 450 \u0645\u0644\u064a\u0648\u0646 \u062c\u0646\u064a\u0647", "color": "red"}, {"name": "\u0627\u0644\u0645\u0635\u0631\u064a\u064a\u0646 \u0648\u0627\u0644\u0639\u0631\u0628", "value": 449.7, "text": "\u0635\u0627\u0641\u064a \u0634\u0631\u0627\u0621", "color": "green"}], "y": 0.7, "t": 8.272}], "caps": [{"t0": 0.21, "t1": 1.737, "words": [{"w": "\u0637\u0628", "t": 0.25}, {"w": "\u0648\u0625\u062d\u0646\u0627", "t": 0.456}, {"w": "\u0627\u0644\u0628\u0648\u0631\u0635\u0629", "t": 1.219}]}, {"t0": 1.697, "t1": 2.803, "words": [{"w": "\u0627\u0644\u0645\u0635\u0631\u064a\u0629", "t": 1.737}, {"w": "\u062e\u0633\u0631\u062a", "t": 2.255}, {"w": "\u0641\u064a", "t": 2.59}]}, {"t0": 2.763, "t1": 4.053, "words": [{"w": "\u062c\u0644\u0633\u062a\u064a\u0646", "t": 2.803}, {"w": "\u062d\u0648\u0627\u0644\u064a", "t": 3.261}, {"w": "\u0627\u062a\u0646\u064a\u0646", "t": 3.657}]}, {"t0": 4.013, "t1": 5.523, "words": [{"w": "\u0648\u0623\u0631\u0628\u0639\u064a\u0646", "t": 4.053}, {"w": "\u0645\u0644\u064a\u0627\u0631", "t": 4.571}, {"w": "\u062c\u0646\u064a\u0647", "t": 4.967}]}, {"t0": 5.483, "t1": 6.13, "words": [{"w": "\u0625\u064a", "t": 5.523}, {"w": "\u062c\u064a", "t": 5.708}, {"w": "\u0625\u0643\u0633", "t": 5.893}]}, {"t0": 6.09, "t1": 7.0, "words": [{"w": "\u062a\u0644\u0627\u062a\u064a\u0646", "t": 6.13}, {"w": "\u0642\u0641\u0644", "t": 6.526}, {"w": "\u0639\u0644\u0649", "t": 6.763}]}, {"t0": 6.96, "t1": 8.029, "words": [{"w": "\u062e\u0645\u0633\u064a\u0646", "t": 7.0}, {"w": "\u0623\u0644\u0641", "t": 7.343}, {"w": "\u0648\u0633\u0628\u0639\u0645\u064a\u0629", "t": 7.581}]}, {"t0": 7.989, "t1": 9.216, "words": [{"w": "\u0646\u0642\u0637\u0629", "t": 8.029}, {"w": "\u0648\u0627\u0644\u0623\u062c\u0627\u0646\u0628", "t": 8.372}, {"w": "\u0628\u0627\u0639\u0648\u0627", "t": 8.873}]}, {"t0": 9.176, "t1": 10.509, "words": [{"w": "\u0628\u0627\u0644\u0635\u0627\u0641\u064a", "t": 9.216}, {"w": "\u0628\u062d\u0648\u0627\u0644\u064a", "t": 9.665}, {"w": "\u0623\u0631\u0628\u0639\u0645\u064a\u0629", "t": 10.06}]}, {"t0": 10.469, "t1": 11.59, "words": [{"w": "\u0648\u062e\u0645\u0633\u064a\u0646", "t": 10.509}, {"w": "\u0645\u0644\u064a\u0648\u0646", "t": 10.904}, {"w": "\u062c\u0646\u064a\u0647", "t": 11.247}]}, {"t0": 11.55, "t1": 13.288, "words": [{"w": "\u0648\u0627\u0644\u0645\u0635\u0631\u064a\u064a\u0646", "t": 11.59}, {"w": "\u0648\u0627\u0644\u0639\u0631\u0628", "t": 12.144}, {"w": "\u0627\u0634\u062a\u0631\u0648\u0627", "t": 12.54}]}], "trans": "zoom"}, {"id": "s08_twist", "icon": "clock", "start": 71.433, "dur": 17.1, "tint": "red", "image": "s08_twist.jpg", "vo_start": 71.683, "vo_dur": 16.488, "elements": [{"type": "kicker", "at": "\u062e\u062f", "text": "\u0627\u0644\u0646\u0642\u0637\u0629 \u0627\u0644\u0644\u064a \u0645\u062d\u062f\u0634 \u0648\u0627\u062e\u062f \u0628\u0627\u0644\u0647 \u0645\u0646\u0647\u0627", "t": 0.57}, {"type": "timeline", "at": "\u0627\u062a\u0646\u064a\u0646", "marks": [{"time": "2:30 \u0645", "label": "\u0625\u063a\u0644\u0627\u0642 \u0627\u0644\u0628\u0648\u0631\u0635\u0629 \u0627\u0644\u0645\u0635\u0631\u064a\u0629", "color": "gold"}, {"time": "4:30 \u0645", "label": "\u0627\u0641\u062a\u062a\u0627\u062d \u0648\u0648\u0644 \u0633\u062a\u0631\u064a\u062a\u2026 \u0648\u0627\u0644\u0627\u0646\u0647\u064a\u0627\u0631", "color": "red"}], "note": "\u0628\u062a\u0648\u0642\u064a\u062a \u0627\u0644\u0642\u0627\u0647\u0631\u0629  \u2022  \u0627\u0644\u062e\u0645\u064a\u0633 10 \u062f\u064a\u0633\u0645\u0628\u0631", "y": 0.4, "out": "\u0627\u0644\u0633\u0624\u0627\u0644", "t": 3.017, "out_t": 10.153}, {"type": "headline", "at": "\u0627\u0644\u0635\u062f\u0645\u0629", "text": "\u0627\u0644\u0635\u062f\u0645\u0629 \u0644\u0633\u0647 \u0645\u0627 \u0627\u062a\u0633\u0639\u0651\u0631\u062a\u0634 \u0639\u0646\u062f\u0646\u0627", "color": "gold", "size": 1.0, "y": 0.76, "out": "\u0627\u0644\u0633\u0624\u0627\u0644", "t": 7.882, "out_t": 10.153}, {"type": "question", "at": "\u0627\u0644\u0633\u0624\u0627\u0644", "text": "\u0627\u0644\u0623\u062d\u062f: \u0627\u0644\u0623\u062c\u0627\u0646\u0628 \u0647\u064a\u0643\u0645\u0651\u0644\u0648\u0627 \u0628\u064a\u0639\u061f \u0648\u0644\u0627 \u0627\u0644\u0645\u062d\u0644\u064a \u0647\u064a\u0635\u062f \u0627\u0644\u0636\u0631\u0628\u0629\u061f", "color": "white", "t": 10.403}], "caps": [{"t0": 0.31, "t1": 1.536, "words": [{"w": "\u0628\u0633", "t": 0.35}, {"w": "\u062e\u062f", "t": 0.67}, {"w": "\u0628\u0627\u0644\u0643", "t": 0.841}]}, {"t0": 1.496, "t1": 2.732, "words": [{"w": "\u0627\u0644\u0628\u0648\u0631\u0635\u0629", "t": 1.536}, {"w": "\u0627\u0644\u0645\u0635\u0631\u064a\u0629", "t": 1.953}, {"w": "\u0642\u0641\u0644\u062a", "t": 2.444}]}, {"t0": 2.692, "t1": 4.294, "words": [{"w": "\u0627\u0644\u062e\u0645\u064a\u0633", "t": 2.732}, {"w": "\u0627\u062a\u0646\u064a\u0646", "t": 3.117}, {"w": "\u0648\u0646\u0635", "t": 3.395}]}, {"t0": 4.391, "t1": 5.094, "words": [{"w": "\u0642\u0628\u0644", "t": 4.431}, {"w": "\u0645\u0627", "t": 4.666}, {"w": "\u0648\u0648\u0644", "t": 4.784}]}, {"t0": 5.054, "t1": 6.205, "words": [{"w": "\u0633\u062a\u0631\u064a\u062a", "t": 5.094}, {"w": "\u062a\u0641\u062a\u062d", "t": 5.435}, {"w": "\u0648\u062a\u0646\u0647\u0627\u0631", "t": 5.756}]}, {"t0": 6.165, "t1": 8.366, "words": [{"w": "\u0628\u0633\u0627\u0639\u062a\u064a\u0646", "t": 6.205}, {"w": "\u064a\u0639\u0646\u064a", "t": 7.672}, {"w": "\u0627\u0644\u0635\u062f\u0645\u0629", "t": 7.982}]}, {"t0": 8.326, "t1": 9.338, "words": [{"w": "\u0644\u0633\u0647", "t": 8.366}, {"w": "\u0645\u0627", "t": 8.751}, {"w": "\u0627\u062a\u0633\u0639\u0651\u0631\u062a\u0634", "t": 8.804}]}, {"t0": 9.298, "t1": 11.229, "words": [{"w": "\u0639\u0646\u062f\u0646\u0627", "t": 9.338}, {"w": "\u0648\u0627\u0644\u0633\u0624\u0627\u0644", "t": 10.503}, {"w": "\u064a\u0648\u0645", "t": 11.048}]}, {"t0": 11.189, "t1": 13.345, "words": [{"w": "\u0627\u0644\u0623\u062d\u062f", "t": 11.229}, {"w": "\u0627\u0644\u0623\u062c\u0627\u0646\u0628", "t": 12.319}, {"w": "\u0647\u064a\u0643\u0645\u0651\u0644\u0648\u0627", "t": 12.896}]}, {"t0": 13.305, "t1": 15.161, "words": [{"w": "\u0628\u064a\u0639", "t": 13.345}, {"w": "\u0648\u0644\u0627", "t": 14.435}, {"w": "\u0627\u0644\u0645\u062d\u0644\u064a", "t": 14.67}]}, {"t0": 15.121, "t1": 16.305, "words": [{"w": "\u0647\u064a\u0635\u062f", "t": 15.161}, {"w": "\u0627\u0644\u0636\u0631\u0628\u0629", "t": 15.546}]}], "trans": "glitch"}, {"id": "s09_outro", "icon": "bell", "start": 88.533, "dur": 8.266666666666667, "tint": "gold", "image": "s09_outro.jpg", "vo_start": 88.783, "vo_dur": 6.48, "elements": [{"type": "endcard", "at": "\u062a\u0627\u0628\u0639\u0646\u0627", "y": 0.3, "t": 0.25}, {"type": "headline", "at": "\u062a\u0641\u0647\u0645", "text": "\u0627\u0641\u0647\u0645 \u0627\u0644\u0633\u0648\u0642... \u0642\u0628\u0644 \u0645\u0627 \u064a\u062a\u062d\u0631\u0643", "color": "white", "size": 1.0, "y": 0.6, "t": 1.137}, {"type": "disclaimer", "at": "\u062a\u062d\u0644\u064a\u0644", "text": "\u0627\u0644\u0645\u062d\u062a\u0648\u0649 \u062a\u062d\u0644\u064a\u0644\u064a \u0648\u0644\u064a\u0633 \u062a\u0648\u0635\u064a\u0629 \u0628\u0627\u0644\u0634\u0631\u0627\u0621 \u0623\u0648 \u0627\u0644\u0628\u064a\u0639", "sources": "\u0627\u0644\u0645\u0635\u0627\u062f\u0631: CNBC \u2022 CBS News \u2022 Yahoo Finance \u2022 \u0645\u0628\u0627\u0634\u0631 \u2022 \u0623\u0645\u0648\u0627\u0644 \u0627\u0644\u063a\u062f \u2022 \u0627\u0644\u064a\u0648\u0645 \u0627\u0644\u0633\u0627\u0628\u0639", "y": 0.76, "t": 4.11}], "caps": [{"t0": 0.31, "t1": 1.493, "words": [{"w": "\u062a\u0627\u0628\u0639\u0646\u0627", "t": 0.35}, {"w": "\u0639\u0634\u0627\u0646", "t": 0.841}, {"w": "\u062a\u0641\u0647\u0645", "t": 1.237}]}, {"t0": 1.453, "t1": 2.198, "words": [{"w": "\u0627\u0644\u0633\u0648\u0642", "t": 1.493}, {"w": "\u0642\u0628\u0644", "t": 1.824}, {"w": "\u0645\u0627", "t": 2.091}]}, {"t0": 2.158, "t1": 4.21, "words": [{"w": "\u064a\u062a\u062d\u0631\u0643", "t": 2.198}, {"w": "\u0648\u0627\u0644\u0643\u0644\u0627\u0645", "t": 3.494}, {"w": "\u062f\u0647", "t": 4.082}]}, {"t0": 4.17, "t1": 6.305, "words": [{"w": "\u062a\u062d\u0644\u064a\u0644", "t": 4.21}, {"w": "\u0645\u0634", "t": 5.225}, {"w": "\u062a\u0648\u0635\u064a\u0629", "t": 5.46}]}], "trans": "flash"}], "sfx": [{"k": "boom", "t": 0, "g": 1.0}, {"k": "hit", "t": 0, "g": 0.8}, {"k": "shutter", "t": 0.22, "g": 0.7}, {"k": "hit", "t": 0.22, "g": 0.6}, {"k": "riser_s", "t": 0.3, "g": 0.5}, {"k": "shutter", "t": 0.44, "g": 0.7}, {"k": "hit", "t": 0.44, "g": 0.6}, {"k": "glitch", "t": 0.84, "g": 0.6}, {"k": "pop", "t": 1.05, "g": 0.5}, {"k": "swish", "t": 1.05, "g": 0.5}, {"k": "impact", "t": 4.636, "g": 0.8}, {"k": "ticks", "t": 4.656, "g": 0.5}, {"k": "swish", "t": 7.207, "g": 0.5}, {"k": "riser", "t": 10.167, "g": 0.35}, {"k": "whoosh", "t": 10.917, "g": 0.5}, {"k": "glitch", "t": 11.217, "g": 0.45}, {"k": "pop", "t": 11.417, "g": 0.5}, {"k": "swish", "t": 12.79, "g": 0.5}, {"k": "pop", "t": 14.073, "g": 0.5}, {"k": "ticks", "t": 14.373, "g": 0.5}, {"k": "pop", "t": 15.831, "g": 0.6}, {"k": "swish", "t": 18.154, "g": 0.5}, {"k": "riser", "t": 19.167, "g": 0.35}, {"k": "whoosh", "t": 19.917, "g": 0.5}, {"k": "pop", "t": 20.417, "g": 0.5}, {"k": "pop", "t": 20.947, "g": 0.6}, {"k": "pop", "t": 28.596, "g": 0.6}, {"k": "pop", "t": 28.736, "g": 0.55}, {"k": "pop", "t": 28.876, "g": 0.5}, {"k": "riser_s", "t": 29.096, "g": 0.45}, {"k": "pop", "t": 30.196, "g": 0.6}, {"k": "riser", "t": 33.6, "g": 0.35}, {"k": "whoosh", "t": 34.35, "g": 0.5}, {"k": "hit", "t": 34.7, "g": 0.45}, {"k": "pop", "t": 34.85, "g": 0.5}, {"k": "swish", "t": 35.147, "g": 0.5}, {"k": "pop", "t": 36.676, "g": 0.6}, {"k": "impact", "t": 40.049, "g": 0.7}, {"k": "ticks", "t": 40.069, "g": 0.45}, {"k": "riser", "t": 42.133, "g": 0.35}, {"k": "whoosh", "t": 42.883, "g": 0.5}, {"k": "glitch", "t": 43.183, "g": 0.45}, {"k": "pop", "t": 43.383, "g": 0.5}, {"k": "pop", "t": 45.147, "g": 0.5}, {"k": "pop", "t": 45.397, "g": 0.45}, {"k": "hit", "t": 45.597, "g": 0.6}, {"k": "impact", "t": 46.659, "g": 0.8}, {"k": "ticks", "t": 46.679, "g": 0.5}, {"k": "riser", "t": 48.7, "g": 0.35}, {"k": "whoosh", "t": 49.45, "g": 0.5}, {"k": "pop", "t": 49.95, "g": 0.5}, {"k": "swish", "t": 50.919, "g": 0.5}, {"k": "impact", "t": 53.313, "g": 0.8}, {"k": "ticks", "t": 53.333, "g": 0.5}, {"k": "pop", "t": 55.778, "g": 0.6}, {"k": "riser", "t": 56.967, "g": 0.35}, {"k": "whoosh", "t": 57.717, "g": 0.5}, {"k": "hit", "t": 58.067, "g": 0.45}, {"k": "pop", "t": 58.423, "g": 0.5}, {"k": "impact", "t": 60.202, "g": 0.8}, {"k": "ticks", "t": 60.222, "g": 0.5}, {"k": "pop", "t": 63.49, "g": 0.6}, {"k": "pop", "t": 63.63, "g": 0.55}, {"k": "pop", "t": 63.77, "g": 0.5}, {"k": "swish", "t": 66.339, "g": 0.5}, {"k": "swish", "t": 66.589, "g": 0.45}, {"k": "riser", "t": 70.333, "g": 0.35}, {"k": "whoosh", "t": 71.083, "g": 0.5}, {"k": "glitch", "t": 71.383, "g": 0.45}, {"k": "pop", "t": 72.003, "g": 0.5}, {"k": "swish", "t": 74.45, "g": 0.4}, {"k": "pop", "t": 75.05, "g": 0.6}, {"k": "pop", "t": 75.75, "g": 0.6}, {"k": "hit", "t": 76.55, "g": 0.7}, {"k": "swish", "t": 79.315, "g": 0.5}, {"k": "boom", "t": 81.786, "g": 0.9}, {"k": "heart", "t": 82.136, "g": 0.7}, {"k": "riser", "t": 87.433, "g": 0.35}, {"k": "whoosh", "t": 88.183, "g": 0.5}, {"k": "hit", "t": 88.533, "g": 0.45}, {"k": "boom", "t": 88.783, "g": 0.7}, {"k": "swish", "t": 89.67, "g": 0.5}, {"k": "bell", "t": 89.683, "g": 0.6}]};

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
    if (opts.stroke) { try { td.applyStroke = true; td.strokeColor = opts.stroke; td.strokeWidth = opts.strokeWidth || 10; td.strokeOverFill = false; } catch (e) {} }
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

function buildIntro(main, folder, imgFolder) {
    // COLD OPEN HOOK: 3 rapid slams (photo + giant red number) before the first line, glitch out
    var d = BRAND.intro, CO = SPEC.coldopen || [];
    var c = app.project.items.addComp("00_COLD_OPEN_HOOK", W, H, 1, d, FPS);
    c.parentFolder = folder; c.motionBlur = true;
    for (var i = 0; i < CO.length; i++) {
        var co = CO[i], t0 = co.t, t1 = (i + 1 < CO.length) ? CO[i + 1].t : d;
        var f = fileIn("images/" + co.img);
        if (f) {
            var it = importFile(f, imgFolder), im = c.layers.add(it);
            var sc0 = Math.max(W / it.width, H / it.height) * 100;
            im.inPoint = t0; im.outPoint = t1;
            keys(S(im), [[t0, [sc0 * 1.25, sc0 * 1.25]], [t0 + 0.3, [sc0 * 1.13, sc0 * 1.13]]], 80);
            R(im).setValue((i - 1) * 1.5);
            var cc = im.property("ADBE Effect Parade").addProperty("ADBE Brightness & Contrast 2");
            try { cc.property("ADBE Brightness & Contrast 2-0001").setValue(-40); cc.property("ADBE Brightness & Contrast 2-0002").setValue(45); } catch (e) {}
        }
        var red = c.layers.addSolid(C("red"), "Red Wash", W, H, 1, t1 - t0);
        red.startTime = t0; red.blendingMode = BlendingMode.MULTIPLY; O(red).setValue(55);
        var big = addText(c, co.text, FONTS.number, 330 * K, C(co.color), W / 2, H * 0.46, { stroke: C("white"), strokeWidth: 8 * K });
        big.inPoint = t0; big.outPoint = t1;
        keys(S(big), [[t0, [170, 170]], [t0 + 0.06, [100, 100]], [t0 + 0.26, [97, 97]]], 60);
        P(big).expression = "var d = time - " + t0 + "; var a = d < 0.15 ? (1 - d/0.15)*22*" + K + " : 0; value + [Math.sin(time*90)*a, Math.cos(time*80)*a];";
        glow(big, 80, 1);
        var sub = addText(c, co.sub, FONTS.display, 110 * K, C("white"), W / 2, H * 0.74);
        sub.inPoint = t0 + 0.03; sub.outPoint = t1;
        popIn(sub, t0 + 0.03, 80);
        var fl = c.layers.addSolid(C("red"), "Slam Flash", W, H, 1, 0.12);
        fl.startTime = t0; fl.blendingMode = BlendingMode.ADD;
        keys(O(fl), [[t0, 90], [t0 + 0.08, 0]], 40);
    }
    // glitch-out into scene 1 (square wave warp = horizontal slice displacement)
    var adj = c.layers.addSolid([1, 1, 1], "Glitch (adjustment)", W, H, 1, d);
    adj.adjustmentLayer = true;
    try {
        var ww = adj.property("ADBE Effect Parade").addProperty("ADBE Wave Warp");
        ww.property(1).setValue(2);   // square
        keys(ww.property(2), [[0, 0], [d - 0.2, 0], [d - 0.08, 90 * K], [d, 0]], 30);
        ww.property(3).setValue(60 * K); ww.property(4).setValue(0); ww.property(5).setValue(4);
    } catch (e) {}
    var l = main.layers.add(c);
    l.startTime = 0;
    keys(O(l), [[d - 0.12, 100], [d, 0]], 60);
    return l;
}

// word-by-word captions (current word turns gold); one text layer per chunk
function buildCaptions(main) {
    var y = 965 * K;
    for (var i = 0; i < SPEC.scenes.length; i++) {
        var sc = SPEC.scenes[i];
        for (var j = 0; j < (sc.caps || []).length; j++) {
            var cp = sc.caps[j], ws = [];
            for (var k = 0; k < cp.words.length; k++) ws.push(cp.words[k].w);
            if (!ws.length) continue;
            var t0 = sc.start + cp.t0, t1 = sc.start + cp.t1;
            if (t0 < BRAND.intro) t0 = BRAND.intro;
            if (t1 <= t0 + 0.05) continue;
            var l = addText(main, ws.join(" "), FONTS.display, 70 * K, C("white"), W / 2, y, { stroke: [0, 0, 0], strokeWidth: 12 * K });
            l.name = "CAP " + sc.id + " " + (j + 1);
            l.inPoint = t0; l.outPoint = t1;
            keys(S(l), [[t0, [90, 90]], [t0 + 0.12, [100, 100]]], 70);
            dropShadow(l, 85, 6, 18);
            var an = l.property("ADBE Text Properties").property("ADBE Text Animators").addProperty("ADBE Text Animator");
            an.name = "Active Word";
            an.property("ADBE Text Animator Properties").addProperty("ADBE Text Fill Color").setValue(C("gold"));
            try { an.property("ADBE Text Animator Properties").addProperty("ADBE Text Scale 3D").setValue([110, 110, 100]); } catch (e) {}
            var sel = an.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
            var adv = sel.property("ADBE Text Range Advanced");
            try { adv.property("ADBE Text Range Units").setValue(2); } catch (e) {}   // index
            try { adv.property("ADBE Text Range Type2").setValue(3); } catch (e) {}   // words
            var st = sel.property("ADBE Text Index Start"), en = sel.property("ADBE Text Index End");
            for (var k2 = 0; k2 < cp.words.length; k2++) {
                var tw = Math.max(t0, sc.start + cp.words[k2].t - 0.03);
                st.setValueAtTime(tw, k2); en.setValueAtTime(tw, k2 + 1);
            }
            for (var h = 1; h <= st.numKeys; h++) { st.setInterpolationTypeAtKey(h, KeyframeInterpolationType.HOLD); en.setInterpolationTypeAtKey(h, KeyframeInterpolationType.HOLD); }
        }
    }
}

// transitions IN per scene: whip (slide + directional blur), glitch (square wave warp + jitter), zoom/flash (punch)
function transitionIn(main, l, sc) {
    var t = sc.start, fx = l.property("ADBE Effect Parade");
    if (sc.trans === "whip") {
        keys(P(l), [[t, [W / 2 + W * 0.6, H / 2]], [t + 0.32, [W / 2, H / 2]]], 92);
        try {
            var db = fx.addProperty("ADBE Motion Blur");
            db.property(1).setValue(90);
            keys(db.property(2), [[t, 220 * K], [t + 0.32, 0]], 80);
        } catch (e) {}
    } else if (sc.trans === "glitch") {
        P(l).expression = "var d = time - " + t + "; d > 0 && d < 0.32 ? value + [(random()-0.5)*60*" + K + "*(1-d/0.32), 0] : value;";
        try {
            var ww = fx.addProperty("ADBE Wave Warp");
            ww.property(1).setValue(2);
            keys(ww.property(2), [[t, 80 * K], [t + 0.32, 0]], 40);
            ww.property(3).setValue(50 * K); ww.property(4).setValue(0); ww.property(5).setValue(6);
        } catch (e) {}
    } else {
        keys(S(l), [[t, [122, 122]], [t + 0.45, [100, 100]]], 90);
        var bl = fx.addProperty("ADBE Box Blur2");
        keys(bl.property("ADBE Box Blur2-0001"), [[t, 30], [t + 0.25, 0]], 70);
        if (sc.trans === "flash") flash(main, t, [1, 1, 1]);
    }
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
        // cut-in transition (varies per scene) + tinted flash
        var t = sc.start;
        transitionIn(main, l, sc);
        if (i > 0) flash(main, t, C(sc.tint));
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
    buildCaptions(main);
    buildIntro(main, fScenes, fImg);

    // audio
    addAudio(main, "voiceover/vo_full.wav", 0, 0, fAud, "VO");
    var mus = addAudio(main, "audio/music_bed.wav", 0, -3, fAud, "Music Bed");
    // every hit / riser / whoosh / tick / glitch is pre-placed on its frame in one stem (audio/make_audio.py)
    addAudio(main, "audio/sfx_track.wav", 0, 0, fAud, "SFX (all hits, risers, whooshes)");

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
