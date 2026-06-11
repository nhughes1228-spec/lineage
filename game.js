/* Lineage - a static Progress Knight-inspired evolutionary idle game.
   This version intentionally mirrors Progress Knight's core math:
   - 1 real second = 4 in-game days
   - 20 ticks/second target
   - task XP requirement = round(baseXP * (level + 1) * 1.01^level)
   - base XP gain = 10 XP per in-game day before multipliers
   - niche income = baseEnergy * (1 + log10(level + 1)) * multipliers
   - normal extinction preserves per-task max levels, then resets current levels/XP
*/

const SAVE_KEY = "lineage_save_v2";
const OLD_SAVE_KEYS = ["lineage_save_v1"];
const TICK_MS = 50;
const UPDATE_SPEED = 20;
const DAYS_PER_REAL_SECOND = 4;
const DAYS_PER_YEAR = 365;
const START_AGE_YEARS = 0;
const BASE_LIFESPAN_YEARS = 70;
const BASE_XP_GAIN_PER_DAY = 10;

const state = {
  ageDays: START_AGE_YEARS * DAYS_PER_YEAR,
  energy: 20,
  biomass: 0,
  generation: 1,
  totalRunDays: 0,
  lifetimeBiomass: 0,
  totalExtinctions: 0,
  geneticMemory: 0,
  lifetimeGeneticMemory: 0,
  currentNiche: "organic_molecule",
  currentSkill: "replication",
  currentHabitat: "chemical_soup",
  skills: {},
  niches: {},
  structures: {},
  memory: {},
  log: [],
  lastSaveAt: Date.now()
};

const skills = [
  { id: "replication", name: "Replication", desc: "Multiplies biomass growth and all adaptation XP.", baseXp: 100, effect: "xp_biomass" },
  { id: "membrane", name: "Membrane Control", desc: "Reduces metabolic expenses using Progress Knight's logarithmic reduction curve.", baseXp: 100, effect: "expense" },
  { id: "metabolism", name: "Metabolism", desc: "Multiplies energy gained from all niches.", baseXp: 100, effect: "energy" },
  { id: "mutation", name: "Mutation", desc: "Multiplies adaptation XP; faster experimentation means faster relearning.", baseXp: 200, effect: "skillxp" },
  { id: "tolerance", name: "Environmental Tolerance", desc: "Extends lifespan and keeps fragile complexity viable.", baseXp: 400, effect: "lifespan" },
  { id: "mobility", name: "Mobility", desc: "Unlocks active hunting, migration, and predator niches.", baseXp: 800, effect: "predator" },
  { id: "adhesion", name: "Adhesion", desc: "Unlocks mats, colonies, and multicellular precursors.", baseXp: 1600, effect: "biomass" },
  { id: "sensing", name: "Chemical Sensing", desc: "Improves niche mastery XP and unlocks smarter survival strategies.", baseXp: 3200, effect: "nichexp" },
  { id: "symbiosis", name: "Symbiosis", desc: "Reduces complex-structure costs and unlocks eukaryotic jumps.", baseXp: 10000, effect: "expense" },
  { id: "intelligence", name: "Proto-Intelligence", desc: "A late-game bridge toward behavior, culture, and directed evolution.", baseXp: 1000000, effect: "allxp" }
];

