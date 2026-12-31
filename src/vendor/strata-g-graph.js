(function () {
  "use strict";
  var TAG = "strata-g-graph";
  // Idempotent: two pasted embed fragments each carry this script, and the
  // second must not throw on a duplicate customElements.define.
  if (window.customElements && customElements.get(TAG)) return;

  var STYLE = "\n:host {\n  /* The host sizes the embed; these are defaults it can override, because a\n     host-page rule beats a :host rule. */\n  display: block;\n  height: 480px;\n  contain: content;\n}\n*, *::before, *::after { box-sizing: border-box; }\n.wrap {\n  display: flex; height: 100%; overflow: hidden;\n  font: 13px/1.5 ui-sans-serif, system-ui, -apple-system, \"Segoe UI\", sans-serif;\n  background: var(--strata-bg); color: var(--strata-fg);\n}\n/* A bare graph sits in the flow of a page, so a finger drags the page.\n   Two are the graph's: see the pinch below. */\n.wrap.bare canvas { touch-action: pan-y; }\n.stage { position: relative; flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }\n/* The drawing has what the key leaves of the element's height. A page that\n   would rather the element grew by the key gives it \"height: auto\" and the\n   drawing's own height here. */\ncanvas { display: block; width: 100%; flex: 1 1 var(--strata-graph-height, 0px); min-height: 0; touch-action: none; cursor: grab; }\ncanvas.dragging { cursor: grabbing; }\n.panel {\n  width: 300px; flex: none; padding: 14px; overflow-y: auto;\n  background: color-mix(in srgb, var(--strata-fg) 6%, var(--strata-bg));\n  border-left: 1px solid color-mix(in srgb, var(--strata-fg) 18%, transparent);\n}\n/* Narrow is decided from the HOST's width, not the viewport: a 400px embed in\n   a wide page has to stack, and a media query would never know. */\n.wrap.narrow { flex-direction: column; }\n.wrap.narrow .panel {\n  width: auto; max-height: 45%; border-left: none;\n  border-top: 1px solid color-mix(in srgb, var(--strata-fg) 18%, transparent);\n}\nh1 { font-size: 15px; margin: 0 0 2px; font-weight: 600; overflow-wrap: anywhere; }\n.muted { opacity: 0.65; }\n.counts { font-size: 12px; margin: 0 0 12px; }\ninput[type=\"search\"] {\n  width: 100%; padding: 6px 8px; margin-bottom: 10px; font: inherit;\n  color: inherit; background: var(--strata-bg); border-radius: 4px;\n  border: 1px solid color-mix(in srgb, var(--strata-fg) 25%, transparent);\n}\ninput[type=\"search\"]:focus {\n  outline: 2px solid color-mix(in srgb, var(--strata-fg) 40%, transparent); outline-offset: -1px;\n}\n.hits { list-style: none; margin: 0 0 12px; padding: 0; max-height: 30%; overflow-y: auto; }\n.hits li { padding: 4px 6px; border-radius: 3px; cursor: pointer; overflow-wrap: anywhere; }\n.hits li:hover, .hits li:focus-visible { background: color-mix(in srgb, var(--strata-fg) 12%, transparent); }\n.detail h2 { font-size: 13px; margin: 0 0 6px; overflow-wrap: anywhere; }\n.detail h2 a { color: inherit; }\n.legend { list-style: none; margin: 0 0 12px; padding: 0; font-size: 12px; }\n.legend li { display: flex; align-items: center; gap: 6px; padding: 2px 0; }\n.legend .swatch { width: 18px; height: 3px; border-radius: 2px; flex: none; }\n.detail p { margin: 0 0 6px; }\n.detail table { width: 100%; border-collapse: collapse; }\n.detail th, .detail td {\n  text-align: left; vertical-align: top; padding: 3px 4px; font-weight: normal;\n  border-top: 1px solid color-mix(in srgb, var(--strata-fg) 12%, transparent); overflow-wrap: anywhere;\n}\n.detail th { width: 38%; opacity: 0.7; }\n.controls { position: absolute; left: 10px; bottom: 10px; display: flex; gap: 6px; }\n.controls button {\n  font: inherit; color: inherit; padding: 4px 10px; border-radius: 4px; cursor: pointer;\n  background: color-mix(in srgb, var(--strata-fg) 10%, var(--strata-bg));\n  border: 1px solid color-mix(in srgb, var(--strata-fg) 25%, transparent);\n}\n.options { position: absolute; top: 8px; right: 8px; width: min(230px, calc(100% - 16px));\n  display: flex; flex-direction: column; align-items: flex-end; gap: 6px; pointer-events: none; }\n.options > * { pointer-events: auto; }\n.options button {\n  font: inherit; font-size: 12px; color: inherit; padding: 3px 9px; border-radius: 4px; cursor: pointer;\n  background: color-mix(in srgb, var(--strata-fg) 10%, var(--strata-bg));\n  border: 1px solid color-mix(in srgb, var(--strata-fg) 25%, transparent);\n}\n/* The gear is drawn: many phones show the character as a coloured emoji. */\n.options .gear { padding: 5px; }\n.gear span { display: block; width: 16px; height: 16px; background: currentColor; forced-color-adjust: none;\n  clip-path: path(evenodd, \"M6.6 2.8L6.7 0.5L9.3 0.5L9.4 2.8L10.7 3.3L12.4 1.8L14.2 3.6L12.7 5.3L13.2 6.6L15.5 6.7L15.5 9.3L13.2 9.4L12.7 10.7L14.2 12.4L12.4 14.2L10.7 12.7L9.4 13.2L9.3 15.5L6.7 15.5L6.6 13.2L5.3 12.7L3.6 14.2L1.8 12.4L3.3 10.7L2.8 9.4L0.5 9.3L0.5 6.7L2.8 6.6L3.3 5.3L1.8 3.6L3.6 1.8L5.3 3.3ZM8 5.4a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2Z\"); }\n.options button:hover { background: color-mix(in srgb, var(--strata-fg) 18%, var(--strata-bg)); }\n.menu {\n  width: 100%; max-height: calc(var(--strata-h, 480px) - 50px); overflow-y: auto; padding: 8px 10px;\n  font-size: 12px; border-radius: 4px; background: var(--strata-bg);\n  border: 1px solid color-mix(in srgb, var(--strata-fg) 25%, transparent);\n}\n.menu[hidden] { display: none; }\n.menu label { display: grid; grid-template-columns: 1fr auto; margin-bottom: 6px; }\n.menu input, .menu select { grid-column: 1 / -1; width: 100%; margin: 2px 0 0; accent-color: var(--strata-fg); }\n.menu select { font: inherit; color: inherit; background: var(--strata-bg); padding: 2px 4px; border-radius: 4px;\n  border: 1px solid color-mix(in srgb, var(--strata-fg) 25%, transparent); }\n/* Under the drawing, not over it: it says what the colours and marks mean. */\n.key { flex: none; max-height: 35%; overflow-y: auto; padding: 5px 8px; font-size: 11px;\n  border-top: 1px solid color-mix(in srgb, var(--strata-fg) 14%, transparent); }\n.key[hidden] { display: none; }\n.key ul { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 1px 10px; }\n.key ul + ul { margin-top: 4px; }\n.key .of { opacity: 0.65; }\n.key li { display: flex; align-items: center; gap: 4px; cursor: default; }\n.key canvas { flex: none; width: 14px; height: 14px; cursor: inherit; }\n.controls button:hover { background: color-mix(in srgb, var(--strata-fg) 18%, var(--strata-bg)); }\n\n.tools { position: absolute; top: 8px; left: 8px; max-width: calc(100% - 60px); display: flex; align-items: flex-start; gap: 6px;\n  pointer-events: none; font-size: 12px; }\n.tools > div { display: flex; pointer-events: auto; }\n.tools button { display: block; padding: 4px; line-height: 0; color: inherit; cursor: pointer; background: var(--strata-bg);\n  border: 1px solid color-mix(in srgb, var(--strata-fg) 25%, transparent); }\n.tools button:first-child { border-radius: 4px 0 0 4px; }\n.tools button:last-child { border-radius: 0 4px 4px 0; }\n.tools button + button { border-left: 0; }\n.tools button:disabled { cursor: default; }\n.tools button:disabled svg { opacity: 0.35; }\n.tools button:hover:not(:disabled, [aria-pressed=\"true\"]) { background: color-mix(in srgb, var(--strata-fg) 10%, var(--strata-bg)); }\n.tools button[aria-pressed=\"true\"] { background: var(--strata-fg); color: var(--strata-bg); }\n.tools svg { width: 18px; height: 18px; }\n.tools p { margin: 0; padding: 3px 7px; border-radius: 4px; background: color-mix(in srgb, var(--strata-bg) 88%, transparent); overflow-wrap: anywhere; }\n/* Kept in the page: one that was not there is not read out when it fills. */\n.tools p:empty { padding: 0; }\n\n.tip { position: absolute; left: 0; top: 0; z-index: 1; width: max-content; max-width: min(280px, calc(100% - 8px)); padding: 4px 8px;\n  font-size: 12px; line-height: 1.4; overflow-wrap: anywhere; pointer-events: none; border-radius: 4px;\n  background: var(--strata-bg); border: 1px solid color-mix(in srgb, var(--strata-fg) 35%, transparent);\n  box-shadow: 0 2px 8px color-mix(in srgb, #000 22%, transparent); }\n.tip[hidden] { display: none; }\n.tip b { display: block; font-weight: 600; }\n";

  // A URL is only ever written to an href if it is http(s).
  //
  // The producer sanitizes too (strata-g's graph/nodeContent.ts safeLinkUrl),
  // but the producer is not always this app: an exported view can be built by
  // anything, and the data island is plain text in a file people hand-edit. A
  // javascript: href executes on click, so the check lives on BOTH sides of
  // the boundary and this is the side that is always present.
  function safeHref(url) {
    if (typeof url !== "string") return null;
    var s = url.trim();
    var lower = s.toLowerCase();
    // Deliberately indexOf rather than a regex. A backslash here is inside a
    // TEMPLATE LITERAL, so a /^https?:[escaped-slashes]/ collapses on the way
    // out to /^https?:/ followed by a division — valid JavaScript that quietly
    // returns the regex instead of a boolean. That shipped once and the unit
    // test that parses the payload could not see it, because it parsed. No
    // escapes here means no such hazard.
    return lower.indexOf("http://") === 0 || lower.indexOf("https://") === 0 ? s : null;
  }

  // Whether the export includes a part. Left out is the exception, and named.
  function has(data, part) { return (data.without || []).indexOf(part) === -1; }

  // Positions for a graph that came without them, in the pixels of its frame.
  //
  // Springs along the edges, repulsion between every pair, cooling as it goes,
  // then a pass that separates what still overlaps. Meant for the few dozen
  // nodes of a local view; every pair is visited, so the number of rounds
  // falls as the graph grows and a large one opens roughly arranged rather
  // than late. A local view is cheap enough to try from several starting turns,
  // and the one that overlaps least is kept. Nothing is random: a graph opens
  // the same way every time.
  //
  // box(n) is half the width and half the height to keep clear around a node,
  // and 'edge' the margins fit() leaves, across and down.
  //
  // What the frame can't hold is arranged in a larger one of the same shape.
  // Returns how many times larger: zoomed in by that much, there is room for
  // the labels.
  function arrange(nodes, edges, byId, width, height, box, edge) {
    var count = nodes.length;
    if (!count) return 1;
    var degree = nodes.map(function () { return 0; });
    var pairs = [], seen = {};
    edges.forEach(function (e) {
      var s = byId[e.source], t = byId[e.target];
      if (!s || !t || s === t) return;
      var key = Math.min(s.i, t.i) + ":" + Math.max(s.i, t.i);
      if (seen[key]) return;
      seen[key] = true;
      degree[s.i] += 1;
      degree[t.i] += 1;
      pairs.push([s.i, t.i]);
    });
    // The best-connected node stays in the middle, which for one node and its
    // neighbours is the node the view is about.
    var order = nodes.map(function (n, i) { return i; }).sort(function (a, b) { return degree[b] - degree[a] || a - b; });
    var middle = order[0];
    var boxes = nodes.map(box);
    var needed = boxes.reduce(function (sum, b) { return sum + 4 * b[0] * b[1]; }, 0);
    var larger = Math.max(1, Math.sqrt(needed / (width * height * 0.7)));
    width *= larger;
    height *= larger;
    // How far a node's centre may be from the middle: what fit() would allow,
    // so that it neither shrinks the graph nor brings overlaps back.
    var reachX = Math.max(1, width / 2 - edge[0]), reachY = Math.max(1, height / 2 - edge[1]);
    var local = count <= 60;
    var best = null;
    for (var turned = 0; turned < (local ? 8 : 1); turned++) {
      var tried = arrangeOnce(turned * 0.7);
      if (!best || tried.overlaps < best.overlaps) best = tried;
      if (!best.overlaps) break;
    }
    nodes.forEach(function (n, k) { n.x = best.x[k]; n.y = best.y[k]; });
    return larger;

    function arrangeOnce(turned) {
      var x = [], y = [];
      var stretch = Math.max(0.5, Math.min(3, width / height));
      var ideal = Math.sqrt((width * height) / Math.max(4, count)) * 0.8;
      order.forEach(function (i, place) {
        var turn = turned + place * 2.399963, out = ideal * 0.6 * Math.sqrt(place);
        x[i] = Math.cos(turn) * out * stretch;
        y[i] = Math.sin(turn) * out;
      });

      var visits = count * count / 2;
      var steps = Math.max(20, Math.min(200, Math.floor(3e7 / visits)));
      var mx = [], my = [], i, j, step;
      for (step = 0; step < steps; step++) {
        // A pull to the middle, not walls: against walls a crowded graph piles
        // up along the edges of its frame.
        for (i = 0; i < count; i++) { mx[i] = -x[i] / stretch * 2.5; my[i] = -y[i] * 2.5; }
        for (i = 0; i < count; i++) {
          for (j = i + 1; j < count; j++) {
            var dx = (x[i] - x[j]) / stretch, dy = y[i] - y[j];
            var push = ideal * ideal / Math.max(1, dx * dx + dy * dy);
            mx[i] += dx * push; my[i] += dy * push;
            mx[j] -= dx * push; my[j] -= dy * push;
          }
        }
        pairs.forEach(function (p) {
          var ex = (x[p[0]] - x[p[1]]) / stretch, ey = y[p[0]] - y[p[1]];
          var pull = Math.sqrt(ex * ex + ey * ey) / ideal;
          mx[p[0]] -= ex * pull; my[p[0]] -= ey * pull;
          mx[p[1]] += ex * pull; my[p[1]] += ey * pull;
        });
        var heat = height / 8 * (1 - step / steps);
        for (i = 0; i < count; i++) {
          if (i === middle) continue;
          var far = Math.max(1e-6, Math.sqrt(mx[i] * mx[i] + my[i] * my[i])), go = Math.min(far, heat) / far;
          x[i] += mx[i] * go * stretch;
          y[i] += my[i] * go;
        }
      }

      // To the size it will be shown at, which is the size overlaps are judged
      // at. Each direction on its own, or a graph with long labels would leave
      // the height of its frame unused, but neither more than twice the other.
      var spanX = 1e-6, spanY = 1e-6;
      for (i = 0; i < count; i++) {
        spanX = Math.max(spanX, Math.abs(x[i]));
        spanY = Math.max(spanY, Math.abs(y[i]));
      }
      var kx = reachX / spanX, ky = reachY / spanY;
      kx = Math.min(kx, ky * 2);
      ky = Math.min(ky, kx * 2);
      for (i = 0; i < count; i++) { x[i] *= kx; y[i] *= ky; }

      var rounds = Math.max(10, Math.min(200, Math.floor(1.5e8 / visits)));
      var overlaps = 0;
      for (step = 0; step <= rounds; step++) {
        overlaps = 0;
        for (i = 0; i < count; i++) {
          for (j = i + 1; j < count; j++) {
            var ax = x[j] - x[i], ay = y[j] - y[i];
            var overX = boxes[i][0] + boxes[j][0] - Math.abs(ax), overY = boxes[i][1] + boxes[j][1] - Math.abs(ay);
            if (overX <= 0.5 || overY <= 0.5) continue;
            overlaps += Math.min(overX, overY); // how deep they are, not how many
            // The last time round only counts.
            if (step === rounds) continue;
            // Whichever way out is shorter, unless the frame is in the way.
            var across = overX < overY;
            var right = ax < 0 ? i : j, left = ax < 0 ? j : i, lower = ay < 0 ? i : j, upper = ay < 0 ? j : i;
            var stuckX = x[right] >= reachX - 1 || x[left] <= 1 - reachX;
            var stuckY = y[lower] >= reachY - 1 || y[upper] <= 1 - reachY;
            if (stuckX !== stuckY) across = stuckY;
            var by = (across ? overX * (ax < 0 ? -1 : 1) : overY * (ay < 0 ? -1 : 1)) / 2;
            var at = across ? x : y;
            if (i === middle) at[j] += 2 * by;
            else if (j === middle) at[i] -= 2 * by;
            else { at[i] -= by; at[j] += by; }
          }
        }
        if (!overlaps || step === rounds) break;
        // Kept in the frame, or fit() would shrink the whole graph.
        for (i = 0; i < count; i++) {
          x[i] = Math.max(-reachX, Math.min(reachX, x[i]));
          y[i] = Math.max(-reachY, Math.min(reachY, y[i]));
        }
      }
      return { x: x, y: y, overlaps: overlaps };
    }
  }

  var StrataTools=function(R){"use strict";const x=e=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${e}</svg>`,C={expand:x('<path d="M12 6.5L6.5 18"/><path d="M8.4 16.9L6.5 18L6.1 15.8"/><path d="M12 6.5L17.5 18"/><path d="M17.9 15.8L17.5 18L15.6 16.9"/><circle cx="12" cy="6.5" r="2.2" fill="currentColor" stroke="none"/>'),collapse:x('<path d="M6.5 6.5L9.7 12.5"/><path d="M10 10.3L9.7 12.5L7.7 11.5"/><path d="M17.5 6.5L14.3 12.5"/><path d="M16.3 11.5L14.3 12.5L14 10.3"/><circle cx="6.5" cy="6.5" r="1.6" stroke-dasharray="2 1.7"/><circle cx="17.5" cy="6.5" r="1.6" stroke-dasharray="2 1.7"/><circle cx="12" cy="16.8" r="2.3" fill="currentColor" stroke="none"/>'),"deep-expand":x('<path d="M12 4.6L6.5 12"/><path d="M12 4.6L17.5 12"/><path d="M6.5 12L4.5 19.6"/><path d="M6.2 18.2L4.5 19.6L3.7 17.5"/><path d="M6.5 12L9 19.6"/><path d="M9.7 17.5L9 19.6L7.2 18.3"/><path d="M17.5 12L15 19.6"/><path d="M16.8 18.3L15 19.6L14.3 17.5"/><path d="M17.5 12L19.5 19.6"/><path d="M20.3 17.5L19.5 19.6L17.8 18.2"/><circle cx="6.5" cy="12" r="1.7"/><circle cx="17.5" cy="12" r="1.7"/><circle cx="12" cy="4.6" r="2.2" fill="currentColor" stroke="none"/>'),"deep-contract":x('<path d="M6.5 12L12 19.4"/><path d="M17.5 12L12 19.4"/><path d="M4.5 4.4L5.7 9.1"/><path d="M6.5 7L5.7 9.1L4 7.7"/><path d="M9 4.4L7.5 9.1"/><path d="M9.3 7.8L7.5 9.1L6.8 7"/><path d="M15 4.4L16.6 9.1"/><path d="M17.2 7L16.6 9.1L14.8 7.8"/><path d="M19.5 4.4L18.3 9.1"/><path d="M20 7.7L18.3 9.1L17.5 7"/><circle cx="4.5" cy="4.4" r="1.3" stroke-dasharray="2 1.7"/><circle cx="9" cy="4.4" r="1.3" stroke-dasharray="2 1.7"/><circle cx="15" cy="4.4" r="1.3" stroke-dasharray="2 1.7"/><circle cx="19.5" cy="4.4" r="1.3" stroke-dasharray="2 1.7"/><circle cx="6.5" cy="12" r="1.7"/><circle cx="17.5" cy="12" r="1.7"/><circle cx="12" cy="19.4" r="2.2" fill="currentColor" stroke="none"/>'),"blow-leaves":x('<circle cx="12" cy="17.5" r="2.6" fill="currentColor" stroke="none"/><path d="M10.6 15.3L7.2 9.6M13.4 15.3l3.4-5.7"/><circle cx="6.2" cy="7.6" r="1.9" stroke-dasharray="2 1.8"/><circle cx="17.8" cy="7.6" r="1.9" stroke-dasharray="2 1.8"/><path d="M3.4 10.4l5.4-5.4M15.2 5l5.4 5.4" stroke-width="1.3"/>'),sweep:x('<circle cx="8" cy="12" r="4.2" fill="currentColor" stroke="none"/><circle cx="15.6" cy="9" r="1.9" stroke-dasharray="2.6 1.6"/><circle cx="17.6" cy="14.5" r="1.4" stroke-dasharray="1.8 1.8"/><circle cx="20.6" cy="10.8" r="0.9" stroke-dasharray="1.2 1.8"/>'),delete:x('<circle cx="7" cy="17" r="2.4" fill="currentColor" stroke="none"/><path d="M9 15L15.5 8.5" opacity="0.55"/><circle cx="17.3" cy="6.7" r="2.2" opacity="0.55"/><path d="M14 13l6 6M20 13l-6 6" stroke-width="1.9"/>')},z={bindingChannels:new Map,edgeColorModes:new Map,forces:new Map,toolModes:new Map,toolGroups:new Map,nodeDecorators:new Map,nodeColorModes:new Map,layerKinds:new Map,backendConnectors:new Map,detailRenderers:new Map,cellRenderers:new Map,agentTools:new Map,palettes:new Map,categoricalPalettes:new Map,nodeMetrics:new Map,labelMergeStrategies:new Map,fileLoaders:new Map,searchProviders:new Map,operationHooks:new Map,intakeKinds:new Map,sourceAnalyzers:new Map,columnTransforms:new Map,exporters:new Map},pe=new Map;function E(e,t){const n=t.key;z[e].has(n)&&console.warn(`[plugin-registry] overwriting existing ${e} plugin: "${n}"`),z[e].set(n,t);for(const o of pe.get(e)??[])o(t,n);me()}const ue="strataG.pluginOverrides";function he(){try{return JSON.parse(globalThis.localStorage?.getItem(ue)??"{}")}catch{return{}}}let ge=new Set,H=he();const fe=new Set;function me(){for(const e of fe)e()}function we(e,t){const n=`${e}:${t}`;return n in H?H[n]:ge.has(n)}function ye(e){return[...z[e].entries()].filter(([t])=>!we(e,t)).map(([,t])=>t)}function ze(e){return e}const be="strataG.prefOverrides";function ke(){try{const e=JSON.parse(globalThis.localStorage?.getItem(be)??"{}");return e&&typeof e=="object"?e:{}}catch{return{}}}ke();function V(e){let t=null,n=null;const o=()=>{const a=new Map;for(const l of e)a.set(l.source,(a.get(l.source)??0)+1),a.set(l.target,(a.get(l.target)??0)+1);return a},s=()=>{const a=new Map;for(const l of e)a.has(l.source)||a.set(l.source,new Set),a.has(l.target)||a.set(l.target,new Set),a.get(l.source).add(l.target),a.get(l.target).add(l.source);return a};return{degree:a=>(t??=o()).get(a)??0,forEachNeighbor:(a,l)=>{const i=(n??=s()).get(a);if(i)for(const c of i)l(c)}}}function Ie(e,t){const n=new Set([t]),o=[t];for(let s=0;s<o.length;s++)e.forEachNeighbor(o[s],a=>{n.has(a)||(n.add(a),o.push(a))});return n}function q(e,t,n,o,s){const a=n.size>0,l=c=>!a||(o?n.has(c):!n.has(c));if(s!==void 0&&t.degree(s)===0)return new Set(e.filter(c=>t.degree(c.id)===0&&l(c.id)).map(c=>c.id));let i=()=>!0;if(s!==void 0){const c=Ie(t,s);i=p=>c.has(p)}return new Set(e.filter(c=>t.degree(c.id)===1&&i(c.id)&&l(c.id)).map(c=>c.id))}E("toolModes",{key:"blow-leaves",hotkey:"o",priority:50,group:"simplify",label:"Blow leaves",icon:C["blow-leaves"],hint:"Hover a node to preview which degree-1 nodes will be removed from its connected component; click to remove them. With a selection, hover/click inside it to remove only selected leaves, outside to protect the selection.",headless:!0,embed:{hint:"Click a node to remove the nodes joined to its part of the graph by a single link"},computePreview:(e,t)=>{const n=t.selectedIds.size>0&&t.selectedIds.has(e.id),o=q(t.nodes,t.index,t.selectedIds,n,e.id);return o.size===0?null:{kind:"blow-leaves",targetIds:o}},onNodeClick:(e,t)=>{const n=t.selectedIds.size>0&&t.selectedIds.has(e.id),o=q(t.nodes,V(t.edges),t.selectedIds,n,e.id);o.size!==0&&t.deleteNodes(t.nodes.filter(s=>o.has(s.id)))}});function Me(e,t){const n=new Set,o=new Map;for(const s of t)s.source===e&&n.add(s.target),s.target===e&&n.add(s.source),o.set(s.source,(o.get(s.source)??0)+1),o.set(s.target,(o.get(s.target)??0)+1);return new Set([...n].filter(s=>(o.get(s)??0)===1))}E("toolModes",{key:"collapse",hotkey:"c",priority:135,group:"explore",label:"Collapse",icon:C.collapse,hint:"Click an expanded node to collapse it — removes that one expansion, dropping the leaves it introduced while keeping any nodes still reachable through another expansion. Clicking inside a selection collapses every selected node (one undo step). The inverse of Expand",headless:!0,embed:{needs:"neighbors",hint:"Click an expanded node to take back what expanding it added, except what something else is linked to"},clickAppliesToSelection:!0,onNodeClick:(e,t)=>{t.contract(e)},computePreview:(e,t)=>{const n=e.primaryObjectId??e.id;return t.expandedIds.has(n)?{kind:"will-collapse",originIds:new Set([e.id]),neighborIds:Me(e.id,t.edges)}:null}});function K(e){const t=e.member_ids;return Array.isArray(t)&&t.length>0?t:[e.id]}function j(e,t){return t.size===0?!1:t.has(Se(e))?!0:K(e).some(n=>t.has(n))}function Se(e){return String(e.primaryObjectId??e.id)}function W(e){const t=new Map;for(const n of e)t.has(n.source)||t.set(n.source,[]),t.has(n.target)||t.set(n.target,[]),t.get(n.source).push(n.target),t.get(n.target).push(n.source);return t}function J(e,t,n,o,s=new Set){const a=new Map(t.map(p=>[p.id,p])),l=W(n),i=new Set([e]);let c=[e];for(;c.length>0;){const p=[];for(const d of c)for(const f of l.get(d)??[])i.has(f)||(i.add(f),p.push(f));if(p.length===0)break;const m=p.map(d=>a.get(d)).filter(d=>!!d&&!o.has(d.primaryObjectId??d.id)&&!j(d,s));if(m.length>0){const d=new Set(m.map(g=>g.id)),f=new Set([...i].filter(g=>g!==e&&!d.has(g)));return{targets:m,pathIds:f}}c=p}return{targets:[],pathIds:new Set}}function X(e,t,n){const o=new Map(t.map(d=>[d.id,d]));if(!o.has(e))return[];const s=W(n),a=new Map([[e,0]]),l=[e];for(let d=0;d<l.length;d++){const f=a.get(l[d]);for(const g of s.get(l[d])??[])a.has(g)||(a.set(g,f+1),l.push(g))}let i=0;for(const d of a.values())d>i&&(i=d);if(i===0)return[];const c=[...a.entries()].filter(([,d])=>d===i).map(([d])=>o.get(d)).filter(d=>!!d),p=d=>(s.get(d)??[]).length,m=Math.min(...c.map(d=>p(d.id)));return c.filter(d=>p(d.id)===m)}function ve(e,t){if(t<=0||t>=e.length)return e;const n=[...e];for(let o=n.length-1;o>0;o--){const s=Math.floor(Math.random()*(o+1));[n[o],n[s]]=[n[s],n[o]]}return n.slice(0,t)}E("toolModes",{key:"deep-contract",hotkey:"z",priority:60,group:"explore",label:"Deep contract",icon:C["deep-contract"],hint:"Click a node to peel back the outermost shell of expanded nodes in its neighborhood — each click strips one layer, working inward toward the core",headless:!0,embed:{needs:"neighbors",hint:"Click a node to take back the outermost of the nodes that expanding added, a layer at a time"},onNodeClick:(e,t)=>{const n=X(e.id,t.nodes,t.edges);n.length!==0&&t.contractNodes(n)},computePreview:(e,t)=>{const n=X(e.id,t.nodes,t.edges);return n.length===0?null:{kind:"contract",originIds:new Set([e.id]),targetIds:new Set(n.map(o=>o.id))}}}),E("toolModes",{key:"delete",hotkey:"d",priority:46,group:"simplify",label:"Delete",icon:C.delete,hint:"Click a node or edge to remove it from the current view — clicking inside a selection removes every selected node (one undo step). Not permanent, a fresh layer run or an expansion can bring it back",skipDetailsOnClick:!0,headless:!0,embed:{hint:"Click a node or a link to take it off the graph"},clickAppliesToSelection:!0,onNodeClick:(e,t)=>{t.captureUndo(),t.deleteNodes([e])},onEdgeClick:(e,t,n)=>{n.captureUndo(),n.deleteEdge(e,t)},dragGesture:{overlay:"slice",pauseSim:"drag",shiftStraightens:!0,collectIntersections:!0,onDragEnd:(e,t)=>{if(!(e.intersectedEdges.length===0&&e.intersectedNodes.length===0)){t.captureUndo();for(const{source:n,target:o}of e.intersectedEdges)t.deleteEdge(n,o);e.intersectedNodes.length>0&&t.deleteNodes(e.intersectedNodes)}}}});const Q="expandObjectLimit",Z={key:Q,label:"Fetch limit",type:"select",default:"0",options:[{value:"0",label:"Unbounded"},{value:"10",label:"10"},{value:"25",label:"25"},{value:"50",label:"50"},{value:"100",label:"100"},{value:"250",label:"250"}]};E("toolModes",{key:"expand",hotkey:"e",priority:140,group:"explore",label:"Expand",icon:C.expand,hint:"Click a node to expand its neighborhood — pulls in its neighbors from the source data. Clicking inside a selection expands every selected node (one undo step). A dashed ring means the node is partially expanded — click again to fetch more. Clicking a fully-expanded node does nothing (Shift+click forces a re-fetch anyway); use the Collapse tool to remove an expansion",headless:!0,embed:{needs:"neighbors",hint:"Click a node to add what it is linked to. A dashed ring means there is more: click it again"},clickAppliesToSelection:!0,params:[Z],onNodeClick:async(e,t)=>{const n=e.primaryObjectId??e.id,o=t.modifiers.shift;t.expandedIds.has(n)&&!t.partialExpandedIds.has(n)&&!o||j(e,t.expandLockedIds)||(t.captureUndo(),await t.expand(e,o?{force:!0}:void 0))},computePreview:(e,t)=>{const n=e.primaryObjectId??e.id;if(t.expandedIds.has(n)&&!t.partialExpandedIds.has(n)||j(e,t.expandLockedIds))return null;const o=new Set;for(const s of t.edges)s.source===e.id&&o.add(s.target),s.target===e.id&&o.add(s.source);return{kind:"will-expand",originIds:new Set([e.id]),neighborIds:o}}});const F=e=>e>0?e:1/0;function ee(e,t,n){if(!e)return[];const o=[];for(const s of e.nodes){const a=String(s.primaryObjectId??s.id);t.has(a)||(t.add(a),n(s)&&o.push(s))}return o}async function Le(e,t,n){const o=n.sample??((f,g)=>g>0&&g<f.length?f.slice(0,g):f),s=F(t.depth),a=F(t.breadth);let l=F(t.budget);const i=new Set(e.map(f=>String(f.primaryObjectId??f.id)));let c=0,p=0;if(t.mode==="bfs"){let f=e,g=1;for(;f.length>0&&g<=s&&l>0&&(n.shouldContinue?.()??!0);){const L=Math.min(a,l),v=L===1/0?f:o(f,L),N=await Promise.all(v.map(n.expand));c+=v.length,l-=v.length,p=g;const b=[];for(const T of N)b.push(...ee(T,i,n.isEligible));f=b,g+=1}return{expanded:c,levels:p}}const m=[];for(let f=e.length-1;f>=0;f--)m.push({n:e[f],d:1});const d=new Map;for(;m.length>0&&l>0&&(n.shouldContinue?.()??!0);){const{n:f,d:g}=m.pop();if(g>s||(d.get(g)??0)>=a)continue;const L=await n.expand(f);c+=1,l-=1,d.set(g,(d.get(g)??0)+1),g>p&&(p=g);const v=ee(L,i,n.isEligible);for(let N=v.length-1;N>=0;N--)m.push({n:v[N],d:g+1})}return{expanded:c,levels:p}}const xe=[{key:"spiderMode",label:"Order",type:"select",default:"bfs",options:[{value:"bfs",label:"Breadth-first"},{value:"dfs",label:"Depth-first"}]},{key:"spiderDepth",label:"Depth",type:"number",default:1,min:0,step:1},{key:"depthLimit",label:"Breadth",type:"number",default:0,min:0,step:1},{key:"spiderBudget",label:"Budget",type:"number",default:0,min:0,step:1},Z],Y=(e,t)=>{const n=Number(e);return Number.isFinite(n)&&n>=0?n:t},Ce=async(e,t)=>{const n=t.getParam("spiderMode")==="dfs"?"dfs":"bfs",o=e.primaryObjectId??e.id,s=!t.expandedIds.has(o)&&!j(e,t.expandLockedIds)?[e]:J(e.id,t.nodes,t.edges,t.expandedIds,t.expandLockedIds).targets;if(s.length===0)return;const a=new Set(t.expandedIds),l=t.expandLockedIds,i=Y(t.getParam("spiderBudget"),0),c=String(e.title??e.cluster_label??o),p=t.beginOperation({kind:n==="bfs"?"spider-bfs":"spider-dfs",label:`Spider (${n.toUpperCase()}) · ${c}`,originId:e.id,total:i>0?i:void 0});let m=0;t.captureUndo();try{await Le(s,{mode:n,depth:Y(t.getParam("spiderDepth"),1),breadth:Y(t.getParam("depthLimit"),0),budget:i},{expand:async d=>(a.add(String(d.primaryObjectId??d.id)),p.progress(++m),t.expand(d,{opId:p.id})),isEligible:d=>!a.has(String(d.primaryObjectId??d.id))&&!j(d,l)&&d.queryProfileId!=null,sample:ve,shouldContinue:()=>p.alive()})}finally{p.done()}},Ee=(e,t)=>{const n=e.primaryObjectId??e.id;if(!t.expandedIds.has(n)&&!j(e,t.expandLockedIds)){const a=new Set;for(const l of t.edges)l.source===e.id&&a.add(l.target),l.target===e.id&&a.add(l.source);return{kind:"will-expand",originIds:new Set([e.id]),neighborIds:a}}const{targets:o,pathIds:s}=J(e.id,t.nodes,t.edges,t.expandedIds,t.expandLockedIds);return o.length===0?null:{kind:"deep-expand-bfs",originIds:new Set([e.id]),targetIds:new Set(o.map(a=>a.id)),pathIds:s}};E("toolModes",{key:"deep-expand",hotkey:"x",priority:70,group:"explore",label:"Spider",icon:C["deep-expand"],hint:"Click a node to crawl its web — expands the node (or, if already expanded, the nearest un-expanded shell), then keeps expanding what the crawl pulls in, in the chosen Order. Depth = levels per click (1 = one wave, 0 = unbounded); Breadth = max expansions per level (0 = all, random sample); Budget = max total expansions per click (0 = unbounded). Fetch limit pages each expansion (#601)",relaySlow:!0,headless:!0,embed:{needs:"neighbors",hint:"Click a node to expand it, or if it is expanded, the nearest nodes that are not"},params:xe,onNodeClick:Ce,computePreview:Ee});function Oe(e,t){const n=new Map,o=new Set;for(const s of t)n.set(s.source,(n.get(s.source)??0)+1),n.set(s.target,(n.get(s.target)??0)+1);for(const s of t)s.source===e&&o.add(s.target),s.target===e&&o.add(s.source);return{degree:n,neighborIds:o}}function te(e,t,n){const{degree:o,neighborIds:s}=Oe(e,n);if(s.size===0)return{targetIds:new Set};const a=Math.min(...[...s].map(p=>o.get(p)??0)),l=new Set([...s].filter(p=>(o.get(p)??0)===a)),i=n.filter(p=>!l.has(p.source)&&!l.has(p.target)),c=new Map;for(const p of i)c.set(p.source,(c.get(p.source)??0)+1),c.set(p.target,(c.get(p.target)??0)+1);for(const p of t)!l.has(p.id)&&p.id!==e&&!c.has(p.id)&&l.add(p.id);return{targetIds:l}}E("toolModes",{key:"sweep",hotkey:"p",priority:48,group:"simplify",label:"Sweep",icon:C.sweep,hint:"Click a node to peel its lowest-degree neighbors — each click removes all neighbors tied for the current minimum degree, working inward until only the clicked node remains",headless:!0,embed:{hint:"Click a node to remove its least connected neighbors, a few at a time"},onNodeClick:(e,t)=>{const{targetIds:n}=te(e.id,t.nodes,t.edges);n.size!==0&&t.deleteNodes(t.nodes.filter(o=>n.has(o.id)))},computePreview:(e,t)=>{const{targetIds:n}=te(e.id,t.nodes,t.edges);return n.size===0?null:{kind:"contract",originIds:new Set([e.id]),targetIds:n}}});function Ne(e,t,n,o){const s=o.find(i=>K(i).includes(e.originId))?.id,a=new Map;for(const i of n)a.has(i.source)||a.set(i.source,new Set),a.has(i.target)||a.set(i.target,new Set),a.get(i.source).add(i.target),a.get(i.target).add(i.source);const l=new Set(t.map(i=>i.originId));return e.nodes.filter(i=>{const c=i.primaryObjectId??i.id;if(l.has(c)||!s)return!0;const p=o.find(d=>K(d).includes(i.id))?.id;return p?[...a.get(p)??new Set].some(d=>d!==s):!1})}function Pe(e,t,n){return[...e.slice(-49),t]}function je(e){return e.length===0?null:{snapshot:e[e.length-1],stack:e.slice(0,-1)}}function De(e){let t=0,n=!1;return{capture:()=>{if(t===0){e();return}n||(n=!0,e())},run:async o=>{t===0&&(n=!1),t++;try{return await o()}finally{t--}}}}function ne(e,t){return Object.create(e,{getParam:{value:n=>n in t?t[n]:e.getParam(n)}})}const D="embed",O=e=>JSON.stringify([e.source,e.target].sort());function Ae(e){const{neighbors:t}=e,n=new Map(e.nodes.map(r=>[r.id,r])),o=[],s=new Map,a=r=>{let u=s.get(r);if(!u){const{label:h,title:k}=n.get(r);u={id:r,title:k??h??r,_layerId:D,queryProfileId:t?D:null},s.set(r,u)}return u};let l=e.nodes.map(r=>r.id),i={expansions:[],deleted:new Set,cut:new Set},c=[],p=null,m=!0,d=!1,f=0;const g=new Set,L=new Set,v=new Set;let N=0,b;function T(){const r=new Set(l.filter(w=>!i.deleted.has(w)));for(const w of i.expansions)for(const S of w.nodes)r.add(S.id);const u=w=>r.has(w.source)&&r.has(w.target)&&!i.cut.has(O(w)),h=e.edges.filter(u),k=new Set(h.map(O));for(const w of i.expansions)for(const S of w.edges)!u(S)||k.has(O(S))||(k.add(O(S)),h.push(S));const I=new Map;for(const w of h)w.source!==w.target&&I.set(O(w),{source:w.source,target:w.target,_layerId:D});b={nodes:[...r].map(a),edges:[...I.values()],drawn:h}}T();function A(r,u=null){i={...i,...r},T(),e.changed(u)}const P=De(()=>{c=Pe(c,i)});async function $e(r,u){const h=r.id,k=()=>m&&!(u?.opId&&L.has(u.opId)),I=i.expansions.find(y=>y.originId===h);if(!t||g.has(h)||!k()||I&&!I.remaining&&!u?.force)return null;g.add(h),e.waiting();let w;try{w=await t(h,{shown:b.nodes.map(y=>y.id),known:[...n.keys()],limit:f})??{}}catch(y){return console.warn(`strata-g: ${h} was not expanded`,y),p=h,null}finally{g.delete(h),m&&e.waiting()}if(!k()||!b.nodes.some(y=>y.id===h))return null;for(const y of w.nodes??[])n.has(y.id)||n.set(y.id,y);o.push(...w.colorKey??[]);const S={nodes:(w.nodes??[]).map(y=>a(y.id)),edges:(w.edges??[]).map(y=>({...y,_layerId:D}))},_=i.expansions.find(y=>y.originId===h),G=[...new Set([..._?.nodes??[],...S.nodes])],B={originId:h,layerId:D,queryProfileId:D,nodes:G,edges:[..._?.edges??[],...S.edges],remaining:Math.max(0,Number(w.remaining)||0)},U=new Set(S.edges.map(O));return A({expansions:[...i.expansions.filter(y=>y!==_),B],cut:new Set([...i.cut].filter(y=>!U.has(y)))},h),B}const oe=r=>i.expansions.map(u=>({...u,nodes:u.nodes.filter(h=>!r.has(h.id)),edges:u.edges.filter(h=>!r.has(h.source)&&!r.has(h.target))})).filter(u=>u.nodes.length>0&&!r.has(u.originId)),M=r=>()=>{throw new Error(`an embedded graph can't ${r}`)};let se={shift:!1,alt:!1};const ae={get nodes(){return b.nodes},get edges(){return b.edges},get index(){return V(b.edges)},get expandedIds(){return new Set(i.expansions.map(r=>r.originId).filter(Boolean))},get partialExpandedIds(){return new Set(i.expansions.filter(r=>r.remaining>0).map(r=>r.originId))},get modifiers(){return se},selectedIds:new Set,expandLockedIds:new Set,selectionCombineMode:"replace",getNodePosition:()=>{},getParam:()=>{},captureUndo:P.capture,runWithUndoBatch:P.run,expand:$e,contract:r=>{const u=i.expansions.find(I=>I.originId===r.id);if(!u)return!1;P.capture();const h=i.expansions.filter(I=>I!==u),k=Ne(u,h,b.edges,b.nodes);return A({expansions:k.length?[...h,{...u,originId:"",nodes:k,remaining:0}]:h}),!0},contractNodes:r=>{const u=new Set(r.map(h=>h.id));P.capture(),A({expansions:oe(u)})},deleteNodes:r=>{const u=new Set(r.map(h=>h.id));P.capture(),A({expansions:oe(u),deleted:new Set([...i.deleted,...u])})},deleteEdge:(r,u)=>{P.capture(),A({cut:new Set([...i.cut,O({source:r,target:u})])})},beginOperation:()=>{const r=`op-${++N}`;return v.add(r),{id:r,alive:()=>m&&!L.has(r),progress:()=>{},done:()=>{v.delete(r),L.delete(r)}}},setExpandLocked:M("lock a node"),contractEdge:M("merge nodes"),contractInto:M("merge nodes"),unpackNode:M("unpack a node"),selectNodes:M("select nodes"),toggleFreeze:M("freeze a node"),tagNodes:M("annotate nodes"),addEdge:M("draw a link"),addNodeWithEdge:M("draw a node"),draftRecordEntry:M("draft an entry"),moveNodesToLayer:M("move nodes to a layer"),setLayerVisibility:M("hide a layer"),invertLayerVisibility:M("hide a layer"),dispatchToolClick:M("run a macro"),showDetails:()=>{},reheatPhysics:()=>{},activateLiveMetric:()=>{}},ie=({plugin:r,params:u})=>({...Object.fromEntries((r.params??[]).map(h=>[h.key,h.default])),...u});async function de(r,u,h,k){if(d||!m)return null;const I=b,w=c,S=ie(r);d=!0,f=Number(S[Q])||0,se={shift:!!k?.shift,alt:!!k?.alt},p=null;try{await P.run(async()=>{await u(ne(ae,S))})}finally{d=!1}const _=new Set(I.nodes),G=new Set(b.nodes),B=b.nodes.filter($=>!_.has($)).length,U=I.nodes.filter($=>!G.has($)).length,y=b.drawn.length-I.drawn.length,ce=B>0||U>0||y!==0;return ce||(c=w),{added:B,removed:U,links:y,remaining:i.expansions.find($=>$.originId===h)?.remaining??0,failed:p,changed:ce}}const le=r=>b.nodes.find(u=>u.id===r);return{click(r,u,h){const k=le(u);return de(r,I=>k&&r.plugin.onNodeClick?.(k,I),u,h)},clickEdge(r,u,h){return de(r,k=>r.plugin.onEdgeClick?.(u,h,k),null)},preview(r,u){const h=le(u);return h&&r.plugin.computePreview?.(h,ne(ae,ie(r)))||null},setBase(r){l=r,T()},seen:()=>({ids:b.nodes.map(r=>r.id),edges:b.drawn}),node:r=>n.get(r),colorKey:()=>o,pending:()=>[...g],unfinished:r=>g.has(r)||i.expansions.some(u=>u.originId===r&&u.remaining>0),canUndo:()=>c.length>0,undo(){const r=je(c);return!r||d?!1:(c=r.stack,A(r.snapshot),!0)},stop(){for(const r of v)L.add(r)},close(){m=!1}}}const Re={key:"cursor",label:"Cursor",hint:"Move the graph, and open what you click",icon:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3l13 8.5-5.7 1.2 3.2 6-2.6 1.4-3.2-6L6 18z"/></svg>'},Te={key:"undo",label:"Undo",hint:"Take back the last change a tool made",icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>'},_e=e=>({key:e.key,label:e.label,hint:e.embed.hint,icon:e.icon,plugin:e}),re=()=>[...ye("toolModes").filter(e=>e.embed).sort((e,t)=>(t.priority??0)-(e.priority??0)).map(_e),Te];function Be(e,t,n){const o=re(),s=[];for(const a of e){const{key:l,params:i}=typeof a=="string"?{key:a,params:void 0}:a,c=o.find(m=>m.key===l),p=Object.keys(i??{}).find(m=>!c?.plugin?.params?.some(d=>d.key===m));c?c.plugin?.embed?.needs==="neighbors"&&!t?n(`the tool "${l}" needs a neighbors function on the element`):p!==void 0?n(`the tool "${l}" has no parameter "${p}"`):s.some(m=>m.key===l)||s.push({...c,params:i}):n(`an embedded graph has no tool "${l}"; it can have ${o.map(m=>m.key).join(", ")}`)}return s.some(a=>a.plugin)?[Re,...s]:[]}return R.available=re,R.createHost=Ae,R.toolsFor=Be,Object.defineProperty(R,Symbol.toStringTag,{value:"Module"}),R}({});

  // One box for the whole graph, kept inside 'stage': the element clips what
  // leaves it, and the page around it may too.
  function buildTip(stage) {
    var box = document.createElement("div"), heading = document.createElement("b"), body = document.createElement("span");
    box.className = "tip";
    box.id = "strata-tip";
    box.setAttribute("role", "tooltip");
    box.hidden = true;
    box.appendChild(heading);
    box.appendChild(body);
    stage.appendChild(box);
    var on = null;

    // By 'at' ({ left, top, right, bottom } in the stage), on the side asked
    // for if there is room there, and on the other if not.
    function place(at, above) {
      var gap = 6, w = box.offsetWidth, h = box.offsetHeight;
      var over = at.top - gap - h, under = at.bottom + gap;
      var fitsOver = over >= 4, fitsUnder = under + h <= stage.clientHeight - 4;
      var y = (above ? fitsOver || !fitsUnder : fitsOver && !fitsUnder) ? over : under;
      var x = (at.left + at.right - w) / 2;
      box.style.left = Math.max(4, Math.min(x, stage.clientWidth - w - 4)) + "px";
      box.style.top = Math.max(4, Math.min(y, stage.clientHeight - h - 4)) + "px";
    }
    function show(name, text, at, above) {
      heading.textContent = name || "";
      heading.hidden = !name;
      body.textContent = text || "";
      box.hidden = false;
      place(at, above);
    }
    function hide() {
      if (on) on.removeAttribute("aria-describedby");
      on = null;
      box.hidden = true;
    }
    // A button named 'name', which is for 'text'. A finger has no hover, and
    // its tap is the button's.
    function explain(button, name, text) {
      button.setAttribute("aria-label", name);
      function say() {
        hide();
        var b = button.getBoundingClientRect(), s = stage.getBoundingClientRect();
        show(name, text, { left: b.left - s.left, right: b.right - s.left, top: b.top - s.top, bottom: b.bottom - s.top }, false);
        on = button;
        button.setAttribute("aria-describedby", box.id);
      }
      function leave() { if (on === button) hide(); }
      button.addEventListener("pointerenter", function (ev) { if (ev.pointerType !== "touch") say(); });
      button.addEventListener("pointerleave", leave);
      button.addEventListener("pointerdown", leave);
      button.addEventListener("focus", function () { if (button.matches(":focus-visible")) say(); });
      button.addEventListener("blur", leave);
      button.addEventListener("keydown", function (ev) { if (ev.key === "Escape") leave(); });
    }
    return { show: show, hide: hide, explain: explain };
  }

  // A button for each tool and a line that says what the last click did.
  function buildTools(tools, use, tip) {
    var box = document.createElement("div"), group = document.createElement("div"), said = document.createElement("p");
    box.className = "tools";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Tools");
    said.setAttribute("role", "status");
    var buttons = tools.map(function (tool) {
      var button = document.createElement("button");
      button.type = "button";
      tip.explain(button, tool.label, tool.hint);
      // Parsed, as making an SVG element takes the namespace's address, and a
      // file that names no address needs no one to check what it is for.
      var svg = new DOMParser().parseFromString(tool.icon, "text/html").querySelector("svg");
      svg.setAttribute("aria-hidden", "true");
      button.appendChild(svg);
      button.addEventListener("click", function () { use(tool.key); });
      group.appendChild(button);
      return button;
    });
    box.appendChild(group);
    box.appendChild(said);
    return {
      box: box,
      // Undo is done and not held, so it is pressed by nothing.
      show: function (key, canUndo) {
        buttons.forEach(function (b, i) {
          if (tools[i].key === "undo") b.disabled = !canUndo;
          else b.setAttribute("aria-pressed", String(tools[i].key === key));
        });
      },
      say: function (text) { said.textContent = text; }
    };
  }

  // What a click with a tool came to, in a few words.
  function outcomeOf(done, name, asked) {
    if (done.failed !== null && !done.changed) return "Couldn't look up " + name(done.failed);
    var said = [];
    if (done.added) said.push(done.added + " added");
    if (done.removed) said.push(done.removed + " removed");
    if (!said.length && done.links) said.push(Math.abs(done.links) + (Math.abs(done.links) === 1 ? " link" : " links") + (done.links > 0 ? " added" : " removed"));
    if (done.remaining && asked) said.push(done.remaining + " more: click again");
    return said.join(", ") || (asked ? "Nothing more to add" : "Nothing changed");
  }

  // The nodes a tool says a click on one would touch, and which it would remove.
  var REMOVES = ["contract", "will-collapse", "blow-leaves"];
  function foreseenIn(preview) {
    var touched = new Set(), removed = new Set();
    ["originIds", "neighborIds", "pathIds", "targetIds"].forEach(function (key) {
      (preview[key] || []).forEach(function (id) {
        touched.add(id);
        if (key !== "originIds" && REMOVES.indexOf(preview.kind) !== -1) removed.add(id);
      });
    });
    return { touched: touched, removed: removed };
  }

  // Gives each of 'fresh' the free place nearest the one it came from, and moves
  // nothing that has one: a graph that shifted under a click would lose its
  // reader. One that was here before goes back if its place is still free.
  // box(n) is half the width and height to keep clear, in the graph's units.
  function placeNear(fresh, from, had, placed, box) {
    var taken = placed.map(function (n) { return [n.x, n.y].concat(box(n)); });
    var turns = new Map();
    fresh.forEach(function (n) {
      var own = box(n), origin = from(n), x = n.x, y = n.y;
      function free() {
        return !taken.some(function (t) { return Math.abs(t[0] - x) < t[2] + own[0] && Math.abs(t[1] - y) < t[3] + own[1]; });
      }
      if (!had(n) || !free()) {
        // Outward along a spiral, going on from where the last one fitted: what
        // was full for it is as good as full for this one.
        var turn = turns.get(origin) || 0;
        for (var tries = 0; tries < 20000; tries++) {
          turn++;
          var out = own[1] * 1.1 * Math.sqrt(turn);
          x = origin.x + Math.cos(turn * 2.399963) * out * 1.4;
          y = origin.y + Math.sin(turn * 2.399963) * out;
          if (free()) break;
        }
        turns.set(origin, turn);
      }
      n.x = x;
      n.y = y;
      taken.push([x, y].concat(own));
    });
  }

  function buildShell(root, data) {
    var style = document.createElement("style");
    style.textContent = STYLE;
    root.appendChild(style);

    var wrap = document.createElement("div");
    wrap.className = "wrap";
    wrap.style.setProperty("--strata-bg", data.background);
    wrap.style.setProperty("--strata-fg", data.labelColor);

    var stage = document.createElement("div");
    stage.className = "stage";
    var canvas = document.createElement("canvas");
    stage.appendChild(canvas);

    var controls = document.createElement("div");
    controls.className = "controls";
    var fitBtn = document.createElement("button");
    fitBtn.type = "button";
    fitBtn.textContent = "Fit";
    var clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.textContent = "Clear";
    controls.appendChild(fitBtn);
    // Clear empties the search and the selection's details: with neither
    // there is nothing for it to do.
    if (has(data, "search") || has(data, "details")) controls.appendChild(clearBtn);
    stage.appendChild(controls);

    var panel = document.createElement("aside");
    panel.className = "panel";
    var title = document.createElement("h1");
    title.textContent = data.title || "Graph";
    var counts = document.createElement("p");
    counts.className = "counts muted";
    counts.textContent = data.nodes.length.toLocaleString() + " nodes / " +
      data.edges.length.toLocaleString() + " edges";
    var search = document.createElement("input");
    search.type = "search";
    search.placeholder = "Search labels...";
    search.setAttribute("aria-label", "Search labels");
    search.autocomplete = "off";
    search.spellcheck = false;
    var hits = document.createElement("ul");
    hits.className = "hits";
    hits.setAttribute("aria-label", "Search results");
    var detail = document.createElement("div");
    detail.className = "detail";

    // Edge-colour legend. Present only when the export names its relations —
    // a typed record graph does; a data graph coloured by depth or weight has
    // nothing to list, and an unlabelled swatch row would be noise.
    var legend = null;
    if (data.legend && data.legend.length) {
      legend = document.createElement("ul");
      legend.className = "legend";
      legend.setAttribute("aria-label", "Edge relations");
      data.legend.forEach(function (entry) {
        var li = document.createElement("li");
        var swatch = document.createElement("span");
        swatch.className = "swatch";
        swatch.style.background = entry.color;
        li.appendChild(swatch);
        var text = document.createElement("span");
        text.textContent = entry.label;
        li.appendChild(text);
        legend.appendChild(li);
      });
    }
    var tip = buildTip(stage);
    var options = buildOptions(data.controls, tip);
    if (options) stage.appendChild(options.box);
    var key = document.createElement("div");
    key.className = "key";
    key.hidden = true;
    stage.appendChild(key);
    // bare: the picture alone, for a page that already says what this graph is
    // of. The parts are still built, so nothing below asks whether they exist.
    if (data.bare) wrap.className = "wrap bare";
    if (data.bare || !has(data, "buttons")) controls.remove();
    panel.appendChild(title);
    panel.appendChild(counts);
    if (has(data, "search")) {
      panel.appendChild(search);
      panel.appendChild(hits);
    }
    if (legend) panel.appendChild(legend);
    if (has(data, "details")) panel.appendChild(detail);

    wrap.appendChild(stage);
    // A title and two counts are not worth a panel of their own.
    if (!data.bare && (has(data, "search") || has(data, "details") || legend)) wrap.appendChild(panel);
    root.appendChild(wrap);
    return { wrap: wrap, canvas: canvas, search: search, hits: hits,
             detail: detail, fitBtn: fitBtn, clearBtn: clearBtn, options: options, key: key, counts: counts, tip: tip };
  }

  // What a control may set, and nothing else: the data island is hand-editable
  // and other producers write it, so an unknown name is skipped, not obeyed.
  var SETTINGS = ["nodeLimit", "labelLength", "labelThreshold", "nodeScale", "edgeWidthScale", "edgeOpacityScale", "edgeCurvature"];

  // The settings read from a column: a list to pick from instead of a slider.
  var CHOICES = ["shapeBy"];
  function usableControl(c) {
    if (CHOICES.indexOf(c.sets) !== -1) return Array.isArray(c.options) && c.options.length > 0;
    return SETTINGS.indexOf(c.sets) !== -1 && [c.min, c.max, c.value].every(Number.isFinite);
  }

  // The options menu: a row for each control the export carries. Null
  // when it carries none, so there is no button that opens nothing.
  function buildOptions(controls, tip) {
    var usable = (controls || []).filter(usableControl);
    if (!usable.length) return null;

    var box = document.createElement("div");
    box.className = "options";
    var button = document.createElement("button");
    button.type = "button";
    button.className = "gear";
    tip.explain(button, "Options", "Change what the graph shows and how it is drawn");
    button.appendChild(document.createElement("span"));
    button.setAttribute("aria-expanded", "false");
    var menu = document.createElement("div");
    menu.className = "menu";
    menu.hidden = true;
    menu.setAttribute("role", "group");
    menu.setAttribute("aria-label", "Graph options");

    var rows = usable.map(function (c) {
      var label = document.createElement("label");
      var name = document.createElement("span");
      name.textContent = c.label;
      if (CHOICES.indexOf(c.sets) !== -1) {
        var pick = document.createElement("select");
        pick.setAttribute("aria-label", c.label);
        [{ value: "", label: "None" }].concat(c.options).forEach(function (o) {
          var option = document.createElement("option");
          option.value = o.value;
          option.textContent = o.label || o.value;
          pick.appendChild(option);
        });
        label.appendChild(name);
        label.appendChild(pick);
        menu.appendChild(label);
        return { control: c, input: pick, read: function () { return pick.value || null; }, show: function (v) { pick.value = v || ""; } };
      }
      var shown = document.createElement("output");
      var range = document.createElement("input");
      range.type = "range";
      range.min = c.min;
      range.max = c.max;
      range.step = c.step || "any";
      range.setAttribute("aria-label", c.label);
      label.appendChild(name);
      label.appendChild(shown);
      label.appendChild(range);
      menu.appendChild(label);
      // The value, not range.value: a start value between two steps is what
      // the graph is drawn with, and the slider rounds it.
      return { control: c, input: range, read: function () { return Number(range.value); }, show: function (v) { range.value = v; shown.textContent = v + (c.unit || ""); } };
    });
    var reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = "Reset";
    menu.appendChild(reset);

    function open(on) {
      menu.hidden = !on;
      button.setAttribute("aria-expanded", String(on));
    }
    button.addEventListener("click", function () { open(menu.hidden); });
    box.addEventListener("keydown", function (ev) {
      if (ev.key !== "Escape" || menu.hidden) return;
      open(false);
      button.focus();
    });
    box.appendChild(button);
    box.appendChild(menu);
    return { box: box, rows: rows, reset: reset };
  }

  // graph/labelTruncate.ts's cut, for a viewer that imports nothing: the mark
  // is inside the budget, and a surrogate pair is never halved.
  function cutLabel(label, most) {
    var limit = Math.max(1, Math.floor(most));
    if (label.length <= limit) return label;
    var cut = limit - 1, at = label.charCodeAt(cut);
    if (cut > 0 && at >= 0xdc00 && at <= 0xdfff) cut -= 1;
    return label.slice(0, cut).trimEnd() + "…";
  }

  // graph/nodeShapes.ts's marks, for a viewer that imports nothing: a shape in
  // a colour for each value, no two alike until they run out.
  // viewerMarks.test.ts checks the two say the same.
  var SHAPES = ["square", "triangle", "diamond", "cross", "hexagon"];
  var MARK_COLORS = ["#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f", "#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#8a8478"];
  var MARK_GAP = 3;
  function hashUnit(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    var x = ((h >>> 0) * 0.6180339887498949) % 1;
    return x < 0 ? x + 1 : x;
  }
  function assignMarks(values) {
    var places = SHAPES.length * MARK_COLORS.length, taken = new Set(), out = new Map();
    Array.from(new Set(values)).sort().forEach(function (value) {
      var at = Math.floor(hashUnit(value) * places);
      if (taken.size < places) while (taken.has(at)) at = (at + 1) % places;
      taken.add(at);
      out.set(value, { shape: SHAPES[at % SHAPES.length], color: MARK_COLORS[Math.floor(at / SHAPES.length)] });
    });
    return out;
  }
  function traceMark(ctx, shape, x, y, r) {
    var points = {
      square: [[-r, -r], [r, -r], [r, r], [-r, r]],
      triangle: [[0, -r], [r * 0.866, r / 2], [-r * 0.866, r / 2]],
      diamond: [[0, -r], [r, 0], [0, r], [-r, 0]],
      hexagon: [0, 1, 2, 3, 4, 5].map(function (i) {
        var a = (Math.PI / 3) * i - Math.PI / 2;
        return [r * Math.cos(a), r * Math.sin(a)];
      })
    }[shape];
    ctx.beginPath();
    if (points) {
      points.forEach(function (p, i) { ctx[i ? "lineTo" : "moveTo"](x + p[0], y + p[1]); });
      ctx.closePath();
    } else {
      ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r);
      ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
    }
  }

  // Mount one graph into 'root' (a shadow root). Returns a handle; nothing is
  // written to any global from in here — the caller decides what to publish.
  function mount(root, data, host) {
    // Copies: a node is given its place here, and the page may render the same
    // data again at another size. 'made' has them by id, and those a tool brings.
    var made = new Map();
    function drawn(n) {
      if (!made.has(n.id)) made.set(n.id, Object.assign({}, n));
      return made.get(n.id);
    }
    var all = data.nodes.map(drawn), edges = data.edges;
    // The tools (ADR-260). With any, what is on the graph is their host's
    // to say; without, it is the data. The page answers for a node's neighbours
    // through a function it gives the element before its data:
    //
    //   element.neighbors = async (id, { shown, known, limit }) =>
    //     ({ nodes, edges, colorKey: entries, remaining })
    var asks = host && typeof host.neighbors === "function";
    var offered = StrataTools.toolsFor(data.tools || [], asks, function (why) { console.error("strata-g: " + why); });
    var graph = offered.length ? StrataTools.createHost({
      nodes: data.nodes, edges: data.edges, changed: changed, waiting: waiting,
      neighbors: asks ? function (id, request) { return host.neighbors(id, request); } : undefined
    }) : null;
    // What is shown of them, by id, and who is linked to whom among it. An
    // edge to a node that isn't shown is skipped wherever edges are read.
    var nodes, byId, neighbours;
    // The data's order is its ranking: a limit keeps the first so many, and
    // whatever is pinned besides. What a tool brought is shown whatever the limit.
    function limitTo(most) {
      var left = most;
      nodes = all.filter(function (n) { return n.pinned || left-- > 0; });
      if (graph) {
        graph.setBase(ids(nodes));
        var seen = graph.seen();
        nodes = seen.ids.map(function (id) { return drawn(graph.node(id)); });
        edges = seen.edges;
      }
      byId = {};
      neighbours = {};
      nodes.forEach(function (n, i) { n.i = i; byId[n.id] = n; neighbours[n.id] = {}; });
      edges.forEach(function (e) {
        if (!byId[e.source] || !byId[e.target]) return;
        neighbours[e.source][e.target] = true;
        neighbours[e.target][e.source] = true;
      });
    }

    var el = buildShell(root, data);
    var canvas = el.canvas;
    var ctx = canvas.getContext("2d");
    var camera = { x: 0, y: 0, scale: 1 };
    // The scale "Fit" landed on, and how authored sizes map to pixels there.
    // Neither the coordinate span nor the size values have a fixed relationship
    // to pixels: positions come from a force layout and span 50 units or 5000,
    // sizes come from a Size-by binding and reach the tens. Radius as
    // size x scale therefore gives anything from invisible dots to one node
    // filling the frame. So fit sets the scale, sizeUnit caps the widest node,
    // and zooming scales both from there.
    // 'spread' is how many frames across a graph arranged here is. One that
    // needs several is seen whole at a distance: smaller, and with the labels
    // there is room for. Zooming in brings the rest.
    var baseScale = 1, sizeUnit = 1, spread = 1, grown = false;
    var MAX_NODE_FRACTION = 0.055;
    var LABEL_FONT = "12px ui-sans-serif, system-ui, sans-serif";
    var hovered = null, selected = null, dpr = 1, drawnLabels = [];
    // The buttons, the tool in hand, and the clicks made with one, in order.
    var tools = null, tool = "cursor", clicks = [], asked = false, gone = false;
    // What the tool in hand would do to the node under the pointer, if it can
    // tell, and the link under it, if the tool is for links.
    var foreseen = null, overEdge = null;
    // True while the camera is where fit() put it, so a change to what has to
    // fit may refit without taking away a view someone moved to.
    var atFit = false;

    // What the controls start at and are set to. A setting no control carries
    // is absent from both, and the graph is drawn as if controls didn't exist.
    var start = {}, now = {};
    if (el.options) el.options.rows.forEach(function (row) {
      var value = row.control.value;
      if (row.control.options && !row.control.options.some(function (o) { return o.value === value; })) value = null;
      start[row.control.sets] = now[row.control.sets] = value;
      row.show(value);
    });
    function setting(name, fallback) { return name in now ? now[name] : fallback; }
    limitTo(setting("nodeLimit", Infinity));

    // The marks in force: one for each value of the picked column in this
    // graph. 'lit' says which nodes the pointer's entry in the key is about.
    var marks = new Map(), lit = null;
    function valuesOf(n) {
      var held = now.shapeBy && n.values ? n.values[now.shapeBy] : null;
      return Array.isArray(held) ? held.map(String) : [];
    }
    // How far a node's marks reach past its disc.
    function markReach(n) { return MARK_GAP * valuesOf(n).length; }
    function assign() {
      lit = null;
      // Dealt over every node, so a value keeps its mark as nodes come and go,
      // unless that is more values than there are marks. Listed if shown.
      var held = new Set([].concat.apply([], nodes.map(valuesOf)));
      var ever = new Set([].concat.apply([], Array.from(made.values()).map(valuesOf)));
      marks = assignMarks(Array.from(ever.size > SHAPES.length * MARK_COLORS.length ? held : ever));
      marks.forEach(function (mark, value) { if (!held.has(value)) marks.delete(value); });
      el.key.textContent = "";
      var colors = data.colorKey;
      if (colors && Array.isArray(colors.entries)) keyList(colors.label, shownColors(colors.entries.concat(graph ? graph.colorKey() : [])).map(function (entry) {
        return { label: entry.label,
                 paint: function (pen) { pen.fillStyle = entry.color; pen.beginPath(); pen.arc(14, 14, 9, 0, Math.PI * 2); pen.fill(); },
                 has: function (n) { return n.color === entry.color; } };
      }));
      if (marks.size) markKey();
      el.key.hidden = !el.key.firstChild;
    }
    // The entries about a node that is shown, those in one colour made one.
    function shownColors(entries) {
      var by = new Map();
      entries.forEach(function (entry) {
        if (Array.isArray(entry.nodes) && !entry.nodes.some(function (id) { return byId[id]; })) return;
        var labels = by.get(entry.color) || [];
        if (labels.indexOf(entry.label) === -1) by.set(entry.color, labels.concat(entry.label));
      });
      return Array.from(by, function (one) { return { color: one[0], label: one[1].join(", ") }; });
    }
    function markKey() {
      var control = el.options.rows.filter(function (row) { return row.control.sets === "shapeBy"; })[0].control;
      var option = control.options.filter(function (o) { return o.value === now.shapeBy; })[0];
      if (option.key === false) return;
      var names = new Map(Object.entries(option.names || {}));
      keyList(option.label || option.value, Array.from(marks, function (one) {
        return { label: names.get(one[0]) || one[0],
                 paint: function (pen) { pen.strokeStyle = one[1].color; pen.lineWidth = 3; traceMark(pen, one[1].shape, 14, 14, 9); pen.stroke(); },
                 has: function (n) { return valuesOf(n).indexOf(one[0]) !== -1; } };
      }));
    }
    // One list in the key: what it is of, then each entry and what it stands for.
    function keyList(label, entries) {
      if (!entries.length) return;
      var ul = document.createElement("ul");
      if (label) {
        var of = document.createElement("li");
        of.className = "of";
        of.textContent = label;
        ul.setAttribute("aria-label", label);
        ul.appendChild(of);
      }
      entries.forEach(function (entry) {
        var li = document.createElement("li"), drawn = document.createElement("canvas"), text = document.createElement("span");
        drawn.width = drawn.height = 28;
        entry.paint(drawn.getContext("2d"));
        text.textContent = entry.label;
        li.appendChild(drawn);
        li.appendChild(text);
        li.addEventListener("pointerenter", function () { lit = entry.has; draw(); });
        li.addEventListener("pointerleave", function () { lit = null; draw(); });
        ul.appendChild(li);
      });
      el.key.appendChild(ul);
    }

    // The name a node is found and inspected by: whole, whatever it is cut to.
    function nameOf(n) {
      return n.fullLabel ? n.fullLabel + (n.labelSuffix || "") : n.label || n.id;
    }
    function labelOf(n) {
      if (!("labelLength" in now) || !n.label) return n.label;
      var suffix = n.labelSuffix || "";
      var whole = n.fullLabel || n.label;
      return cutLabel(whole, now.labelLength) + suffix;
    }

    // An edge's own opacity is the last two digits of #rrggbbaa.
    function edgeOpacity(color) {
      return color.length === 9 && color.charAt(0) === "#" ? parseInt(color.slice(7), 16) / 255 : 1;
    }

    function width() { return canvas.clientWidth; }
    function height() { return canvas.clientHeight; }

    function resize() {
      // The narrow switch reads the ELEMENT, not the viewport.
      el.wrap.classList.toggle("narrow", (host ? host.clientWidth : width()) < 640);
      dpr = window.devicePixelRatio || 1;
      el.wrap.style.setProperty("--strata-h", height() + "px");
      canvas.width = Math.max(1, Math.floor(width() * dpr));
      canvas.height = Math.max(1, Math.floor(height() * dpr));
      if (arrangeIfNeeded()) fit(); else draw();
    }

    function toScreen(n) {
      return {
        x: (n.x - camera.x) * camera.scale + width() / 2,
        y: (n.y - camera.y) * camera.scale + height() / 2
      };
    }

    function unitFor(maxSize) {
      var cap = MAX_NODE_FRACTION * Math.min(width(), height());
      return maxSize > 0 ? Math.min(1, cap / maxSize) : 1;
    }

    // What fitting leaves clear, across and down. The bounding box is of node
    // CENTRES, so the margin must cover the widest node's radius as well as the
    // breathing room — in pixels, which is what a node's radius is at the
    // fitted scale.
    function margins(maxSize) {
      var reach = nodes.reduce(function (most, n) { return Math.max(most, markReach(n)); }, 0);
      var margin = 24 + reach + maxSize * unitFor(maxSize) * setting("nodeScale", 1), side = margin;
      // A bare graph is small and its labels are most of what it says, so the
      // widest one is kept inside the frame too. They sit under their nodes.
      if (data.bare) {
        ctx.font = LABEL_FONT;
        nodes.forEach(function (n) { side = Math.max(side, ctx.measureText(labelOf(n) || "").width / 2 + 6); });
      }
      return [side, margin];
    }

    // One node without a position means the layout was left out. Positions are
    // not mixed: half a layout is no layout. An element that is not shown yet
    // has no size to arrange for, so its graph waits until it does.
    var placeless = !all.every(function (n) { return Number.isFinite(n.x) && Number.isFinite(n.y); });
    var unplaced = placeless, arranged = 0;
    if (unplaced) all.forEach(function (n) { n.x = 0; n.y = 0; });
    function arrangeIfNeeded() {
      if (!unplaced || !width() || !height()) return false;
      unplaced = false;
      var maxSize = nodes.reduce(function (most, n) { return Math.max(most, n.size); }, 0), unit = unitFor(maxSize);
      ctx.font = LABEL_FONT;
      spread = arrange(nodes, edges, byId, width(), height(), roomFor(unit), margins(maxSize));
      grown = false;
      arranged++;
      nodes.forEach(function (n) { n.placed = arranged; });
      return true;
    }
    // Half the width and height a node needs, in pixels where it is full size.
    function roomFor(unit) {
      return function (n) {
        var r = Math.max(1.5, n.size * unit * setting("nodeScale", 1)) + 3 + markReach(n);
        // A bare graph shows every label, under its node.
        if (!data.bare) return [r, r];
        return [Math.max(r, ctx.measureText(labelOf(n) || "").width / 2 + 4), r + 6];
      };
    }

    function fit() {
      atFit = true;
      if (!nodes.length) { camera = { x: 0, y: 0, scale: 1 }; baseScale = 1; draw(); return; }
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxSize = 0;
      nodes.forEach(function (n) {
        if (n.x < minX) minX = n.x;
        if (n.x > maxX) maxX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.y > maxY) maxY = n.y;
        if (n.size > maxSize) maxSize = n.size;
      });
      camera.x = (minX + maxX) / 2;
      camera.y = (minY + maxY) / 2;
      var edge = margins(maxSize), side = edge[0], margin = edge[1];
      var spanX = maxX - minX, spanY = maxY - minY;
      var scale = Math.min(
        (width() - side * 2) / Math.max(spanX, 1e-6),
        (height() - margin * 2) / Math.max(spanY, 1e-6)
      );
      // One node (or a degenerate row/column) has no extent to fit to; scale 1
      // draws it at its authored size rather than at infinity.
      if (!isFinite(scale) || scale <= 0 || (spanX < 1e-6 && spanY < 1e-6)) scale = 1;
      camera.scale = scale;
      baseScale = scale;
      // Past what it was arranged in, a graph is as many frames across as it
      // has to be shrunk to be seen whole.
      if (grown && placeless) spread = Math.max(1, 1 / scale);
      sizeUnit = unitFor(maxSize) / spread;
      draw();
    }

    function zoomFactor() { return camera.scale / baseScale; }
    function nodeRadius(n) { return Math.max(1.5, n.size * sizeUnit * zoomFactor() * setting("nodeScale", 1)); }

    function dimmed(id) {
      if (lit !== null) return !lit(byId[id]);
      if (foreseen) return !foreseen.touched.has(id);
      if (hovered === null) return false;
      return id !== hovered && !neighbours[hovered][id];
    }

    function bendOf(edge) { return (edge.curvature || 0) + setting("edgeCurvature", 0) - (start.edgeCurvature || 0); }
    // The nearest link within a few pixels of a point, along the line drawn.
    function edgeAt(sx, sy) {
      var best = null, least = 6;
      edges.forEach(function (e) {
        if (!byId[e.source] || !byId[e.target]) return;
        var a = toScreen(byId[e.source]), b = toScreen(byId[e.target]), bend = bendOf(e);
        var cx = (a.x + b.x) / 2 - (b.y - a.y) * bend, cy = (a.y + b.y) / 2 + (b.x - a.x) * bend, was = a;
        for (var k = 1, steps = bend ? 16 : 1; k <= steps; k++) {
          var t = k / steps, u = 1 - t;
          var is = { x: u * u * a.x + 2 * u * t * cx + t * t * b.x, y: u * u * a.y + 2 * u * t * cy + t * t * b.y };
          var dx = is.x - was.x, dy = is.y - was.y, along = ((sx - was.x) * dx + (sy - was.y) * dy) / (dx * dx + dy * dy || 1);
          along = Math.max(0, Math.min(1, along));
          var off = Math.hypot(was.x + along * dx - sx, was.y + along * dy - sy);
          if (off < least) { least = off; best = e; }
          was = is;
        }
      });
      return best;
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width(), height());

      for (var e = 0; e < edges.length; e++) {
        var edge = edges[e];
        var s = byId[edge.source], t = byId[edge.target];
        if (!s || !t) continue;
        var faded = dimmed(edge.source) && dimmed(edge.target);
        var a = toScreen(s), b = toScreen(t);
        // Full alpha for a normal edge: the resolved colour ALREADY carries the
        // layer's edge opacity (these arrive as #rrggbbaa), so a second
        // multiplier draws them fainter than the app does.
        ctx.globalAlpha = faded ? 0.12 : 1;
        ctx.strokeStyle = edge.color;
        if ("edgeOpacityScale" in now) {
          var own = edgeOpacity(edge.color);
          if (own < 1) ctx.strokeStyle = edge.color.slice(0, 7);
          ctx.globalAlpha *= Math.min(1, own * now.edgeOpacityScale);
        }
        ctx.lineWidth = Math.max(0.5, edge.size * Math.max(sizeUnit, 0.35) * zoomFactor()) * setting("edgeWidthScale", 1) * (edge === overEdge ? 3 : 1);
        // Added rather than multiplied: straight edges are the default, and
        // no multiple of 0 bends them.
        var bend = bendOf(edge);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        if (bend) {
          var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          var dx = b.x - a.x, dy = b.y - a.y;
          ctx.quadraticCurveTo(mx - dy * bend, my + dx * bend, b.x, b.y);
        } else {
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
        if (edge.directed) {
          var ang = Math.atan2(b.y - a.y, b.x - a.x);
          var r = nodeRadius(t) + 1;
          var tipX = b.x - Math.cos(ang) * r, tipY = b.y - Math.sin(ang) * r;
          var head = Math.max(4, ctx.lineWidth * 3);
          ctx.fillStyle = ctx.strokeStyle;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX - Math.cos(ang - 0.4) * head, tipY - Math.sin(ang - 0.4) * head);
          ctx.lineTo(tipX - Math.cos(ang + 0.4) * head, tipY - Math.sin(ang + 0.4) * head);
          ctx.closePath();
          ctx.fill();
        }
      }

      // The session's own rule where the control for it is carried. Without it,
      // what this viewer has always done.
      function labelShows(r) { return "labelThreshold" in now ? r >= now.labelThreshold : data.bare || r > 6; }
      var labelled = [];
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i], p = toScreen(n), r = nodeRadius(n);
        if (p.x < -r || p.y < -r || p.x > width() + r || p.y > height() + r) continue;
        var isDim = dimmed(n.id);
        ctx.globalAlpha = isDim ? 0.15 : 1;
        ctx.fillStyle = n.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        if (n.id === selected || n.id === hovered) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = data.labelColor;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        valuesOf(n).forEach(function (value, k) {
          var mark = marks.get(value);
          traceMark(ctx, mark.shape, p.x, p.y, r + MARK_GAP * (k + 1));
          ctx.strokeStyle = mark.color;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
        if (graph && graph.unfinished(n.id)) {
          // Dashed: there is more to it than is shown, as in the app.
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + markReach(n) + 3.5, 0, Math.PI * 2);
          ctx.strokeStyle = data.labelColor;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (foreseen && foreseen.removed.has(n.id)) {
          // Struck out: a click would take it off.
          var arm = r + 4;
          ctx.beginPath();
          ctx.moveTo(p.x - arm, p.y - arm); ctx.lineTo(p.x + arm, p.y + arm);
          ctx.moveTo(p.x + arm, p.y - arm); ctx.lineTo(p.x - arm, p.y + arm);
          ctx.strokeStyle = data.labelColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        if (!isDim && n.label && (labelShows(r) || n.id === hovered || n.id === selected)) {
          labelled.push({ n: n, p: p, r: r + markReach(n) });
        }
      }

      ctx.globalAlpha = 1;
      ctx.font = LABEL_FONT;
      ctx.textAlign = data.bare ? "center" : "left";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      if (spread > 1) {
        // First come, first drawn: the one pointed at, then in the data's order.
        var first = labelled.filter(function (it) { return it.n.id === hovered || it.n.id === selected; });
        var taken = [];
        labelled = first.concat(labelled.filter(function (it) { return first.indexOf(it) === -1; })).filter(function (it) {
          var wide = ctx.measureText(labelOf(it.n)).width, left = data.bare ? it.p.x - wide / 2 : it.p.x + it.r + 4;
          var y = data.bare ? it.p.y + it.r + 9 : it.p.y;
          if (taken.some(function (t) { return left < t[1] && left + wide > t[0] && Math.abs(y - t[2]) < 14; })) return false;
          taken.push([left, left + wide, y]);
          return true;
        });
      }
      drawnLabels = labelled.map(function (it) { return it.n.id; });
      for (var l = 0; l < labelled.length; l++) {
        var item = labelled[l];
        ctx.lineWidth = 3;
        ctx.strokeStyle = data.background;
        var lx = data.bare ? item.p.x : item.p.x + item.r + 4;
        var ly = data.bare ? item.p.y + item.r + 9 : item.p.y;
        var text = labelOf(item.n);
        ctx.strokeText(text, lx, ly);
        ctx.fillStyle = data.labelColor;
        ctx.fillText(text, lx, ly);
      }
    }

    function nodeAt(px, py) {
      for (var i = nodes.length - 1; i >= 0; i--) {
        var n = nodes[i], p = toScreen(n), r = Math.max(nodeRadius(n), 4);
        if ((px - p.x) * (px - p.x) + (py - p.y) * (py - p.y) <= r * r) return n;
      }
      return null;
    }

    // Tell the page someone picked a node, or picked nothing. For a page with
    // its own way of showing one; only a person's click says it, so a page
    // that answers by calling select() is not told again.
    function announce(node) {
      if (!host) return;
      host.dispatchEvent(new CustomEvent("strata-g-select", {
        bubbles: true,
        detail: node ? { id: node.id, label: nameOf(node), url: safeHref(node.url), attrs: node.attrs || {} } : null
      }));
    }

    function show(node) {
      selected = node ? node.id : null;
      el.detail.textContent = "";
      if (!node) {
        var hint = document.createElement("p");
        hint.className = "muted";
        // The empty state has to describe what a click actually does. Under
        // navigateOnClick it opens the node's page and the inspector never
        // appears, so promising data here is a hint that is never kept.
        hint.textContent = data.navigateOnClick
          ? "Click a node to open it."
          : "Click a node to see its data.";
        el.detail.appendChild(hint);
        draw();
        return;
      }
      var h = document.createElement("h2");
      if (safeHref(node.url)) {
        // The node's bound Link-by target (ADR-170), carried into the export.
        // An anchor rather than a click handler: middle-click, ctrl-click and
        // "copy link" are then the browser's job, as a reader expects.
        var a = document.createElement("a");
        a.href = safeHref(node.url);
        a.textContent = nameOf(node);
        a.rel = "noopener noreferrer";
        h.appendChild(a);
      } else {
        h.textContent = nameOf(node);
      }
      el.detail.appendChild(h);
      var keys = Object.keys(node.attrs || {});
      if (!keys.length) {
        var none = document.createElement("p");
        none.className = "muted";
        none.textContent = "No data columns.";
        el.detail.appendChild(none);
      }
      var table = document.createElement("table");
      for (var k = 0; k < keys.length; k++) {
        var row = document.createElement("tr");
        var th = document.createElement("th");
        th.textContent = keys[k];
        var td = document.createElement("td");
        var v = node.attrs[keys[k]];
        td.textContent = v === null || v === undefined ? "∅"
          : typeof v === "object" ? JSON.stringify(v) : String(v);
        row.appendChild(th);
        row.appendChild(td);
        table.appendChild(row);
      }
      el.detail.appendChild(table);
      draw();
    }

    function centreOn(node) {
      atFit = false;
      camera.x = node.x;
      camera.y = node.y;
      show(node);
    }

    function runSearch() {
      var q = el.search.value.trim().toLowerCase();
      el.hits.textContent = "";
      if (!q) return;
      var found = nodes.filter(function (n) {
        return nameOf(n).toLowerCase().indexOf(q) !== -1;
      }).slice(0, 40);
      found.forEach(function (n) {
        var li = document.createElement("li");
        li.textContent = nameOf(n);
        li.tabIndex = 0;
        li.addEventListener("click", function () { centreOn(n); announce(n); });
        li.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); centreOn(n); announce(n); }
        });
        el.hits.appendChild(li);
      });
      if (!found.length) {
        var li2 = document.createElement("li");
        li2.className = "muted";
        li2.textContent = "No match";
        el.hits.appendChild(li2);
      }
    }

    el.search.addEventListener("input", runSearch);
    el.search.addEventListener("keydown", function (ev) {
      if (ev.key !== "Enter") return;
      var first = el.hits.querySelector("li:not(.muted)");
      if (first) first.click();
    });

    var dragging = false, moved = false, lastX = 0, lastY = 0;
    // The fingers (or the mouse) that are down, by pointer.
    var down = new Map();

    // Zooms about a point of the screen, which stays over the same place.
    function zoomAt(clientX, clientY, factor) {
      atFit = false;
      var rect = canvas.getBoundingClientRect();
      var mx = clientX - rect.left - width() / 2, my = clientY - rect.top - height() / 2;
      var x = camera.x + mx / camera.scale, y = camera.y + my / camera.scale;
      camera.scale = Math.min(2000, Math.max(0.002, camera.scale * factor));
      camera.x = x - mx / camera.scale;
      camera.y = y - my / camera.scale;
    }

    // The middle of the first two fingers down and how far apart they are.
    function pinch() {
      var two = Array.from(down.values()), a = two[0], b = two[1];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
    }

    // Two fingers move the graph wherever one would scroll the page, which
    // the browser would otherwise still do with both.
    function keepPinch(ev) { if (ev.touches.length > 1 && ev.cancelable) ev.preventDefault(); }
    canvas.addEventListener("touchstart", keepPinch, { passive: false });
    canvas.addEventListener("touchmove", keepPinch, { passive: false });

    canvas.addEventListener("pointerdown", function (ev) {
      el.tip.hide(); // what it is beside may move
      if (ev.isPrimary) down.clear();
      down.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      dragging = true;
      moved = down.size > 1; // a pinch is no click, however little it moves
      lastX = ev.clientX;
      lastY = ev.clientY;
      canvas.classList.add("dragging");
      canvas.setPointerCapture(ev.pointerId);
    });

    // A node's title beside it, as a label is short and a title is not. Above,
    // for the label is below.
    function tellTitle(n) {
      if (!n || !n.title) { el.tip.hide(); return; }
      var p = toScreen(n), r = nodeRadius(n);
      el.tip.show("", n.title, { left: p.x - r, right: p.x + r, top: p.y - r, bottom: p.y + r }, true);
    }

    canvas.addEventListener("pointermove", function (ev) {
      var rect = canvas.getBoundingClientRect();
      if (down.size > 1 && down.has(ev.pointerId)) {
        var was = pinch();
        down.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        var is = pinch();
        camera.x -= (is.x - was.x) / camera.scale;
        camera.y -= (is.y - was.y) / camera.scale;
        zoomAt(is.x, is.y, is.apart / was.apart);
        draw();
        return;
      }
      if (dragging) {
        var dx = ev.clientX - lastX, dy = ev.clientY - lastY;
        if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
        atFit = false;
        camera.x -= dx / camera.scale;
        camera.y -= dy / camera.scale;
        lastX = ev.clientX;
        lastY = ev.clientY;
        down.set(ev.pointerId, { x: lastX, y: lastY });
        draw();
        return;
      }
      var over = nodeAt(ev.clientX - rect.left, ev.clientY - rect.top);
      var next = over ? over.id : null, held = inHand(), link = overEdge;
      overEdge = held && !over && held.plugin.onEdgeClick ? edgeAt(ev.clientX - rect.left, ev.clientY - rect.top) : null;
      if (next !== hovered) { hovered = next; foresee(); } else if (link === overEdge) next = undefined;
      // A tool that can tell and has nothing to do here doesn't ask for a click.
      var acts = held ? overEdge || over && (foreseen || !held.plugin.computePreview) : data.navigateOnClick && over && safeHref(over.url);
      canvas.style.cursor = acts ? held && held.plugin.cursor || "pointer" : "";
      if (next !== undefined) {
        tellTitle(ev.pointerType === "touch" ? null : over);
        draw();
      }
    });

    // Whether that was the last finger. One left of two goes on from where it is.
    function lift(ev) {
      down.delete(ev.pointerId);
      var left = Array.from(down.values())[0];
      if (left) { lastX = left.x; lastY = left.y; return false; }
      dragging = false;
      canvas.classList.remove("dragging");
      return true;
    }
    // The browser took the gesture, to scroll the page with.
    canvas.addEventListener("pointercancel", lift);
    canvas.addEventListener("pointerup", function (ev) {
      if (!lift(ev) || moved) return;
      var rect = canvas.getBoundingClientRect();
      var hit = nodeAt(ev.clientX - rect.left, ev.clientY - rect.top);
      var held = inHand();
      if (held) {
        var link = hit || !held.plugin.onEdgeClick ? null : edgeAt(ev.clientX - rect.left, ev.clientY - rect.top);
        if (hit) click({ tool: tool, id: hit.id, shift: ev.shiftKey, alt: ev.altKey });
        else if (link) click({ tool: tool, source: link.source, target: link.target });
        return;
      }
      // navigateOnClick is for a graph whose nodes ARE pages — a docs site,
      // where following the link is what a click means and an attribute table
      // is the detour. Off by default: in an exported data graph the inspector
      // is the point, and a click that navigated away would be a trap.
      var target = data.navigateOnClick && hit ? safeHref(hit.url) : null;
      if (target) {
        window.location.href = target;
        return;
      }
      show(hit);
      announce(hit);
    });

    canvas.addEventListener("pointerleave", function () {
      el.tip.hide();
      if (hovered !== null || overEdge) { hovered = overEdge = null; foresee(); draw(); }
    });

    canvas.addEventListener("wheel", function (ev) {
      // Left to the page (wheel: "page"), the wheel zooms only with ctrl or cmd.
      // A trackpad pinch arrives as a ctrl+wheel, so pinching zooms either way.
      if (data.wheel === "page" && !ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      el.tip.hide();
      zoomAt(ev.clientX, ev.clientY, Math.pow(1.0015, -ev.deltaY));
      draw();
    }, { passive: false });

    function sayCounts() {
      if (!("nodeLimit" in now)) return;
      var joined = edges.filter(function (e) { return byId[e.source] && byId[e.target]; }).length;
      el.counts.textContent = nodes.length.toLocaleString() + " of " + made.size.toLocaleString() + " nodes / " + joined.toLocaleString() + " edges";
    }
    function set(name, value) {
      if (!(name in now)) return;
      // A column that isn't on the list is none, as it is to the list itself.
      if (CHOICES.indexOf(name) !== -1) {
        value = el.options.rows.some(function (row) {
          return row.control.sets === name && row.control.options.some(function (o) { return o.value === value; });
        }) ? value : null;
      }
      now[name] = value;
      el.options.rows.forEach(function (row) { if (row.control.sets === name) row.show(value); });
      if (host) host.dispatchEvent(new CustomEvent("strata-g-setting", { bubbles: true, detail: { name: name, value: value } }));
      if (name === "nodeLimit") {
        limitTo(value);
        hovered = overEdge = foreseen = null;
        if (selected !== null && !byId[selected]) show(null);
        unplaced = placeless;
        sayCounts();
      }
      if (name === "shapeBy" || name === "nodeLimit") {
        var fitted = atFit;
        assign();
        resize(); // the key takes its room from the drawing
        // Nodes that were arranged again are not where someone was looking.
        if (!fitted && !(name === "nodeLimit" && placeless)) return;
        if (name === "nodeLimit" && placeless) atFit = true;
      }
      if (atFit) fit(); else draw();
    }
    if (el.options) {
      el.options.rows.forEach(function (row) {
        row.input.addEventListener("input", function () { set(row.control.sets, row.read()); });
      });
      el.options.reset.addEventListener("click", function () {
        Object.keys(start).forEach(function (name) { set(name, start[name]); });
      });
    }

    // The tool in hand, unless it is the cursor.
    function inHand() { return offered.filter(function (t) { return t.key === tool && t.plugin; })[0] || null; }
    function use(key) {
      if (!tools || !offered.some(function (t) { return t.key === key; })) return;
      // Whichever button it is, one that is pressed stops what a tool is still at.
      graph.stop();
      if (key === "undo") { undo(); return; }
      tool = key;
      canvas.style.cursor = "";
      foresee();
      tools.show(key, graph.canUndo());
      tools.say("");
      draw();
    }
    function foresee() {
      var held = inHand(), preview = held && hovered !== null ? graph.preview(held, hovered) : null;
      foreseen = preview ? foreseenIn(preview) : null;
    }
    if (graph) {
      tools = buildTools(offered, use, el.tip);
      canvas.parentNode.appendChild(tools.box);
      tools.show(tool, false);
    }

    // Click with a tool, as { tool, id, shift, alt }, or source and target for
    // a link. Resolves to what it did, or null if it did nothing: with no such
    // tool, or while the last click is still being answered.
    function click(what) {
      var held = offered.filter(function (t) { return t.key === what.tool && t.plugin; })[0];
      if (!held) return Promise.resolve(null);
      if (!graph.pending().length) asked = false;
      return ("id" in what ? graph.click(held, what.id, what) : graph.clickEdge(held, what.source, what.target)).then(function (done) {
        if (!done || gone) return null;
        if (done.changed) clicks.push(what);
        tools.show(tool, graph.canUndo());
        tools.say(outcomeOf(done, nameById, asked));
        tell(what.tool, what.id, done);
        return done;
      });
    }
    function undo() {
      if (!graph || !graph.undo()) return;
      clicks.pop();
      tools.show(tool, graph.canUndo());
      tools.say("");
      tell("undo", null, {});
    }
    function tell(key, id, done) {
      if (host) host.dispatchEvent(new CustomEvent("strata-g-tool", {
        bubbles: true, detail: { tool: key, id: id, added: done.added || 0, removed: done.removed || 0, remaining: done.remaining || 0 }
      }));
    }
    function nameById(id) { return nameOf(byId[id] || { id: id }); }
    function ids(list) { return list.map(function (n) { return n.id; }); }

    // The page is looking something up, or is done.
    function waiting() {
      var pending = graph.pending();
      asked = true;
      if (pending.length) tools.say("Looking up " + (pending.length === 1 ? nameById(pending[0]) : pending.length + " nodes") + "...");
      draw();
    }
    // What is on the graph changed: by expanding 'origin', or otherwise.
    function changed(origin) {
      if (gone) return;
      el.tip.hide();
      var before = byId;
      limitTo(setting("nodeLimit", Infinity));
      if (hovered !== null && !byId[hovered]) hovered = null;
      if (selected !== null && !byId[selected]) show(null);
      overEdge = null;
      foresee();
      assign(); // first, as marks take room
      var homeless = unplaced ? [] : nodes.filter(function (n) { return !before[n.id] && (placeless || n.placed || !Number.isFinite(n.x) || !Number.isFinite(n.y)); });
      if (homeless.length) {
        ctx.font = LABEL_FONT;
        var settled = nodes.filter(function (n) { return homeless.indexOf(n) === -1; }), camp = { x: camera.x, y: camera.y };
        // The unit the graph's nodes were sized in, and pixels to the graph's own.
        var room = roomFor(sizeUnit * spread), full = baseScale * spread;
        placeNear(homeless, function (n) {
          return byId[origin] || settled.filter(function (s) { return neighbours[n.id][s.id]; })[0] || camp;
        }, function (n) { return n.placed === Math.max(1, arranged); }, settled, function (n) {
          return room(n).map(function (half) { return half / full; });
        });
        homeless.forEach(function (n) { n.placed = Math.max(1, arranged); });
        grown = true;
      }
      sayCounts();
      var fitted = atFit;
      resize(); // the key takes its room from the drawing
      if (fitted) fit();
    }

    el.fitBtn.addEventListener("click", fit);
    el.clearBtn.addEventListener("click", function () {
      el.search.value = "";
      runSearch();
      show(null);
    });

    // Per-element sizing. window.resize would miss a host that resizes its own
    // container without the viewport changing at all — a sidebar opening, a
    // details element expanding — which is the normal case for an embed.
    var observer = null;
    if (window.ResizeObserver && host) {
      observer = new ResizeObserver(function () { resize(); });
      observer.observe(host);
    } else {
      window.addEventListener("resize", resize);
    }

    assign();
    sayCounts();
    show(null);
    resize();
    fit();

    return {
      nodeCount: all.length,
      shown: function () { return nodes.map(function (n) { return n.id; }); },
      edgeCount: edges.length,
      camera: camera,
      labelled: function () { return drawnLabels; },
      baseScale: function () { return baseScale; },
      nodeRadius: nodeRadius,
      labelOf: function (id) { return labelOf(byId[id]); },
      spots: function () { return nodes.map(function (n) { return [n.x, n.y]; }); },
      marksOf: function (id) { return valuesOf(byId[id]).map(function (v) { return [v, marks.get(v)]; }); },
      settings: function () { return Object.assign({}, now); },
      set: set,
      fit: fit,
      nodeAt: nodeAt,
      root: root,
      select: function (id) { if (byId[id]) centreOn(byId[id]); },
      selected: function () { return selected; },
      hover: function (id) { hovered = id; draw(); },
      search: function (q) { el.search.value = q; runSearch(); return el.hits; },
      tool: function () { return tool; },
      use: use,
      tools: function () { return offered.map(function (t) { return t.key; }); },
      click: click,
      undo: undo,
      // The clicks that changed something, for a page that renders again to repeat.
      clicks: function () { return clicks.slice(); },
      destroy: function () { gone = true; if (graph) graph.close(); if (observer) observer.disconnect(); }
    };
  }

  function Graph() {
    return Reflect.construct(HTMLElement, [], Graph);
  }
  Graph.prototype = Object.create(HTMLElement.prototype);
  Graph.prototype.constructor = Graph;
  Object.setPrototypeOf(Graph, HTMLElement);

  Graph.prototype.connectedCallback = function () {
    if (this.__mounted) return;
    // Two carriers, and the attribute is not a convenience.
    //
    // The island is the default: it reads in View Source and costs no
    // encoding. But it only survives a pipeline that passes element CONTENT
    // through untouched, and a static-site generator is exactly the pipeline
    // that does not. Quartz (remark to hast to preact) re-serializes raw HTML
    // and escapes a script element's text, so every double quote in the
    // island reaches the browser as an entity — script content is raw text,
    // so the browser does not decode it back, and JSON.parse throws on a page
    // that looked perfectly fine in the source markdown.
    //
    // An ATTRIBUTE value is the one place HTML escaping round-trips by
    // construction: whatever a serializer escapes, the parser decodes. So a
    // producer whose output passes through a markup pipeline puts the JSON in
    // data-graph instead, and gets the same bytes back.
    var island = this.querySelector('script[type="application/json"]');
    var attr = this.getAttribute("data-graph");
    if (!island && attr === null) {
      // Upgrade timing, and the reason the SECOND embed on a page used to stay
      // blank. The first fragment's element is upgraded by customElements.define
      // running after it, so its children are already parsed. By the time the
      // parser reaches a later element the definition exists, so this fires at
      // the OPENING TAG — before the data script inside it is parsed, and
      // querySelector finds nothing. Wait for the parser to finish and retry.
      // An attribute is already there at the opening tag, so it never waits.
      if (document.readyState === "loading") {
        var self = this;
        document.addEventListener("DOMContentLoaded", function () {
          self.connectedCallback();
        }, { once: true });
      }
      return;
    }
    this.__mounted = true;
    this.render(JSON.parse(island ? island.textContent : attr));
  };

  // Mount, or REPLACE what is mounted. Separate from connectedCallback because
  // an element can get new data without ever being disconnected — see
  // attributeChangedCallback.
  Graph.prototype.render = function (data) {
    var all = (window.__strataGGraphs = window.__strataGGraphs || []);
    if (this.graph) {
      var at = all.indexOf(this.graph);
      if (at !== -1) all.splice(at, 1);
      var wasHandle = window.__strataGExport === this.graph;
      this.graph.destroy();
      this.graph = null;
      if (wasHandle) window.__strataGExport = null;
    }
    // Open, not closed: the page's own scripts (and the test suite) can reach
    // in. There is nothing secret in here — the data is in the document.
    var shadow = this.shadowRoot || this.attachShadow({ mode: "open" });
    shadow.textContent = "";
    this.graph = mount(shadow, data, this);
    all.push(this.graph);
    // The single-graph handle the standalone page has published since ADR-237.
    // Kept pointing at the FIRST graph so anything already scripting an
    // exported page keeps working; __strataGGraphs is the contract for pages
    // carrying more than one.
    if (!window.__strataGExport) window.__strataGExport = this.graph;
    this.dispatchEvent(new CustomEvent("strata-g-ready", { bubbles: true }));
  };

  // New data on an element that was never disconnected.
  //
  // A static-site generator with client-side routing is the case: Quartz swaps
  // the article in place and MORPHS this element rather than replacing it, so
  // data-graph gets the new page's graph while connectedCallback never runs
  // again. The rendered graph then belongs to the page you came from — and
  // only a full page load, which is what following one of this graph's own
  // node links happens to be, ever corrected it.
  //
  // Only the attribute carrier can be watched this way; a script-island
  // producer that rewrites the island's text in place gets no callback,
  // because element content is not an attribute. That is a reason to prefer
  // the attribute wherever a router is in play, not only where markup is
  // re-serialized.
  Graph.observedAttributes = ["data-graph"];

  Graph.prototype.attributeChangedCallback = function (name, before, after) {
    if (name !== "data-graph" || !this.__mounted) return;
    if (before === after || after === null) return;
    this.render(JSON.parse(after));
  };

  Graph.prototype.disconnectedCallback = function () {
    if (this.graph) {
      var all = window.__strataGGraphs || [];
      var at = all.indexOf(this.graph);
      if (at !== -1) all.splice(at, 1);
      if (window.__strataGExport === this.graph) window.__strataGExport = null;
      this.graph.destroy();
      this.graph = null;
    }
  };

  customElements.define(TAG, Graph);
})();
