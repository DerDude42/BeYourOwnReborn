/* =================================================================
   MAGIE: Mana, Zauber, Forschung in Schulen, Storylines (Anlehnung an Magic Research)
   Wird nach config.js geladen und ergänzt RESOURCE-/ACTIVITY-Konfiguration.
   ================================================================= */
const BUFF_CONFIG = {
    rage:    { name: "Kampfrausch",    text: "Angriff ×1,5" },
    blade:   { name: "Glutklinge",     text: "Angriff ×2" },
    shield:  { name: "Gezeitenschild", text: "40 % weniger Schaden" },
    insight: { name: "Einsicht",       text: "Wissen ×2" },
    wise:    { name: "Weitsicht",      text: "Fähigkeiten-XP ×2" }
};
function buffOn(id) { return state.buffs && (state.buffs[id] || 0) > 0; }
function atkBuffMult() { return buffOn("blade") ? 2 : buffOn("rage") ? 1.5 : 1; }
function dmgBuffMult() { return buffOn("shield") ? 0.6 : 1; }
function addRes(key, v) { state.resources[key].current = clampRes(key, state.resources[key].current + v); }

/* ---- Ressourcen & Aktivitäten ---- */
RESOURCE_CONFIG.mana = { name: "Mana", hasMax: true, start: 0, max: 20, visible: () => !!state.flags.magicOpen };
RESOURCE_CONFIG.knowledge = { name: "Wissen", hasMax: false, start: 0, visible: () => !!state.flags.magicOpen };

function manaGainPerTick() { return 0.5 + itemBonus("manaGain"); }
function knowledgeGainPerTick() { return (1 + itemBonus("knowledgeGain")) * (buffOn("insight") ? 2 : 1); }

ACTIVITY_CONFIG.push({
    id: "manaGather", tab: "loop", name: "Mana sammeln",
    desc: "Sammelt Mana aus der Umgebung. Mana wird für Zauber und zum Studieren gebraucht.",
    visible: () => !!state.flags.magicOpen,
    drain: { energy: 0.3 },
    gain: () => ({ mana: manaGainPerTick() }),
    onTick: () => { state.counters.mana = (state.counters.mana || 0) + manaGainPerTick(); },
    info: () => `+${fmt(manaGainPerTick())} Mana/Tick · -0,3 Energie/Tick`
});
ACTIVITY_CONFIG.push({
    id: "study", tab: "loop", name: "Studieren",
    desc: "Du liest im alten Zauberbuch und sammelst Wissen. Wissen wird für die Forschung in den Schulen verwendet.",
    visible: () => !!state.flags.magicOpen,
    drain: { energy: 0.3, mana: 0.15 },
    gain: () => ({ knowledge: knowledgeGainPerTick() }),
    onTick: () => { state.counters.knowledge = (state.counters.knowledge || 0) + knowledgeGainPerTick(); },
    info: () => `+${fmt(knowledgeGainPerTick())} Wissen/Tick · -0,3 Energie, -0,15 Mana/Tick`
});