const niches = [
  { id: "organic_molecule", name: "Loose Organic Molecule", desc: "Technically interesting, barely alive.", baseEnergy: 5, baseBiomass: 0.00, baseXp: 50, complexity: 1, req: {} },
  { id: "rna_strand", name: "Self-Replicating RNA Strand", desc: "Replication becomes more than an accident.", baseEnergy: 9, baseBiomass: 0.04, baseXp: 100, complexity: 2, req: { replication: 10 } },
  { id: "lipid_bubble", name: "Lipid Bubble Drifter", desc: "A membrane makes the universe slightly less rude.", baseEnergy: 15, baseBiomass: 0.08, baseXp: 200, complexity: 3, req: { replication: 20, membrane: 10 } },
  { id: "proto_cell", name: "Proto-Cell", desc: "An enclosed chemical system with opinions.", baseEnergy: 40, baseBiomass: 0.16, baseXp: 400, complexity: 4, req: { replication: 35, membrane: 25, metabolism: 15 } },
  { id: "anaerobe", name: "Anaerobic Microbe", desc: "Energy from ancient chemistry, no oxygen required.", baseEnergy: 80, baseBiomass: 0.30, baseXp: 800, complexity: 5, req: { metabolism: 35, membrane: 30 } },
  { id: "thermal_vent", name: "Thermal Vent Specialist", desc: "Risky, rich, and boiling hot.", baseEnergy: 150, baseBiomass: 0.36, baseXp: 1600, complexity: 6, req: { metabolism: 55, tolerance: 35 } },
  { id: "microbial_mat", name: "Microbial Mat Dweller", desc: "A slimy empire of cooperation and surface area.", baseEnergy: 300, baseBiomass: 0.90, baseXp: 10000, complexity: 8, req: { adhesion: 45, replication: 55 } },
  { id: "photosynth", name: "Early Photosynthesizer", desc: "Sunlight becomes income. The atmosphere should worry.", baseEnergy: 1000, baseBiomass: 1.20, baseXp: 100000, complexity: 10, req: { metabolism: 75, sensing: 35 }, structureReq: "pigments" },
  { id: "oxygen_cell", name: "Oxygen-Tolerant Cell", desc: "What poisoned your ancestors now powers you.", baseEnergy: 3000, baseBiomass: 2.20, baseXp: 1000000, complexity: 13, req: { tolerance: 90, metabolism: 90 }, structureReq: "repair_proteins" },
  { id: "predatory_microbe", name: "Predatory Microbe", desc: "Other cells become snacks with membranes.", baseEnergy: 7500, baseBiomass: 2.80, baseXp: 10000000, complexity: 16, req: { mobility: 100, sensing: 95, membrane: 90 }, structureReq: "flagellum" },
  { id: "eukaryote", name: "Eukaryotic Cell", desc: "Compartments, organelles, and dramatic new upkeep.", baseEnergy: 50000, baseBiomass: 6.00, baseXp: 100000000, complexity: 21, req: { symbiosis: 85, membrane: 140, metabolism: 130 }, structureReq: "nucleus" },
  { id: "colonial_cluster", name: "Colonial Cluster", desc: "One cell is nice. Many cells are a strategy.", baseEnergy: 250000, baseBiomass: 15.0, baseXp: 10000000000, complexity: 28, req: { adhesion: 160, symbiosis: 110, replication: 170 }, structureReq: "adhesion_proteins" },
  { id: "simple_multicellular", name: "Simple Multicellular Organism", desc: "Specialized cells make complexity sustainable.", baseEnergy: 1000000, baseBiomass: 40.0, baseXp: 1000000000000, complexity: 38, req: { adhesion: 220, symbiosis: 180, sensing: 160 }, structureReq: "specialized_cells" },
  { id: "soft_grazer", name: "Soft-Bodied Grazer", desc: "You eat the world slowly and become harder to ignore.", baseEnergy: 5000000, baseBiomass: 120, baseXp: 100000000000000, complexity: 52, req: { mobility: 230, sensing: 250, tolerance: 210 }, structureReq: "tissues" },
  { id: "early_predator", name: "Early Predator", desc: "The ocean now contains consequences.", baseEnergy: 25000000, baseBiomass: 300, baseXp: 10000000000000000, complexity: 70, req: { mobility: 320, sensing: 310, metabolism: 325 }, structureReq: "nervous_tissue" }
];

const habitats = [
  { id: "chemical_soup", name: "Chemical Soup", desc: "No comfort, no upkeep, no multiplier.", expense: 0, effect: 1, req: {} },
  { id: "lipid_pocket", name: "Lipid Pocket", desc: "A sheltered droplet. +40% XP.", expense: 15, effect: 1.4, req: { membrane: 8 } },
  { id: "porous_rock", name: "Porous Rock Refuge", desc: "Mineral protection and better chemistry. 2x XP.", expense: 100, effect: 2, req: { membrane: 25, metabolism: 20 } },
  { id: "vent_colony", name: "Thermal Vent Colony", desc: "Dangerous but abundant. 3.5x XP.", expense: 750, effect: 3.5, req: { tolerance: 45, metabolism: 55 } },
  { id: "microbial_mat", name: "Microbial Mat", desc: "A stable home for a cooperative lineage. 6x XP.", expense: 3000, effect: 6, req: { adhesion: 75 } },
  { id: "protected_colony", name: "Protected Colony", desc: "Specialized layers buffer the outside world. 12x XP.", expense: 25000, effect: 12, req: { adhesion: 130, symbiosis: 80 } },
  { id: "symbiotic_ecosystem", name: "Symbiotic Ecosystem", desc: "A miniature world of mutual support. 25x XP.", expense: 300000, effect: 25, req: { symbiosis: 180, sensing: 150 } },
  { id: "engineered_biosphere", name: "Engineered Biosphere", desc: "The grand palace of cells. 60x XP.", expense: 5000000, effect: 60, req: { intelligence: 150, symbiosis: 250 } }
];

