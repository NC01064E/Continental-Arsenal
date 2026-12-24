// Which part sits in each slot, and do those parts work together?
// Shared by the page (as a plain script) and the tests, so both always agree.
// Parts may carry a "fit" object in catalog.json; a rule only speaks when it has facts on both sides.
(function (root) {
  const inch = n => `${n}"`, an = n => `${/^(8|11|18)/.test(n) ? 'an' : 'a'} ${inch(n)}`;
  const cal = n => `.${String(Math.round(n * 1000)).padStart(3, '0')}`;

  // Parts that come bundled with another part.
  const COVERED = {
    'Threaded barrel': f => f('Barrel').threaded,
    'Upper receiver': f => f('Lower receiver').upperIncluded,
    'ARCA rail': f => f('Handguard').arca || f('Chassis').arca,
    'Light mount': f => f('Weapon light').mountIncluded,
    'Sling swivels': f => f('Sling').swivelsIncluded,
    'Buffer tube': f => f('Stock').tubeIncluded, 'Castle nut': f => f('Stock').tubeIncluded, 'End plate': f => f('Stock').tubeIncluded,
    'Recoil pad': f => f('Stock').ownPad,
    Magnifier: f => f('Holographic sight').magnifier,                                    // a kit with its own
    'Suppressor adapter': f => f('Suppressor').takes && (!f('Suppressor').rear || f('Suppressor').takes.includes(f('Muzzle device').mount))
  };
  /* ---------- is there room for a magnifier or a scope, and can you see through it? ----------
   * Two things decide it, and both are lengths along the gun, in inches.
   * 1. Rail. The clamps of everything on it have to land on rail. need: how much that takes, with the sight right in front of the magnifier.
   * 2. Your eye. A magnifier only shows a picture from about 2 to 3 inches behind it (relief). eye: how far behind the trigger that puts your eye with everything as far back as it goes.
   *    You can always slide it forward, so a big number is fine. A small one means your face would have to be over your trigger hand.
   * rail: { length, back }. back: how far its rear end is behind the trigger, less than 0 if it starts in front of it.
   * A sight: size { long, foot: [from, to] }, measured from its rear. foot: where its clamp starts and ends. A magnifier or scope also has relief. */
  const EYE = { least: 2, easy: 4.5 }, SLACK = .15;   // estimates. Closer than `least` your nose is past your thumb, and from `easy` on you can hold your head as usual. SLACK: how much of a clamp may hang over the end
  const SIGHT = { long: 3.8, foot: [.1, 3] }, about = n => inch((Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, ''));
  /** glass: a magnifier or scope. sight: what stands in front of a magnifier, or null. Gives { need, eye, short, far }: short on rail by, and too far from your eye by, or 0. */
  root.railPlan = function railPlan(rail, glass, sight) {
    const need = sight ? glass.long - glass.foot[0] + sight.foot[1] : glass.foot[1] - glass.foot[0], eye = rail.back + glass.foot[0] + glass.relief, over = n => Math.max(0, Math.round(n * 10) / 10), split = rail.piece && sight && Math.max(sight.foot[1] - sight.foot[0], glass.foot[1] - glass.foot[0]) > rail.piece + SLACK;
    return { need, eye, split, relief: glass.relief, short: need > rail.length + SLACK ? Math.max(.1, over(need - rail.length)) : 0, far: over(EYE.least - eye), lean: over(EYE.easy - eye) };
  };
  /** The same as a sentence, or null if it works. what: 'magnifier' or 'scope'. */
  const noRoom = (rail, plan, what, where = 'rail') => {
    const fix = rail.fix ? ` ${rail.fix}` : '';
    if (plan.far) return `The ${where} starts ${about(Math.abs(rail.back))} ${rail.back < 0 ? 'in front of' : 'behind'} the trigger, which is too far from your eye. A ${what} only shows its picture from about ${about(plan.relief)} behind it.${fix}`;
    if (plan.short) return `${what === 'scope' ? 'A scope and its mount take' : `The sight and ${what} together take`} about ${about(plan.need)} of rail, and the ${where} has ${about(rail.length)}.${fix}`;
    if (plan.split) return `The ${where} is in two short pieces, and this sight is too long for either one with a ${what} behind it.${fix}`;
    return null;
  };
  /** The rail the sights stand on: the optic mount's if there is one, else the gun's own. */
  const railUnder = (gun, base) => base?.rail ?? (gun?.needsBase ? null : gun?.rail) ?? null;
  const ATF = { name: 'ATF', url: 'https://www.atf.gov/firearms/update-to-nfa-transfer-guidance' };

  const THREAD = { hub: 'HUB 1.375x24', charlie: 'SilencerCo Charlie' };

  // Calibers a part works with: absent means any; a barrel lists its lengths for each one.
  const suits = (part, caliber) => {
    const c = part.fit?.calibers;
    return !c || !caliber || (Array.isArray(c) ? c.includes(caliber.id) : caliber.id in c);
  };
  const lengthsOf = (part, caliber) => part?.fit?.length ? [part.fit.length] : [...(part?.fit?.calibers?.[caliber?.id] ?? [])].sort((a, b) => a - b);
  /** Two parts agree when no size they both state differs. */
  const agree = (a = {}, b = {}) => ['journal', 'gas', 'tube', 'pad'].every(k => a[k] == null || b[k] == null || a[k] === b[k]);
  // Barrels are measured from the bolt face, so once installed the muzzle sits about half an inch closer than the listed length.
  // A muzzle device seats behind the threads, about an inch back from the listed length. A rail that ends right there is something to
  // measure (research.json asks about those), one that goes further crowds the suppressor. Picking a rail for you leaves a little extra.
  const INSIDE = 0.5, GAP = 1, ROOM = 1.1, REACH = { pistol: 5, carbine: 8, mid: 10, rifle: 13 };
  const clears = (rail = {}, barrel = {}, gap = GAP) => !rail.length || !barrel.length || (rail.length <= barrel.length - gap + 0.001 && rail.length >= (REACH[barrel.gas] ?? 0));
  /** The longest rail that clears this barrel. If none does, the shortest one there is. Within the same inch, the first listed wins. */
  const railFor = (options, parts, barrel) => {
    const long = k => Math.floor(parts[k].fit?.length ?? 0), ok = options.filter(k => clears(parts[k].fit, barrel, ROOM));
    return ok.length ? ok.reduce((a, b) => (long(b) > long(a) ? b : a)) : options.reduce((a, b) => (parts[b].fit.length < parts[a].fit.length ? b : a));
  };

  /** Everything a slot can hold in this caliber, the starting part first. An option can name the calibers it is for, when the part itself doesn't say. */
  root.optionsFor = (slot, parts, caliber) => [...new Set([slot.sku, ...slot.options.map(o => o.sku)])].filter(k => {
    const own = slot.options.find(o => o.sku === k)?.calibers;
    return k && suits(parts[k], caliber) && (!own || !caliber || own.includes(caliber.id));
  });

  /** A complete gun or knife, as opposed to a rifle built from parts, has no barrel slot. Its first slot is the thing itself. */
  root.isWhole = build => !build.slots.some(s => s.role === 'Barrel');

  /**
   * The caliber, barrel length and ammunition a build is set to.
   * Saved beside the part choices as $caliber, $length and $load. Anything out of date falls back to a sensible start.
   */
  root.setupOf = function setupOf(build, parts, choices = {}) {
    if (isWhole(build)) {                                                       // the version you pick decides the caliber and the barrel
      const [slot] = build.slots, can = optionsFor(slot, parts), sku = can.includes(choices[slot.role]) ? choices[slot.role] : can[0], f = parts[sku].fit ?? {};
      const caliber = build.calibers?.find(c => c.id === f.chamber) ?? build.calibers?.[0] ?? null, box = parts[choices.Ammunition]?.fit?.load;
      const load = caliber?.loads.find(l => l.id === box) ?? caliber?.loads.find(l => l.id === choices.$load) ?? caliber?.loads[0] ?? null;
      const same = can.filter(k => parts[k].fit?.length && parts[k].fit.chamber === caliber?.id);
      return { caliber, barrel: sku, length: f.length ?? null, load, lengths: [...new Set(same.map(k => parts[k].fit.length))].sort((a, b) => a - b), madeIn: k => parts[k].fit?.length ? [parts[k].fit.length] : [] };
    }
    const caliber = build.calibers?.find(c => c.id === choices.$caliber) ?? build.calibers?.[0] ?? null;
    const slot = build.slots.find(s => s.role === 'Barrel'), can = optionsFor(slot, parts, caliber);
    const barrel = can.includes(choices.Barrel) ? choices.Barrel : can[0], made = lengthsOf(parts[barrel], caliber);
    const length = made.includes(+choices.$length) ? +choices.$length : made.at(-1);
    const box = build.slots.find(s => s.role === 'Ammunition') && parts[choices.Ammunition]?.fit?.load;       // a box on the list decides the load
    const load = caliber?.loads.find(l => l.id === box) ?? caliber?.loads.find(l => l.id === choices.$load) ?? caliber?.loads[0] ?? null;
    return { caliber, barrel, length, load, lengths: [...new Set(can.flatMap(k => lengthsOf(parts[k], caliber)))].sort((a, b) => a - b), madeIn: k => lengthsOf(parts[k], caliber) };
  };

  /**
   * Turn a build's slots plus the user's choices into what is actually on the build.
   * choices: { [role]: sku | null }. null means the user picked None; undefined means the starting part.
   * A slot that follows another (a gas tube follows the barrel, a recoil pad follows the stock) starts with the first part that matches it.
   * A handguard keeps its starting rail with the starting barrel, and moves to one that fits when you change the barrel.
   * A slot drops off by itself when nothing it goes with is on the build (off: 'alone'),
   * or when the part it goes with already covers it (off: 'covered'), such as a light sold with its own mount.
   */
  root.resolvePicks = function resolvePicks(build, parts, choices = {}) {
    const { caliber, length } = setupOf(build, parts, choices), found = new Map(), whole = isWhole(build) ? build.slots[0].role : null;
    const find = role => {
      if (found.has(role)) return found.get(role);
      const s = build.slots.find(x => x.role === role), options = optionsFor(s, parts, role === whole ? null : caliber), c = choices[role];
      let base = s.sku == null ? null : options[0] ?? null;
      if (base && s.follow) {
        const lead = fitOf(s.follow);
        if (role !== 'Handguard') base = options.find(k => agree(parts[k].fit, lead)) ?? base;
        else if (find(s.follow).chosen !== find(s.follow).base && !clears(parts[base].fit, lead)) base = railFor(options, parts, lead);
      }
      const chosen = c === null && s.group !== 'core' ? null : c && options.includes(c) ? c : base;
      const r = { base, options, chosen }; found.set(role, r); return r;
    };
    const fitOf = asked => {
      const role = asked === 'Barrel' && whole ? whole : asked;                  // a complete gun brings its own barrel
      const sku = build.slots.some(s => s.role === role) ? find(role).chosen : null, f = parts[sku]?.fit ?? {};
      return role === (whole ?? 'Barrel') ? { ...f, rail: f.rail ?? build.rail, bullet: f.bullet ?? caliber?.rated ?? caliber?.bullet, length, magnum: caliber?.magnum, caliber: caliber?.name, caliberId: caliber?.id } : f;
    };
    const live = role => {
      const s = build.slots.find(x => x.role === role);
      return !!s && !!find(role).chosen && (!s.needs || s.needs.some(met));
    };
    const met = role => live(role) || (role === 'Threaded barrel' && !!whole && !!fitOf(whole).threaded);   // some versions come threaded
    /** Why no magnifier or scope works on this version, whichever sight or mount you pick. Null if one does. */
    const barred = s => {
      const what = { Magnifier: 'magnifier', Scope: 'scope' }[s.role]; if (!what || !whole) return null;
      const gun = fitOf(whole), bases = build.slots.some(x => x.role === 'Optic mount') ? find('Optic mount').options.map(k => parts[k].fit ?? {}).filter(f => f.rail && (!f.fits || f.fits.includes(find(whole).chosen))) : [];
      const rails = [...(gun.needsBase ? [] : [gun.rail]), ...bases.map(f => f.rail)].filter(Boolean), glass = find(s.role).options.map(k => parts[k].fit?.glass).filter(Boolean); if (!rails.length || !glass.length) return null;
      const fronts = what === 'scope' ? [null] : ['Holographic sight', 'Red dot'].filter(r => build.slots.some(x => x.role === r)).flatMap(r => find(r).options.map(k => parts[k].fit?.size ?? SIGHT));
      const plans = rails.flatMap(r => glass.flatMap(g => fronts.map(f => [r, root.railPlan(r, g, f)]))); if (plans.some(([, p]) => !p.far && !p.short && !p.split)) return null;
      const [rail, plan] = plans.sort((x, y) => x[1].far - y[1].far || x[1].short - y[1].short)[0]; return noRoom(rail, plan, what);
    };
    return build.slots.map(s => {
      const { base, options, chosen } = find(s.role), why = barred(s);
      const off = why ? 'room' : (s.needs && !s.needs.some(met)) || (s.options.length && !options.length) ? 'alone' : COVERED[s.role]?.(fitOf) ? 'covered' : null;
      const sku = off ? null : chosen;
      return { role: s.role, slot: s, sku, chosen, base, options, off, ...(why ? { why } : {}), part: sku ? parts[sku] : null, fit: sku ? fitOf(s.role) : {}, qty: s.qty ?? 1 };
    });
  };

  /**
   * Researched pairs from research.json that apply to these picks. Each names parts a and b that a source says do or don't go together.
   * when: { calibers, under, over } limits a pair to some calibers or barrel lengths, such as a suppressor's shortest allowed barrel.
   * unsettled: sources disagree on whether it is safe, so the page never swaps such a part in by itself.
   * Levels: danger, conflict and extra show up in the fit check. good and ask (a question for the maker) only show on the Fit and tests tab.
   */
  root.pairsFor = function pairsFor(picks, pairs = []) {
    const barrel = (picks.find(p => p.role === 'Barrel') ?? picks[0])?.fit ?? {};
    return pairs.flatMap(p => {
      const w = p.when ?? {};
      if ((w.calibers && !w.calibers.includes(barrel.caliberId)) || (w.under && !(barrel.length < w.under)) || (w.over && !(barrel.length > w.over))) return [];
      const a = picks.find(x => x.part && p.a.includes(x.sku)), z = p.b ? picks.find(x => x.part && x !== a && p.b.includes(x.sku)) : a;
      return a && z ? [{ ...p, roles: [...new Set([a.role, z.role, ...(w.under || w.over || w.calibers ? ['Barrel'] : [])])] }] : [];
    });
  };

  /** What makers and testers say about one part. calibers limits a finding to the builds it is about. */
  root.findingsFor = (list, caliberId) => (list ?? []).filter(f => !f.calibers || f.calibers.includes(caliberId));

  /**
   * picks: what resolvePicks returns. pairs: the researched pairs, if any.
   * Levels: danger (never use), conflict (won't fit), extra (not needed or something is missing).
   */
  root.checkFit = function checkFit(picks, pairs) {
    const by = role => picks.find(p => p.role === role && p.part);
    const gun = picks.some(p => p.role === 'Barrel') ? null : picks[0];          // a complete gun or knife, which stands in for the barrel below
    const fit = role => by(role)?.fit ?? {};
    const issues = [];
    // add: a slot that would clear the issue if it were filled. advice: something to know, not a mismatch to repair.
    const say = (level, roles, text, add, advice, source) => issues.push({ level, roles: roles.map(r => (r === 'Barrel' && gun ? gun.role : r)).filter(r => by(r)), text, add, ...(advice ? { advice } : {}), ...(source ? { source } : {}) });
    const barrel = gun ? gun.fit : fit('Barrel'), block = fit('Gas block'), rail = fit('Handguard'), muzzle = fit('Muzzle device');
    const can = fit('Suppressor'), adapter = fit('Suppressor adapter'), scope = fit('Scope'), mounted = by('Scope rings') ? 'Scope rings' : 'Scope mount', mount = fit(mounted), tube = fit('Gas tube');

    for (const [role, f] of [['Muzzle device', muzzle], ['Suppressor', can]]) {
      if (barrel.bullet && f.bore && barrel.bullet > f.bore) {
        say('danger', [role, 'Barrel'], `Do not use this ${role.toLowerCase()} here. Its bore is ${cal(f.bore)} and the bullet is ${cal(barrel.bullet)}, so the bullet cannot pass through.`);
      }
    }
    if (barrel.journal && block.journal && barrel.journal !== block.journal) {
      say('conflict', ['Gas block', 'Barrel'], `The gas block is ${cal(block.journal)}" and this barrel needs ${cal(barrel.journal)}".`);
    }
    if (barrel.gas && tube.gas && barrel.gas !== tube.gas) {
      say('conflict', ['Gas tube', 'Barrel'], `The barrel needs a ${barrel.gas}-length gas tube. This one is ${tube.gas}-length.`);
    }
    if (barrel.length && rail.length && rail.length >= barrel.length - INSIDE) {
      say('conflict', ['Handguard', 'Barrel'], `The ${inch(rail.length)} rail covers the end of the ${inch(barrel.length)} barrel, leaving no room for the muzzle device or suppressor.`);
    } else if (by('Suppressor') && barrel.length && rail.length && rail.length > barrel.length - GAP + 0.001) {
      say('extra', ['Handguard', 'Barrel', 'Suppressor'], `On ${an(barrel.length)} barrel, the ${inch(rail.length)} rail reaches past the point where the muzzle device seats, so the back of the suppressor may hit it. Check the clearance, or pick a shorter rail or longer barrel.`, null, false, { name: 'Faxon', url: 'https://faxonfirearms.com/15A38C16NGQ' });
    } else if (barrel.gas && rail.length && rail.length < REACH[barrel.gas]) {
      say('extra', ['Handguard', 'Barrel'], `This ${inch(rail.length)} rail stops short of the gas block on a ${barrel.gas}-length barrel, so the block would sit out in front. A longer rail covers it.`);
    }
    // The Whisper's slot takes a stock or a brace, so go by what the part is.
    const shoulder = ['Stock', 'Stock or brace'].find(r => by(r)?.part.category === 'Stock');
    if (!gun && shoulder && (barrel.ownBrake ?? barrel.length) < 16) {   // a permanently attached brake counts toward the length
      say('extra', ['Barrel', shoulder], `With a stock, ${an(barrel.length)} barrel makes this a short-barreled rifle. ATF stopped enforcing its approval and registration rules on October 9, 2026, but they're still law. Most states tie owning one to that registration, and some ban them, so check yours first. You can still register with ATF's Form 1 before you build. ATF warns there may be no chance to later.`, null, true, ATF);
      issues.at(-1).brief = 'Makes this a short-barreled rifle, which has its own rules.';   // brief: what a dropdown shows, where the full note would repeat on every line
      say('extra', ['Barrel', shoulder], 'Taking a short-barreled rifle to another state still needs ATF\'s approval first, on Form 5320.20.', null, true, ATF);
      issues.at(-1).brief = '';
    }
    if (barrel.ownBrake) say('extra', ['Barrel', 'Muzzle device'], `Tromix makes this ${inch(barrel.length)} barrel to have its own brake permanently attached, which brings it to ${inch(barrel.ownBrake)}. That brake takes the place of the muzzle device and suppressor here.`, null, true, { name: 'Tromix', url: 'https://tromix.com/product/458-barrel-bolt-combo/' });
    if (rail.maxJournal && barrel.journal > rail.maxJournal) {
      say('conflict', ['Handguard', 'Barrel'], `This handguard clears gas blocks up to ${cal(rail.maxJournal)}", and this barrel needs a ${cal(barrel.journal)}" one.`);
    }
    const stock = fit('Stock'), kit = fit('Buffer tube kit'), pad = fit('Recoil pad');
    if (stock.pad && pad.pad && stock.pad !== pad.pad) {
      say('conflict', ['Recoil pad', 'Stock'], `This recoil pad is made for Magpul's ${pad.pad === 'sl' ? 'MOE SL and UBR GEN2' : 'CTR and MOE'} stocks, and the one you picked takes the ${stock.pad === 'sl' ? 'MOE SL' : 'CTR and MOE'} type.`);
    }
    if (kit.ext && stock.takesExt && !stock.takesExt.includes(kit.ext)) {
      say('conflict', ['Buffer tube kit', 'Stock'], `This stock isn't made for a ${kit.ext}-length buffer tube.`);
    }
    if (scope.tube && mount.tube && scope.tube !== mount.tube) {
      say('conflict', [mounted, 'Scope'], `The scope has a ${scope.tube}mm tube and ${mounted === 'Scope rings' ? 'these rings hold' : 'this mount holds'} ${mount.tube}mm.`);
    }
    const dot = fit('Red dot'), dotMount = fit('Red dot mount');
    if (dot.footprint && dotMount.holds && !dotMount.holds.includes(dot.footprint)) {
      say('extra', ['Red dot mount', 'Red dot'], dot.footprint === 'duty'
        ? 'This sight bolts on but sits 0.41" higher than the ones the mount is made for, so the dot ends up high. The mount it comes with, or one made for the Duty RDS, puts it at the right height.'
        : 'This mount is cut for the taller Duty RDS, so this sight would sit too low. Pick a mount made for Micro-size sights.', null, false, { name: 'Aimpoint', url: 'https://support.aimpoint.us/knowledge/duty-rds-footprint' });
    }
    if (by('Suppressor') && muzzle.mount === 'none' && !can.direct) {
      say('conflict', ['Muzzle device', 'Suppressor'], 'This brake has nothing for a suppressor to lock onto. Switch to a suppressor mount, or leave the suppressor off.');
    } else if (can.takes && muzzle.mount && !can.takes.includes(muzzle.mount)) {
      // It can still lock on through an adapter, if the adapter threads into the suppressor and grips this muzzle device.
      if (!can.rear) say('conflict', ['Suppressor', 'Muzzle device'], 'The suppressor does not lock onto this muzzle device.');
      else if (adapter.rear && adapter.rear !== can.rear) say('conflict', ['Suppressor adapter', 'Suppressor'], `This adapter doesn't thread into the suppressor. The adapter has ${THREAD[adapter.rear]} threads and the suppressor uses ${THREAD[can.rear]}.`);
      else if (adapter.joins !== muzzle.mount) say('conflict', ['Suppressor', 'Muzzle device'], 'The suppressor needs an adapter to lock onto this muzzle device.');
    }

    if (by('Suppressor') && barrel.magnum) say('extra', ['Suppressor'], `Ask the maker whether this suppressor is rated for ${barrel.caliber} from ${an(barrel.length)} barrel.`);
    const level = fit('Scope level');
    if (level.tube && scope.tube && level.tube !== scope.tube) say('conflict', ['Scope level', 'Scope'], `This level fits a ${level.tube}mm tube and the scope is ${scope.tube}mm.`);
    if (level.onMount && !mount.takesLevel) say('conflict', ['Scope level', mounted], 'This level only screws onto Area 419 rings and mounts.');

    const holo = fit('Holographic sight'), hasHolo = by('Holographic sight');
    if (hasHolo && by('Red dot')) say('extra', ['Holographic sight', 'Red dot'], 'Both sights want the same spot on the top rail. Confirm there\'s room for the two, or set one to None.');
    if (hasHolo && by('Scope')) say('extra', ['Holographic sight', 'Scope'], 'A scope usually leaves no room on the top rail for this sight. Plan to swap between them, or set one to None.');
    // A magnifier stands behind a red dot or holographic sight, and a scope takes the place of both
    const seen = hasHolo ?? by('Red dot'), flip = by('Magnifier'), under = gun ? railUnder(gun.fit, by('Optic mount') ? fit('Optic mount') : null) : null, long = seen ? fit(seen.role).size ?? SIGHT : null;
    if (flip && by('Scope')) say('extra', ['Magnifier', 'Scope'], 'A magnifier goes behind a red dot or holographic sight, not a scope. The scope zooms by itself, and it leaves no room.');
    else if (flip && !seen) say('extra', ['Magnifier'], 'A magnifier works behind a red dot or holographic sight. On its own it has nothing to aim with.', 'Holographic sight');
    if (flip && seen && fit('Magnifier').magnifier?.prism === false && fit(seen.role).prism) say('conflict', ['Magnifier', seen.role], `${flip.part.name.split(' ')[0]} says this magnifier doesn't work behind a prism sight, and the ${seen.part.name} is one.`, null, false, { name: 'Vortex', url: 'https://vortexoptics.com/vortex-micro-3x-magnifier.html' });
    for (const [role, glass, what] of [['Magnifier', flip && fit('Magnifier').glass, 'magnifier'], ['Holographic sight', !flip && fit('Holographic sight').glass, 'magnifier'], ['Scope', gun && by('Scope') && fit('Scope').glass, 'scope']]) {
      if (!glass || !under || (what === 'magnifier' && !seen)) continue; const plan = root.railPlan(under, glass, what === 'magnifier' ? long : null), where = by('Optic mount') ? 'mount\'s rail' : 'rail', no = noRoom(under, plan, what, where), roles = [role, by('Optic mount') ? 'Optic mount' : gun.role];
      if (no) say('conflict', roles, no, null, false, under.source); else if (plan.lean) say('extra', roles, `It fits, but the ${where} starts far forward. You'd hold your head about ${about(plan.lean)} farther forward than usual to see through it.`, null, true, under.source);
      if (!no && under.untried && what === 'magnifier') say('extra', roles, 'By measurement there is room for both, but I found nobody who has tried it on this mount.', null, true, under.source);
      if (!no && under.note && what === 'magnifier') say('extra', roles, under.note, null, true, under.source);
      if (!no && gun.role === 'Shotgun' && glass.relief < 3) say('extra', [role], `Your eye has to be ${about(glass.relief)} behind this ${what}, and a 12 gauge kicks hard. Leave room, or flip it aside for heavy loads.`, null, true);
    }
    for (const [role, what, more] of [['Holographic sight', 'sight', ' The EXPS3 models work with both.'], ['Red dot', 'sight', ''], ['Scope', 'scope', '']]) if (by(role) && fit(role).nightVision === false && by('IR laser')) say('extra', [role, 'IR laser'], `This ${what} isn't made for night vision, and your IR laser needs it.${more}`);

    // Lights, lasers and switches
    const light = fit('Weapon light'), ir = fit('IR light'), laser = fit('IR laser'), sw = fit('Remote switch');
    if (light.needsMount && !by('Light mount')) say('conflict', ['Weapon light'], 'This light is sold without a mount. Add the light mount.', 'Light mount');
    if (by('Remote switch') && sw.switchFamily) {
      const lamps = [light, ir].filter((f, i) => by(['Weapon light', 'IR light'][i]));
      if (lamps.length && !lamps.some(f => f.switchFamily === sw.switchFamily)) {
        say('conflict', ['Remote switch', 'Weapon light'], 'This switch needs an adapter to work with your light, and the light already comes with its own remote.', null, false, { name: 'Arisaka', url: 'https://arisakadefense.com/tailcap-adapter-streamlight-protac-railmount-hl-x/' });
      }
    }
    if (laser.hasWhiteLight && by('Weapon light')) say('extra', ['IR laser', 'Weapon light'], 'This laser unit already has a white light built in.');
    if (fit('Bipod').needsPicatinny && !by('Rail section')) say('extra', ['Bipod'], 'This bipod clamps to a Picatinny rail. Add the rail section.', 'Rail section');
    if (fit('Bipod').needsArca && !by('ARCA rail') && !rail.arca && !fit('Chassis').arca) say('conflict', ['Bipod'], 'This bipod clamps to an ARCA rail. Add one under the forend.', 'ARCA rail');

    // Complete guns: which version each part is made for, and what the slide or receiver accepts
    if (gun) {
      // A holster is molded around one shape: the pistol, plus the exact light on it. dot, threaded and comp are false where the maker says there is no room.
      const worn = fit('Holster').holster, lamp = by('Weapon light');
      if (worn) {
        if (lamp && !worn.lights) say('conflict', ['Holster', 'Weapon light'], 'This holster is molded for the pistol without a light. Pick one made for your light, or take the light off.', null, false, worn.source);
        else if (lamp && worn.maybe?.includes(lamp.sku)) say('extra', ['Holster', 'Weapon light'], `The maker names the ${worn.lamp}. Ask if it takes the ${lamp.part.name}.`, null, false, worn.source);
        else if (lamp && !worn.lights.includes(lamp.sku)) say('conflict', ['Holster', 'Weapon light'], `This holster is molded for the ${worn.lamp}, not the light you picked.`, null, false, worn.source);
        else if (!lamp && worn.lights) say('extra', ['Holster', gun.role], `This holster is made for the pistol with the ${worn.lamp} on it. Without that light it won't hold the pistol the way it should.`, worn.lights.length ? 'Weapon light' : null, false, worn.source);
        if (worn.dot === false && by('Red dot')) say('conflict', ['Holster', 'Red dot'], 'This holster isn\'t cut for a red dot.', null, false, worn.source);
        if (worn.dot === 'ask' && by('Red dot')) say('extra', ['Holster', 'Red dot'], 'The maker doesn\'t say if a red dot clears this holster. Ask first.', null, false, worn.source);
        if (worn.threaded === false && (gun.fit.threaded || by('Threaded barrel'))) say('conflict', ['Holster', by('Threaded barrel') ? 'Threaded barrel' : gun.role], 'This holster is closed at the end, so a threaded barrel won\'t fit.', null, false, worn.source);
        if (worn.threaded === undefined && (gun.fit.threaded || by('Threaded barrel'))) say('extra', ['Holster', by('Threaded barrel') ? 'Threaded barrel' : gun.role], 'The maker doesn\'t say if a threaded barrel fits. Ask first.', null, true, worn.source);
        if (by('Compensator') && !worn.comp) say('extra', ['Holster', 'Compensator'], 'A compensator makes the pistol longer and often wider. Ask the holster maker if it fits.', null, true, worn.source);
        if (by('Suppressor')) say('extra', ['Holster', 'Suppressor'], 'The pistol goes in this holster without the suppressor.', null, true, worn.source);
      }
      for (const p of picks) if (p !== gun && p.part && p.fit.fits && !p.fit.fits.includes(gun.sku) && !p.fit.orWith?.some(k => picks.some(q => q.sku === k))) say('conflict', [p.role, gun.role], `${p.fit.why} You picked the ${gun.part.name}.`);
      const dot = by('Red dot');
      if (dot && gun.fit.noDot) say('conflict', ['Red dot', gun.role], gun.fit.noDot);
      else if (dot && gun.fit.needsPlate) { if (!by('Optic plate')) say('extra', ['Red dot', gun.role], gun.fit.needsPlate, 'Optic plate'); }
      else if (dot && gun.fit.sight) say('extra', ['Red dot', gun.role], gun.fit.sight, null, true);
      // A bare handguard holds nothing until it is swapped for one with rails or slots. Lasers need Picatinny; the rest go on either.
      const hand = fit('Handguard'), swap = picks.some(p => p.role === 'Handguard') ? 'Handguard' : null;
      if (gun.fit.noRail) for (const role of ['Weapon light', 'IR light', 'Foregrip', 'IR laser']) if (by(role) && !hand.lights) say('conflict', [role, gun.role], gun.fit.noRail, swap);
      if (gun.fit.noRail && by('IR laser') && hand.lights && !hand.picatinny) say('conflict', ['IR laser', 'Handguard'], 'This laser clamps to a Picatinny rail, and this handguard has M-LOK slots. Pick a railed handguard.');
      const plate = fit('Optic plate'), suits = list => [].concat(dot?.fit.print ?? dot?.fit.footprint).some(p => list.includes(p));   // some sights come with an adapter for a second pattern
      if (dot && plate.holds && !suits(plate.holds)) say('conflict', ['Optic plate', 'Red dot'], 'This plate is cut for a different sight pattern. Pick the one that matches your red dot.');
      else if (dot && !plate.holds && !by('Optic mount') && gun.fit.prints && !gun.fit.noDot && !suits(gun.fit.prints)) say('conflict', ['Red dot', gun.role], gun.fit.otherPrint ?? 'The plate it comes with is cut for a different sight pattern.', by('Optic plate') || !picks.some(p => p.role === 'Optic plate') ? null : 'Optic plate');
      const base = fit('Optic mount'); if (by('Optic mount') && gun.fit.sideRail) say('extra', ['Optic mount', gun.role], gun.fit.sideRail.text, null, true, gun.fit.sideRail.source);
      if (dot && base.holds && !suits(base.holds)) say('conflict', ['Optic mount', 'Red dot'], 'This mount is cut for a different sight pattern. Pick one that matches your red dot.');
      if (dot?.fit.print && by('Optic mount') && !base.holds) say('extra', ['Red dot', 'Optic mount'], 'This sight bolts to a cut or a plate, not a rail. It needs a rail adapter plate to go on this mount.');
      for (const role of ['Red dot', 'Holographic sight', 'Scope']) if (by(role) && gun.fit.needsBase && !by('Optic mount')) say('conflict', [role], role === 'Scope' ? gun.fit.needsBase.replace(/sight needs/, 'scope needs') : gun.fit.needsBase, 'Optic mount');
      const thread = fit('Threaded barrel').thread ?? gun.fit.thread;
      const ends = picks.some(p => p.role === 'Muzzle device');
      if (by('Suppressor') && can.direct) {   // screws onto the barrel itself, through a threaded insert
        const insert = fit('Suppressor insert'), collar = by('Suppressor collar');
        if (by('Muzzle device')) say('conflict', ['Suppressor', 'Muzzle device'], 'This suppressor screws straight onto the barrel, where the muzzle device goes. Set the muzzle device to None.');
        if (thread && (insert.turns ?? can.direct) !== thread) say('conflict', ['Suppressor', gun.role], insert.turns ? `This insert is threaded ${insert.turns}, and the barrel is ${thread}.` : `This suppressor comes threaded ${can.direct}, and this barrel is ${thread}. It needs the matching insert.`, picks.some(p => p.role === 'Suppressor insert') && !insert.turns ? 'Suppressor insert' : null);
        if (/^24/.test(insert.turns) && !collar) say('conflict', ['Suppressor insert'], 'The 24 mm insert needs the M24 collar to lock.', 'Suppressor collar');
      } else if (by('Suppressor') && can.takes && ends && !by('Muzzle device')) say('conflict', ['Suppressor'], 'This suppressor locks onto a muzzle device. Add one it fits.', 'Muzzle device');
      if (thread && muzzle.thread && muzzle.thread !== thread) say('conflict', ['Muzzle device', gun.role], `This muzzle device is threaded ${muzzle.thread}, and the barrel is ${thread}.`);
      if (thread && by('Suppressor') && !can.direct && !(ends && can.takes)) say('extra', ['Suppressor'], `This barrel is threaded ${thread}. Order the suppressor's mount to match, because most come set up for something else.`, null, true);
      if (fit('Compensator').ownBarrel && by('Threaded barrel')) say('conflict', ['Compensator', 'Threaded barrel'], 'This compensator comes with its own barrel, so you only need one of the two.');
      if (fit('Compensator').needsLight && !by('Weapon light')) say('extra', ['Compensator'], fit('Compensator').needsLight, 'Weapon light');
      if (by('Compensator') && by('Suppressor')) say('conflict', ['Compensator', 'Suppressor'], 'Both go on the end of the barrel. Pick one.');
      if (fit('Weapon light').ownForend && by('Forend')) say('conflict', ['Weapon light', 'Forend'], 'This light is built into its own forend, so it takes the place of the one you picked.');
    }

    // What the makers and testers say about these exact parts
    for (const p of pairsFor(picks, pairs)) if (p.level !== 'good' && p.level !== 'ask') issues.push({ level: p.level, roles: p.roles, text: p.text, source: p.source, ...(p.advice ? { advice: true } : {}), ...(p.unsettled ? { unsettled: true } : {}) });
    return issues;
  };
})(globalThis);