/* ---- Zauber ---- */
const SPELL_CONFIG = [
    { id: "spark",  name: "Funke",          cost: 2,  node: null,  desc: "Ein Funke bringt dir 3 Gold.",
      cast: () => { addRes("money", 3 * goldMult()); return "Funke: +3 Gold"; } },
    { id: "mend",   name: "Heilen",         cost: 4,  node: null,  desc: "Stellt 30 % der maximalen Gesundheit wieder her.",
      cast: () => { addRes("health", resMax("health") * 0.3); return "Heilen"; } },
    { id: "rage",   name: "Kampfrausch",    cost: 6,  node: "f1",  desc: "Angriff ×1,5 für 60 Ticks.", buff: ["rage", 60] },
    { id: "blade",  name: "Glutklinge",     cost: 15, node: "f4",  desc: "Angriff ×2 für 40 Ticks.", buff: ["blade", 40] },
    { id: "spring", name: "Heilquelle",     cost: 10, node: "w1",  desc: "Stellt die Gesundheit vollständig wieder her.",
      cast: () => { state.resources.health.current = resMax("health"); return "Heilquelle"; } },
    { id: "shield", name: "Gezeitenschild", cost: 12, node: "w4",  desc: "40 % weniger Kampfschaden für 60 Ticks.", buff: ["shield", 60] },
    { id: "bounty", name: "Fülle",          cost: 6,  node: "e3",  desc: "Beschwört 8 Essen.",
      cast: () => { addRes("food", 8); return "Fülle: +8 Essen"; } },
    { id: "haste",  name: "Eile",           cost: 6,  node: "a1",  desc: "Gibt sofort 3 Energie.",
      cast: () => { addRes("energy", 3); return "Eile: +3 Energie"; } },
    { id: "wise",   name: "Weitsicht",      cost: 10, node: "a4",  desc: "Fähigkeiten-XP ×2 für 120 Ticks.", buff: ["wise", 120] },
    { id: "insight",name: "Einsicht",       cost: 8,  node: "r4",  desc: "Wissen ×2 für 60 Ticks.", buff: ["insight", 60] }
];
function spellById(id) { return SPELL_CONFIG.find(s => s.id === id); }
function spellUnlocked(s) { return !s.node || !!state.research[s.node]; }
function castSpell(id) {
    const s = spellById(id);
    if (!s || !spellUnlocked(s)) return;
    if (state.resources.mana.current + 1e-9 < s.cost) { showToast("Nicht genug Mana"); return; }
    state.resources.mana.current -= s.cost;
    let msg = s.name;
    if (s.buff) { state.buffs[s.buff[0]] = s.buff[1]; msg = `${s.name} (${BUFF_CONFIG[s.buff[0]].text}, ${s.buff[1]} Ticks)`; }
    else msg = s.cast();
    state.counters.cast = (state.counters.cast || 0) + 1;
    setStatus(msg);
    updateUI();
}

/* ---- Forschung ---- */
const RESEARCH_COSTS = [40, 90, 200, 450, 1000, 2200];
const SCHOOL_CONFIG = [
    { id: "f", name: "Schule des Feuers", nodes: [
        { name: "Kampfrausch", spell: "rage" }, { name: "Glühende Hände", fx: { atk: 0.5 } }, { name: "Heißes Blut", fx: { atk: 1 } },
        { name: "Glutklinge", spell: "blade" }, { name: "Stahl und Flamme", fx: { atk: 1.5 } }, { name: "Feuerherz", fx: { atk: 2.5 } } ] },
    { id: "w", name: "Schule des Wassers", nodes: [
        { name: "Heilquelle", spell: "spring" }, { name: "Klares Wasser", fx: { maxHealth: 5 } }, { name: "Fließende Kraft", fx: { manaRegen: 0.01 } },
        { name: "Gezeitenschild", spell: "shield" }, { name: "Tiefe Ruhe", fx: { maxHealth: 10 } }, { name: "Ozeanseele", fx: { maxHealth: 20, healthRegen: 0.03 } } ] },
    { id: "e", name: "Schule der Erde", nodes: [
        { name: "Mana-Speicher", fx: { maxMana: 8 } }, { name: "Fleißige Hände", fx: { jobGold: 0.1 } }, { name: "Fülle", spell: "bounty" },
        { name: "Steinhaut", fx: { maxHealth: 5, maxEnergy: 2 } }, { name: "Reiche Ernte", fx: { jobGold: 0.15 } }, { name: "Bergherz", fx: { maxHealth: 10, maxEnergy: 4 } } ] },
    { id: "a", name: "Schule der Luft", nodes: [
        { name: "Eile", spell: "haste" }, { name: "Leichte Schritte", fx: { maxEnergy: 2 } }, { name: "Klarer Geist", fx: { knowledgeGain: 0.25 } },
        { name: "Weitsicht", spell: "wise" }, { name: "Windlauf", fx: { maxEnergy: 3 } }, { name: "Sturmatem", fx: { energyRegen: 0.03 } } ] },
    { id: "r", name: "Arkanum", need: () => !!state.flags.chronikOpen, nodes: [
        { name: "Mana-Quelle", fx: { manaGain: 0.25 } }, { name: "Tiefes Wissen", fx: { knowledgeGain: 0.5 } }, { name: "Großer Speicher", fx: { maxMana: 20 } },
        { name: "Einsicht", spell: "insight" }, { name: "Mana-Strom", fx: { manaGain: 0.5 } }, { name: "Allwissen", fx: { knowledgeGain: 1 } } ] }
];
// Knoten-IDs: Schule + laufende Nummer (f1 … f6)
for (const sc of SCHOOL_CONFIG) sc.nodes.forEach((n, i) => { n.id = sc.id + (i + 1); n.cost = RESEARCH_COSTS[i]; n.school = sc.id; });
function nodeById(id) { for (const sc of SCHOOL_CONFIG) for (const n of sc.nodes) if (n.id === id) return n; return null; }
function nodeDesc(n) {
    if (n.spell) return `Schaltet den Zauber „${spellById(n.spell).name}“ frei: ${spellById(n.spell).desc}`;
    return Object.entries(n.fx).map(([k, v]) => `${FX_LABELS[k] || k} +${v}`).join(", ");
}
const FX_LABELS = { atk: "Angriff", maxHealth: "Max. Gesundheit", maxEnergy: "Max. Energie", maxMana: "Max. Mana", manaRegen: "Mana/Tick", manaGain: "Mana beim Sammeln",
    knowledgeGain: "Wissen beim Studieren", jobGold: "Arbeits-Gold", healthRegen: "Gesundheit/Tick", energyRegen: "Energie/Tick" };