const structures = [
  { id: "book_of_chemistry", name: "Catalytic Surface", desc: "1.5x adaptation XP.", expense: 10, req: { metabolism: 8 }, effect: { skillXp: 1.5 } },
  { id: "membrane_shell", name: "Simple Membrane", desc: "1.15x lifespan and 1.2x niche XP.", expense: 50, req: { membrane: 18 }, effect: { lifespan: 1.15, nicheXp: 1.2 } },
  { id: "enzymes", name: "Enzyme Toolkit", desc: "2x niche mastery XP.", expense: 200, req: { metabolism: 35 }, effect: { nicheXp: 2 } },
  { id: "dna", name: "DNA Storage", desc: "1.5x all adaptation XP.", expense: 1000, req: { replication: 60, mutation: 35 }, effect: { skillXp: 1.5 } },
  { id: "flagellum", name: "Flagellum", desc: "Unlocks predation and doubles predator niche XP.", expense: 7500, req: { mobility: 75 }, effect: { predatorXp: 2 } },
  { id: "pigments", name: "Photosynthetic Pigments", desc: "Unlocks photosynthesis and gives 3x photosynthetic energy.", expense: 50000, req: { metabolism: 65, sensing: 35 }, effect: { photosynthesisEnergy: 3 } },
  { id: "repair_proteins", name: "Repair Proteins", desc: "1.35x lifespan and better hostile-atmosphere survival.", expense: 300000, req: { tolerance: 80, mutation: 60 }, effect: { lifespan: 1.35 } },
  { id: "study_lattice", name: "Genetic Study Lattice", desc: "2x adaptation XP.", expense: 1000000, req: { mutation: 125, replication: 120 }, effect: { skillXp: 2 } },
  { id: "nucleus", name: "Nucleus", desc: "Unlocks complex cells and 1.6x all XP.", expense: 5000000, req: { membrane: 130, replication: 130 }, effect: { allXp: 1.6 } },
  { id: "mitochondria", name: "Mitochondria", desc: "The powerhouse, naturally. 3x energy.", expense: 10000000, req: { symbiosis: 110, metabolism: 145 }, effect: { energy: 3 } },
  { id: "adhesion_proteins", name: "Adhesion Proteins", desc: "Unlocks stable colonies and 1.8x biomass.", expense: 50000000, req: { adhesion: 150 }, effect: { biomass: 1.8 } },
  { id: "specialized_cells", name: "Specialized Cells", desc: "Unlocks true multicellularity and 2x all XP.", expense: 250000000, req: { adhesion: 210, symbiosis: 170 }, effect: { allXp: 2 } },
  { id: "tissues", name: "Tissue Layers", desc: "Bigger bodies. 2.5x biomass and 1.25x lifespan.", expense: 1000000000, req: { adhesion: 260, tolerance: 230 }, effect: { biomass: 2.5, lifespan: 1.25 } },
  { id: "nervous_tissue", name: "Nervous Tissue", desc: "Behavior enters the game. 3x all XP.", expense: 10000000000, req: { sensing: 300, mobility: 285 }, effect: { allXp: 3 } }
];

const memoryUpgrades = [
  { id: "primordial_head_start", name: "Primordial Head Start", desc: "Start each lineage with more Energy and Biomass.", baseCost: 3, max: 20 },
  { id: "fossil_record", name: "Fossil Record", desc: "+10% Genetic Memory gained per level.", baseCost: 8, max: 25 },
  { id: "deep_resilience", name: "Deep Resilience", desc: "+5% lifespan per level.", baseCost: 5, max: 30 },
  { id: "efficient_expression", name: "Efficient Expression", desc: "Small global XP multiplier: +5% per level.", baseCost: 6, max: 30 },
  { id: "lean_complexity", name: "Lean Complexity", desc: "Small global expense reduction: -3% per level.", baseCost: 7, max: 25 }
];

function init() {
  skills.forEach(s => state.skills[s.id] ??= { level: 0, xp: 0, maxLevel: 0 });
  niches.forEach(n => state.niches[n.id] ??= { level: 0, xp: 0, maxLevel: 0 });
  structures.forEach(s => state.structures[s.id] ??= false);
  memoryUpgrades.forEach(m => state.memory[m.id] ??= 0);
  if (!state.currentHabitat) state.currentHabitat = "chemical_soup";
  if (state.age !== undefined && state.ageDays === undefined) state.ageDays = state.age * DAYS_PER_YEAR;
  if (!state.log?.length) addLog("A fragile lineage begins in the chemical dark.");
}

function fmt(n, digits = 1) {
  if (!Number.isFinite(n)) return "∞";
  if (Math.abs(n) < 1000) return n.toFixed(digits);
  const units = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  let u = 0;
  while (Math.abs(n) >= 1000 && u < units.length - 1) { n /= 1000; u++; }
  return n.toFixed(2) + units[u];
}

function fmtDays(days) {
  const years = Math.floor(days / DAYS_PER_YEAR);
  const rem = Math.floor(days % DAYS_PER_YEAR);
  return `${years}y ${rem}d`;
}

