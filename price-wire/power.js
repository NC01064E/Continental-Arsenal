// What an accessory does when it is switched on. The 3D view (show.js) draws it, film.js times it, and the page names it.
// A new light, laser or sight works by its role and name. Only what a name can't tell is written down here.
(function (root) {
  /** Lasers whose name doesn't say what colour can be seen, from the makers' pages. */
  const SEEN = { 'EOTECH-ATPIAL-LP': 'red', 'EOTECH-OGL-C': 'green' };
  /** Scopes with a plain, unlit reticle. */
  const UNLIT = new Set(['180222']);
  /** Sights with a ring round the dot, whatever they are sold as. */
  const RINGED = new Set(['PA-MICROPRISM']);
  const colour = name => /\bgreen\b|-GR\b/i.test(name) ? 'green' : 'red';
  /**
   * item: { role, sku, name }. part: its entry in the catalog, if there is one.
   * Gives a list, empty for anything without a switch:
   *   { kind: 'beam', light: 'white' | 'ir', bright, spare }   spare: only used when nothing else gives white light
   *   { kind: 'laser', light: 'red' | 'green' | 'ir' }
   *   { kind: 'reticle', light: 'red' | 'green', shape: 'dot' | 'ring' | 'cross' }
   * Infrared ones show only through night vision, and white ones and visible lasers are off then.
   */
  function of(item, part) {
    const { role = '', sku = '', name = part?.name ?? '' } = item ?? {}, lumens = parseFloat(String(part?.specs?.lumens ?? name.match(/([\d,]+)[- ]lumen/i)?.[1] ?? '').replace(',', '')) || 0, bright = lumens ? Math.min(1.15, Math.max(.6, Math.sqrt(lumens / 1000))) : 1;
    switch (role) {
      case 'Weapon light': return [{ kind: 'beam', light: 'white', bright }];
      case 'IR light': return [{ kind: 'beam', light: 'white', bright: .8, spare: true }, { kind: 'beam', light: 'ir', bright: 1 }];
      case 'IR laser': return [{ kind: 'laser', light: SEEN[sku] ?? colour(name) }, { kind: 'laser', light: 'ir' }, { kind: 'beam', light: 'ir', bright: .7 }, ...part?.fit?.hasWhiteLight ? [{ kind: 'beam', light: 'white', bright, spare: true }] : []];
      case 'Red dot': case 'Offset red dot': return [{ kind: 'reticle', light: colour(`${sku} ${name}`), shape: RINGED.has(sku) ? 'ring' : 'dot' }];
      case 'Holographic sight': return [{ kind: 'reticle', light: 'red', shape: 'ring' }];
      case 'Scope': return UNLIT.has(sku) ? [] : [{ kind: 'reticle', light: 'red', shape: 'cross' }];
      default: return [];
    }
  }
  /** Which of these would be on: seen by eye, or through night vision. list: [{ id, does: of(...) }]. Gives a Map of id to what it does then. */
  function on(list, night = false) {
    const white = list.some(e => e.does.some(d => d.kind === 'beam' && d.light === 'white' && !d.spare)); let spare = !white; const out = new Map();
    for (const { id, does } of list) {
      const now = does.filter(d => d.kind === 'reticle' || (d.light === 'ir') === night).filter(d => { if (!d.spare) return true; const use = spare; spare = false; return use; });
      if (now.length) out.set(id, now);
    }
    return out;
  }
  const Power = { of, on, UNLIT, SEEN }; if (typeof module === 'object') module.exports = Power; root.Power = Power;
})(globalThis);