function schoolOpen(sc) { return !sc.need || sc.need(); }
function nextNode(sc) { return sc.nodes.find(n => !state.research[n.id]) || null; }
function researchCount() { return Object.keys(state.research).length; }
function researchBonus(name) {
    let t = 0;
    for (const sc of SCHOOL_CONFIG) for (const n of sc.nodes) if (state.research[n.id] && n.fx && n.fx[name]) t += n.fx[name];
    return t;
}
function doResearch(id) {
    const n = nodeById(id);
    if (!n || state.research[id]) return;
    const sc = SCHOOL_CONFIG.find(s => s.id === n.school);
    if (!schoolOpen(sc) || nextNode(sc) !== n) return;
    if (state.resources.knowledge.current + 1e-9 < n.cost) { showToast("Nicht genug Wissen"); return; }
    state.resources.knowledge.current -= n.cost;
    state.research[id] = true;
    showToast(`Erforscht: ${n.name}`);
    updateUI();
}

/* ---- Storylines (Aufgaben mit Belohnung) ---- */
// prog: [aktuell, Ziel]; reward: { knowledge, mana, money, bonus: { name: wert } }
const STORYLINE_CONFIG = [
    { id: "q1",  line: "Der Lehrling", title: "Das erste Buch",     goal: "50 Wissen gesammelt", prog: () => [state.counters.knowledge || 0, 50],
      reward: { bonus: { maxMana: 3 } }, text: "Die Seiten riechen nach Staub und Rauch. Zwischen Skizzen und Formeln findest du das erste Wort der Magie." },
    { id: "q2",  line: "Der Lehrling", title: "Mana fließt",        goal: "200 Mana gesammelt", prog: () => [state.counters.mana || 0, 200],
      reward: { bonus: { manaGain: 0.1 } }, text: "Du spürst, wie die Luft um dich dichter wird. Mana sammelt sich wie Tau." },
    { id: "q3",  line: "Der Lehrling", title: "Erste Zauber",       goal: "5 Zauber gewirkt", prog: () => [state.counters.cast || 0, 5],
      reward: { knowledge: 30 }, text: "Ein Funke, ein Hauch von Wärme. Es fühlt sich an wie Atmen." },
    { id: "q4",  line: "Der Lehrling", title: "Schüler der Schulen",goal: "3 Forschungen", prog: () => [researchCount(), 3],
      reward: { bonus: { knowledgeGain: 0.1 } }, text: "Die vier Schulen kennen deinen Namen. Jede verlangt etwas anderes." },
    { id: "q5",  line: "Der Lehrling", title: "Fortgeschritten",    goal: "8 Forschungen", prog: () => [researchCount(), 8],
      reward: { bonus: { maxMana: 5 } }, text: "Ein Lehrling erkennt Muster. Du erkennst sie schon im Schlaf." },
    { id: "q6",  line: "Der Lehrling", title: "Magister",           goal: "15 Forschungen", prog: () => [researchCount(), 15],
      reward: { bonus: { manaRegen: 0.01 } }, text: "Harwin nennt dich nun Magister. Ein ungewohntes Wort für einen früheren Bettler." },
    { id: "q7",  line: "Der Lehrling", title: "Erzmagier",          goal: "30 Forschungen", prog: () => [researchCount(), 30],
      reward: { bonus: { atk: 1, maxHealth: 10 } }, text: "Es gibt nichts mehr, was die Schulen dich lehren könnten. Außer dem, was noch niemand weiß." },
    { id: "q8",  line: "Der Dorfheld", title: "Ein Name im Dorf",   goal: "15 Ruhm", prog: () => [state.resources.fame.current, 15],
      reward: { money: 30 }, text: "Kinder winken dir zu. Die Köchin legt dir ein Stück Brot beiseite." },
    { id: "q9",  line: "Der Dorfheld", title: "Wolfsbezwinger",     goal: "Wolf besiegt", prog: () => [Math.min(1, winsOf("cave")), 1],
      reward: { bonus: { maxEnergy: 1 } }, text: "Ihr Heulen ist verstummt. In den Höfen brennen wieder Lichter bis spät in die Nacht." },
    { id: "q10", line: "Der Dorfheld", title: "Morwens Fall",       goal: "Hexe Morwen besiegt", prog: () => [Math.min(1, winsOf("boss1")), 1],
      reward: { bonus: { atk: 0.5 } }, text: "Der Nebel im Moor lichtet sich. Der erste Siegelstein summt in deiner Tasche." },
    { id: "q11", line: "Der Dorfheld", title: "Hrungnirs Fall",     goal: "Frostriese besiegt", prog: () => [Math.min(1, winsOf("boss2")), 1],
      reward: { bonus: { atk: 0.5, maxHealth: 5 } }, text: "Die Berge werden still. Der zweite Stein ist blau wie gefrorenes Wasser." },
    { id: "q12", line: "Der Dorfheld", title: "Valdrics Fall",      goal: "Ascheritter besiegt", prog: () => [Math.min(1, winsOf("boss3")), 1],
      reward: { bonus: { atk: 1 } }, text: "Unter der Rüstung war nichts als Glut. Der dritte Stein pulsiert im Takt deines Herzens." },
    { id: "q13", line: "Der Dorfheld", title: "Der Wächter",        goal: "Wächter der Chronik besiegt", prog: () => [Math.min(1, winsOf("finale")), 1],
      reward: { knowledge: 500, bonus: { maxHealth: 20 } }, text: "Der Wächter zerfällt zu Staub. Auf dem Altar liegt eine leere Seite, die auf deine Geschichte wartet." },
    { id: "q14", line: "Der Chronist", title: "Die erste Seite",    goal: "1 Seite aufgeschlagen", prog: () => [state.meta.pages, 1],
      reward: { bonus: { knowledgeGain: 0.2 } }, text: "Du gehst in den Ruhestand und beginnst doch von vorn. Die Erinnerungen bleiben." },
    { id: "q15", line: "Der Chronist", title: "Drei Seiten",        goal: "3 Seiten", prog: () => [state.meta.pages, 3],
      reward: { bonus: { manaGain: 0.2 } }, text: "Die Welt wiederholt sich, aber du tust es nicht." },
    { id: "q16", line: "Der Chronist", title: "Fünf Seiten",        goal: "5 Seiten", prog: () => [state.meta.pages, 5],
      reward: { bonus: { atk: 1, maxHealth: 15 } }, text: "Harwin spricht dich mit Namen an, bevor du etwas sagst." },
    { id: "q17", line: "Der Chronist", title: "Zehn Seiten",        goal: "10 Seiten", prog: () => [state.meta.pages, 10],
      reward: { knowledge: 2000, bonus: { maxEnergy: 5 } }, text: "Du bist keine Figur im Buch mehr. Du bist die Hand, die es schreibt." },
    { id: "q18", line: "Der Wanderer", title: "Küchenroutine",      goal: "20x Küchenhilfe", prog: () => [usesOf("kitchen"), 20],
      reward: { bonus: { jobGold: 0.05 } }, text: "Der Topf gehört dir. Die Köchin nennt dich den besten Lehrling, den sie je hatte." },
    { id: "q19", line: "Der Wanderer", title: "Jäger",              goal: "50x Jagen", prog: () => [usesOf("hunt"), 50],
      reward: { bonus: { maxHealth: 3 } }, text: "Wild ist scheu, aber du bist es nicht mehr." },
    { id: "q20", line: "Der Wanderer", title: "Wache",              goal: "30x Patrouille", prog: () => [usesOf("patrol"), 30],
      reward: { bonus: { maxEnergy: 2 } }, text: "Die Nacht ist dein Revier. Nichts im Dorf geschieht ohne dein Wissen." },
    { id: "q21", line: "Der Wanderer", title: "Waldläufer",         goal: "15x Wald erkunden", prog: () => [usesOf("forest"), 15],
      reward: { knowledge: 40 }, text: "Zwischen den Bäumen findest du Zeichen, die älter sind als das Dorf." },
    { id: "q22", line: "Der Wanderer", title: "Moorgänger",         goal: "20x Nebelmoor erkunden", prog: () => [usesOf("explore1"), 20],
      reward: { bonus: { maxHealth: 5 } }, text: "Die Irrlichter folgen dir jetzt, statt dich zu führen." },
    { id: "q23", line: "Der Lehrling", title: "Zauberer",           goal: "100 Zauber gewirkt", prog: () => [state.counters.cast || 0, 100],
      reward: { bonus: { manaRegen: 0.01 } }, text: "Ein Wink genügt. Manche sagen, du zauberst im Schlaf." },
    { id: "q24", line: "Der Wanderer", title: "Meister der Künste", goal: "Eine Fähigkeit weiterentwickelt", prog: () => [SKILL_CONFIG.some(c => skillOf(c.id).tier >= 1) ? 1 : 0, 1],
      reward: { bonus: { maxEnergy: 2 } }, text: "Was du kannst, kannst du jetzt besser. Das nennt man Meisterschaft." }
];
function questDone(q) { const p = q.prog(); return p[0] >= p[1]; }
function questClaimable(q) { return !state.claimed[q.id] && questDone(q); }
function storyBonus(name) { return (state.sBonus && state.sBonus[name]) || 0; }
function claimQuest(id) {
    const q = STORYLINE_CONFIG.find(x => x.id === id);
    if (!q || !questClaimable(q)) return;
    state.claimed[id] = true;
    const r = q.reward, parts = [];
    if (r.knowledge) { addRes("knowledge", r.knowledge); parts.push(`+${r.knowledge} Wissen`); }
    if (r.mana) { addRes("mana", r.mana); parts.push(`+${r.mana} Mana`); }
    if (r.money) { addRes("money", r.money); parts.push(`+${r.money} Gold`); }
    if (r.bonus) for (const [k, v] of Object.entries(r.bonus)) { state.sBonus[k] = (state.sBonus[k] || 0) + v; parts.push(`${FX_LABELS[k] || k} +${v}`); }
    showToast(`${q.title}: ${parts.join(", ")}`);
    setStatus(q.text);
    updateUI();
    saveGame();
}
function claimableCount() { return STORYLINE_CONFIG.filter(questClaimable).length; }