function xpRequired(level, baseXp) {
  return Math.round(baseXp * (level + 1) * Math.pow(1.01, level));
}

function taskMemoryMultiplier(data) {
  return 1 + (data?.maxLevel || 0) / 10;
}

function skillLevel(id) { return state.skills[id]?.level || 0; }
function nicheLevel(id) { return state.niches[id]?.level || 0; }
function owned(id) { return !!state.structures[id]; }
function memoryLevel(id) { return state.memory[id] || 0; }
function currentNiche() { return niches.find(n => n.id === state.currentNiche) || niches[0]; }
function currentSkill() { return skills.find(s => s.id === state.currentSkill) || skills[0]; }
function currentHabitat() { return habitats.find(h => h.id === state.currentHabitat) || habitats[0]; }

function skillEffect(id, base = 0.01) {
  return 1 + base * skillLevel(id);
}

function logReduction(level) {
  return Math.max(0.1, 1 - (Math.log(level + 1) / Math.log(7)) / 10);
}

function effects() {
  const e = {
    energy: 1,
    biomass: 1,
    skillXp: 1,
    nicheXp: 1,
    allXp: 1,
    lifespan: 1,
    expense: 1,
    memoryGain: 1,
    predatorXp: 1,
    photosynthesisEnergy: 1
  };

  e.energy *= skillEffect("metabolism", 0.01);
  e.biomass *= skillEffect("replication", 0.01) * skillEffect("adhesion", 0.01);
  e.skillXp *= skillEffect("replication", 0.01) * skillEffect("mutation", 0.01);
  e.nicheXp *= skillEffect("sensing", 0.01);
  e.allXp *= skillEffect("intelligence", 0.01);
  e.lifespan *= skillEffect("tolerance", 0.01);
  e.expense *= logReduction(skillLevel("membrane"));
  e.expense *= logReduction(skillLevel("symbiosis"));

  e.memoryGain *= 1 + memoryLevel("fossil_record") * 0.10;
  e.lifespan *= 1 + memoryLevel("deep_resilience") * 0.05;
  e.allXp *= 1 + memoryLevel("efficient_expression") * 0.05;
  e.expense *= Math.max(0.1, 1 - memoryLevel("lean_complexity") * 0.03);

  for (const s of structures) {
    if (!owned(s.id)) continue;
    const fx = s.effect || {};
    if (fx.energy) e.energy *= fx.energy;
    if (fx.biomass) e.biomass *= fx.biomass;
    if (fx.skillXp) e.skillXp *= fx.skillXp;
    if (fx.nicheXp) e.nicheXp *= fx.nicheXp;
    if (fx.allXp) e.allXp *= fx.allXp;
    if (fx.lifespan) e.lifespan *= fx.lifespan;
    if (fx.predatorXp) e.predatorXp *= fx.predatorXp;
    if (fx.photosynthesisEnergy) e.photosynthesisEnergy *= fx.photosynthesisEnergy;
  }

  return e;
}

function maxAgeDays() {
  return BASE_LIFESPAN_YEARS * DAYS_PER_YEAR * effects().lifespan;
}

function habitatXpMultiplier() {
  return currentHabitat().effect;
}

function habitatExpensePerDay() {
  return currentHabitat().expense;
}

function structureExpensePerDay() {
  return structures.reduce((sum, s) => sum + (owned(s.id) ? s.expense : 0), 0);
}

function complexityExpensePerDay() {
  const n = currentNiche();
  return 1 + Math.pow(n.complexity, 1.35) * 2.5;
}

function totalExpensePerDay() {
  return (complexityExpensePerDay() + habitatExpensePerDay() + structureExpensePerDay()) * effects().expense;
}

function energyGainPerDay() {
  const n = currentNiche();
  let val = n.baseEnergy * (1 + Math.log10(nicheLevel(n.id) + 1)) * effects().energy;
  if (n.id === "photosynth") val *= effects().photosynthesisEnergy;
  return val;
}

function biomassGainPerDay() {
  const n = currentNiche();
  return n.baseBiomass * (1 + Math.log10(nicheLevel(n.id) + 1)) * effects().biomass;
}

function netEnergyPerDay() { return energyGainPerDay() - totalExpensePerDay(); }
function perSecond(perDay) { return perDay * DAYS_PER_REAL_SECOND; }

function skillXpGainPerDay(skillId = state.currentSkill) {
  const data = state.skills[skillId];
  return BASE_XP_GAIN_PER_DAY * effects().skillXp * effects().allXp * habitatXpMultiplier() * taskMemoryMultiplier(data);
}

function nicheXpGainPerDay(nicheId = state.currentNiche) {
  const n = niches.find(x => x.id === nicheId) || currentNiche();
  const data = state.niches[nicheId];
  let val = BASE_XP_GAIN_PER_DAY * effects().nicheXp * effects().allXp * habitatXpMultiplier() * taskMemoryMultiplier(data);
  if (n.id === "predatory_microbe" || n.id === "early_predator") val *= effects().predatorXp;
  return val;
}

function hasReq(req = {}) {
  return Object.entries(req).every(([id, lvl]) => skillLevel(id) >= lvl);
}

function reqText(req = {}, structureReq = null) {
  const parts = Object.entries(req).map(([id, lvl]) => `${skills.find(s => s.id === id)?.name || id} ${lvl}`);
  if (structureReq) parts.push(`${structures.find(s => s.id === structureReq)?.name || structureReq}`);
  return parts.length ? parts.join(", ") : "None";
}

function nicheUnlocked(n) { return hasReq(n.req) && (!n.structureReq || owned(n.structureReq)); }
function habitatUnlocked(h) { return hasReq(h.req); }
function structureUnlocked(s) { return hasReq(s.req); }

function levelTask(data, baseXp, label) {
  let leveled = 0;
  while (data.xp >= xpRequired(data.level, baseXp)) {
    data.xp -= xpRequired(data.level, baseXp);
    data.level += 1;
    leveled += 1;
    if (data.level > data.maxLevel) data.maxLevel = data.level;
  }
  if (leveled === 1) addLog(`${label} reached level ${data.level}.`);
  if (leveled > 1) addLog(`${label} surged ${leveled} levels to ${data.level}.`);
}

function tick(realSeconds) {
  const gameDays = realSeconds * DAYS_PER_REAL_SECOND;
  state.ageDays += gameDays;
  state.totalRunDays += gameDays;

  const eGain = energyGainPerDay();
  const bGain = biomassGainPerDay();
  const expense = totalExpensePerDay();

  state.energy += (eGain - expense) * gameDays;
  state.biomass += bGain * gameDays;
  state.lifetimeBiomass += bGain * gameDays;

  const skDef = currentSkill();
  const sk = state.skills[skDef.id];
  sk.xp += skillXpGainPerDay(skDef.id) * gameDays;
  levelTask(sk, skDef.baseXp, skDef.name);

  const nDef = currentNiche();
  const nn = state.niches[nDef.id];
  nn.xp += nicheXpGainPerDay(nDef.id) * gameDays;
  levelTask(nn, nDef.baseXp, nDef.name);

  if (state.energy < 0) {
    stripComplexity();
  }

  if (state.ageDays >= maxAgeDays()) {
    doExtinction("Your lineage reached its natural limit.");
  }
}

function stripComplexity() {
  const hadAnything = state.currentHabitat !== "chemical_soup" || Object.values(state.structures).some(Boolean);
  state.energy = 0;
  state.currentHabitat = "chemical_soup";
  structures.forEach(s => state.structures[s.id] = false);
  if (hadAnything) addLog("Energy crashed below zero. The lineage shed costly complexity and reverted to chemical survival.");
  if (netEnergyPerDay() < 0 && state.currentNiche !== "organic_molecule") {
    state.currentNiche = "organic_molecule";
    addLog("The lineage retreated to the simplest niche to avoid extinction.");
  }
  if (netEnergyPerDay() < 0) doExtinction("Even stripped to the minimum, metabolism failed.");
}

function memoryGainPreview() {
  const totalSkillLevels = skills.reduce((sum, s) => sum + skillLevel(s.id), 0);
  const totalNicheLevels = niches.reduce((sum, n) => sum + nicheLevel(n.id), 0);
  const highestComplexity = niches.reduce((best, n) => state.niches[n.id]?.level > 0 ? Math.max(best, n.complexity) : best, currentNiche().complexity);
  const biomassScore = Math.pow(Math.max(1, state.lifetimeBiomass), 0.35);
  const survivalYears = Math.max(1, state.totalRunDays / DAYS_PER_YEAR);
  const survivalScore = Math.pow(survivalYears, 0.75);
  const levelScore = totalSkillLevels * 0.05 + totalNicheLevels * 0.10;
  const complexityScore = Math.pow(highestComplexity, 1.15);
  const raw = (complexityScore + levelScore + biomassScore + survivalScore) / 4;
  return Math.max(1, Math.floor(raw * effects().memoryGain));
}

function preserveMaxLevels() {
  skills.forEach(s => {
    const data = state.skills[s.id];
    data.maxLevel = Math.max(data.maxLevel || 0, data.level || 0);
  });
  niches.forEach(n => {
    const data = state.niches[n.id];
    data.maxLevel = Math.max(data.maxLevel || 0, data.level || 0);
  });
}