/* ---- UI: Tab „Magie“ (Zauber, Forschung) + Storylines im Chronik-Tab ---- */
function buildMagic() {
    ui.magicTab = document.getElementById('tab-btn-magic');
    const m = ui.magic = { spells: {}, nodes: {}, quests: {}, schoolBox: {} };
    m.info = document.getElementById('magic-info');
    const sl = document.getElementById('spell-list');
    for (const s of SPELL_CONFIG) {
        const b = createCardButton(s.name, () => castSpell(s.id), 'btn-reward');
        b.desc.textContent = s.desc;
        sl.appendChild(b.btn);
        m.spells[s.id] = b;
    }
    const sb = document.getElementById('school-list');
    for (const sc of SCHOOL_CONFIG) {
        const h = document.createElement('h3'); h.className = 'story-chapter'; h.textContent = sc.name;
        sb.appendChild(h); m.schoolBox[sc.id] = h;
        const list = document.createElement('div'); list.className = 'btn-list'; sb.appendChild(list);
        for (const n of sc.nodes) {
            const b = createCardButton(n.name, () => doResearch(n.id), 'btn-reward');
            b.desc.textContent = nodeDesc(n);
            list.appendChild(b.btn);
            m.nodes[n.id] = b;
        }
    }
    const qb = document.getElementById('quest-list');
    for (const q of STORYLINE_CONFIG) {
        const b = createCardButton(q.title, () => claimQuest(q.id), 'btn-reward');
        qb.appendChild(b.btn);
        m.quests[q.id] = b;
    }
}
let lastClaimable = 0;
function updateMagic() {
    const m = ui.magic;
    if (!m) return;
    const show = !!state.flags.magicOpen;
    if (ui.magicTab.hidden === show) ui.magicTab.hidden = !show;
    const buffs = Object.entries(state.buffs).map(([k, v]) => `${BUFF_CONFIG[k].name} (${Math.ceil(v)})`).join(" · ");
    setText(m.info, `Wissen ${fmt(state.resources.knowledge.current)} · Mana ${fmt(state.resources.mana.current)}/${fmt(resMax("mana"))}${buffs ? " · Aktiv: " + buffs : ""}`);
    for (const s of SPELL_CONFIG) {
        const b = m.spells[s.id], ok = spellUnlocked(s);
        b.btn.hidden = !ok;
        setText(b.right, `${s.cost} Mana`);
        b.btn.disabled = state.resources.mana.current + 1e-9 < s.cost;
    }
    for (const sc of SCHOOL_CONFIG) {
        const open = schoolOpen(sc);
        m.schoolBox[sc.id].hidden = !open;
        m.schoolBox[sc.id].nextSibling.hidden = !open;
        const nx = nextNode(sc);
        for (const n of sc.nodes) {
            const b = m.nodes[n.id], done = !!state.research[n.id];
            b.btn.hidden = !open || (!done && n !== nx);
            setText(b.right, done ? "Erforscht" : `${n.cost} Wissen`);
            b.btn.disabled = done || n !== nx || state.resources.knowledge.current + 1e-9 < n.cost;
        }
    }
    // Storylines (im Chronik-Tab)
    let lastLine = null;
    for (const q of STORYLINE_CONFIG) {
        const b = m.quests[q.id], p = q.prog(), done = !!state.claimed[q.id];
        setText(b.right, done ? "Abgeschlossen" : questDone(q) ? "Abholen" : `${fmt(Math.min(p[0], p[1]))}/${fmt(p[1])}`);
        setText(b.desc, done ? q.text : `${q.line}: ${q.goal}`);
        const r = q.reward, parts = [];
        if (r.knowledge) parts.push(`+${r.knowledge} Wissen`);
        if (r.mana) parts.push(`+${r.mana} Mana`);
        if (r.money) parts.push(`+${r.money} Gold`);
        if (r.bonus) for (const [k, v] of Object.entries(r.bonus)) parts.push(`${FX_LABELS[k] || k} +${v}`);
        setText(b.extra, done ? "" : "Belohnung: " + parts.join(", "));
        b.btn.disabled = !questClaimable(q);
        b.btn.hidden = done;
        b.bar.style.width = Math.min(100, p[0] / p[1] * 100).toFixed(1) + '%';
    }
    const qc = document.getElementById("quest-card");
    if (qc) qc.hidden = STORYLINE_CONFIG.every(q => state.claimed[q.id]);
    const cc = claimableCount();
    if (cc > lastClaimable && ui.chronikTab && currentTab !== 'chronik') ui.chronikTab.classList.add('glow');
    lastClaimable = cc;
}