function doExtinction(reason = "The lineage ends.") {
  preserveMaxLevels();
  const savedSkillMax = {};
  const savedNicheMax = {};
  skills.forEach(s => savedSkillMax[s.id] = state.skills[s.id].maxLevel || 0);
  niches.forEach(n => savedNicheMax[n.id] = state.niches[n.id].maxLevel || 0);

  const gain = memoryGainPreview();
  state.geneticMemory += gain;
  state.lifetimeGeneticMemory += gain;
  state.totalExtinctions += 1;
  addLog(`${reason} Extinction grants ${gain} Genetic Memory. Max-level memory preserved.`);

  const preservedMemory = {};
  memoryUpgrades.forEach(m => preservedMemory[m.id] = state.memory[m.id]);
  const startBoost = memoryLevel("primordial_head_start");

  state.ageDays = START_AGE_YEARS * DAYS_PER_YEAR;
  state.energy = 20 + startBoost * 15;
  state.biomass = startBoost * 2;
  state.generation += 1;
  state.totalRunDays = 0;
  state.lifetimeBiomass = 0;
  state.currentNiche = "organic_molecule";
  state.currentSkill = "replication";
  state.currentHabitat = "chemical_soup";
  state.skills = {};
  state.niches = {};
  state.structures = {};
  state.memory = preservedMemory;
  skills.forEach(s => state.skills[s.id] = { level: 0, xp: 0, maxLevel: savedSkillMax[s.id] || 0 });
  niches.forEach(n => state.niches[n.id] = { level: 0, xp: 0, maxLevel: savedNicheMax[n.id] || 0 });
  structures.forEach(s => state.structures[s.id] = false);
  save();
  render();
}

function addLog(text) {
  state.log.push({ t: Date.now(), text });
  if (state.log.length > 100) state.log.shift();
}

function selectHabitat(id) {
  const h = habitats.find(x => x.id === id);
  if (!h || !habitatUnlocked(h) || state.currentHabitat === id) return;
  state.currentHabitat = id;
  addLog(`Habitat shifted to ${h.name}.`);
  render();
}

function toggleStructure(id) {
  const s = structures.find(x => x.id === id);
  if (!s || !structureUnlocked(s)) return;
  state.structures[id] = !state.structures[id];
  addLog(`${state.structures[id] ? "Integrated" : "Shed"} structure: ${s.name}.`);
  render();
}

function buyMemory(id) {
  const m = memoryUpgrades.find(x => x.id === id);
  if (!m) return;
  const lvl = memoryLevel(id);
  if (lvl >= m.max) return;
  const cost = memoryCost(m, lvl);
  if (state.geneticMemory < cost) return;
  state.geneticMemory -= cost;
  state.memory[id] += 1;
  addLog(`Genetic Memory upgraded: ${m.name} level ${state.memory[id]}.`);
  render();
}

function memoryCost(m, lvl) { return Math.ceil(m.baseCost * Math.pow(1.55, lvl)); }

function save() {
  state.lastSaveAt = Date.now();
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
}

function migrateSave(parsed) {
  if (parsed.age !== undefined && parsed.ageDays === undefined) parsed.ageDays = parsed.age * DAYS_PER_YEAR;
  if (!parsed.currentHabitat) parsed.currentHabitat = "chemical_soup";
  if (!parsed.skills) parsed.skills = {};
  if (!parsed.niches) parsed.niches = {};
  for (const id of Object.keys(parsed.skills)) parsed.skills[id].maxLevel ??= parsed.skills[id].level || 0;
  for (const id of Object.keys(parsed.niches)) parsed.niches[id].maxLevel ??= parsed.niches[id].level || 0;
  return parsed;
}

function load() {
  let raw = localStorage.getItem(SAVE_KEY);
  if (!raw) {
    for (const key of OLD_SAVE_KEYS) {
      raw = localStorage.getItem(key);
      if (raw) break;
    }
  }
  if (!raw) return false;
  try {
    const parsed = migrateSave(JSON.parse(raw));
    Object.assign(state, parsed);
    init();
    addLog("Save loaded from local storage.");
    return true;
  } catch {
    return false;
  }
}

function exportSave() {
  const text = btoa(unescape(encodeURIComponent(JSON.stringify(state))));
  navigator.clipboard?.writeText(text);
  addLog("Save exported to clipboard.");
  alert("Save copied to clipboard.");
}

function importSave(text) {
  try {
    const parsed = migrateSave(JSON.parse(decodeURIComponent(escape(atob(text.trim())))));
    Object.assign(state, parsed);
    init();
    save();
    addLog("Imported save successfully.");
    render();
  } catch {
    alert("That import code did not work.");
  }
}

function hardReset() {
  if (!confirm("Hard reset Lineage? This deletes all progress.")) return;
  localStorage.removeItem(SAVE_KEY);
  OLD_SAVE_KEYS.forEach(k => localStorage.removeItem(k));
  location.reload();
}

function render() {
  renderStats();
  renderNiches();
  renderSkills();
  renderHabitats();
  renderStructures();
  renderMemory();
  renderLog();
}

function renderStats() {
  const stats = [
    ["Generation", state.generation],
    ["Time Scale", `${DAYS_PER_REAL_SECOND} days/sec`],
    ["Age", `${fmtDays(state.ageDays)} / ${fmtDays(maxAgeDays())}`],
    ["Energy", fmt(state.energy, 1)],
    ["Energy/day", fmt(energyGainPerDay(), 1)],
    ["Expenses/day", fmt(totalExpensePerDay(), 1)],
    ["Net Energy/sec", fmt(perSecond(netEnergyPerDay()), 2)],
    ["Biomass", fmt(state.biomass, 1)],
    ["Biomass/sec", fmt(perSecond(biomassGainPerDay()), 2)],
    ["Habitat XP", `${fmt(habitatXpMultiplier(), 1)}x`],
    ["Genetic Memory", fmt(state.geneticMemory, 0)],
    ["Extinction Gain", `+${fmt(memoryGainPreview(), 0)}`]
  ];
  document.getElementById("organismStats").innerHTML = stats.map(([label, value]) => `
    <div class="stat"><div class="stat-label">${label}</div><div class="stat-value">${value}</div></div>
  `).join("");

  const lifePct = Math.min(100, Math.max(0, (state.ageDays / maxAgeDays()) * 100));
  document.getElementById("lifeBar").style.width = `${lifePct}%`;
  document.getElementById("lifeText").textContent = `${fmtDays(Math.max(0, maxAgeDays() - state.ageDays))} left`;
  const reserveDays = totalExpensePerDay() > 0 ? state.energy / totalExpensePerDay() : 999;
  const energyPct = Math.max(0, Math.min(100, (reserveDays / 30) * 100));
  document.getElementById("energyBar").style.width = `${energyPct}%`;
  document.getElementById("energyText").textContent = `${fmt(reserveDays, 1)} days of reserve`;
  document.getElementById("currentNicheName").textContent = currentNiche().name;
  document.getElementById("currentSkillName").textContent = currentSkill().name;
}

function renderNiches() {
  const el = document.getElementById("nicheList");
  el.innerHTML = niches.map(n => {
    const unlocked = nicheUnlocked(n);
    const active = n.id === state.currentNiche;
    const data = state.niches[n.id];
    const req = xpRequired(data.level, n.baseXp);
    const pct = Math.min(100, (data.xp / req) * 100);
    const memory = taskMemoryMultiplier(data);
    return `<div class="card ${active ? "active" : ""} ${!unlocked ? "locked" : ""}">
      <div class="card-top">
        <div><h3>${n.name}</h3><p>${n.desc}</p></div>
        <button ${!unlocked || active ? "disabled" : ""} onclick="selectNiche('${n.id}')">${active ? "Active" : unlocked ? "Select" : "Locked"}</button>
      </div>
      <div class="progress-line"><div style="width:${pct}%"></div></div>
      <div class="meta">
        <span>Level ${data.level}</span><span>Max ${data.maxLevel || 0} = ${fmt(memory, 1)}x XP</span>
        <span>Base XP ${fmt(n.baseXp, 0)}</span><span>${fmt(data.xp, 1)} / ${fmt(req, 1)} XP</span>
        <span>Energy ${fmt(n.baseEnergy * (1 + Math.log10(data.level + 1)), 1)}/day</span><span>Biomass ${fmt(n.baseBiomass * (1 + Math.log10(data.level + 1)), 2)}/day</span>
      </div>
      ${!unlocked ? `<div class="requirements">Requires: ${reqText(n.req, n.structureReq)}</div>` : ""}
    </div>`;
  }).join("");
}

function renderSkills() {
  const el = document.getElementById("skillList");
  el.innerHTML = skills.map(s => {
    const active = s.id === state.currentSkill;
    const data = state.skills[s.id];
    const req = xpRequired(data.level, s.baseXp);
    const pct = Math.min(100, (data.xp / req) * 100);
    const memory = taskMemoryMultiplier(data);
    return `<div class="card ${active ? "active" : ""}">
      <div class="card-top">
        <div><h3>${s.name}</h3><p>${s.desc}</p></div>
        <button ${active ? "disabled" : ""} onclick="selectSkill('${s.id}')">${active ? "Training" : "Train"}</button>
      </div>
      <div class="progress-line"><div style="width:${pct}%"></div></div>
      <div class="meta">
        <span>Level ${data.level}</span><span>Max ${data.maxLevel || 0} = ${fmt(memory, 1)}x XP</span>
        <span>Base XP ${fmt(s.baseXp, 0)}</span><span>${fmt(data.xp, 1)} / ${fmt(req, 1)} XP</span>
        <span>XP/day ${fmt(skillXpGainPerDay(s.id), 1)}</span><span>Effect type: ${s.effect}</span>
      </div>
    </div>`;
  }).join("");
}

function renderHabitats() {
  const el = document.getElementById("habitatList");
  if (!el) return;
  el.innerHTML = habitats.map(h => {
    const unlocked = habitatUnlocked(h);
    const active = h.id === state.currentHabitat;
    return `<div class="card ${active ? "active" : ""} ${!unlocked ? "locked" : ""}">
      <div class="card-top">
        <div><h3>${h.name}</h3><p>${h.desc}</p></div>
        <button ${!unlocked || active ? "disabled" : ""} onclick="selectHabitat('${h.id}')">${active ? "Active" : unlocked ? "Move" : "Locked"}</button>
      </div>
      <div class="meta"><span>Expense ${fmt(h.expense, 0)}/day</span><span>XP ${fmt(h.effect, 1)}x</span></div>
      ${!unlocked ? `<div class="requirements">Requires: ${reqText(h.req)}</div>` : ""}
    </div>`;
  }).join("");
}

function renderStructures() {
  const el = document.getElementById("structureList");
  el.innerHTML = structures.map(s => {
    const isOwned = owned(s.id);
    const unlocked = structureUnlocked(s);
    return `<div class="card ${isOwned ? "owned" : ""} ${!unlocked ? "locked" : ""}">
      <div class="card-top">
        <div><h3>${s.name}</h3><p>${s.desc}</p></div>
        <button ${!unlocked ? "disabled" : ""} onclick="toggleStructure('${s.id}')">${isOwned ? "Shed" : unlocked ? "Integrate" : "Locked"}</button>
      </div>
      <div class="meta"><span>Expense ${fmt(s.expense, 0)}/day</span><span>${isOwned ? "Active" : "Inactive"}</span></div>
      ${!unlocked ? `<div class="requirements">Requires: ${reqText(s.req)}</div>` : ""}
    </div>`;
  }).join("");
}

function renderMemory() {
  const el = document.getElementById("memoryList");
  el.innerHTML = memoryUpgrades.map(m => {
    const lvl = memoryLevel(m.id);
    const cost = memoryCost(m, lvl);
    const maxed = lvl >= m.max;
    return `<div class="card ${lvl > 0 ? "owned" : ""}">
      <div class="card-top">
        <div><h3>${m.name}</h3><p>${m.desc}</p></div>
        <button ${maxed || state.geneticMemory < cost ? "disabled" : ""} onclick="buyMemory('${m.id}')">${maxed ? "Max" : `Buy ${cost}`}</button>
      </div>
      <div class="meta"><span>Level ${lvl} / ${m.max}</span><span>Available GM ${fmt(state.geneticMemory, 0)}</span></div>
    </div>`;
  }).join("");
}

function renderLog() {
  document.getElementById("log").innerHTML = state.log.map(entry => `<div class="log-entry">${entry.text}</div>`).join("");
}

function selectNiche(id) {
  const n = niches.find(x => x.id === id);
  if (!n || !nicheUnlocked(n)) return;
  state.currentNiche = id;
  addLog(`Shifted niche to ${n.name}.`);
  render();
}

function selectSkill(id) {
  if (!skills.some(s => s.id === id)) return;
  state.currentSkill = id;
  addLog(`Adaptation focus changed to ${currentSkill().name}.`);
  render();
}

window.selectNiche = selectNiche;
window.selectSkill = selectSkill;
window.selectHabitat = selectHabitat;
window.toggleStructure = toggleStructure;
window.buyMemory = buyMemory;

function wireUi() {
  document.getElementById("saveBtn").addEventListener("click", () => { save(); addLog("Game saved."); renderLog(); });
  document.getElementById("exportBtn").addEventListener("click", exportSave);
  document.getElementById("resetBtn").addEventListener("click", hardReset);
  document.getElementById("extinctBtn").addEventListener("click", () => doExtinction("You intentionally ended the lineage at its peak."));

  const dialog = document.getElementById("importDialog");
  document.getElementById("importBtn").addEventListener("click", () => dialog.showModal());
  document.getElementById("cancelImport").addEventListener("click", () => dialog.close());
  document.getElementById("confirmImport").addEventListener("click", () => {
    importSave(document.getElementById("importText").value);
    dialog.close();
  });
}

function start() {
  if (!load()) init();
  wireUi();
  render();
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    const realSeconds = Math.min(1, (now - last) / 1000);
    last = now;
    tick(realSeconds);
    render();
    if (Date.now() - state.lastSaveAt > 10000) save();
  }, TICK_MS);
}

start();
