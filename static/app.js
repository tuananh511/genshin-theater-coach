/**
 * app.js — Task 9: fetch GET /api/theater and render the acts accordion.
 *
 * All render functions are pure (data -> DOM element, no fetch/DOM globals
 * inside them except `document.createElement`) so they can be exercised from
 * test-app.html with a fixed fixture instead of a real network call.
 *
 * Wiki-markup handling (see PROJECT_MEMORY.md "Known Bugs" for Task 9):
 * the API returns raw wiki markup in a few fields — `<br>` in `target` /
 * `level_raw`, and `'''bold'''` in `stage_effects`. This file is the only
 * layer that turns that markup into HTML (backend intentionally stays raw).
 */

// ---------------------------------------------------------------------------
// Wiki markup helpers
// ---------------------------------------------------------------------------

/** Escape HTML special chars before we selectively re-introduce safe tags. */
function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Convert wiki markup to safe inline HTML:
 * - `<br>` (any case/self-closing form) -> real <br>
 * - `'''bold'''` -> <strong>bold</strong>
 * Everything else is HTML-escaped first, so this is safe to assign to
 * innerHTML.
 */
function wikiToHtml(raw) {
  if (raw === null || raw === undefined) return "";
  let escaped = escapeHtml(raw);
  escaped = escaped.replaceAll(/&lt;br\s*\/?&gt;/gi, "<br>");
  escaped = escaped.replaceAll(/'''(.+?)'''/g, "<strong>$1</strong>");
  return escaped;
}

/** Same as wikiToHtml but for short inline chip text (no <br>, just bold + trim). */
function wikiToInlineText(raw) {
  if (raw === null || raw === undefined) return "";
  return String(raw).replaceAll(/'''(.+?)'''/g, "$1").trim();
}

// ---------------------------------------------------------------------------
// Pure render functions: EnemyWarning / VariantWarning / BattleWarning / ActWarning -> DOM
// ---------------------------------------------------------------------------

/**
 * Task 9.6/9.11/9.13: enemy icon <img>.
 *
 * Root cause CONFIRMED via real DevTools Network-tab data (not a guess this
 * time — see PROJECT_MEMORY.md Task 9.13): the failing request comes back
 * `404` with `content-type: image/jpeg` (i.e. Fandom *did* generate the
 * thumbnail — it's just refusing to serve it to this request), while
 * pasting the exact same URL directly into the address bar always returns
 * `200` on the very first try. The one variable that differs between those
 * two cases is the `Referer` header: a browser sends it automatically for
 * an `<img src>` load (the app's own localhost page), but sends none for a
 * typed-URL navigation. That matches Fandom/Fastly hotlink protection by
 * Referer, not a thumbnail-generation race — the earlier Task 9.6/9.11
 * theory (slow async resize, fixed by waiting/retrying) was a plausible
 * but wrong guess made without Network-tab access from the sandbox.
 *
 * Fix: `referrerpolicy="no-referrer"` on the <img> so the browser omits
 * the Referer header, matching the typed-URL case that always works.
 *
 * The retry loop below is kept as a cheap second line of defense (e.g. for
 * genuine transient network blips) but is no longer expected to be doing
 * the real work — with no Referer sent, the request should just succeed
 * on the first attempt.
 */
function buildEnemyIconEl(iconUrl) {
  const icon = document.createElement("img");
  icon.className = "enemy__icon";
  icon.src = iconUrl;
  icon.alt = "";
  icon.loading = "lazy";
  icon.referrerPolicy = "no-referrer";

  const RETRY_DELAYS_MS = [1500, 3000, 6000, 10000];
  let attempt = 0;
  icon.addEventListener("error", () => {
    if (attempt >= RETRY_DELAYS_MS.length) {
      icon.remove();
      return;
    }
    const delay = RETRY_DELAYS_MS[attempt];
    attempt += 1;
    setTimeout(() => {
      // Force a fresh request even though the URL string is unchanged —
      // reassigning the identical value to .src is not guaranteed to
      // re-trigger a load in every browser after a failed fetch.
      icon.removeAttribute("src");
      icon.src = iconUrl;
    }, delay);
  });

  return icon;
}

function buildEnemyEl(enemy) {
  const el = document.createElement("div");
  el.className = "enemy " + (enemy.unknown ? "enemy--unknown" : "enemy--has-data");

  const head = document.createElement("div");
  head.className = "enemy__head";

  const nameGroup = document.createElement("div");
  nameGroup.className = "enemy__name-group";

  if (enemy.icon_url) {
    nameGroup.appendChild(buildEnemyIconEl(enemy.icon_url));
  }

  const name = document.createElement("span");
  name.className = "enemy__name";
  const countLabel = enemy.count === -1 ? "" : ` ×${enemy.count}`;
  name.textContent = `${enemy.enemy_name}${countLabel}`;
  nameGroup.appendChild(name);

  head.appendChild(nameGroup);

  if (enemy.aura) {
    const aura = document.createElement("span");
    aura.className = "enemy__aura";
    aura.textContent = `aura: ${enemy.aura}`;
    head.appendChild(aura);
  }

  el.appendChild(head);

  if (enemy.unknown) {
    const note = document.createElement("p");
    note.className = "enemy__unknown-note";
    note.textContent = "Chưa có dữ liệu về quái tên này.";
    el.appendChild(note);
    return el;
  }

  const badges = document.createElement("div");
  badges.className = "enemy__badges";

  if (enemy.use && enemy.use.length > 0) {
    const badge = document.createElement("span");
    badge.className = "badge badge--use";
    badge.textContent = `Dùng: ${enemy.use.join(" / ")}`;
    badges.appendChild(badge);
  }
  if (enemy.avoid && enemy.avoid.length > 0) {
    const badge = document.createElement("span");
    badge.className = "badge badge--avoid";
    badge.textContent = `Tránh: ${enemy.avoid.join(" / ")}`;
    badges.appendChild(badge);
  }
  if (enemy.is_bounty_target) {
    const badge = document.createElement("span");
    badge.className = "badge badge--bounty";
    badge.title = "Mục tiêu bounty";
    badge.textContent = "⚠️ Bounty";
    badges.appendChild(badge);
  }

  if (badges.children.length > 0) {
    el.appendChild(badges);
  }

  if (enemy.note) {
    const note = document.createElement("p");
    note.className = "enemy__note";
    note.textContent = enemy.note;
    el.appendChild(note);
  }

  return el;
}

function buildWaveEl(wave, waveIndex) {
  const el = document.createElement("div");
  el.className = "wave";

  const label = document.createElement("div");
  label.className = "wave__label";
  label.textContent = `Wave ${waveIndex}`;
  el.appendChild(label);

  for (const enemy of wave) {
    el.appendChild(buildEnemyEl(enemy));
  }

  return el;
}

function buildVariantEl(variant) {
  const el = document.createElement("section");
  el.className = "variant";

  const meta = document.createElement("div");
  meta.className = "variant__meta";

  const index = document.createElement("span");
  index.className = "variant__index";
  index.textContent = `Biến thể ${variant.variant_index}`;
  meta.appendChild(index);

  if (variant.advantage) {
    meta.appendChild(buildChip("Lợi thế", variant.advantage));
  }
  if (variant.level_raw) {
    meta.appendChild(buildChip("Cấp", variant.level_raw));
  }
  if (variant.target) {
    meta.appendChild(buildChip("Mục tiêu", variant.target));
  }

  el.appendChild(meta);

  (variant.waves || []).forEach((wave, i) => {
    el.appendChild(buildWaveEl(wave, i + 1));
  });

  return el;
}

function buildChip(label, value) {
  const chip = document.createElement("span");
  chip.className = "variant__chip";
  const labelEl = document.createElement("span");
  labelEl.className = "chip__label";
  labelEl.textContent = label;
  chip.appendChild(labelEl);
  const valueEl = document.createElement("span");
  valueEl.className = "chip__value";
  valueEl.innerHTML = " " + wikiToHtml(value); // wikiToHtml escapes + converts <br>/'''bold'''
  chip.appendChild(valueEl);
  return chip;
}

function buildBattleEl(battle) {
  const el = document.createElement("section");
  el.className = "battle";

  const name = document.createElement("h3");
  name.className = "battle__name";
  name.textContent = battle.battle_name ? `Battle: ${battle.battle_name}` : "Battle";
  el.appendChild(name);

  if (battle.stage_effects && battle.stage_effects.length > 0) {
    const list = document.createElement("ul");
    list.className = "stage-effects";
    for (const effect of battle.stage_effects) {
      const item = document.createElement("li");
      item.className = "stage-effects__item";
      item.innerHTML = wikiToHtml(effect);
      list.appendChild(item);
    }
    el.appendChild(list);
  }

  for (const variant of battle.variants || []) {
    el.appendChild(buildVariantEl(variant));
  }

  return el;
}

function buildActEl(act) {
  const el = document.createElement("article");
  el.className = "act is-open";

  const header = document.createElement("button");
  header.type = "button";
  header.className = "act__header";
  header.setAttribute("aria-expanded", "true");

  const name = document.createElement("span");
  name.className = "act__name";
  name.textContent = act.act_name;
  header.appendChild(name);

  const chevron = document.createElement("span");
  chevron.className = "act__chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.textContent = "▸";
  header.appendChild(chevron);

  header.addEventListener("click", () => {
    const isOpen = el.classList.toggle("is-open");
    header.setAttribute("aria-expanded", String(isOpen));
    body.style.display = isOpen ? "" : "none";
  });

  el.appendChild(header);

  const body = document.createElement("div");
  body.className = "act__body";

  if (act.description) {
    const desc = document.createElement("p");
    desc.className = "act__desc";
    desc.innerHTML = wikiToHtml(act.description);
    body.appendChild(desc);
  }

  for (const battle of act.battles || []) {
    body.appendChild(buildBattleEl(battle));
  }

  el.appendChild(body);

  return el;
}

/**
 * Render a list of ActWarning-shaped objects into `container` (replaces
 * existing content). Pure w.r.t. globals other than `document` — safe to
 * call from a test harness with a fixture.
 */
function renderActs(container, acts) {
  container.innerHTML = "";
  for (const act of acts) {
    container.appendChild(buildActEl(act));
  }
}

// ---------------------------------------------------------------------------
// Task 9.7: team planner — user's own roster + Vigor/boss-reservation logic
// ---------------------------------------------------------------------------
//
// Grounded facts this planner relies on (verified via multiple independent
// player guides, not guessed — see PROJECT_MEMORY.md Task 9.7/9.10 for
// sources):
//   - Every character starts a Theater run with exactly 2 Vigor stacks.
//   - Each ACT's Battle Event a character is fielded in consumes 1 Vigor
//     stack; at 0 stacks that character can no longer be used for the rest
//     of the run (short of a Rewind, which resets everything anyway).
//   - The 4 boss ("Climactic Showdown") acts are Act 3, 6, 8, and 10.
//   - Task 9.10 (bug report — fixed a real modeling error, not a fact
//     change): an Act's `battles[]` sub-entries named e.g. "Normal" /
//     "Elite Assault" are ALTERNATIVE difficulty choices for the *same*
//     single encounter — you pick and play exactly one, never both. The
//     previous code treated every `battles[]` entry as its own sequential
//     Battle Event, which could suggest a team, use it, then immediately
//     suggest the *same* team again for the "other" battle in that Act and
//     dock Vigor a 2nd time — e.g. 2→0 Vigor from a single Act. Confirmed
//     via web search (see PROJECT_MEMORY.md): "Usually, there's either
//     Battle: Normal or Battle: Elite" — a choice, not a sequence. Fixed:
//     exactly one team + one Vigor cost per Act, regardless of how many
//     `battles[]` alternatives it lists.
//   - Task 9.10 (2nd bug report): at the very start of a run you only have
//     the Opening/Trial Cast the game hands you — every other Alternate
//     Cast member on your roster is obtained progressively via Companion
//     Events/battle completions (and which one shows up is random), not
//     available upfront. The previous code let Act 1's suggested team draw
//     from the ENTIRE roster, which could suggest characters the player
//     could not possibly have yet. Fixed: added an optional `starting` flag
//     per roster member ("có sẵn từ đầu") — if the user has flagged at
//     least one, Act 1's team is restricted to flagged members only. Acts
//     2+ still use the full roster (by then at least one Companion
//     Event has happened, but WHICH member joined is random and not
//     something we can know/plan around without guessing game data — see
//     CLAUDE.md "never guess game data" — so this stays an approximation,
//     not a full unlock-timeline simulation).

//   - Task 9.12 (feature request, not a bug — user wants season-wide
//     allocation, not per-Act-in-isolation): the old algorithm solved each
//     Act independently in isolation, in Act order — so a character could
//     get "used up" on an early Act's room purely by chance while a later
//     Act (possibly a Boss Act) needed that exact element more and had no
//     other option. Fixed: `computeTeamPlan` now collects every Act's room
//     requirement as a "coverage task" across the WHOLE season up front,
//     ranks tasks by importance (Boss Acts first — that's what `reserve`
//     was always meant to protect for — then by Act order as a tiebreak),
//     and satisfies them in that order against one shared Vigor budget, so
//     a scarce element goes to its most important Act first regardless of
//     chronological order. This is a greedy heuristic, not a proven-optimal
//     solver (an exact solve would need a real optimization library, which
//     this project deliberately stays without — see "Decisions" in
//     PROJECT_MEMORY.md, kept dependency-free on purpose) — for an
//     uncovered room it reports WHY (no matching element in the roster at
//     all, vs. a matching character exists but got prioritized for a more
//     important Act instead) so the player can still override by hand.

// Phase 2.6.1: Combat Role — an explicit, user-set description of what a
// character FUNDAMENTALLY does in combat (Main DPS / Sub DPS / Support /
// Flex). This is deliberately a PERMANENT roster field (same storage as
// `power`/`element`/`reserve`/`starting`), separate from — and never
// auto-derived into — "Coach Role" (CORE/SUPPORT/FILLER, see
// computeTeamComposition below), which is the character's role in THIS
// Act's recommended team and can already differ run to run.
//
// Per the task spec: Combat Role is an INPUT to composition, not a forced
// mapping — a "Support" character can still become CORE (they cover a
// room), and a "Main DPS" character can still end up in the SUPPORT/FILLER
// bucket (that bucket is a power-tier slot, not a job title) if that is
// genuinely the best assignment. See compositionCandidateSort below for the
// one place this field is actually read.
//
// Declared here (before compositionCandidateSort/COMBAT_ROLE_TIEBREAK
// below, which reference COMBAT_ROLE_UNASSIGNED at module-evaluation time)
// rather than alongside the other roster-field constants (power, further
// down this file) — top-level `const` is not hoisted the way `function` is,
// so a later declaration would be a real TDZ bug here, not just a style
// choice.
const COMBAT_ROLES = ["Main DPS", "Sub DPS", "Support", "Flex"];
// Explicit "no data yet" state (requirement: don't silently assert a role
// for characters saved before this field existed) — a real, visible value
// distinct from any of the 4 real roles above, never treated as a
// preference for or against any Coach Role bucket.
const COMBAT_ROLE_UNASSIGNED = "Unassigned";

/** Coerce any raw `combatRole` value (missing, wrong type, an old/typo'd
 * string, ...) into one of the 4 known roles or the explicit "Unassigned"
 * fallback — mirrors normalizePower's "never throw, never lose the rest of
 * the member" contract. Never guesses a real role from other fields (name,
 * element, ...) — see module comment above. */
function normalizeCombatRole(rawCombatRole) {
  return COMBAT_ROLES.includes(rawCombatRole) ? rawCombatRole : COMBAT_ROLE_UNASSIGNED;
}

const BOSS_ACT_NAMES = new Set(["Act 3", "Act 6", "Act 8", "Act 10"]);
const TEAM_SIZE = 4;

/** Every advantage string an Act's variants mention, de-duplicated, in the
 * order first seen. Variants are random alternatives (you only see one per
 * run), so this is "the element(s) you might need", not "you'll need all". */
function collectActAdvantages(act) {
  const seen = [];
  for (const battle of act.battles || []) {
    for (const variant of battle.variants || []) {
      if (!variant.advantage) continue;
      for (const line of String(variant.advantage).split(/<br\s*\/?>/i)) {
        const trimmed = line.trim();
        if (trimmed && !seen.includes(trimmed)) seen.push(trimmed);
      }
    }
  }
  return seen;
}

/**
 * Task 9.11: an Act's advantage requirements can differ per "room" (variant)
 * within the same battle path — e.g. this season's Act 2 has one room
 * fine with Lightning/Cryo (and to avoid Hydro) and another room that
 * specifically wants Hydro (real bug report, not a hypothetical). The old
 * `collectActAdvantages` flattened every variant's advantage into one
 * merged list, hiding that a single suggested team might satisfy one room
 * and not the other. This groups by distinct advantage text instead, so
 * each group ("room") can be shown and checked separately. Battles that are
 * ALTERNATIVE difficulty choices (Task 9.10 — e.g. "Normal"/"Elite Assault")
 * naturally collapse together here whenever they happen to ask for the same
 * advantage, and stay distinct when they don't — either way this is display
 * only, it doesn't change Vigor cost or the Task 9.10 fix (still 1 team/Act).
 */
function collectActRooms(act) {
  const rooms = [];
  for (const battle of act.battles || []) {
    for (const variant of battle.variants || []) {
      if (!variant.advantage) continue;
      const lines = String(variant.advantage)
        .split(/<br\s*\/?>/i)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length === 0) continue;
      const key = lines.join(" | ");
      if (!rooms.some((r) => r.key === key)) rooms.push({ key, advantages: lines });
    }
  }
  return rooms;
}

/**
 * Phase 2.6.2: normalized BattleVariant data for a single Act, flattened
 * across all of that Act's battles — preserves the useful fields the API
 * already returns (see BattleVariant/EnemyEntry in app/theater_collector.py
 * and _serialize_variant/_serialize_battle in app/api.py for the exact
 * boundary shape this reads) instead of collapsing them the way
 * collectActRooms() does.
 *
 * Why this exists alongside collectActRooms(): collectActRooms() is correct
 * and untouched for its own job (Act-level advantage-coverage scoring in
 * computeTeamPlan / CharacterScore) — it intentionally throws away
 * everything except deduplicated advantage text. This function keeps the
 * full variant record (identity, enemies/waves, target, level, stage
 * effects) so a future per-Variant Coach (Phase 2.6.3) can consume it
 * without re-parsing the raw /api/theater JSON itself. It does not call,
 * modify, or share state with collectActRooms()/collectActAdvantages(), and
 * nothing else in this file calls getActVariants() yet — Act-level scoring
 * (computeTeamPlan, computeCurrentActRelevance, computeFutureBossValue,
 * CharacterScore) is entirely unaffected by this function's existence.
 *
 * Identity note: a variant's `variant_index` is only unique WITHIN its
 * battle — an Act with two battle paths (e.g. "Normal"/"Elite Assault")
 * each restart their own variant_index from 1. Each entry below carries
 * both `battleName` and `variantIndex` together so a consumer has a stable,
 * non-colliding way to reference one variant across the whole Act, without
 * this app inventing a "Room 1"/"Room 2" label that isn't in the source
 * data — variant_index is NOT assumed to mean Room 1/2 (see Tasks.md).
 *
 * `advantages` is parsed the same way collectActRooms()/collectActAdvantages()
 * already do (split raw `advantage` on `<br>`, trim, drop empties) — logic is
 * duplicated rather than shared so this function can be added without
 * touching either existing helper's code path or risking their behavior.
 *
 * Fields NOT included because the API doesn't provide them at this layer:
 * no enemy element/weakness inference, no derived Room label — see the
 * module comment above and Tasks.md for why.
 */
function getActVariants(act) {
  const out = [];
  for (const battle of act.battles || []) {
    for (const variant of battle.variants || []) {
      const advantages = variant.advantage
        ? String(variant.advantage)
            .split(/<br\s*\/?>/i)
            .map((line) => line.trim())
            .filter(Boolean)
        : [];
      out.push({
        battleName: battle.battle_name ?? null,
        variantIndex: variant.variant_index ?? null,
        advantages,
        target: variant.target ?? null,
        level: variant.level_raw ?? null,
        waves: variant.waves || [],
        stageEffects: battle.stage_effects || [],
      });
    }
  }
  return out;
}

/** True if a roster member's element is mentioned in at least one of the
 * act's advantage lines (advantage text keeps element/reaction names in
 * Latin script even after Vietnamese localization — see vi_localize.py). */
function matchesAdvantage(member, advantageLines) {
  if (!member.element) return false;
  const el = member.element.trim().toLowerCase();
  if (!el) return false;
  return advantageLines.some((line) => line.toLowerCase().includes(el));
}

/**
 * Pure planning function: acts (ActWarning[] from GET /api/theater) + roster
 * ({name, element, reserve, starting}[]) -> per-act team suggestions with
 * Vigor tracking. No DOM, no fetch — testable directly from test-app.html.
 */
function computeTeamPlan(acts, roster) {
  const vigor = new Map(roster.map((m) => [m.name, 2]));
  const anyStartingFlag = roster.some((m) => m.starting);
  const anyReserveFlag = roster.some((m) => m.reserve);

  // Per-Act info, skipping Acts with no battle to plan for. `team` holds
  // member OBJECTS while building (not names yet) so matchesAdvantage() and
  // reserve checks stay easy; converted to names[] only in the final map.
  const actInfos = [];
  let idx = -1;
  for (const act of acts) {
    if ((act.battles || []).length === 0) continue;
    idx += 1;
    actInfos.push({
      actName: act.act_name,
      isBoss: BOSS_ACT_NAMES.has(act.act_name),
      advantages: collectActAdvantages(act),
      rooms: collectActRooms(act).map((r) => ({ advantages: r.advantages, covered: false })),
      battleOptions: (act.battles || []).map((b) => b.battle_name).filter(Boolean),
      // Task 9.10: only the very first planned Act is gated to Opening/
      // Trial Cast — see module comment above for why later Acts aren't.
      startingCastOnly: idx === 0 && anyStartingFlag,
      startingCastHint: idx === 0 && !anyStartingFlag,
      team: [],
    });
  }

  // Task 9.12: every (Act, room) coverage requirement across the WHOLE
  // season, ranked Boss-Acts-first (weight 2) then by Act order — see
  // module comment above.
  const tasks = [];
  actInfos.forEach((info, actListIndex) => {
    info.rooms.forEach((_room, roomIndex) => {
      tasks.push({ actListIndex, roomIndex, weight: info.isBoss ? 2 : 1 });
    });
  });
  tasks.sort((a, b) => b.weight - a.weight || a.actListIndex - b.actListIndex || a.roomIndex - b.roomIndex);

  const assignedActsByMember = new Map(); // member name -> actName[]

  function assignToAct(info, member) {
    info.team.push(member);
    vigor.set(member.name, (vigor.get(member.name) || 0) - 1);
    if (!assignedActsByMember.has(member.name)) assignedActsByMember.set(member.name, []);
    assignedActsByMember.get(member.name).push(info.actName);
  }

  for (const task of tasks) {
    const info = actInfos[task.actListIndex];
    const room = info.rooms[task.roomIndex];
    if (room.covered) continue;
    // Might already be covered incidentally by a teammate assigned for a
    // different room in this same Act.
    if (info.team.some((m) => matchesAdvantage(m, room.advantages))) {
      room.covered = true;
      continue;
    }
    if (info.team.length >= TEAM_SIZE) continue; // Act's team already full

    const candidates = roster.filter((m) => {
      if ((vigor.get(m.name) || 0) <= 0) return false;
      if (info.startingCastOnly && !m.starting) return false;
      if (info.team.includes(m)) return false;
      return matchesAdvantage(m, room.advantages);
    });
    // Boss Acts get first claim on `reserve` members (the whole point of
    // reserving them); normal Acts prefer a non-reserve alternative when
    // one exists, so reserve members stay free for a Boss Act later.
    candidates.sort((a, b) => {
      const aLate = info.isBoss ? (a.reserve ? 0 : 1) : a.reserve ? 1 : 0;
      const bLate = info.isBoss ? (b.reserve ? 0 : 1) : b.reserve ? 1 : 0;
      return aLate - bLate;
    });

    if (candidates.length > 0) {
      assignToAct(info, candidates[0]);
      room.covered = true;
    }
  }

  // Fill remaining slots — doesn't affect room coverage (already resolved
  // above), just realism: a real Act still fields characters even once
  // every specific element requirement is met. Two phases, in this order
  // on purpose: guaranteeing every Act has *at least 1* member (Phase A,
  // Boss-Acts-first priority, same as the coverage pass) must run to
  // completion BEFORE any Act gets padded past its first member (Phase B)
  // — otherwise a low-priority Act could soak up the last bit of a scarce
  // character's Vigor as a "nice to have" 2nd/3rd filler while a
  // still-empty Act (e.g. one whose own room had no element match at all)
  // gets left with literally nobody.
  const fillPriority = actInfos
    .map((info, i) => ({ info, i }))
    .sort((a, b) => (b.info.isBoss ? 1 : 0) - (a.info.isBoss ? 1 : 0) || a.i - b.i);

  for (const { info } of fillPriority) {
    if (info.team.length > 0) continue;
    const wantReserve = info.isBoss;
    const fillers = roster.filter((m) => {
      if ((vigor.get(m.name) || 0) <= 0) return false;
      if (info.startingCastOnly && !m.starting) return false;
      return !info.team.includes(m);
    });
    const primary = fillers.filter((m) => m.reserve === wantReserve);
    const pick = (primary.length > 0 ? primary : fillers)[0];
    if (pick) assignToAct(info, pick);
  }

  for (const info of actInfos) {
    const wantReserve = info.isBoss;
    const fillers = roster.filter((m) => {
      if ((vigor.get(m.name) || 0) <= 0) return false;
      if (info.startingCastOnly && !m.starting) return false;
      return !info.team.includes(m);
    });
    const primary = fillers.filter((m) => m.reserve === wantReserve);
    const fallback = fillers.filter((m) => m.reserve !== wantReserve);
    for (const m of primary.length > 0 ? primary : fallback) {
      if (info.team.length >= TEAM_SIZE) break;
      assignToAct(info, m);
    }
  }

  // Uncovered-room hints: is there a matching roster member at all, and if
  // so, which more-important Act(s) did the season-wide pass send them to
  // instead? This is the concrete "gợi ý đổi" the season-wide pass enables.
  for (const info of actInfos) {
    for (const room of info.rooms) {
      if (room.covered) continue;
      const compatible = roster.filter((m) => matchesAdvantage(m, room.advantages));
      if (compatible.length === 0) {
        room.reason = "none-in-roster";
      } else {
        const elsewhere = new Set();
        for (const m of compatible) {
          for (const actName of assignedActsByMember.get(m.name) || []) elsewhere.add(actName);
        }
        room.spentOn = Array.from(elsewhere);
        room.reason = room.spentOn.length > 0 ? "spent-elsewhere" : "no-vigor-left";
      }
    }
  }

  function buildWarning(info) {
    if (info.team.length === 0) {
      // Phase 2.6.10 (Audit section B/section 6): reworded from "còn
      // Vigor"/"đủ Vigor" — this is the season-wide SIMULATION's own
      // budget (the local `vigor` Map above, reset to 2 every call), not
      // `runState.characterVigor` (the real, current run's Vigor). The old
      // wording was the exact source of the "Vigor=1 reported as
      // exhausted" confusion the Phase 2.6.9 audit traced — a character
      // can be out of budget HERE while still perfectly usable in the real
      // Coach. Never say "hết Vigor"/"còn Vigor" standalone in this
      // function; always qualify it as "trong mô phỏng này".
      return info.startingCastOnly
        ? "Không nhân vật 'có sẵn từ đầu' nào còn ngân sách trong mô phỏng — Act 1 chỉ chọn được từ Opening/Trial Cast."
        : "Không còn ngân sách Vigor trong mô phỏng này — cần Companion Event để bổ sung.";
    }
    const hasReserveMember = info.team.some((m) => m.reserve);
    if (info.isBoss && anyReserveFlag && !hasReserveMember) {
      return "Chưa có nhân vật để dành nào được xếp vào Act Boss này — đang dùng tạm nhân vật thường.";
    }
    if (!info.isBoss && hasReserveMember) {
      return "Đã phải dùng tạm nhân vật để dành cho Boss ở Act thường này (do thiếu lựa chọn khác).";
    }
    return null;
  }

  const planActs = actInfos.map((info) => ({
    actName: info.actName,
    isBoss: info.isBoss,
    advantages: info.advantages,
    rooms: info.rooms.map((r) => ({
      advantages: r.advantages,
      covered: r.covered,
      reason: r.reason,
      spentOn: r.spentOn,
    })),
    team: info.team.map((m) => m.name),
    battleOptions: info.battleOptions,
    startingCastOnly: info.startingCastOnly,
    startingCastHint: info.startingCastHint,
    warning: buildWarning(info),
  }));

  const vigorLeft = roster.map((m) => ({ name: m.name, left: vigor.get(m.name) || 0 }));
  return { acts: planActs, vigorLeft };
}

/** Task 9.12: human-readable status line for one room's coverage, including
 * *why* an uncovered room is uncovered — the concrete "gợi ý đổi" the
 * season-wide allocation enables (see computeTeamPlan). */
function roomStatusText(room) {
  if (room.covered) return "✓ đội hình gợi ý đã có";
  if (room.reason === "none-in-roster") return "⚠ chưa có nhân vật hệ này trong roster — cần Companion Event";
  if (room.reason === "spent-elsewhere" && room.spentOn && room.spentOn.length > 0)
    return `⚠ đã ưu tiên nhân vật hệ này cho: ${room.spentOn.join(", ")} — đổi thủ công nếu muốn ưu tiên phòng này hơn`;
  // Phase 2.6.10: same "trong mô phỏng này" qualifier as buildWarning above
  // — this is the simulated per-Act budget, not the real run's Vigor.
  return "⚠ đội hình gợi ý CHƯA có nhân vật hợp (đã hết ngân sách trong mô phỏng này)";
}

function renderTeamPlan(container, plan, roster) {
  container.innerHTML = "";

  if (roster.length === 0) {
    const empty = document.createElement("p");
    empty.className = "team-plan__empty";
    empty.textContent = "Thêm nhân vật vào đội hình ở trên để xem gợi ý chia team theo từng Act.";
    container.appendChild(empty);
    return;
  }

  // Phase 2.6.10 (Audit section B/section 6): explicit, always-visible
  // status line — this whole panel runs computeTeamPlan's OWN season-wide
  // simulation (a local Vigor budget reset to 2 every call), never
  // `runState.characterVigor`. Placed FIRST, above every other note, so it
  // can't be missed/scrolled past before the per-Act "hết ngân sách"
  // warnings below it.
  const simNote = document.createElement("p");
  simNote.className = "team-plan__tip team-plan__sim-note";
  simNote.textContent =
    "Đây là mô phỏng lên kế hoạch cho CẢ MÙA (season-wide planning simulation) — KHÔNG phải Vigor " +
    "thật của run hiện tại. Vigor thật (đang dùng cho Coach) nằm ở tab SỰ KIỆN / phần RunState phía trên.";
  container.appendChild(simNote);

  const tip = document.createElement("p");
  tip.className = "team-plan__tip";
  tip.innerHTML =
    "<strong>Mẹo dùng Fantasia Flowers:</strong> đội hình còn mỏng thì ưu tiên Companion Event " +
    "(thêm nhân vật) trước; khi đã đủ quân thì dồn vào Wondrous Boon — chọn boon nâng đúng hệ/phản ứng " +
    "ghi trong \"Lợi thế\" của Act sắp tới, nhất là ngay trước các Act Boss.";
  container.appendChild(tip);

  // Task 9.11: every team below is a starting-point suggestion, not a fixed
  // answer — sorted by best element match against a simplistic single-Act
  // view, it can't see the whole-season picture (e.g. "use this carry here
  // so a different one is free for the next Act's room instead"). Adjust by
  // hand against your actual roster/goals.
  const disclaimer = document.createElement("p");
  disclaimer.className = "team-plan__tip team-plan__disclaimer";
  disclaimer.textContent =
    "Lưu ý: đội hình dưới đây là GỢI Ý tự động phân bổ xuyên suốt cả mùa (ưu tiên Act Boss trước) " +
    "theo thuật toán đơn giản, không phải lời giải tối ưu tuyệt đối — kiểm tra dòng \"Phòng\" bên " +
    "dưới mỗi Act (nếu có) và tự điều chỉnh theo roster/ưu tiên thật của bạn khi cần.";
  container.appendChild(disclaimer);

  for (const act of plan.acts) {
    const card = document.createElement("div");
    card.className = "plan-act" + (act.isBoss ? " plan-act--boss" : "");

    const head = document.createElement("div");
    head.className = "plan-act__head";
    const name = document.createElement("span");
    name.className = "plan-act__name";
    name.textContent = act.actName;
    head.appendChild(name);
    if (act.isBoss) {
      const badge = document.createElement("span");
      badge.className = "plan-act__boss-badge";
      badge.textContent = "Boss";
      head.appendChild(badge);
    }
    card.appendChild(head);

    if (act.advantages.length > 0) {
      const adv = document.createElement("p");
      adv.className = "plan-act__advantage";
      adv.textContent = `Lợi thế: ${act.advantages.join(" · ")}`;
      card.appendChild(adv);

      const boon = document.createElement("p");
      boon.className = "plan-act__boon-hint";
      boon.textContent = act.isBoss
        ? `Ưu tiên nâng Wondrous Boon: ${act.advantages.join(" / ")} trước khi vào Act này.`
        : `Nếu có Boon rảnh: ưu tiên ${act.advantages.join(" / ")}.`;
      card.appendChild(boon);
    }

    if (act.battleOptions.length > 1) {
      const opts = document.createElement("p");
      opts.className = "plan-act__battle-options";
      opts.textContent = `Lựa chọn độ khó (chọn 1, không phải đánh cả hai): ${act.battleOptions.join(" / ")}`;
      card.appendChild(opts);
    }

    // Task 9.12: always surface an uncovered room's reason, even for a
    // single-room Act — that's the actionable "where did it go instead"
    // info the season-wide pass adds. A single covered room is redundant
    // with the "Lợi thế" line above, so it's the only case skipped.
    const roomsToShow = act.rooms.length > 1 || act.rooms.some((r) => !r.covered);
    if (roomsToShow) {
      const roomsList = document.createElement("ul");
      roomsList.className = "plan-act__rooms";
      act.rooms.forEach((room, i) => {
        const li = document.createElement("li");
        li.className = "plan-act__room" + (room.covered ? "" : " plan-act__room--uncovered");
        li.textContent = `Phòng ${i + 1} (${room.advantages.join(" · ")}): ${roomStatusText(room)}`;
        roomsList.appendChild(li);
      });
      card.appendChild(roomsList);
    }

    if (act.startingCastOnly) {
      const note = document.createElement("p");
      note.className = "plan-act__starting-note";
      note.textContent = "Act 1 chỉ gợi ý từ nhân vật đã đánh dấu \"có sẵn từ đầu\".";
      card.appendChild(note);
    } else if (act.startingCastHint) {
      const note = document.createElement("p");
      note.className = "plan-act__starting-note";
      note.textContent =
        "Mẹo: tick \"có sẵn từ đầu\" cho các nhân vật Opening/Trial Cast để gợi ý Act 1 sát thực tế hơn " +
        "(mặc định coi cả đội hình đều dùng được ngay từ Act 1, có thể không đúng).";
      card.appendChild(note);
    }

    const row = document.createElement("p");
    row.className = "plan-act__team";
    row.textContent = act.team.length > 0 ? `Đội hình: ${act.team.join(", ")}` : "Đội hình: (thiếu nhân vật)";
    card.appendChild(row);

    if (act.warning) {
      const warn = document.createElement("p");
      warn.className = "plan-act__warning";
      warn.textContent = act.warning;
      card.appendChild(warn);
    }

    container.appendChild(card);
  }

  const vigorSummary = document.createElement("div");
  vigorSummary.className = "team-plan__vigor-summary";
  const vigorTitle = document.createElement("p");
  vigorTitle.className = "team-plan__vigor-title";
  // Phase 2.6.10: "ngân sách mô phỏng" instead of a bare "Vigor" — same
  // qualifier as buildWarning/roomStatusText above, same reason.
  vigorTitle.textContent = "Ngân sách Vigor còn lại trong mô phỏng cuối mùa (không phải Vigor thật của run hiện tại):";
  vigorSummary.appendChild(vigorTitle);
  for (const v of plan.vigorLeft) {
    const chip = document.createElement("span");
    chip.className = "vigor-chip" + (v.left === 0 ? " vigor-chip--empty" : "");
    chip.textContent = `${v.name}: ${v.left}`;
    vigorSummary.appendChild(chip);
  }
  container.appendChild(vigorSummary);
}

// ---------------------------------------------------------------------------
// Task 14 (Phase 1): CharacterScore — deterministic resource-value heuristic
// ---------------------------------------------------------------------------
//
// Goal (see PROJECT_MEMORY.md Task 9.14 "Product pivot" + Architecture.md):
// help decide which roster characters are worth SPENDING Vigor on now vs
// KEEPing in reserve, based on resource management — NOT the same question
// computeTeamPlan answers ("who should be on the strongest team right now").
// A character can be the best pick for today's Act and still be flagged
// KEEP here if a scarce future Boss need depends on them; a strong
// character can be SAFE TO SPEND if nothing upcoming needs them. This is a
// deterministic HEURISTIC (same caveat as computeTeamPlan above), not an
// optimal solver, and it deliberately does NOT touch computeTeamPlan or its
// tests — it's a separate, independently testable component (see
// test-character-score.html), built only from data this app already has:
//   - `power`: the user's own 1-5 self-rating (Task 13).
//   - BOSS_ACT_NAMES + collectActRooms/matchesAdvantage (Task 9.7-9.12):
//     which Acts are Boss Acts and which element(s) each Act's room(s) want.
// No Encounter/Threat/mechanic model, no Role field, no invented matchup
// data — all explicitly out of Phase 1 scope (see Architecture.md).
//
// Phase 2.2 update: this app now HAS a RunState (Phase 2.1, see the
// "RunState" section below) that tracks the player's real position
// (`currentAct`) in the run. Every function below that used to hardcode
// "current Act = index 0" now takes an explicit `currentActIndex` parameter
// instead, defaulting to DEFAULT_CURRENT_ACT_INDEX (0) so:
//   - callers that don't pass one (existing test fixtures, and any code not
//     yet wired to RunState) get EXACTLY the old Phase 1 behavior — "current
//     Act = the first plannable Act" — unchanged;
//   - `refreshRosterUi()` (wired below) passes the real
//     `runState.currentAct` instead, so the Coach uses the player's actual
//     position.
// "Future" now means "strictly after `currentActIndex`" (idx >
// currentActIndex) instead of the old "idx !== CURRENT_ACT_INDEX" — with
// `currentActIndex` always 0 in Phase 1 this was equivalent (nothing can be
// before index 0), but a real, moving `currentActIndex` needs Acts already
// played to stop counting as "future Boss need" once they're behind you.
// No other scoring rule (weights, KEEP/SAFE_TO_SPEND thresholds, reasons)
// changes — this is only the "what counts as now/future" boundary becoming
// real instead of a fixed proxy.

/** Index into the plannable-acts list (see getPlannableActs) treated as
 * "now" when no real `currentActIndex` is supplied — see module comment
 * above for why this default, not a real one, when RunState isn't wired. */
const DEFAULT_CURRENT_ACT_INDEX = 0;

/** Same Boss weighting computeTeamPlan already uses for its task-priority
 * pass (`weight: info.isBoss ? 2 : 1`) — reused here rather than invented,
 * per the Task 14 requirement to reuse the existing Boss x2 weighting. */
const BOSS_VALUE_WEIGHT = 2;
const NON_BOSS_VALUE_WEIGHT = 1;

/** Acts with something to plan for, in season order, each carrying its Boss
 * flag + rooms (element requirements). Deliberately independent of
 * computeTeamPlan's own internal `actInfos` (no shared state) — mirrors the
 * identical `battles.length > 0` filter so "the season" means the same
 * thing in both places, without CharacterScore reaching into or depending
 * on computeTeamPlan's implementation. */
function getPlannableActs(acts) {
  const out = [];
  for (const act of acts || []) {
    if ((act.battles || []).length === 0) continue;
    out.push({
      actName: act.act_name,
      isBoss: BOSS_ACT_NAMES.has(act.act_name),
      rooms: collectActRooms(act),
    });
  }
  return out;
}

/** Current-Act/Boss relevance: does this character's element match a room
 * in the season's first planned Act, and is that Act a Boss Act? "Low
 * threat" for the current Act, in this heuristic, means only one thing —
 * the only signal this app has for it: the Act is not one of the 4 known
 * Boss Acts (no invented Threat/mechanic data — see module comment). */
function computeCurrentActRelevance(member, plannableActs, currentActIndex = DEFAULT_CURRENT_ACT_INDEX) {
  const currentAct = plannableActs[currentActIndex];
  if (!currentAct) return { matches: false, isBossAct: false, weight: 0 };
  const matches = currentAct.rooms.some((r) => matchesAdvantage(member, r.advantages));
  const weight = matches ? (currentAct.isBoss ? BOSS_VALUE_WEIGHT : NON_BOSS_VALUE_WEIGHT) : 0;
  return { matches, isBossAct: currentAct.isBoss, weight };
}

/**
 * Task 14: future Boss value — deliberately its OWN, separate, replaceable
 * function (per the task requirement) so a richer heuristic can swap in
 * later (e.g. real per-Boss matchup data, if this app ever gets a reliable
 * source for it) without touching computeCharacterScore's other inputs or
 * its decision rules. For now it only reuses reliable data already in this
 * file: which Acts are Boss Acts (BOSS_ACT_NAMES) and which element(s)
 * each Boss Act's room(s) want (collectActRooms + matchesAdvantage) — see
 * module comment above for what counts as "future" without a RunState.
 */
function computeFutureBossValue(member, plannableActs, currentActIndex = DEFAULT_CURRENT_ACT_INDEX) {
  let value = 0;
  plannableActs.forEach((act, idx) => {
    if (idx <= currentActIndex || !act.isBoss) return;
    for (const room of act.rooms) {
      if (matchesAdvantage(member, room.advantages)) value += BOSS_VALUE_WEIGHT;
    }
  });
  return value;
}

/**
 * Task 14: opportunity cost of spending this character's Vigor now instead
 * of preserving it — how SCARCE they are in the roster for the same future
 * Boss coverage computeFutureBossValue already found for them. A future
 * Boss room only this one character can cover costs more to spend now
 * (BOSS_VALUE_WEIGHT / 1 other candidate) than one 4 different roster
 * members could all equally cover (BOSS_VALUE_WEIGHT / 4) — reuses the
 * exact same room/weight data as computeFutureBossValue, invents nothing
 * new. Zero whenever computeFutureBossValue is zero (same trigger
 * condition), by construction.
 */
function computeOpportunityCost(member, roster, plannableActs, currentActIndex = DEFAULT_CURRENT_ACT_INDEX) {
  let cost = 0;
  plannableActs.forEach((act, idx) => {
    if (idx <= currentActIndex || !act.isBoss) return;
    for (const room of act.rooms) {
      if (!matchesAdvantage(member, room.advantages)) continue;
      const coverCount = roster.filter((m) => matchesAdvantage(m, room.advantages)).length;
      cost += BOSS_VALUE_WEIGHT / Math.max(coverCount, 1);
    }
  });
  return cost;
}

const SCORE_HIGH_POWER = 4; // power >= this counts as "high power" on the 1-5 scale
const SCORE_LOW_POWER = 2; // power <= this counts as "low power" on the 1-5 scale
// >= this opportunity-cost value counts as "scarce" — a future Boss room
// with only 1-2 roster candidates (BOSS_VALUE_WEIGHT / coverCount >= 1)
// crosses this; 3+ equally-capable candidates (2/3 ≈ 0.67) doesn't.
const OPPORTUNITY_COST_HIGH = 1;

/**
 * Deterministic KEEP / SAFE TO SPEND decision + a fixed reason string, from
 * fixed-priority rules (not just "score above/below a cutoff") — this is
 * what makes KEEP/SAFE TO SPEND a genuine resource-management decision
 * rather than a restatement of "high score = strong". Every branch returns
 * exactly one of a small set of deterministic reason strings.
 */
function decideCharacterScore({ power, current, futureBossValue, opportunityCost }) {
  if (opportunityCost >= OPPORTUNITY_COST_HIGH && futureBossValue > 0) {
    return { decision: "KEEP", reason: "High opportunity cost: preserve for a future Boss." };
  }
  if (power >= SCORE_HIGH_POWER && futureBossValue > 0) {
    return { decision: "KEEP", reason: "High power + strong future Boss value." };
  }
  if (futureBossValue > 0) {
    return { decision: "KEEP", reason: "Some future Boss value — preserve over an equivalent option." };
  }
  if (power <= SCORE_LOW_POWER && !current.isBossAct) {
    return { decision: "SAFE_TO_SPEND", reason: "Low power + low future value + current Act is low threat." };
  }
  return { decision: "SAFE_TO_SPEND", reason: "No future Boss relies on this character — safe to use now." };
}

/**
 * Task 14: CharacterScore — the standalone, testable resource-value
 * component this task asks for. Pure function (no DOM/fetch/localStorage),
 * so it's directly callable from a fixed fixture in
 * test-character-score.html, same convention as computeTeamPlan /
 * test-team-plan.html. `roster` is needed (not just `member`) because
 * opportunity cost is inherently about the member's place *within* the
 * roster, not a property of the member alone.
 */
function computeCharacterScore(member, roster, acts, currentActIndex = DEFAULT_CURRENT_ACT_INDEX) {
  const plannableActs = getPlannableActs(acts);
  const power = normalizePower(member.power);
  const current = computeCurrentActRelevance(member, plannableActs, currentActIndex);
  const futureBossValue = computeFutureBossValue(member, plannableActs, currentActIndex);
  const opportunityCost = computeOpportunityCost(member, roster, plannableActs, currentActIndex);
  const score = power + current.weight + futureBossValue + opportunityCost;
  const { decision, reason } = decideCharacterScore({ power, current, futureBossValue, opportunityCost });

  return {
    name: member.name,
    power,
    currentRelevance: current,
    futureBossValue,
    opportunityCost,
    score,
    decision, // "KEEP" | "SAFE_TO_SPEND"
    reason,
  };
}

/** Score every roster member against the season's Acts. Pure, no DOM —
 * Task 15/16 (not this task) wire this into the team-plan UI. */
function computeRosterScores(acts, roster, currentActIndex = DEFAULT_CURRENT_ACT_INDEX) {
  return roster.map((member) => computeCharacterScore(member, roster, acts, currentActIndex));
}

// ---------------------------------------------------------------------------
// Task 15 (Phase 1): CORE / SUPPORT / FILLER team composition.
//
// Replaces the flat "best 4 characters" idea with an explicit role split for
// the CURRENT Act (same CURRENT_ACT_INDEX proxy CharacterScore/Task 14
// already uses — see that module comment for why). Deliberately its own
// function, separate from computeTeamPlan (season-wide Vigor allocation,
// Task 9.7-9.12): does not read or write computeTeamPlan's `team[]`, does
// not modify that function or its test file, per the task requirement to
// build a real selection model rather than relabel the existing one.
//
// Roles, using only data this app already has (power, element/advantage
// match, and the KEEP/SAFE_TO_SPEND decision from computeCharacterScore):
//   CORE    — covers a distinct room (element requirement) of the current
//             Act; this is what "carries the combat plan" means here.
//   SUPPORT — doesn't cover a new room itself, but rounds out the team with
//             meaningful power (above the FILLER cutoff) once CORE is set.
//   FILLER  — rounds out any remaining slot with low-power, SAFE_TO_SPEND
//             characters — safe to spend Vigor on.
// Task 18 (Phase 1 correction): KEEP means "prefer to preserve this
// character for future value", NOT "forbidden to use". SAFE_TO_SPEND is
// always preferred wherever it can fill a slot (CORE, SUPPORT, or FILLER —
// same compositionCandidateSort as before). But a KEEP character CAN be
// used as a fallback in any role, in the same slot-filling pass, once no
// SAFE_TO_SPEND candidate remains for that slot — the planner must never
// recommend an empty/under-strength team just because everyone left is
// KEEP. Opportunity cost already feeds the KEEP/SAFE_TO_SPEND decision
// (Task 14) and now also breaks ties *within* a decision group (see
// compositionCandidateSort) — it influences preference/order, it does not
// forbid a pick outright.
// ---------------------------------------------------------------------------

/** Power at/under this is "low value" enough to be FILLER once it isn't
 * covering a room itself — reuses CharacterScore's existing cutoff (Task
 * 14), no new threshold invented. */
const COMPOSITION_FILLER_POWER = SCORE_LOW_POWER;

// Phase 2.6.2 semantic fix: last-resort tiebreak only (see
// compositionCandidateSort) — lower number sorts first. Applied identically
// in BOTH the CORE room-coverage pass and the generic SUPPORT/FILLER fill
// loop: when two candidates are otherwise perfectly tied (same
// SAFE_TO_SPEND/KEEP decision, same opportunity cost, same power), the one
// whose Combat Role is "more of a main damage job" wins the slot —
// Main DPS > Sub DPS > Flex > Support > Unassigned. This is the fix for the
// original bug report: a character explicitly marked Combat Role = Main DPS
// (e.g. Skirk) should not lose a tied CORE slot to a Support-tagged
// character just because CORE used to ignore this field entirely.
//
// This can NEVER promote a candidate ahead of one that wins on
// decision/opportunityCost/power (it only runs when those are already
// equal) — Combat Role is a preference/tiebreak only, never a hard gate:
//   - A Support character can still win CORE when it has the better
//     decision/opportunity-cost/power, or is the only suitable candidate
//     (see E3/E7/E8 in test-combat-role.html).
//   - A Main DPS can still end up in SUPPORT/FILLER (that bucket is a
//     power-tier slot, not a job title) when that's genuinely the best
//     assignment (see E4 in test-combat-role.html).
// And Combat Role is never read as if it WERE Coach Role: `take()` below
// always carries the user's own combatRole through unchanged, regardless of
// which bucket (CORE/SUPPORT/FILLER) the candidate actually lands in.
const COMBAT_ROLE_TIEBREAK = {
  "Main DPS": 0,
  "Sub DPS": 1,
  Flex: 2,
  Support: 3,
  [COMBAT_ROLE_UNASSIGNED]: 4,
};

/** Deterministic ordering for who fills a composition slot next: prefer
 * SAFE_TO_SPEND over KEEP (Task 18: preference, not prohibition — a KEEP
 * candidate can still reach index 0 and get picked when no SAFE_TO_SPEND
 * candidate is available for the slot), then lower opportunity cost
 * (Task 18: among same-decision candidates — mainly relevant within the
 * KEEP group, since a SAFE_TO_SPEND character's opportunityCost is always
 * 0 by construction — prefer spending the one that costs least first),
 * then higher power, then Combat Role preference, then name — so repeat
 * calls on the same input always agree.
 *
 * Phase 2.6.2: Combat Role (Main DPS > Sub DPS > Flex > Support >
 * Unassigned, see COMBAT_ROLE_TIEBREAK doc above) is now checked in BOTH
 * the CORE room-coverage pass and the generic SUPPORT/FILLER fill loop —
 * always after decision/opportunityCost/power, always before the final name
 * tiebreak, so it can only ever decide between candidates every
 * higher-priority rule already considers equivalent. Previously this field
 * was read only by the fill loop (and with the opposite preference order) —
 * see PROJECT_MEMORY.md / Phase 2.6.2 for why: CORE ignoring Combat Role
 * entirely let a character explicitly marked Main DPS lose a tied CORE slot
 * to a Support-tagged character, which under-used the very field this was
 * built for. */
function compositionCandidateSort(a, b) {
  const aKeep = a.score.decision === "KEEP" ? 1 : 0;
  const bKeep = b.score.decision === "KEEP" ? 1 : 0;
  if (aKeep !== bKeep) return aKeep - bKeep;
  if (a.score.opportunityCost !== b.score.opportunityCost) return a.score.opportunityCost - b.score.opportunityCost;
  if (a.score.power !== b.score.power) return b.score.power - a.score.power;
  const aRole = COMBAT_ROLE_TIEBREAK[normalizeCombatRole(a.member.combatRole)];
  const bRole = COMBAT_ROLE_TIEBREAK[normalizeCombatRole(b.member.combatRole)];
  if (aRole !== bRole) return aRole - bRole;
  return a.member.name.localeCompare(b.member.name);
}

/**
 * Task 15: CORE/SUPPORT/FILLER composition for the current Act. Pure
 * function (no DOM), same testing convention as computeCharacterScore.
 *
 * Phase 2.2 additions (both optional, backward compatible — omitting either
 * reproduces exact Phase 1 behavior):
 *   - `currentActIndex`: real position from RunState.currentAct instead of
 *     the old fixed "first plannable Act" proxy (see module comment above
 *     computeCharacterScore's Task 14 section).
 *   - `vigorByName`: a `{ [name]: number }` map (RunState.characterVigor).
 *     When supplied, any roster member whose Vigor is <= 0 is treated as
 *     UNAVAILABLE this Act — completely excluded from the CORE/SUPPORT/
 *     FILLER candidate pool (never picked, never falls back into a slot),
 *     and reported in a new `unavailable` list instead of `unused`/
 *     `keptForFuture` so the UI can explain WHY they're absent ("out of
 *     Vigor", not "not needed"/"saved for later"). `null`/omitted means "no
 *     Vigor tracking this call" — nobody is excluded, matching every
 *     existing caller/test that doesn't know about RunState.
 *   - `availableNames`: a Set/array of names (RunState.availableCharacters —
 *     who the player actually has access to, e.g. only the Opening/Trial
 *     Cast at the very start of a run). Same established rule as
 *     computeTeamPlan's own `starting`-flag gate (Task 9.10): this ONLY
 *     restricts the very first plannable Act (`currentActIndex === 0`) — by
 *     Act 2+ a real run has already had at least one Companion Event, so
 *     gating every Act by the run's frozen "who I started with" snapshot
 *     would be wrong (and this app has no Companion-Event/unlock model to
 *     grow that snapshot over time — deliberately out of scope, see
 *     PROJECT_MEMORY.md). Excluded members go to their own `locked` list
 *     (distinct reason from `unavailable`/Vigor). `null`/omitted, or Act
 *     index > 0, means "no availability gate" — matches every existing
 *     caller/test.
 */
function computeTeamComposition(
  acts,
  roster,
  currentActIndex = DEFAULT_CURRENT_ACT_INDEX,
  vigorByName = null,
  availableNames = null
) {
  const plannableActs = getPlannableActs(acts);
  const currentAct = plannableActs[currentActIndex];
  const scores = computeRosterScores(acts, roster, currentActIndex);
  const scoreByName = new Map(scores.map((s) => [s.name, s]));

  // A member is "exhausted" only when vigorByName is supplied AND has a
  // finite (real, tracked) entry <= 0 for them — a name missing from
  // vigorByName (e.g. added to the roster after the run started) is NOT
  // treated as exhausted, same "don't invent state we don't have" stance as
  // the rest of this module.
  const isExhausted = (name) => {
    if (!vigorByName) return false;
    const v = vigorByName[name];
    return Number.isFinite(v) && v <= 0;
  };

  // A member is "locked" only at the very first plannable Act, only when an
  // availableNames set was supplied, and only when they're missing from it
  // — see the parameter doc above for why this doesn't apply past Act 1.
  const isLocked = (name) => {
    if (!availableNames || currentActIndex !== 0) return false;
    return !availableNames.has(name);
  };

  const pool = roster
    .filter((member) => !isExhausted(member.name) && !isLocked(member.name))
    .map((member) => ({ member, score: scoreByName.get(member.name) }));

  const core = [];
  const support = [];
  const filler = [];
  const coreMembers = []; // member objects only, for incidental-coverage checks
  const used = new Set();

  function take(entry, role, matchedAdvantages) {
    used.add(entry.member.name);
    const bucket = role === "CORE" ? core : role === "SUPPORT" ? support : filler;
    bucket.push({
      name: entry.member.name,
      role,
      // Phase 2.6.1: carried through for display only — see the module
      // comment above compositionCandidateSort for the one place this
      // field actually influences a decision (a tiebreak, never this
      // `role` value itself). Never derived FROM `role` — this is always
      // the user's own input, unchanged by which bucket they landed in.
      combatRole: normalizeCombatRole(entry.member.combatRole),
      power: entry.score.power,
      decision: entry.score.decision,
      reason: entry.score.reason,
      matchedAdvantages: matchedAdvantages || null,
    });
    if (role === "CORE") coreMembers.push(entry.member);
  }

  // --- CORE pass: cover every distinct room of the current Act.
  //
  // QA fix (Task 17): rooms are NOT always mutually exclusive by element —
  // a single room can legitimately accept more than one element (e.g. this
  // app's own real data has rooms phrased "Pyro OR Hydro recommended", see
  // the collectActRooms comment above), so one candidate can match more
  // than one room. Picking rooms in whatever order they happen to appear in
  // the wiki data can then burn a flexible candidate on a room they didn't
  // NEED to cover, leaving a narrower room with zero remaining candidates —
  // even though a valid assignment covering every room existed. Processing
  // the currently-most-constrained room first (fewest matching, unused
  // candidates) avoids that: a room with only 1 possible candidate is
  // always assigned before a room that could be covered by several. This
  // changes room *processing order* only — the per-room candidate ranking
  // (compositionCandidateSort: SAFE_TO_SPEND over KEEP, then opportunity
  // cost, then power, then Combat Role preference, then name) is unchanged,
  // so requirement 5 ("KEEP only forced when the sole match") still holds,
  // just resolved correctly regardless of room order in the source data.
  if (currentAct) {
    const rooms = currentAct.rooms;
    const coveredRoomIdx = new Set();
    // At most rooms.length rounds are ever useful (1 room covered/skipped
    // per round) — bounds the loop without relying on candidates shrinking
    // to zero, which incidental coverage or "nobody matches" both already do.
    for (let round = 0; round < rooms.length; round++) {
      let bestIdx = -1;
      let bestCandidates = null;
      for (let i = 0; i < rooms.length; i++) {
        if (coveredRoomIdx.has(i)) continue;
        const room = rooms[i];
        // Might already be incidentally covered by an earlier CORE pick.
        if (coreMembers.some((m) => matchesAdvantage(m, room.advantages))) {
          coveredRoomIdx.add(i);
          continue;
        }
        const candidates = pool
          .filter((e) => !used.has(e.member.name) && matchesAdvantage(e.member, room.advantages))
          .sort(compositionCandidateSort);
        if (candidates.length === 0) {
          coveredRoomIdx.add(i); // no roster member for this room at all — nothing more to try
          continue;
        }
        if (bestCandidates === null || candidates.length < bestCandidates.length) {
          bestIdx = i;
          bestCandidates = candidates;
        }
      }
      if (bestIdx === -1) break; // no assignable room left this round
      // compositionCandidateSort already puts SAFE_TO_SPEND first; a KEEP
      // candidate only reaches index 0 when they're the only match.
      take(bestCandidates[0], "CORE", rooms[bestIdx].advantages);
      coveredRoomIdx.add(bestIdx);
    }
  }

  // --- SUPPORT/FILLER pass: fill remaining slots up to TEAM_SIZE from the
  // WHOLE remaining pool in a single combined pass (Task 18). This must NOT
  // be two separate phases (try SUPPORT-eligible only, then fall back to
  // FILLER) — a two-phase split would let a high-power KEEP candidate get
  // pulled into SUPPORT before a low-power SAFE_TO_SPEND candidate ever got
  // a chance via FILLER, which would violate "SAFE_TO_SPEND is always
  // preferred when it can satisfy the composition". Picking from the whole
  // pool each round avoids that: compositionCandidateSort ranks SAFE_TO_SPEND
  // ahead of KEEP regardless of power, and higher power ahead of lower power
  // within the same decision group, so pulling repeatedly from the top of
  // that sort always exhausts every SAFE_TO_SPEND option (low power
  // included) before ever reaching into KEEP. The SUPPORT vs FILLER label is
  // just the picked member's power tier — "meaningful power" (SUPPORT) or
  // not (FILLER) — decided after picking, not a separate search phase.
  while (core.length + support.length + filler.length < TEAM_SIZE) {
    const candidates = pool
      .filter((e) => !used.has(e.member.name))
      .sort(compositionCandidateSort);
    if (candidates.length === 0) break;
    const picked = candidates[0];
    const role = picked.score.power > COMPOSITION_FILLER_POWER ? "SUPPORT" : "FILLER";
    take(picked, role);
  }

  // --- Everyone left is unused this Act. Split by why: KEEP means they
  // genuinely weren't needed to fill CORE/SUPPORT/FILLER this time (Task
  // 18: KEEP is a preference, not a lock — anyone still in keptForFuture
  // here was passed over on merit, not withheld); anything else just
  // wasn't needed (no room match, no support/filler slot left).
  const keptForFuture = [];
  const unused = [];
  for (const entry of pool) {
    if (used.has(entry.member.name)) continue;
    const row = {
      name: entry.member.name,
      combatRole: normalizeCombatRole(entry.member.combatRole),
      power: entry.score.power,
      decision: entry.score.decision,
      reason: entry.score.reason,
    };
    if (entry.score.decision === "KEEP") keptForFuture.push(row);
    else unused.push(row);
  }

  // Phase 2.2: characters excluded from `pool` above for being out of
  // Vigor never entered the CORE/SUPPORT/FILLER/keptForFuture/unused loop
  // at all — collected here as their own list instead, from the full
  // roster + already-computed scores (no re-scoring).
  const unavailable = [];
  // Phase 2.3: characters excluded from `pool` for not being unlocked yet
  // this run (see isLocked above) — same "own list, no re-scoring"
  // treatment, distinct reason from Vigor exhaustion. A member who is BOTH
  // exhausted AND locked is reported once, under `unavailable` (Vigor is
  // the more terminal reason — even once unlocked they still couldn't be
  // fielded) rather than counted twice.
  const locked = [];
  for (const member of roster) {
    const exhausted = isExhausted(member.name);
    const lockedOut = isLocked(member.name);
    if (!exhausted && !lockedOut) continue;
    const s = scoreByName.get(member.name);
    const row = {
      name: member.name,
      combatRole: normalizeCombatRole(member.combatRole),
      power: s ? s.power : normalizePower(member.power),
      decision: s ? s.decision : null,
      reason: exhausted
        ? "Hết Vigor — không thể dùng trong Act này."
        : "Chưa có sẵn từ đầu run — chỉ Opening/Trial Cast mới dùng được ở Act 1.",
    };
    if (exhausted) unavailable.push(row);
    else locked.push(row);
  }

  return {
    actName: currentAct ? currentAct.actName : null,
    core,
    support,
    filler,
    keptForFuture,
    unused,
    unavailable,
    locked,
  };
}

// ---------------------------------------------------------------------------
// Phase 2.3: Run-aware Coach recalculation — single pure entry point.
//
// Goal (per Phase 2.3 spec): whenever RunState changes, the Coach must
// recalculate FROM the current RunState — not from static constants/proxies
// — using the clean flow:
//   RunState -> Coach analysis -> CharacterScore -> KEEP/SAFE_TO_SPEND
//            -> Team composition -> recommendation
// `computeCoachAnalysis` below IS that flow, collapsed into one function so
// there is exactly ONE place that derives "what does RunState mean for the
// Coach right now" (currentActIndex, vigorByName, availableNames) instead of
// every caller re-deriving those three by hand. It is the one function
// `refreshRosterUi()` (DOM wiring, further down this file) calls to get a
// full recommendation; a future caller should call this too rather than
// re-assembling computeRosterScores/computeTeamComposition itself.
//
// Purity (requirement 5 — analysis must never mutate RunState): every
// function this calls (getPlannableActs, computeRosterScores ->
// computeCharacterScore, computeTeamComposition, buildVigorByName) is
// already pure/read-only — none of them write to `runState`, `roster`, or
// localStorage. `computeCoachAnalysis` itself doesn't either. State
// mutation only ever happens via the explicit user actions in the "Phase
// 2.2" RunState-mutators section above (`setCurrentAct`,
// `applyCombatEventVigor`) — this function never calls either.
//
// Determinism (requirement 6): same RunState + same roster + same acts
// always produces the same recommendation — every function in the chain is
// a pure function of its arguments (no Date.now(), no Math.random(), no
// hidden mutable module state read here), same convention as every other
// compute* function in this file.
// ---------------------------------------------------------------------------

/**
 * Phase 2.5 — recover a `currentAct` pointer that no longer matches the
 * currently loaded season's plannable Acts (e.g. a RunState was persisted
 * while a season had N Acts, then the loaded season data has fewer — stale
 * cache, season rollover, hand-edited storage, ...). Deliberately does NOT
 * change the RunState schema — this only decides which index
 * computeCoachAnalysis actually uses (and, via its caller, what gets
 * persisted back).
 *   - No plannable Acts at all (`plannableActsCount` 0): return `currentAct`
 *     unchanged. There is no valid index to clamp to, and every downstream
 *     function already has its own "no current Act" empty-state fallback
 *     (see computeCurrentActRelevance's `if (!currentAct) return ...`) —
 *     nothing here should invent a fake Act 0.
 *   - `currentAct` already a valid index (0 <= currentAct < count): return
 *     it UNCHANGED, even if it's not the default — a valid in-range value
 *     is never "corrected" away.
 *   - Otherwise (out of range — the stale case this exists for; also
 *     covers a non-integer/negative value defensively even though
 *     isValidRunState already rejects those on load): clamp to the last
 *     valid Act (`plannableActsCount - 1`), the nearest valid position to
 *     "still mid-run" rather than resetting all the way back to Act 1.
 */
function recoverCurrentAct(currentAct, plannableActsCount) {
  if (!Number.isInteger(plannableActsCount) || plannableActsCount <= 0) return currentAct;
  if (Number.isInteger(currentAct) && currentAct >= 0 && currentAct < plannableActsCount) return currentAct;
  return plannableActsCount - 1;
}

/**
 * RunState -> full Coach recommendation, in one pass. Pure: reads
 * `runState`/`roster`/`acts`, returns a new result object, mutates nothing.
 *   - `runState` may be `null` (no RunState loaded yet, e.g. a test page) —
 *     falls back to the same "Phase 1, no RunState" defaults every function
 *     below already has on its own (DEFAULT_CURRENT_ACT_INDEX, no Vigor
 *     gate, no availability gate), so this is safe to call unconditionally.
 * Returns:
 *   - `plannableActs`: getPlannableActs(acts) — handed back so a caller
 *     (e.g. the Act selector UI) doesn't need to recompute it separately.
 *   - `currentActIndex`: the index actually used (from RunState, or the
 *     default) — run through recoverCurrentAct (Phase 2.5) so a stale/
 *     out-of-range RunState.currentAct can never be used to index into
 *     `plannableActs`. A caller that wants to persist the recovery need
 *     only compare this to `runState.currentAct` (see refreshRosterUi).
 *   - `scores`: computeRosterScores() — CharacterScore (power, current Act
 *     relevance, future Boss value, opportunity cost, KEEP/SAFE_TO_SPEND +
 *     reason) for every roster member, already evaluated against
 *     `currentActIndex`.
 *   - `composition`: computeTeamComposition() — CORE/SUPPORT/FILLER +
 *     keptForFuture/unused/unavailable(Vigor)/locked(not yet unlocked),
 *     already evaluated against `currentActIndex` + Vigor + availability.
 */
function computeCoachAnalysis(runState, roster, acts) {
  const plannableActs = getPlannableActs(acts);
  const rawCurrentActIndex = runState ? runState.currentAct : DEFAULT_CURRENT_ACT_INDEX;
  const currentActIndex = recoverCurrentAct(rawCurrentActIndex, plannableActs.length);
  const vigorByName = runState ? buildVigorByName(runState, roster) : null;
  const availableNames =
    runState && Array.isArray(runState.availableCharacters) ? new Set(runState.availableCharacters) : null;

  const scores = computeRosterScores(acts, roster, currentActIndex);
  const composition = computeTeamComposition(acts, roster, currentActIndex, vigorByName, availableNames);

  return { plannableActs, currentActIndex, scores, composition };
}

// ---------------------------------------------------------------------------
// Phase 2.6.3: BattleVariant Coach — ENGINE ONLY (no UI; that's Phase 2.6.4).
//
// Goal: given the current RunState + roster + season Acts, compare every
// BattleVariant available for the CURRENT Act (via getActVariants, Phase
// 2.6.2) and recommend the most suitable one, with a per-candidate score,
// a deterministic reason, and a HIGH/MEDIUM/LOW confidence — pure, no
// localStorage/RunState/roster mutation.
//
// Design note — why this does NOT call computeTeamComposition per variant:
// computeTeamComposition is Act-level (its "rooms" are the Act's DISTINCT
// advantage combinations across every variant, via collectActRooms) and it
// re-derives CharacterScore from whatever `acts` array it's given. Feeding
// it a synthetic 1-variant "Act" per candidate would silently zero out
// every member's futureBossValue/opportunityCost (no Acts left beyond the
// synthetic one), corrupting the exact KEEP/SAFE_TO_SPEND signal this Coach
// is supposed to weigh (priority 4/5 below) — the wrong kind of reuse.
// Instead: computeTeamComposition IS reused, once, unmodified, against the
// REAL acts/currentActIndex, purely to get the real Vigor/lock exclusion
// (`unavailable`/`locked`) — the same exclusion the existing Coach already
// trusts. CharacterScore itself also comes from the real
// computeRosterScores(acts, roster, currentActIndex) call, so opportunity
// cost/future value stay correct. Only the small per-variant "pick a team"
// step below is new — one anchor pick via matchesAdvantage +
// compositionCandidateSort (both reused as-is), then a short fill loop up
// to TEAM_SIZE, mirroring (not duplicating) computeTeamComposition's own
// SUPPORT/FILLER loop for the simpler single-room case a lone BattleVariant
// actually is. This is the "smallest clean adapter" the task asked for.
// ---------------------------------------------------------------------------

// Relative weights for the 0..1 (or bounded) sub-scores below, ordered to
// match the task's stated scoring priority. Deliberately NOT re-counting
// KEEP/SAFE_TO_SPEND as its own weighted bucket alongside opportunity cost:
// SAFE_TO_SPEND already always carries opportunityCost === 0 "by
// construction" (see compositionCandidateSort's doc comment above) and KEEP
// is exactly what a positive opportunityCost means — scoring both would
// double-count the same underlying signal the task explicitly warns against.
const VARIANT_COACH_WEIGHT_TEAM_FEASIBILITY = 40; // priority 1 + 3: any usable team at all, from Vigor-available characters
const VARIANT_COACH_WEIGHT_COVERAGE = 30; // priority 2: roster coverage of the variant's stated advantages
const VARIANT_COACH_WEIGHT_RESOURCE_COST = 15; // priority 4 + 5: opportunity cost of the team this variant would spend (subtracted)
const VARIANT_COACH_WEIGHT_COMBAT_ROLE = 10; // priority 6: Combat Role fit — influence only, never a hard gate
const VARIANT_COACH_WEIGHT_POWER = 5; // priority 7: team power, lowest-weighted real signal
// Normalization cap for resourceCostNorm below — 2 "high-opportunity-cost"
// (OPPORTUNITY_COST_HIGH, already defined above for CharacterScore) team
// members is treated as "as bad as it gets" for this heuristic; not a new
// game fact, just a scaling choice for combining with the other 0..1 terms.
const VARIANT_COACH_RESOURCE_COST_CAP = TEAM_SIZE * OPPORTUNITY_COST_HIGH * 2;

/** All enemies across every wave of a variant, flattened — enemy shape is
 * whatever getActVariants() preserved (enemy_name/count/aura/
 * is_bounty_target/unknown/...), never re-derived or guessed here. */
function flattenVariantEnemies(variant) {
  const out = [];
  for (const wave of variant.waves || []) {
    for (const enemy of wave || []) out.push(enemy);
  }
  return out;
}

/**
 * Fraction of a variant's stated `advantages` lines that at least one
 * currently-available roster member matches (matchesAdvantage, reused
 * as-is). `known: false` (Section 5/8: mark unmapped/absent data as
 * unknown rather than inventing a mapping) when the variant has no
 * advantage text at all — a variant with no stated advantage is not
 * "0% covered", it simply has nothing to check.
 */
function computeVariantAdvantageCoverage(variant, availablePool) {
  const total = variant.advantages.length;
  if (total === 0) return { known: false, matched: 0, total: 0, fraction: 0.5 };
  const matched = variant.advantages.filter((line) =>
    availablePool.some((entry) => matchesAdvantage(entry.member, [line]))
  ).length;
  return { known: true, matched, total, fraction: matched / total };
}

/**
 * The small per-variant adapter described in the module comment above:
 * one anchor pick for the variant's stated advantages (if any/available),
 * then fill remaining slots up to TEAM_SIZE from the same available pool.
 * Both steps reuse matchesAdvantage/compositionCandidateSort unchanged —
 * this does not re-implement CharacterScore, KEEP/SAFE_TO_SPEND, or the
 * Act-level multi-room covering loop. A member with Vigor <= 0 was already
 * excluded from `availablePool` by the caller, so they can never appear
 * here (test requirement 4: no invalid recommended team).
 */
function buildVariantCandidateTeam(variant, availablePool) {
  const used = new Set();
  const team = [];
  const take = (entry) => {
    used.add(entry.member.name);
    team.push(entry);
  };

  if (variant.advantages.length > 0) {
    const anchorCandidates = availablePool
      .filter((entry) => matchesAdvantage(entry.member, variant.advantages))
      .sort(compositionCandidateSort);
    if (anchorCandidates.length > 0) take(anchorCandidates[0]);
  }

  while (team.length < TEAM_SIZE) {
    const remaining = availablePool.filter((entry) => !used.has(entry.member.name)).sort(compositionCandidateSort);
    if (remaining.length === 0) break;
    take(remaining[0]);
  }

  return team;
}

/**
 * Deterministic HIGH/MEDIUM/LOW confidence classification (Section 8) —
 * never a fabricated numeric probability. Driven only by how complete the
 * actual source data is for this candidate:
 *   LOW    — no enemy data at all, or every enemy present is `unknown`.
 *   MEDIUM — some enemies unknown, OR no stated advantage to check
 *            coverage against, OR no RunState Vigor tracking was supplied
 *            (team feasibility falls back to "assume everyone available").
 *   HIGH   — enemy data mostly/fully known, advantage data present, and
 *            real Vigor tracking was used.
 */
function computeVariantConfidence({ totalEnemyCount, unknownEnemyCount, coverageKnown, hasVigorTracking }) {
  if (totalEnemyCount === 0 || (totalEnemyCount > 0 && unknownEnemyCount === totalEnemyCount)) return "LOW";
  if (unknownEnemyCount > 0 || !coverageKnown || !hasVigorTracking) return "MEDIUM";
  return "HIGH";
}

/** Deterministic reason string for one candidate — built only from numbers
 * this function itself computed; never claims an enemy weakness/counter
 * that isn't explicit source data (Section 8/4). */
function buildVariantCoachReason(variant, team, coverage, resourceCostRaw, unknownEnemyCount, totalEnemyCount) {
  if (team.length === 0) {
    return "No viable team: no currently available roster member (Vigor remaining and unlocked this run) could be assigned.";
  }
  const parts = [];
  parts.push(
    coverage.known
      ? `covers ${coverage.matched}/${coverage.total} stated advantage(s) with your currently available roster`
      : "has no stated advantage requirement, so element compatibility isn't a factor here"
  );
  parts.push(
    resourceCostRaw <= 0
      ? "uses only SAFE_TO_SPEND characters (no future-value characters spent)"
      : `spends ${resourceCostRaw.toFixed(1)} pt(s) of future opportunity cost on KEEP character(s)`
  );
  parts.push(`fields ${team.length}/${TEAM_SIZE} team slots from available characters`);
  if (unknownEnemyCount > 0) {
    parts.push(`${unknownEnemyCount}/${totalEnemyCount} enemies in this variant have unknown data (not used in scoring)`);
  }
  return "This variant " + parts.join("; ") + ".";
}

/**
 * Phase 2.6.7 — Act Availability Adapter.
 *
 * Resolves WHICH permanent-roster character names are available for a given
 * Act, from the Act-centric `RunState.availabilityByAct` schema added in
 * Phase 2.6.6 Phase A (see the RunState section comment further down this
 * file). This is the smallest piece needed to connect that schema to
 * computeVariantCoach — it does not touch scoring, team-building, roster
 * storage, or RunState itself.
 *
 * Pure function: never mutates `runState`, never mutates/duplicates roster
 * data — it only reads the existing name-keyed lists already on RunState.
 *
 * Rules (spec Section 1):
 *   - `availabilityByAct[currentActIndex]` EXISTS (including as an empty
 *     array): return a Set of exactly those names. An empty array is a
 *     deliberate "nobody available this Act" result — NOT treated the same
 *     as "no entry at all" (see below). This is intentional, tested
 *     behavior, not an accident of `[].length === 0` looking falsy.
 *   - No entry for `currentActIndex` (key absent), or `runState`/
 *     `availabilityByAct` missing entirely: return `null`, meaning "no
 *     restriction — the entire permanent roster is available". Never
 *     inferred from a neighboring Act's list (e.g. Act 0's entry is never
 *     reused for Act 1).
 *
 * Character identity uses `.name` — the same stable key every other
 * roster-consuming function in this module already relies on
 * (computeCharacterScore, buildVigorByName, isValidRunState, etc.).
 *
 * `availabilityByAct` keys are plain-object keys, i.e. always strings once
 * they've round-tripped through JSON (`"0"`, `"1"`, ...) — `currentActIndex`
 * is coerced with `String()` before lookup so a real integer index always
 * matches.
 */
function resolveActAvailableNames(runState, currentActIndex) {
  const perAct =
    runState && typeof runState.availabilityByAct === "object" && runState.availabilityByAct !== null && !Array.isArray(runState.availabilityByAct)
      ? runState.availabilityByAct
      : null;
  if (!perAct) return null; // no availabilityByAct at all -> whole roster available

  const key = String(currentActIndex);
  if (!Object.prototype.hasOwnProperty.call(perAct, key)) return null; // no entry this Act -> whole roster available

  const names = Array.isArray(perAct[key]) ? perAct[key] : [];
  return new Set(names); // may legitimately be an empty Set -> nobody available
}

/**
 * Phase 2.6.3: compare every BattleVariant available for the CURRENT Act
 * (getActVariants) and recommend the most suitable one for `runState`.
 * Pure — no localStorage/RunState/roster/Vigor mutation; safe to call every
 * render the same way computeCoachAnalysis already is.
 *
 * `runState` may be null (same fallback convention as computeCoachAnalysis
 * — DEFAULT_CURRENT_ACT_INDEX, no Vigor gate, no availability gate).
 *
 * Returns a VariantCoachResult:
 *   { recommendedVariant, candidates[], explanation }
 * `recommendedVariant` is `null` when the current Act has no BattleVariant
 * data, or when every candidate has zero viable team (Section 10: safe
 * empty/no-recommendation result, never a crash, never a change to
 * existing Act-level Coach behavior).
 */
function computeVariantCoach(runState, roster, acts) {
  const plannableActs = getPlannableActs(acts);
  // Parallel raw-Act list: same battles.length>0 filter getPlannableActs
  // uses internally, kept local so it isn't a change to that function —
  // this lets currentActIndex (from the shared recoverCurrentAct helper)
  // index into the RAW Act (battles/variants intact) that getActVariants
  // needs, instead of the stripped-down {actName, isBoss, rooms} shape
  // getPlannableActs returns.
  const rawPlannableActs = (acts || []).filter((act) => (act.battles || []).length > 0);
  const rawCurrentActIndex = runState ? runState.currentAct : DEFAULT_CURRENT_ACT_INDEX;
  const currentActIndex = recoverCurrentAct(rawCurrentActIndex, plannableActs.length);
  const currentRawAct = rawPlannableActs[currentActIndex] || null;

  if (!currentRawAct) {
    return { recommendedVariant: null, candidates: [], explanation: "No current Act to evaluate BattleVariants for." };
  }

  const variants = getActVariants(currentRawAct);
  if (variants.length === 0) {
    return { recommendedVariant: null, candidates: [], explanation: "This Act has no BattleVariant data available." };
  }

  const vigorByName = runState ? buildVigorByName(runState, roster) : null;
  // Phase 2.6.7: Act availability now comes from the adapter (RunState.
  // availabilityByAct[currentActIndex]) instead of the legacy, Act-0-only
  // `availableCharacters` field — see resolveActAvailableNames above.
  // `null` means "no restriction" (whole roster); a Set (possibly empty)
  // means "only these names".
  const actAvailableNames = resolveActAvailableNames(runState, currentActIndex);

  const scores = computeRosterScores(acts, roster, currentActIndex);
  const scoreByName = new Map(scores.map((s) => [s.name, s]));

  // Reuse the real, unmodified Act-level composition call purely for its
  // Vigor exclusion (`unavailable`) — computeCharacterScore/computeTeamPlan/
  // computeTeamComposition themselves are untouched by this phase (Section 7
  // of the spec). `null` is passed for its own `availableNames` param on
  // purpose: computeTeamComposition's `locked` list is the legacy Act-0-only
  // gate (see its module comment above) and is intentionally NOT reused here
  // — Act availability for the Variant Coach is applied uniformly below via
  // `actAvailableNames` for whichever Act is actually current, not just
  // Act 0.
  const realComposition = computeTeamComposition(acts, roster, currentActIndex, vigorByName, null);
  const excludedNames = new Set(realComposition.unavailable.map((e) => e.name));
  if (actAvailableNames) {
    for (const member of roster) {
      if (!actAvailableNames.has(member.name)) excludedNames.add(member.name);
    }
  }
  const availablePool = roster
    .filter((member) => scoreByName.has(member.name) && !excludedNames.has(member.name))
    .map((member) => ({ member, score: scoreByName.get(member.name) }));

  const candidates = variants.map((variant) => {
    const team = buildVariantCandidateTeam(variant, availablePool);
    const coverage = computeVariantAdvantageCoverage(variant, availablePool);
    const resourceCostRaw = team.reduce((sum, entry) => sum + entry.score.opportunityCost, 0);
    const enemies = flattenVariantEnemies(variant);
    const totalEnemyCount = enemies.length;
    const unknownEnemyCount = enemies.filter((e) => e.unknown !== false).length;

    const teamFeasibilityFraction = team.length / TEAM_SIZE;
    const resourceCostNorm =
      VARIANT_COACH_RESOURCE_COST_CAP > 0 ? Math.min(1, resourceCostRaw / VARIANT_COACH_RESOURCE_COST_CAP) : 0;
    const combatRoleFraction =
      team.length === 0
        ? 0
        : team.reduce((sum, entry) => {
            const tiebreak = COMBAT_ROLE_TIEBREAK[normalizeCombatRole(entry.member.combatRole)];
            return sum + (4 - tiebreak) / 4;
          }, 0) / team.length;
    const powerFraction = team.length === 0 ? 0 : team.reduce((sum, entry) => sum + entry.score.power / POWER_MAX, 0) / team.length;

    const score =
      VARIANT_COACH_WEIGHT_TEAM_FEASIBILITY * teamFeasibilityFraction +
      VARIANT_COACH_WEIGHT_COVERAGE * coverage.fraction -
      VARIANT_COACH_WEIGHT_RESOURCE_COST * resourceCostNorm +
      VARIANT_COACH_WEIGHT_COMBAT_ROLE * combatRoleFraction +
      VARIANT_COACH_WEIGHT_POWER * powerFraction;

    const confidence = computeVariantConfidence({
      totalEnemyCount,
      unknownEnemyCount,
      coverageKnown: coverage.known,
      hasVigorTracking: vigorByName !== null,
    });

    return {
      battleName: variant.battleName,
      variantIndex: variant.variantIndex,
      status: team.length === 0 ? "NOT_RECOMMENDED" : "VIABLE", // "RECOMMENDED" is assigned to exactly one candidate below
      score: Math.round(score * 10) / 10,
      confidence,
      reason: buildVariantCoachReason(variant, team, coverage, resourceCostRaw, unknownEnemyCount, totalEnemyCount),
      team: team.map((entry) => ({
        name: entry.member.name,
        combatRole: normalizeCombatRole(entry.member.combatRole),
        power: entry.score.power,
        decision: entry.score.decision,
        opportunityCost: entry.score.opportunityCost,
      })),
      coverage,
      resourceCost: resourceCostRaw,
      unknownEnemyCount,
      totalEnemyCount,
    };
  });

  // Deterministic winner: highest score among VIABLE candidates only (Test
  // 4/13: an unviable/invalid team can never be the recommendation), tied
  // scores broken by (battleName, variantIndex) — the same stable identity
  // Section 9 requires, never variantIndex alone (Test 2/12).
  const viable = candidates.filter((c) => c.status === "VIABLE");
  let recommendedVariant = null;
  if (viable.length > 0) {
    recommendedVariant = viable.slice().sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const nameCompare = String(a.battleName).localeCompare(String(b.battleName));
      if (nameCompare !== 0) return nameCompare;
      return (a.variantIndex ?? 0) - (b.variantIndex ?? 0);
    })[0];
    recommendedVariant.status = "RECOMMENDED";
  }

  const explanation = recommendedVariant
    ? `Recommended: ${recommendedVariant.battleName ?? "?"} #${recommendedVariant.variantIndex ?? "?"} — ${recommendedVariant.reason}`
    : "No viable recommendation: every candidate variant requires characters who are currently out of Vigor or not yet unlocked.";

  return { recommendedVariant, candidates, explanation };
}

// ---------------------------------------------------------------------------
// Task 16 (Phase 1): Coach recommendation — output + UI.
//
// Goal (per task spec): make computeCharacterScore (Task 14) and
// computeTeamComposition (Task 15) understandable to a player. This layer
// adds NO new decision logic of its own — no new score, no new KEEP/SAFE
// TO SPEND rule, no new CORE/SUPPORT/FILLER rule, no new game data. It only
// answers, from data those two components already produced:
//   - "Who should I use?"   -> the CORE/SUPPORT/FILLER team list.
//   - "Who should I save?"  -> the KEEP list (keptForFuture).
//   - "Why?"                -> the deterministic `reason` string already
//                              attached to every entry by Task 14, plus
//                              (for CORE) which room/advantage it covers.
// Also surfaces the SAFE_TO_SPEND characters not needed this Act (`unused`)
// so the player can see who else is available, and a short list of
// deterministic warnings (team under-strength, no current Act to plan for,
// a KEEP character having to fill CORE anyway).
// ---------------------------------------------------------------------------

/**
 * Deterministic warning strings for the coach recommendation. Pure function
 * of a computeTeamComposition() result — same convention as
 * computeTeamPlan's buildWarning, but this is its own list (a recommendation
 * can have more than one thing worth flagging).
 */
function computeCoachWarnings(composition) {
  const warnings = [];

  if (!composition.actName) {
    warnings.push("Không có Act nào đang cần lên kế hoạch trong dữ liệu mùa hiện tại.");
    return warnings;
  }

  const teamSize = composition.core.length + composition.support.length + composition.filler.length;
  if (teamSize === 0) {
    warnings.push("Chưa có nhân vật nào trong đội hình phù hợp cho Act này — hãy thêm nhân vật vào đội hình.");
  } else if (teamSize < TEAM_SIZE) {
    warnings.push(
      `Đội hình gợi ý chỉ có ${teamSize}/${TEAM_SIZE} người — thêm nhân vật SAFE TO SPEND để lấp đủ chỗ, hoặc cứ dùng tạm.`
    );
  }

  if (composition.core.some((m) => m.decision === "KEEP")) {
    warnings.push(
      "Có nhân vật thuộc diện KEEP vẫn phải dùng ở CORE vì là lựa chọn duy nhất khớp lợi thế Act này — " +
        "cân nhắc bổ sung nhân vật hệ tương ứng nếu muốn giữ họ."
    );
  }

  // Task 18: KEEP can now also be used as a SUPPORT/FILLER fallback (not
  // just forced into CORE by a room match) when no SAFE_TO_SPEND
  // alternative remains — a distinct reason from the CORE case above, so a
  // separate warning explains it rather than silently reusing the
  // "khớp lợi thế" (room match) wording, which wouldn't apply here.
  if ([...composition.support, ...composition.filler].some((m) => m.decision === "KEEP")) {
    warnings.push(
      "Có nhân vật thuộc diện KEEP phải dùng để lấp đủ đội hình vì không còn nhân vật SAFE TO SPEND nào khác — " +
        "cân nhắc bổ sung nhân vật SAFE TO SPEND nếu muốn giữ họ."
    );
  }

  return warnings;
}

/** One row of the recommended CORE/SUPPORT/FILLER team: role + decision
 * badges, power, and the deterministic reason (Task 14) — this answers
 * "who to use" (the row itself) and "why" (the reason text) together. */
function buildCoachMemberRow(entry) {
  const li = document.createElement("li");
  li.className = "coach__member";

  const roleBadge = document.createElement("span");
  roleBadge.className = `role-badge role-badge--${entry.role.toLowerCase()}`;
  roleBadge.textContent = entry.role;
  li.appendChild(roleBadge);

  const name = document.createElement("span");
  name.className = "coach__member-name";
  name.textContent = `${entry.name} (★${entry.power})`;
  li.appendChild(name);

  // Phase 2.6.1: Combat Role shown alongside — but only when the user has
  // actually set one. "Unassigned" is intentionally NOT rendered as a badge
  // (nothing to show yet is not the same as "assigned Unassigned"), keeping
  // the row identical to before this phase for any roster member that
  // hasn't been given a Combat Role.
  if (entry.combatRole && entry.combatRole !== COMBAT_ROLE_UNASSIGNED) {
    const combatRoleBadge = document.createElement("span");
    combatRoleBadge.className = "combat-role-badge";
    combatRoleBadge.textContent = entry.combatRole;
    li.appendChild(combatRoleBadge);
  }

  const decisionBadge = document.createElement("span");
  const isKeep = entry.decision === "KEEP";
  decisionBadge.className = `decision-badge decision-badge--${isKeep ? "keep" : "safe"}`;
  decisionBadge.textContent = isKeep ? "KEEP" : "SAFE TO SPEND";
  li.appendChild(decisionBadge);

  const reason = document.createElement("span");
  reason.className = "coach__member-reason";
  const matched =
    entry.matchedAdvantages && entry.matchedAdvantages.length > 0
      ? `Khớp lợi thế: ${entry.matchedAdvantages.join(" · ")} — `
      : "";
  reason.textContent = `${matched}${entry.reason}`;
  li.appendChild(reason);

  return li;
}

/** One row of a KEEP / SAFE-TO-SPEND side list (keptForFuture / unused) —
 * same decision badge + reason as the team rows, no role badge (they're
 * not on the recommended team this Act). */
function buildCoachSideRow(entry) {
  const li = document.createElement("li");
  li.className = "coach__side-item";

  const name = document.createElement("span");
  name.className = "coach__member-name";
  name.textContent = `${entry.name} (★${entry.power})`;
  li.appendChild(name);

  // Phase 2.6.1: same "only show when actually set" rule as buildCoachMemberRow.
  if (entry.combatRole && entry.combatRole !== COMBAT_ROLE_UNASSIGNED) {
    const combatRoleBadge = document.createElement("span");
    combatRoleBadge.className = "combat-role-badge";
    combatRoleBadge.textContent = entry.combatRole;
    li.appendChild(combatRoleBadge);
  }

  const decisionBadge = document.createElement("span");
  const isKeep = entry.decision === "KEEP";
  decisionBadge.className = `decision-badge decision-badge--${isKeep ? "keep" : "safe"}`;
  decisionBadge.textContent = isKeep ? "KEEP" : "SAFE TO SPEND";
  li.appendChild(decisionBadge);

  const reason = document.createElement("span");
  reason.className = "coach__member-reason";
  reason.textContent = entry.reason;
  li.appendChild(reason);

  return li;
}

/**
 * Task 16: render a computeTeamComposition() result into `container`. Pure
 * w.r.t. globals other than `document` (same convention as renderActs /
 * renderTeamPlan) — testable from a fixture in test-coach-recommendation.html
 * without a real roster/API. `roster` is only used for the "nothing to
 * recommend yet" empty state, matching renderTeamPlan's own empty check.
 */
function renderCoachRecommendation(container, composition, roster) {
  container.innerHTML = "";

  if (!roster || roster.length === 0) {
    // The roster panel's own team-plan empty state already tells the player
    // to add characters first — no need to repeat the message here too.
    return;
  }

  const heading = document.createElement("h3");
  heading.className = "coach__title";
  heading.textContent = composition.actName
    ? `Coach gợi ý — ${composition.actName}`
    : "Coach gợi ý";
  container.appendChild(heading);

  for (const w of computeCoachWarnings(composition)) {
    const p = document.createElement("p");
    p.className = "coach__warning";
    p.textContent = w;
    container.appendChild(p);
  }

  const teamEntries = [...composition.core, ...composition.support, ...composition.filler];
  if (teamEntries.length > 0) {
    const label = document.createElement("p");
    label.className = "coach__group-label";
    label.textContent = "Nên dùng ngay:";
    container.appendChild(label);

    const teamList = document.createElement("ul");
    teamList.className = "coach__team";
    for (const entry of teamEntries) teamList.appendChild(buildCoachMemberRow(entry));
    container.appendChild(teamList);
  }

  if (composition.keptForFuture.length > 0) {
    const section = document.createElement("div");
    section.className = "coach__section";
    const h = document.createElement("h4");
    h.className = "coach__section-title";
    h.textContent = "Nên giữ lại cho Act Boss sau (KEEP)";
    section.appendChild(h);
    const list = document.createElement("ul");
    list.className = "coach__side-list";
    for (const entry of composition.keptForFuture) list.appendChild(buildCoachSideRow(entry));
    section.appendChild(list);
    container.appendChild(section);
  }

  if (composition.unused.length > 0) {
    const section = document.createElement("div");
    section.className = "coach__section";
    const h = document.createElement("h4");
    h.className = "coach__section-title";
    h.textContent = "An toàn để dùng thêm nếu cần (SAFE TO SPEND, chưa cần cho Act này)";
    section.appendChild(h);
    const list = document.createElement("ul");
    list.className = "coach__side-list";
    for (const entry of composition.unused) list.appendChild(buildCoachSideRow(entry));
    section.appendChild(list);
    container.appendChild(section);
  }

  // Phase 2.2: characters excluded from the recommendation because their
  // Vigor is exhausted this run — distinct from `unused` (safe but not
  // needed) and `keptForFuture` (deliberately preserved); these simply
  // CAN'T be fielded anymore. Only present at all when composition was
  // computed with Vigor tracking (see computeTeamComposition's
  // `vigorByName` parameter) and at least one member is exhausted.
  if (composition.unavailable && composition.unavailable.length > 0) {
    const section = document.createElement("div");
    section.className = "coach__section";
    const h = document.createElement("h4");
    h.className = "coach__section-title";
    h.textContent = "Hết Vigor — không thể dùng trong run này nữa";
    section.appendChild(h);
    const list = document.createElement("ul");
    list.className = "coach__side-list";
    for (const entry of composition.unavailable) {
      const li = document.createElement("li");
      li.className = "coach__side-item";
      const name = document.createElement("span");
      name.className = "coach__member-name";
      name.textContent = `${entry.name} (★${entry.power})`;
      li.appendChild(name);
      const reason = document.createElement("span");
      reason.className = "coach__member-reason";
      reason.textContent = entry.reason;
      li.appendChild(reason);
      list.appendChild(li);
    }
    section.appendChild(list);
    container.appendChild(section);
  }

  // Phase 2.3: characters excluded because they aren't unlocked yet this
  // run (RunState.availableCharacters, Act 1 only — see
  // computeTeamComposition's `availableNames` parameter doc). Distinct
  // reason from Vigor exhaustion above — these characters are fine, just
  // not obtained yet.
  if (composition.locked && composition.locked.length > 0) {
    const section = document.createElement("div");
    section.className = "coach__section";
    const h = document.createElement("h4");
    h.className = "coach__section-title";
    h.textContent = "Chưa có sẵn từ đầu run";
    section.appendChild(h);
    const list = document.createElement("ul");
    list.className = "coach__side-list";
    for (const entry of composition.locked) {
      const li = document.createElement("li");
      li.className = "coach__side-item";
      const name = document.createElement("span");
      name.className = "coach__member-name";
      name.textContent = `${entry.name} (★${entry.power})`;
      li.appendChild(name);
      const reason = document.createElement("span");
      reason.className = "coach__member-reason";
      reason.textContent = entry.reason;
      li.appendChild(reason);
      list.appendChild(li);
    }
    section.appendChild(list);
    container.appendChild(section);
  }
}

// ---------------------------------------------------------------------------
// Phase 2.6.4: Run Coach dashboard — turns the Phase 2.6.3 engine
// (computeVariantCoach) into a usable UI: variant recommendation display,
// alternative variants, team swap, and Complete Act. This section adds NO
// new decision logic of its own — no scoring change, no Combat Role change,
// no BattleVariant extraction change (Section 14: strict scope). It only:
//   - tracks which variant/team the PLAYER currently has pending (UI-only
//     state, never persisted — see runCoachUiState doc below),
//   - resolves that against computeVariantCoach's candidates,
//   - and, on explicit Complete Act, spends Vigor exactly once (reusing
//     applyCombatEventVigor unmodified) and advances the run.
// ---------------------------------------------------------------------------

/**
 * UI-only state for the Run Coach dashboard. Deliberately NOT part of
 * RunState / NOT written to localStorage — Section 7 requires viewing a
 * variant, selecting a variant, being handed a recommended team, or
 * swapping a character to never by itself consume Vigor or persist
 * anything; only Complete Act (below) ever calls applyCombatEventVigor.
 *   - `actIndex`: which plannable-Act index this state belongs to.
 *   - `selectedVariantKey`: { battleName, variantIndex } | null. `null`
 *     means "follow the Coach recommendation" (Section 4/9: never lock the
 *     user into it, but never force a choice on them either).
 *   - `teamOverride`: string[] | null. `null` means "use the selected
 *     variant's engine-built team as-is"; an array is the user's swapped
 *     pending team (Section 6/7).
 *   - `completing`: guards against a double Complete-Act submission
 *     (Section 8 item 6 / Test 18) firing two Vigor deductions from two
 *     fast clicks before the first render-cycle disables the button.
 *   - `draftAvailabilityNames`: string[] | null. Phase 2.6.8.1 (tab
 *     refactor): the NHÂN VẬT tab's in-progress, unsaved selection. `null`
 *     means "no pending edits — show the real, currently-persisted
 *     effective set" (buildRunCoachModel falls back to
 *     `availability.effectiveNames` for display in that case); an array is
 *     whatever the user has toggled/select-all/clear-all'd since the last
 *     Xóa/Lưu, still unsaved. Only LƯU (Save) ever writes this into
 *     `availabilityByAct` (via setActAvailability); HỦY (Cancel) just resets
 *     this back to `null`, so cancelling can never modify persisted
 *     availability. Deliberately survives switching between the COACH/ĐỘI
 *     HÌNH/NHÂN VẬT tabs (only an Act change or an explicit Cancel clears
 *     it) — there's no separate "open editor" step anymore now that NHÂN
 *     VẬT is its own dedicated tab.
 */
let runCoachUiState = {
  actIndex: null,
  selectedVariantKey: null,
  teamOverride: null,
  completing: false,
  draftAvailabilityNames: null,
};

/**
 * Phase 2.6.8.1: which of the 3 dashboard tabs (COACH / ĐỘI HÌNH / NHÂN VẬT)
 * is currently showing. Deliberately a SEPARATE module-level variable from
 * `runCoachUiState`, not a field on it: switching tabs must never reset
 * `runCoachUiState` (current Act / selected Variant / team override /
 * availability draft — see the phase 2.6.8.1 refinement's explicit
 * requirement), and must never itself be reset by an Act change either —
 * it's purely a "which panel is visible" view mode, orthogonal to which Act
 * or RunState is being viewed. `"coach"` is the required default tab.
 */
let dashboardActiveTab = "coach";

/**
 * Phase 2.6.10: draft state for the SỰ KIỆN tab's Vigor Restore Event form
 * — which roster members are currently checked, and what Vigor delta to
 * apply. Purely UI-only (never persisted, never touches RunState) until the
 * user presses ÁP DỤNG (see onApplyVigorRestore in refreshRosterUi).
 * Deliberately a SEPARATE module-level variable, same reasoning as
 * `dashboardActiveTab`: it must survive normal re-renders and must NOT be
 * reset by resetRunCoachUiStateIfActChanged (an Act change shouldn't throw
 * away a half-filled restore form), and keeping it separate means the
 * existing `runCoachUiState` shape — and every test that resets it via a
 * literal `{actIndex, selectedVariantKey, teamOverride, completing,
 * draftAvailabilityNames}` object — stays byte-for-byte unchanged.
 */
let vigorRestoreDraft = { selectedNames: [], delta: 2 };

/**
 * Reset the module-level UI state when the current Act changes — a fresh
 * Act means a fresh Coach recommendation (Section 8 item 4) and no stale
 * variant/team override carried over (Section 8 item 5). A same-Act
 * re-render (roster edit, unrelated panel refresh, etc.) never touches this
 * state, which is exactly how a user's manual variant/team choice "survives
 * normal UI rerenders" (Section 9 / Test 13) — only an Act change (which
 * Complete Act itself causes, by advancing currentAct) clears it, so
 * Complete Act's own "clear pending override" requirement falls out of this
 * same check without a second, separate reset path.
 * Phase 2.6.8: also drops any in-progress, unsaved availability draft — a
 * draft left over across an Act change would otherwise let a later Save
 * write the WRONG Act's draft into availabilityByAct. Does NOT touch
 * `dashboardActiveTab` — an Act change should not yank the user out of
 * whichever tab they're looking at.
 */
function resetRunCoachUiStateIfActChanged(currentActIndex) {
  if (runCoachUiState.actIndex !== currentActIndex) {
    runCoachUiState = {
      actIndex: currentActIndex,
      selectedVariantKey: null,
      teamOverride: null,
      completing: false,
      draftAvailabilityNames: null,
    };
  }
}

/**
 * Phase 2.6.8 (Section 4/5): resolve the CURRENT ACT's available-characters
 * display state from `resolveActAvailableNames` (the Phase 2.6.7 adapter) —
 * this is the single source of truth both the Coach (via computeVariantCoach)
 * and this UI read, so what the player sees here always matches what the
 * Coach actually used.
 *   - `configured`: false when Act has no `availabilityByAct` entry at all
 *     (Section 5.A: "All roster available"); true when it does, INCLUDING an
 *     explicit empty array (Section 5.B: "No characters selected" — a real,
 *     deliberate state, never silently treated the same as unconfigured).
 *   - `effectiveNames`: the roster names actually available right now, in
 *     roster order — the whole roster when unconfigured, otherwise exactly
 *     the configured set (intersected with the current roster, so a name
 *     removed from the roster since being marked available doesn't linger).
 *   - `rosterNames`: every named permanent-roster member, in roster order —
 *     what the editor lists as selectable options.
 * Pure: reads only, never mutates RunState/roster.
 */
function buildActAvailabilityModel(runState, currentActIndex, roster) {
  const rosterNames = (roster || []).filter((m) => m && typeof m.name === "string" && m.name).map((m) => m.name);
  const resolved = resolveActAvailableNames(runState, currentActIndex); // null | Set<string>
  const configured = resolved !== null;
  const effectiveNames = configured ? rosterNames.filter((name) => resolved.has(name)) : rosterNames.slice();
  return { configured, effectiveNames, rosterNames };
}

/**
 * Phase 2.6.8 (Section 4): write the user's explicit availability
 * declaration for one Act — "these are the characters I am willing/able to
 * use for this Act" — into `availabilityByAct[actIndex]`. Pure: returns a
 * NEW RunState (or the original, on an invalid `actIndex`), never mutates
 * `runState`, same convention as setCurrentAct/applyCombatEventVigor. Always
 * writes a real array (never omits the key) — even an empty selection is
 * saved as an explicit `[]`, which is precisely what makes it a CONFIGURED
 * (if empty) Act rather than an unconfigured one (Section 5's A vs B
 * distinction; see resolveActAvailableNames). Does not touch any other
 * Act's entry, and does not touch `availableCharacters` (the legacy Act-0
 * field) at all — Phase 2.6.7's adapter already treats `availabilityByAct`
 * as authoritative once it exists.
 */
function setActAvailability(runState, actIndex, names) {
  if (!runState || !Number.isInteger(actIndex) || actIndex < 0) return runState;
  const list = Array.isArray(names) ? names.filter((n) => typeof n === "string" && n) : [];
  const availabilityByAct = { ...(runState.availabilityByAct || {}) };
  availabilityByAct[String(actIndex)] = [...list];
  return { ...runState, availabilityByAct };
}

/** Identity match for a variant candidate against a stored key — the same
 * (battleName, variantIndex) pair Phase 2.6.3 already treats as identity
 * (never variantIndex alone, since it repeats across battles). */
function variantKeyMatches(candidate, key) {
  if (!candidate || !key) return false;
  return candidate.battleName === key.battleName && candidate.variantIndex === key.variantIndex;
}

/** Which VariantCoach candidate is currently selected for display/team
 * purposes: the user's manual pick if one was made and still exists among
 * the candidates, else the engine's own recommendation (Section 4: "Do not
 * lock the user into the Coach recommendation" — absent a manual pick, the
 * recommendation is exactly what should show). Returns `null` when neither
 * exists (no BattleVariant data / no viable candidate at all). */
function resolveSelectedCandidate(variantCoach, selectedVariantKey) {
  if (selectedVariantKey) {
    const found = (variantCoach.candidates || []).find((c) => variantKeyMatches(c, selectedVariantKey));
    if (found) return found;
  }
  return variantCoach.recommendedVariant || null;
}

/** The pending team's character names for the selected candidate: the
 * user's swap override if one exists, else the engine-built team for that
 * candidate. Pure — never touches RunState/Vigor (Section 7). */
function computePendingTeamNames(candidate, teamOverride) {
  if (Array.isArray(teamOverride)) return teamOverride.slice();
  return candidate ? candidate.team.map((t) => t.name) : [];
}

/** Roster members eligible to be swapped IN to a pending team: currently
 * available this run (unlocked, Vigor > 0 — the same two gates
 * computeTeamComposition already enforces elsewhere) and not already
 * occupying a pending-team slot (Section 6: "exclude characters with
 * Vigor <= 0", "respect the existing roster"). */
function buildEligibleSwapPool(roster, vigorByName, availableNames, currentTeamNames) {
  const onTeam = new Set(currentTeamNames || []);
  return (roster || []).filter((member) => {
    if (!member || !member.name || onTeam.has(member.name)) return false;
    if (availableNames && !availableNames.has(member.name)) return false;
    if (vigorByName) {
      const v = vigorByName[member.name];
      if (Number.isFinite(v) && v <= 0) return false;
    }
    return true;
  });
}

/** Pure swap: replace `oldName` with `newName` in a pending-team names
 * array, preserving slot position. Does not touch RunState/roster/Vigor —
 * it only returns the array the caller should store as `teamOverride`
 * (Section 6: "must NOT consume Vigor", "must NOT permanently modify the
 * user's roster"). A no-op (new array, same names) if `oldName` isn't
 * actually on the team. */
function swapTeamMember(teamNames, oldName, newName) {
  return (teamNames || []).map((n) => (n === oldName ? newName : n));
}

/**
 * Vigor-safety validation before Complete Act (Section 10): every pending
 * team name must be on the roster, unlocked (when tracked), and have
 * Vigor > 0 (when tracked); the team must also be non-empty. Returns which
 * names are currently invalid so the UI can explain the block, without
 * ever silently dropping/replacing a character itself (Section 10: "Do not
 * silently replace the character").
 */
function validateFinalTeam(teamNames, roster, vigorByName, availableNames) {
  const rosterNames = new Set((roster || []).map((m) => m.name));
  const invalid = [];
  for (const name of teamNames || []) {
    if (!rosterNames.has(name)) {
      invalid.push(name);
      continue;
    }
    if (availableNames && !availableNames.has(name)) {
      invalid.push(name);
      continue;
    }
    if (vigorByName) {
      const v = vigorByName[name];
      if (Number.isFinite(v) && v <= 0) {
        invalid.push(name);
        continue;
      }
    }
  }
  return { valid: invalid.length === 0 && (teamNames || []).length > 0, invalid };
}

/**
 * Phase 2.6.4 main aggregator: RunState + roster + acts + the module-level
 * UI state -> everything renderRunCoachDashboard needs, in one pass.
 * Mirrors computeCoachAnalysis's role for the Act-level Coach — the single
 * place the small helpers above get assembled, so render() and tests both
 * go through the same deterministic result shape. Reads (and, via
 * resetRunCoachUiStateIfActChanged, may reset) `runCoachUiState`, but never
 * mutates RunState/roster/localStorage itself.
 */
function buildRunCoachModel(runState, roster, acts) {
  const plannableActs = getPlannableActs(acts);
  const rawCurrentActIndex = runState ? runState.currentAct : DEFAULT_CURRENT_ACT_INDEX;
  const currentActIndex = recoverCurrentAct(rawCurrentActIndex, plannableActs.length);
  resetRunCoachUiStateIfActChanged(currentActIndex);

  const variantCoach = computeVariantCoach(runState, roster, acts);
  const selectedCandidate = resolveSelectedCandidate(variantCoach, runCoachUiState.selectedVariantKey);
  const pendingTeamNames = computePendingTeamNames(selectedCandidate, runCoachUiState.teamOverride);

  const vigorByName = runState ? buildVigorByName(runState, roster) : null;
  // Phase 2.6.8 fix: this used to read the legacy, Act-0-only
  // `runState.availableCharacters` flat field directly, so team swap /
  // final-team validation silently ignored per-Act availability for every
  // Act other than Act 0. Now uses the SAME Phase 2.6.7 adapter
  // computeVariantCoach itself uses (`resolveActAvailableNames`), so the
  // swap pool and Complete Act validation always agree with whichever Act
  // is actually current, not just Act 0 — this is what makes "Characters
  // unavailable for current Act cannot be selected for team" (Section 3.5)
  // hold for every Act, and what keeps this UI's own availability rules
  // string aligned with the Coach's team-building rules.
  const availableNames = resolveActAvailableNames(runState, currentActIndex);
  const availability = buildActAvailabilityModel(runState, currentActIndex, roster);
  const rosterByName = new Map((roster || []).map((m) => [m.name, m]));

  const pendingTeamEntries = pendingTeamNames.map((name) => {
    const member = rosterByName.get(name);
    return {
      name,
      // Deliberately NO Coach Role (CORE/SUPPORT/FILLER) here: that label is
      // a COMPOSITION RESULT (see computeTeamComposition's room-covering
      // pass), never something inferable from array position.
      // computeVariantCoach's per-variant team carries no such assignment
      // (see its own module comment — it intentionally does not reuse
      // computeTeamComposition's Act-level covering logic), so this UI does
      // not manufacture one. Combat Role (an explicit character property)
      // is still shown below.
      combatRole: member ? normalizeCombatRole(member.combatRole) : COMBAT_ROLE_UNASSIGNED,
      power: member ? member.power : null,
      vigor: vigorByName ? vigorByName[name] : null,
      onRoster: !!member,
      eligiblePool: buildEligibleSwapPool(roster, vigorByName, availableNames, pendingTeamNames),
    };
  });

  const isVariantOverridden =
    !!runCoachUiState.selectedVariantKey &&
    !(variantCoach.recommendedVariant && variantKeyMatches(variantCoach.recommendedVariant, runCoachUiState.selectedVariantKey));
  const isTeamOverridden = Array.isArray(runCoachUiState.teamOverride);

  const validation = validateFinalTeam(pendingTeamNames, roster, vigorByName, availableNames);
  // Vigor cost preview: 1 Vigor per fielded character, the same unit
  // applyCombatEventVigor already spends — not a new game fact.
  const vigorCost = pendingTeamNames.length;
  // Phase 2.6.4 Fix, Section 2: once the run is completed, Complete Act
  // must stay unavailable — including right after a fresh page load, where
  // `runCoachUiState.completing` has already reset to its default `false`
  // and so can no longer be what's blocking the button. `runCompleted` is
  // read straight from the (already-migrated, see deserializeRunState)
  // persisted RunState, so this holds across reloads without depending on
  // any in-memory-only state.
  const runCompleted = isRunCompleted(runState);

  const currentActEntry = plannableActs[currentActIndex] || null;

  return {
    plannableActs,
    currentActIndex,
    currentActName: currentActEntry ? currentActEntry.actName : null,
    isBossAct: currentActEntry ? currentActEntry.isBoss : false,
    variantCoach,
    selectedCandidate,
    pendingTeamNames,
    pendingTeamEntries,
    isVariantOverridden,
    isTeamOverridden,
    validation,
    vigorCost,
    runCompleted,
    completing: runCoachUiState.completing,
    // Phase 2.6.8: Available-Characters data for the current Act — see
    // buildActAvailabilityModel/setActAvailability above (untouched this
    // refinement).
    availability,
    // Phase 2.6.8.1: what the NHÂN VẬT tab should show as checked right now
    // — the in-progress draft if the user has started editing, otherwise the
    // real persisted effective set. Never mutates `availability` itself, so
    // "what's actually saved" and "what's currently displayed/being edited"
    // stay clearly distinct for every caller of this model.
    availabilityDraftNames: Array.isArray(runCoachUiState.draftAvailabilityNames)
      ? runCoachUiState.draftAvailabilityNames.slice()
      : availability.effectiveNames.slice(),
    hasUnsavedAvailabilityDraft: Array.isArray(runCoachUiState.draftAvailabilityNames),
    // Phase 2.6.8.1: which of the 4 tabs is active — see dashboardActiveTab.
    activeTab: dashboardActiveTab,
    // Phase 2.6.10: real, current Vigor per roster member (the SAME map
    // already used above to build `pendingTeamEntries`/`validation` —
    // reused, not recomputed) — the SỰ KIỆN tab's "Current Vigor" display
    // and Vigor Restore Event form both read this, never
    // computeTeamPlan's separate simulated budget (Audit section B).
    vigorByName: vigorByName || {},
    // Phase 2.6.10: the SỰ KIỆN tab's in-progress, unsaved Vigor Restore
    // Event draft — cloned so the tab's render never holds a live reference
    // to the mutable module-level `vigorRestoreDraft`.
    vigorRestoreDraft: {
      selectedNames: vigorRestoreDraft.selectedNames.slice(),
      delta: vigorRestoreDraft.delta,
    },
  };
}

/**
 * Phase 2.6.4 / Section 8: Complete Act. Consumes Vigor EXACTLY ONCE (via
 * the existing, unmodified applyCombatEventVigor) for the FINAL pending
 * team (Test 12: uses the final user-selected team, not the original
 * recommendation, since the caller passes whatever pendingTeamNames ended
 * up being), then advances currentAct by one plannable Act — the smallest
 * necessary extension (Section 8: "If the current RunState architecture
 * does not yet support one of these operations, implement the smallest
 * necessary extension"), since no "advance Act" existed before this phase.
 * Clamped so it never runs past the last plannable Act — staying there is
 * the sensible terminal state.
 *
 * Phase 2.6.4 Fix, Section 2: completing the LAST plannable Act now also
 * sets `runCompleted: true` on the returned RunState — the persistent
 * terminal marker a clamped `currentAct` alone can't express (clamping
 * makes currentAct indistinguishable between "about to redo the final Act"
 * and "already finished it"). This function is now the single source of
 * truth for that transition; nothing else ever sets `runCompleted`.
 *
 * Pure: returns a NEW RunState (or the original, on rejection), never
 * mutates `runState`. Rejects (Vigor untouched, `success: false`) when:
 *   - there's no RunState to act on,
 *   - the RunState is ALREADY completed (Section 2's core requirement —
 *     this makes the guard hold even if this function is called directly,
 *     bypassing the UI's own `model.runCompleted`-disabled button),
 *   - the team is empty/not an array,
 *   - ANY named character is currently Vigor-exhausted in the real
 *     RunState right now (a minimal defense-in-depth check independent of
 *     validateFinalTeam — the primary UI-facing validator stays
 *     responsible for roster-membership/availability checks and the fuller
 *     error reporting; this only guards the one thing that would actually
 *     corrupt Vigor if skipped).
 */
function completeAct(runState, finalTeamNames, currentActIndex, plannableActsCount) {
  if (!runState) return { runState, success: false };
  if (isRunCompleted(runState)) return { runState, success: false };
  if (!Array.isArray(finalTeamNames) || finalTeamNames.length === 0) return { runState, success: false };
  const hasExhaustedMember = finalTeamNames.some((name) => {
    const v = runState.characterVigor ? runState.characterVigor[name] : undefined;
    return Number.isInteger(v) && v <= 0;
  });
  if (hasExhaustedMember) return { runState, success: false };

  const withVigor = applyCombatEventVigor(runState, finalTeamNames);
  const isFinalAct =
    Number.isInteger(plannableActsCount) && plannableActsCount > 0 && currentActIndex >= plannableActsCount - 1;
  const nextIndex =
    Number.isInteger(plannableActsCount) && plannableActsCount > 0
      ? Math.min(currentActIndex + 1, plannableActsCount - 1)
      : currentActIndex;
  const advanced = { ...setCurrentAct(withVigor, nextIndex), runCompleted: isFinalAct };
  return { runState: advanced, success: true };
}

/** One selectable variant card — used for both the recommended candidate
 * (Section 3) and each alternative (Section 4). `isSelected` = this is the
 * candidate currently driving the pending team (recommended-by-default, or
 * user-picked); `isRecommended` = this is computeVariantCoach's own top
 * pick, shown regardless of which one the user has selected, so a user
 * looking at an alternative can still see which one the Coach preferred. */
function buildVariantCandidateCard(candidate, isSelected, isRecommended, onSelect) {
  const card = document.createElement("li");
  card.className =
    "variant-card" + (isSelected ? " variant-card--selected" : "") + (isRecommended ? " variant-card--recommended" : "");

  const head = document.createElement("div");
  head.className = "variant-card__head";
  const title = document.createElement("span");
  title.className = "variant-card__title";
  title.textContent = `${candidate.battleName ?? "?"} — Variant ${candidate.variantIndex ?? "?"}`;
  head.appendChild(title);
  if (isRecommended) {
    const tag = document.createElement("span");
    tag.className = "variant-card__tag variant-card__tag--recommended";
    tag.textContent = "COACH RECOMMENDATION";
    head.appendChild(tag);
  }
  const confidence = document.createElement("span");
  confidence.className = `variant-card__confidence variant-card__confidence--${candidate.confidence.toLowerCase()}`;
  confidence.textContent = `${candidate.confidence} confidence`;
  head.appendChild(confidence);
  card.appendChild(head);

  const score = document.createElement("span");
  score.className = "variant-card__score";
  score.textContent = `Score: ${candidate.score}`;
  card.appendChild(score);

  const reason = document.createElement("p");
  reason.className = "variant-card__reason";
  reason.textContent = candidate.reason;
  card.appendChild(reason);

  if (candidate.team.length > 0) {
    const teamLine = document.createElement("p");
    teamLine.className = "variant-card__team";
    teamLine.textContent = "Team: " + candidate.team.map((t) => t.name).join(", ");
    card.appendChild(teamLine);
  }

  const selectBtn = document.createElement("button");
  selectBtn.type = "button";
  selectBtn.className = "btn variant-card__select-btn";
  selectBtn.textContent = isSelected ? "Đang chọn" : "Chọn biến thể này";
  selectBtn.disabled = isSelected;
  if (typeof onSelect === "function") {
    selectBtn.addEventListener("click", () => onSelect({ battleName: candidate.battleName, variantIndex: candidate.variantIndex }));
  }
  card.appendChild(selectBtn);

  return card;
}

/** One pending-team row with an inline Swap `<select>` (Section 6).
 * Deliberately renders NO Coach Role (CORE/SUPPORT/FILLER) badge — that
 * label is a composition result this engine's per-variant team doesn't
 * produce (see buildRunCoachModel's comment) — only Combat Role, an
 * explicit character property, is shown. The select's first/current option
 * is the slot's present occupant (so leaving it alone is an implicit
 * "cancel" — nothing fires unless the value actually changes), followed by
 * every eligible swap-in candidate. */
function buildPendingTeamRow(entry, onSwap) {
  const li = document.createElement("li");
  li.className = "pending-team__row";

  const name = document.createElement("span");
  name.className = "pending-team__name";
  name.textContent = entry.power != null ? `${entry.name} (★${entry.power})` : entry.name;
  li.appendChild(name);

  if (entry.combatRole && entry.combatRole !== COMBAT_ROLE_UNASSIGNED) {
    const combatRoleBadge = document.createElement("span");
    combatRoleBadge.className = "combat-role-badge";
    combatRoleBadge.textContent = entry.combatRole;
    li.appendChild(combatRoleBadge);
  }

  if (entry.vigor != null) {
    const vigorChip = document.createElement("span");
    vigorChip.className = "vigor-chip" + (entry.vigor <= 0 ? " vigor-chip--empty" : "");
    vigorChip.textContent = `${entry.vigor} Vigor`;
    li.appendChild(vigorChip);
  }

  if (!entry.onRoster) {
    const warn = document.createElement("span");
    warn.className = "pending-team__warning";
    warn.textContent = "Không còn trong đội hình";
    li.appendChild(warn);
  }

  const select = document.createElement("select");
  select.className = "pending-team__swap-select";
  select.setAttribute("aria-label", `Đổi nhân vật cho vị trí ${entry.name}`);
  const currentOpt = document.createElement("option");
  currentOpt.value = entry.name;
  currentOpt.textContent = `Giữ ${entry.name}`;
  currentOpt.selected = true;
  select.appendChild(currentOpt);
  for (const candidate of entry.eligiblePool) {
    const opt = document.createElement("option");
    opt.value = candidate.name;
    opt.textContent = `Đổi sang ${candidate.name}`;
    select.appendChild(opt);
  }
  if (typeof onSwap === "function") {
    select.addEventListener("change", () => {
      if (select.value !== entry.name) onSwap(entry.name, select.value);
    });
  }
  li.appendChild(select);

  return li;
}

/**
 * Phase 2.6.8.1: the [ COACH ] [ ĐỘI HÌNH ] [ NHÂN VẬT ] view-mode tabs —
 * distinct from the Act tabs above. These never touch RunState/Act
 * selection; `onSwitchTab(tabId)` only changes `dashboardActiveTab`
 * (Section "IMPORTANT UX": switching tabs must not reset current Act,
 * selected Variant, team override, or the availability draft).
 */
const DASHBOARD_TABS = [
  { id: "coach", label: "COACH" },
  { id: "doi-hinh", label: "ĐỘI HÌNH" },
  { id: "nhan-vat", label: "NHÂN VẬT" },
  // Phase 2.6.10: minimal 4th tab — current Vigor + Vigor Restore Event
  // form (Audit section J's proposed "SỰ KIỆN / TRẠNG THÁI" tab, brought
  // forward early ONLY for this one feature; Combat Event stays in the
  // legacy run-state-panel for now — full consolidation is Phase 2.6.11+,
  // out of scope here).
  { id: "su-kien", label: "SỰ KIỆN" },
];

function buildDashboardTabsEl(model, onSwitchTab) {
  const nav = document.createElement("nav");
  nav.className = "run-coach__dash-tabs";
  nav.setAttribute("aria-label", "Chọn chế độ xem");
  for (const tab of DASHBOARD_TABS) {
    const isCurrent = tab.id === model.activeTab;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "run-coach__dash-tab" + (isCurrent ? " run-coach__dash-tab--current" : "");
    btn.textContent = tab.label;
    btn.setAttribute("aria-current", isCurrent ? "true" : "false");
    if (!isCurrent && typeof onSwitchTab === "function") {
      btn.addEventListener("click", () => onSwitchTab(tab.id));
    }
    nav.appendChild(btn);
  }
  return nav;
}

/**
 * Phase 2.6.8 (Section 3): Act navigation — one tab per plannable Act, the
 * current one visually marked. Fires `onActChange(idx)` on click; a click on
 * the ALREADY-current tab is a no-op (no event fired, mirrors buttons
 * elsewhere in this file that disable/skip a no-op action rather than
 * round-tripping through a callback for nothing). This is purely a
 * navigation control — it does not itself resolve availability or recompute
 * the Coach; that happens the normal way, through refreshRosterUi() after
 * `onActChange` changes `runState.currentAct` (Section 3: "Changing the Act
 * in the UI must change the availability context passed to the Coach").
 */
function buildActTabsEl(model, onActChange) {
  const nav = document.createElement("nav");
  nav.className = "run-coach__act-tabs";
  nav.setAttribute("aria-label", "Chọn Act");
  (model.plannableActs || []).forEach((act, idx) => {
    const isCurrent = idx === model.currentActIndex;
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "run-coach__act-tab" + (isCurrent ? " run-coach__act-tab--current" : "");
    tab.textContent = act.isBoss ? `${act.actName} ★` : act.actName;
    tab.setAttribute("aria-current", isCurrent ? "true" : "false");
    if (!isCurrent && typeof onActChange === "function") {
      tab.addEventListener("click", () => onActChange(idx));
    }
    nav.appendChild(tab);
  });
  return nav;
}

/**
 * Phase 2.6.8.1 (TAB 1 — COACH, default tab): recommended Variant,
 * confidence, reason, recommended team, alternative Variants, and the
 * select/use-a-Variant action. Deliberately does NOT render the
 * Available-Characters editor (that's TAB 3 / NHÂN VẬT's job now) and does
 * NOT render the pending-team swap list (TAB 2 / ĐỘI HÌNH's job) — this tab
 * is Coach-recommendation-only, so a long page doesn't force all three
 * concerns into view at once.
 */
function buildCoachTabEl(model, callbacks) {
  const tab = document.createElement("div");
  tab.className = "run-coach__tab-panel run-coach__tab-panel--coach";

  const coachSection = document.createElement("section");
  coachSection.className = "run-coach__coach-section";
  const coachTitle = document.createElement("h3");
  coachTitle.className = "run-coach__section-title";
  coachTitle.textContent = "COACH RECOMMENDATION";
  coachSection.appendChild(coachTitle);

  if (model.variantCoach.recommendedVariant) {
    coachSection.appendChild(
      buildVariantCandidateCard(
        model.variantCoach.recommendedVariant,
        !model.isVariantOverridden,
        true,
        callbacks.onSelectVariant
      )
    );
  } else {
    const noRec = document.createElement("p");
    noRec.className = "run-coach__no-recommendation";
    noRec.textContent = model.variantCoach.explanation;
    coachSection.appendChild(noRec);
  }
  tab.appendChild(coachSection);

  // Alternatives.
  const alternatives = model.variantCoach.candidates.filter(
    (c) => !(model.variantCoach.recommendedVariant && variantKeyMatches(c, {
      battleName: model.variantCoach.recommendedVariant.battleName,
      variantIndex: model.variantCoach.recommendedVariant.variantIndex,
    }))
  );
  if (alternatives.length > 0) {
    const altSection = document.createElement("section");
    altSection.className = "run-coach__alternatives-section";
    const altTitle = document.createElement("h3");
    altTitle.className = "run-coach__section-title";
    altTitle.textContent = "Lựa chọn biến thể khác";
    altSection.appendChild(altTitle);
    const altList = document.createElement("ul");
    altList.className = "variant-card-list";
    for (const candidate of alternatives) {
      const isSelected =
        model.selectedCandidate && variantKeyMatches(candidate, {
          battleName: model.selectedCandidate.battleName,
          variantIndex: model.selectedCandidate.variantIndex,
        });
      altList.appendChild(buildVariantCandidateCard(candidate, !!isSelected, false, callbacks.onSelectVariant));
    }
    altSection.appendChild(altList);
    tab.appendChild(altSection);
  }

  if (model.isVariantOverridden) {
    const overrideRow = document.createElement("div");
    overrideRow.className = "run-coach__override-row";
    const overrideNote = document.createElement("span");
    overrideNote.className = "run-coach__override-note";
    overrideNote.textContent = "Đã chọn biến thể thủ công (khác gợi ý của Coach).";
    overrideRow.appendChild(overrideNote);
    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "btn run-coach__reset-btn";
    resetBtn.textContent = "Đặt lại về gợi ý của Coach";
    if (typeof callbacks.onResetOverrides === "function") {
      resetBtn.addEventListener("click", callbacks.onResetOverrides);
    }
    overrideRow.appendChild(resetBtn);
    tab.appendChild(overrideRow);
  }

  return tab;
}

/**
 * Phase 2.6.8.1 (TAB 2 — ĐỘI HÌNH): the selected Variant's pending team,
 * Swap Character, a clear "manually modified" indicator, and the Next-Act
 * completion action (it operates on exactly the team shown here, so it
 * lives with it rather than in a separate always-visible section). Does NOT
 * render the Available-Characters editor.
 */
function buildTeamTabEl(model, callbacks) {
  const tab = document.createElement("div");
  tab.className = "run-coach__tab-panel run-coach__tab-panel--doi-hinh";

  if (model.selectedCandidate) {
    const variantNote = document.createElement("p");
    variantNote.className = "run-coach__selected-variant-note";
    variantNote.textContent = `Biến thể đang dùng: Variant ${model.selectedCandidate.variantIndex}${
      model.selectedCandidate.advantage ? ` (${model.selectedCandidate.advantage})` : ""
    }`;
    tab.appendChild(variantNote);
  }

  const teamSection = document.createElement("section");
  teamSection.className = "run-coach__team-section";
  const teamTitle = document.createElement("h3");
  teamTitle.className = "run-coach__section-title";
  // Section "TEAM SWAP": "Clearly indicate when the team has been manually
  // modified" — e.g. CURRENT TEAM -> CURRENT TEAM — MODIFIED.
  teamTitle.textContent = model.isTeamOverridden ? "CURRENT TEAM — ĐÃ CHỈNH SỬA" : "CURRENT TEAM";
  teamSection.appendChild(teamTitle);

  if (model.pendingTeamEntries.length === 0) {
    const noTeam = document.createElement("p");
    noTeam.className = "run-coach__no-team";
    noTeam.textContent = "Chưa có đội hình nào cho biến thể này.";
    teamSection.appendChild(noTeam);
  } else {
    const teamList = document.createElement("ul");
    teamList.className = "pending-team";
    for (const entry of model.pendingTeamEntries) {
      teamList.appendChild(buildPendingTeamRow(entry, callbacks.onSwap));
    }
    teamSection.appendChild(teamList);
  }
  tab.appendChild(teamSection);

  if (model.isTeamOverridden) {
    const overrideRow = document.createElement("div");
    overrideRow.className = "run-coach__override-row";
    const overrideNote = document.createElement("span");
    overrideNote.className = "run-coach__override-note";
    overrideNote.textContent = "Đội hình đã được chỉnh sửa thủ công (khác gợi ý của Coach).";
    overrideRow.appendChild(overrideNote);
    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "btn run-coach__reset-btn";
    resetBtn.textContent = "Đặt lại về gợi ý của Coach";
    if (typeof callbacks.onResetOverrides === "function") {
      resetBtn.addEventListener("click", callbacks.onResetOverrides);
    }
    overrideRow.appendChild(resetBtn);
    tab.appendChild(overrideRow);
  }

  // --- COMPLETE ACT / NEXT ACT ---
  const completeSection = document.createElement("section");
  completeSection.className = "run-coach__complete-section";
  const completeTitle = document.createElement("h3");
  completeTitle.className = "run-coach__section-title";
  completeTitle.textContent = "FINAL TEAM";
  completeSection.appendChild(completeTitle);

  const vigorCostLine = document.createElement("p");
  vigorCostLine.className = "run-coach__vigor-cost";
  vigorCostLine.textContent = `Vigor cost: ${model.vigorCost}`;
  completeSection.appendChild(vigorCostLine);

  if (!model.validation.valid && model.pendingTeamEntries.length > 0) {
    const invalidNote = document.createElement("p");
    invalidNote.className = "run-coach__invalid-note";
    invalidNote.textContent = `Không thể hoàn tất — nhân vật không hợp lệ: ${model.validation.invalid.join(", ")}.`;
    completeSection.appendChild(invalidNote);
  }

  // Phase 2.6.8 (ACT COMPLETION / NEXT ACT): replace the old "Complete Act"
  // mental model with a simple navigation-style label. Still the exact same
  // underlying action (onCompleteAct -> completeAct(), unchanged this
  // phase) — only the label changes.
  const nextActEntry = model.plannableActs[model.currentActIndex + 1] || null;
  const completeBtn = document.createElement("button");
  completeBtn.type = "button";
  completeBtn.className = "btn run-coach__complete-btn";
  completeBtn.textContent = nextActEntry
    ? `ACT ĐÃ ĐÁNH XONG → ${nextActEntry.actName}`
    : "ACT ĐÃ ĐÁNH XONG (Act cuối)";
  completeBtn.disabled = !model.validation.valid || model.completing || model.runCompleted;
  if (typeof callbacks.onCompleteAct === "function") {
    completeBtn.addEventListener("click", () => callbacks.onCompleteAct(model.pendingTeamNames.slice()));
  }
  completeSection.appendChild(completeBtn);
  tab.appendChild(completeSection);

  return tab;
}

/**
 * Phase 2.6.8.1 (TAB 3 — NHÂN VẬT): the dedicated Act Availability editor —
 * "ACT X / Selected: N / Total / [CHỌN TẤT CẢ] [XÓA TẤT CẢ] / checkbox list
 * / [HỦY] [LƯU]". No separate view-mode summary + Edit button anymore (that
 * was the pre-tab-refactor Phase 2.6.8 design) — this tab IS the editor.
 *
 * Only ever lists `model.availability.rosterNames` — the CURRENT permanent
 * roster — so a stale saved name that no longer exists in the roster (e.g.
 * after a season/roster change) simply never appears as a row: it can't be
 * checked, unchecked, crash the render, or get a fabricated replacement row.
 * `model.availabilityDraftNames` (see buildRunCoachModel) already excludes
 * such stale names for the same reason (`buildActAvailabilityModel` filters
 * through `rosterNames`), so a checkbox's checked state always reflects a
 * name that's actually a valid, current roster member.
 */
function buildAvailabilityTabEl(model, callbacks) {
  const tab = document.createElement("div");
  tab.className = "run-coach__tab-panel run-coach__tab-panel--nhan-vat";

  const actLabel = document.createElement("h3");
  actLabel.className = "run-coach__section-title availability-editor__act-label";
  actLabel.textContent = model.isBossAct ? `ACT: ${model.currentActName} (Boss)` : `ACT: ${model.currentActName}`;
  tab.appendChild(actLabel);

  const draft = new Set(model.availabilityDraftNames);
  const total = model.availability.rosterNames.length;

  const countLine = document.createElement("p");
  countLine.className = "availability-editor__count";
  countLine.textContent = `Đã chọn: ${draft.size} / ${total}`;
  tab.appendChild(countLine);

  const editor = document.createElement("div");
  editor.className = "availability-editor";

  const actions = document.createElement("div");
  actions.className = "availability-editor__actions";

  const selectAllBtn = document.createElement("button");
  selectAllBtn.type = "button";
  selectAllBtn.className = "btn availability-editor__select-all-btn";
  selectAllBtn.textContent = "CHỌN TẤT CẢ";
  if (typeof callbacks.onSelectAllAvailability === "function") {
    selectAllBtn.addEventListener("click", callbacks.onSelectAllAvailability);
  }
  actions.appendChild(selectAllBtn);

  const clearAllBtn = document.createElement("button");
  clearAllBtn.type = "button";
  clearAllBtn.className = "btn availability-editor__clear-all-btn";
  clearAllBtn.textContent = "XÓA TẤT CẢ";
  if (typeof callbacks.onClearAllAvailability === "function") {
    clearAllBtn.addEventListener("click", callbacks.onClearAllAvailability);
  }
  actions.appendChild(clearAllBtn);
  editor.appendChild(actions);

  if (total === 0) {
    const emptyRoster = document.createElement("p");
    emptyRoster.className = "availability-editor__empty-roster";
    emptyRoster.textContent = "Chưa có nhân vật nào trong đội hình vĩnh viễn.";
    editor.appendChild(emptyRoster);
  } else {
    const list = document.createElement("ul");
    list.className = "availability-editor__list";
    for (const name of model.availability.rosterNames) {
      const li = document.createElement("li");
      li.className = "availability-editor__item";
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = draft.has(name);
      checkbox.addEventListener("change", () => {
        if (typeof callbacks.onToggleAvailabilityName === "function") callbacks.onToggleAvailabilityName(name);
      });
      label.appendChild(checkbox);
      label.appendChild(document.createTextNode(` ${name}`));
      li.appendChild(label);
      list.appendChild(li);
    }
    editor.appendChild(list);
  }

  const bottomActions = document.createElement("div");
  bottomActions.className = "availability-editor__actions availability-editor__actions--bottom";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn availability-editor__cancel-btn";
  cancelBtn.textContent = "HỦY";
  if (typeof callbacks.onCancelAvailability === "function") {
    cancelBtn.addEventListener("click", callbacks.onCancelAvailability);
  }
  bottomActions.appendChild(cancelBtn);

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "btn availability-editor__save-btn";
  saveBtn.textContent = "LƯU";
  if (typeof callbacks.onSaveAvailability === "function") {
    saveBtn.addEventListener("click", callbacks.onSaveAvailability);
  }
  bottomActions.appendChild(saveBtn);

  editor.appendChild(bottomActions);
  tab.appendChild(editor);

  return tab;
}

/**
 * Phase 2.6.10 (TAB 4 — SỰ KIỆN, minimal): current real Vigor per roster
 * member (from `model.vigorByName` — `runState.characterVigor`, NEVER
 * computeTeamPlan's simulated budget — Audit section B) + the Vigor
 * Restore Event form for an event that has ALREADY happened this run
 * (Companion Event / Wondrous Boon / etc. that adds Vigor back).
 *
 * Deliberately minimal (Section 4 of the task): does NOT duplicate the
 * existing Combat Event button (still in the legacy run-state-panel this
 * phase) — only adds a short note pointing to it, so the two event types
 * are clearly distinguished without rebuilding either flow. No event
 * history/list is rendered — only the resulting current Vigor (Section 3:
 * "We only need the resulting current state").
 */
function buildEventTabEl(model, callbacks) {
  const tab = document.createElement("div");
  tab.className = "run-coach__tab-panel run-coach__tab-panel--su-kien";

  const title = document.createElement("h3");
  title.className = "run-coach__section-title";
  title.textContent = "SỰ KIỆN / TRẠNG THÁI";
  tab.appendChild(title);

  // --- Current (real) Vigor ---
  const vigorSection = document.createElement("section");
  vigorSection.className = "event-tab__vigor-section";
  const vigorTitle = document.createElement("h4");
  vigorTitle.className = "run-coach__section-title";
  vigorTitle.textContent = "Vigor hiện tại (thật, của run đang chạy)";
  vigorSection.appendChild(vigorTitle);

  const names = Object.keys(model.vigorByName).sort((a, b) => a.localeCompare(b));
  if (names.length === 0) {
    const empty = document.createElement("p");
    empty.className = "event-tab__vigor-empty";
    empty.textContent = "Chưa có RunState/nhân vật nào để hiển thị Vigor.";
    vigorSection.appendChild(empty);
  } else {
    const vigorList = document.createElement("div");
    vigorList.className = "event-tab__vigor-list";
    for (const name of names) {
      const left = model.vigorByName[name];
      const chip = document.createElement("span");
      chip.className = "vigor-chip" + (left <= 0 ? " vigor-chip--empty" : "");
      chip.textContent = `${name}: ${left} Vigor${left <= 0 ? " (hết)" : ""}`;
      vigorList.appendChild(chip);
    }
    vigorSection.appendChild(vigorList);
  }
  tab.appendChild(vigorSection);

  // --- Combat Event pointer (does NOT duplicate the button itself). ---
  const combatNote = document.createElement("p");
  combatNote.className = "event-tab__combat-note";
  combatNote.textContent =
    "Combat Event (trừ 1 Vigor/nhân vật fielded): dùng nút \"Ghi nhận Combat Event\" ở phần RunState phía trên.";
  tab.appendChild(combatNote);

  // --- Vigor Restore Event (new this phase) ---
  const restoreSection = document.createElement("section");
  restoreSection.className = "event-tab__restore-section";
  const restoreTitle = document.createElement("h4");
  restoreTitle.className = "run-coach__section-title";
  restoreTitle.textContent = "Vigor Restore Event (cộng Vigor cho sự kiện ĐÃ xảy ra trong run)";
  restoreSection.appendChild(restoreTitle);

  const restoreHint = document.createElement("p");
  restoreHint.className = "event-tab__restore-hint";
  restoreHint.textContent =
    "Chọn nhân vật vừa nhận Vigor (vd. Companion Event/Wondrous Boon đã xảy ra), nhập số Vigor cộng thêm, rồi bấm ÁP DỤNG.";
  restoreSection.appendChild(restoreHint);

  if (names.length === 0) {
    const noRoster = document.createElement("p");
    noRoster.className = "event-tab__restore-empty";
    noRoster.textContent = "Chưa có nhân vật nào trong đội hình vĩnh viễn.";
    restoreSection.appendChild(noRoster);
  } else {
    const selected = new Set(model.vigorRestoreDraft.selectedNames);
    const checklist = document.createElement("ul");
    checklist.className = "event-tab__restore-checklist";
    for (const name of names) {
      const li = document.createElement("li");
      li.className = "event-tab__restore-item";
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selected.has(name);
      checkbox.addEventListener("change", () => {
        if (typeof callbacks.onToggleVigorRestoreName === "function") callbacks.onToggleVigorRestoreName(name);
      });
      label.appendChild(checkbox);
      label.appendChild(document.createTextNode(` ${name} (hiện ${model.vigorByName[name]} Vigor)`));
      li.appendChild(label);
      checklist.appendChild(li);
    }
    restoreSection.appendChild(checklist);

    const deltaRow = document.createElement("div");
    deltaRow.className = "event-tab__restore-delta-row";
    const deltaLabel = document.createElement("label");
    deltaLabel.textContent = "Delta: +";
    const deltaInput = document.createElement("input");
    deltaInput.type = "number";
    deltaInput.min = "1";
    deltaInput.step = "1";
    deltaInput.className = "event-tab__restore-delta-input";
    deltaInput.value = String(model.vigorRestoreDraft.delta);
    deltaInput.addEventListener("change", (e) => {
      if (typeof callbacks.onSetVigorRestoreDelta === "function") {
        callbacks.onSetVigorRestoreDelta(Number(e.target.value));
      }
    });
    deltaLabel.appendChild(deltaInput);
    deltaRow.appendChild(deltaLabel);
    restoreSection.appendChild(deltaRow);

    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.className = "btn event-tab__restore-apply-btn";
    applyBtn.textContent = "ÁP DỤNG";
    applyBtn.disabled = selected.size === 0 || !(Number(model.vigorRestoreDraft.delta) > 0);
    if (typeof callbacks.onApplyVigorRestore === "function") {
      applyBtn.addEventListener("click", callbacks.onApplyVigorRestore);
    }
    restoreSection.appendChild(applyBtn);
  }
  tab.appendChild(restoreSection);

  return tab;
}

/**
 * Render the full Phase 2.6.4 Run Coach dashboard from a buildRunCoachModel
 * result. Phase 2.6.8.1 refactored this from one long vertical page into a
 * 3-tab layout (COACH / ĐỘI HÌNH / NHÂN VẬT) under a persistent Act
 * selector — see buildCoachTabEl/buildTeamTabEl/buildAvailabilityTabEl.
 * `callbacks`:
 *   - onActChange(idx)          — user picked a different Act (Phase 2.6.8).
 *   - onSwitchTab(tabId)        — user switched COACH/ĐỘI HÌNH/NHÂN VẬT tab.
 *   - onCancelAvailability() / onSaveAvailability() / onToggleAvailabilityName(name) /
 *     onSelectAllAvailability() / onClearAllAvailability() — the NHÂN VẬT
 *     tab's Act Availability editor (Phase 2.6.8, Section 4).
 *   - onSelectVariant(key)      — user picked a specific alternative.
 *   - onResetOverrides()        — "back to Coach recommendation" (clears
 *                                  both selectedVariantKey and teamOverride).
 *   - onSwap(oldName, newName)  — user swapped a pending-team slot.
 *   - onCompleteAct(teamNames)  — user confirmed Complete Act / advanced to
 *                                  the next Act.
 * Pure w.r.t. globals other than `document` (same convention as
 * renderCoachRecommendation/renderRunStatePanel) — testable from a plain
 * model fixture.
 */
function renderRunCoachDashboard(container, model, callbacks) {
  container.innerHTML = "";
  callbacks = callbacks || {};

  if (!model || !model.currentActName) {
    const empty = document.createElement("p");
    empty.className = "run-coach__empty";
    empty.textContent = "Chưa có Act nào để Coach gợi ý biến thể.";
    container.appendChild(empty);
    return;
  }

  // --- Title + current Act context (always visible, above all 3 tabs). ---
  const appTitle = document.createElement("h2");
  appTitle.className = "run-coach__title";
  appTitle.textContent = "THEATER COACH";
  container.appendChild(appTitle);

  const header = document.createElement("div");
  header.className = "run-coach__header";
  const actTitle = document.createElement("h3");
  actTitle.className = "run-coach__act-title";
  actTitle.textContent = model.isBossAct ? `${model.currentActName} (Boss)` : model.currentActName;
  header.appendChild(actTitle);
  const progress = document.createElement("span");
  progress.className = "run-coach__progress";
  progress.textContent = `Act ${model.currentActIndex + 1}/${model.plannableActs.length}`;
  header.appendChild(progress);
  container.appendChild(header);

  // Phase 2.6.8 (Section 3): Act navigation — OUTSIDE the 3 view-mode tabs
  // below, since it controls the current-Act CONTEXT those tabs render for,
  // not a view mode itself.
  if (model.plannableActs.length > 1) {
    container.appendChild(buildActTabsEl(model, callbacks.onActChange));
  }

  // Phase 2.6.4 Fix, Section 2: a completed run stays visibly, permanently
  // completed — this banner is driven ONLY by `model.runCompleted`, which
  // itself comes straight from the persisted RunState, so it survives a
  // reload and never resets just because the page re-rendered. Shown above
  // the tabs (global run status, not specific to any one tab).
  if (model.runCompleted) {
    const completedBanner = document.createElement("p");
    completedBanner.className = "run-coach__completed-banner";
    completedBanner.textContent = "Run đã hoàn tất. Bắt đầu Run mới để tiếp tục.";
    container.appendChild(completedBanner);
  }

  // --- [ COACH ] [ ĐỘI HÌNH ] [ NHÂN VẬT ] — the 3 view-mode tabs. ---
  container.appendChild(buildDashboardTabsEl(model, callbacks.onSwitchTab));

  let tabBody;
  if (model.activeTab === "doi-hinh") {
    tabBody = buildTeamTabEl(model, callbacks);
  } else if (model.activeTab === "nhan-vat") {
    tabBody = buildAvailabilityTabEl(model, callbacks);
  } else if (model.activeTab === "su-kien") {
    tabBody = buildEventTabEl(model, callbacks);
  } else {
    tabBody = buildCoachTabEl(model, callbacks);
  }
  container.appendChild(tabBody);
}

// ---------------------------------------------------------------------------
// Roster state: localStorage-backed (this is a normal local web app, not a
// Claude artifact, so browser storage is fine/expected here).
// ---------------------------------------------------------------------------

const ROSTER_STORAGE_KEY = "gtc_roster_v1";
let roster = [];

// Phase 2.2: the app's current RunState (Phase 2.1 shape), loaded once at
// startup via loadOrInitRunState(roster) in the DOM wiring block below.
// `null` until then — every read site guards for that (test pages that
// never populate it, or refreshRosterUi() running before startup wiring).
let runState = null;

// Task 13: Power rating (1-5) added to the roster member shape. This is
// pure input from the user (a self-assessed "how strong is this build"
// number) — no scoring/KEEP-SAFE-TO-SPEND logic reads it yet, that's
// Task 14/15/16. This task only has to (a) collect it and (b) never lose
// a roster saved before this field existed.
const POWER_MIN = 1;
const POWER_MAX = 5;
const POWER_DEFAULT = 3;

/** Coerce any raw `power` value (missing, wrong type, out-of-range, a
 * decimal, a string like "3", NaN, ...) into a valid integer 1-5. Falls
 * back to POWER_DEFAULT instead of throwing — a bad/missing value should
 * never be a reason to lose the rest of the roster member. */
function normalizePower(rawPower) {
  const n = Number(rawPower);
  if (!Number.isInteger(n) || n < POWER_MIN || n > POWER_MAX) return POWER_DEFAULT;
  return n;
}

// Phase 2.6.1: Combat Role constants/normalizer moved earlier in this file
// (right after BOSS_ACT_NAMES/TEAM_SIZE) — see the comment there for why
// (compositionCandidateSort references COMBAT_ROLE_UNASSIGNED at
// module-evaluation time, so it must be declared before that point).

/** Migrate 1 raw roster member (possibly saved by a version of this app
 * from before `power`/`combatRole` existed, or hand-edited localStorage)
 * into the current shape. Only ever adds/fixes `power`/`combatRole` —
 * every other field the member already had (name/element/reserve/starting/
 * anything future code adds) passes through untouched, so this can never
 * silently drop data. */
function migrateRosterMember(raw) {
  return { ...raw, power: normalizePower(raw.power), combatRole: normalizeCombatRole(raw.combatRole) };
}

// Task 9.8: character DB (GET /api/characters) for name-autocomplete +
// auto-fill element. Best-effort only — an empty map just means the form
// behaves exactly like before this feature existed (plain free-text entry).
let characterByName = new Map();

/** Populate the <datalist> and the name->element lookup map from
 * GET /api/characters. Never throws — a failed fetch just leaves the form
 * as plain free-text, same as before Task 9.8. */
async function loadCharacterDb() {
  const datalist = document.getElementById("character-datalist");
  try {
    const res = await fetch("/api/characters");
    if (!res.ok) return;
    const data = await res.json();
    const characters = Array.isArray(data.characters) ? data.characters : [];
    characterByName = new Map(characters.map((c) => [c.name, c]));
    if (datalist) {
      datalist.replaceChildren(
        ...characters.map((c) => {
          const opt = document.createElement("option");
          opt.value = c.name;
          return opt;
        })
      );
    }
  } catch {
    // best-effort — network/parse failure just means no autocomplete this run
  }
}
let lastActs = [];

function loadRosterFromStorage() {
  try {
    const raw = window.localStorage.getItem(ROSTER_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    // Task 13: migrate every entry so rosters saved before `power` existed
    // (or a hand-edited/corrupted `power` value) come out with a valid
    // 1-5 power instead of `undefined` — never drops the entry itself.
    return Array.isArray(parsed) ? parsed.map(migrateRosterMember) : [];
  } catch (_) {
    return [];
  }
}

function saveRosterToStorage() {
  try {
    window.localStorage.setItem(ROSTER_STORAGE_KEY, JSON.stringify(roster));
  } catch (_) {
    // best-effort only; a failed save just means the roster won't persist
  }
}

// ---------------------------------------------------------------------------
// RunState (Phase 2.1 — see PROJECT_MEMORY.md Task 19 / Tasks.md):
// minimal persistent state for ONE Theater run, kept deliberately separate
// from `roster` above:
//   - PERMANENT (roster, `gtc_roster_v1`): character ownership, `power`.
//     Survives across runs, edited directly by the user.
//   - RUN-SPECIFIC (RunState, `gtc_run_state_v1`): currentAct,
//     characterVigor (remaining this run), availableCharacters (who's
//     actually usable this run, e.g. only the starting cast at the very
//     start). Reset at the start of every new run.
// Mixing these would mean e.g. losing `power` whenever a run resets, or a
// stale `characterVigor` entry surviving after a character is removed from
// the roster — kept apart so neither can corrupt the other.
//
// Deliberately NOT done this phase (see Tasks.md Phase 2.1 scope): no Act/
// Vigor deduction logic (Phase 2.2), no wiring into computeTeamPlan/
// computeCharacterScore/computeTeamComposition (those still use their own
// CURRENT_ACT_INDEX=0 proxy, untouched), no event/boon history, no
// Encounter model. This is storage + shape only.
//
// Phase A (Act-centric migration plan, see PROJECT_MEMORY.md Phase 2.6.5
// audit): adds `availabilityByAct: { [actIndex]: string[] }` alongside the
// legacy `availableCharacters` (kept unchanged, still Act-0-only in
// meaning) as a NEW persistent field on RunState — schema + migration ONLY.
// `availableCharacters` is NOT removed and NOT read differently by anything
// this phase; every existing consumer (computeTeamComposition's
// `availableNames` param, computeCoachAnalysis, computeVariantCoach's
// adapter, renderRunStatePanel, etc.) is untouched. Nothing in this phase
// infers availability for any Act beyond what a legacy RunState already had
// for Act 0. Wiring `availabilityByAct` into any compute/adapter/UI code,
// and treating "no entry for this Act" as "whole roster available", is
// explicitly deferred to a later phase (Phase B+).
// ---------------------------------------------------------------------------

const RUN_STATE_STORAGE_KEY = "gtc_run_state_v1";
const RUN_STATE_VERSION = 1;

// Same per-character Vigor value computeTeamPlan already assumes
// (`new Map(roster.map((m) => [m.name, 2]))`) — reused, not reinvented, so
// a real Phase 2.2 deduction step starts from the same number the season-
// wide planner already uses.
const RUN_STATE_DEFAULT_VIGOR = 2;

/**
 * Strict shape check for a value that claims to be a RunState of the
 * CURRENT version. Anything that fails this is treated as corrupt/invalid
 * (hand-edited localStorage, a future/older schema, partial writes, etc.)
 * and never trusted — callers fall back to a fresh RunState instead of
 * trying to guess what a malformed field "should" mean.
 */
function isValidRunState(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  if (raw.version !== RUN_STATE_VERSION) return false;
  if (!Number.isInteger(raw.currentAct) || raw.currentAct < 0) return false;
  if (!raw.characterVigor || typeof raw.characterVigor !== "object" || Array.isArray(raw.characterVigor)) {
    return false;
  }
  for (const vigor of Object.values(raw.characterVigor)) {
    if (!Number.isInteger(vigor) || vigor < 0) return false;
  }
  if (!Array.isArray(raw.availableCharacters)) return false;
  if (!raw.availableCharacters.every((name) => typeof name === "string")) return false;
  // Phase 2.6.4 fix: `runCompleted` is OPTIONAL here on purpose — a RunState
  // saved before this field existed must still validate (migrated to
  // `false` by deserializeRunState below), so its mere absence is never a
  // reason to reject the whole object. When present, it must be a real
  // boolean (a stray string/number is still corrupt).
  if (raw.runCompleted !== undefined && typeof raw.runCompleted !== "boolean") return false;
  // Phase A (Act-centric migration, see PROJECT_MEMORY.md): `availabilityByAct`
  // is OPTIONAL here for the exact same reason `runCompleted` is above — a
  // RunState saved before this field existed must still validate (migrated
  // by deserializeRunState below from the legacy `availableCharacters`),
  // so its mere absence is never a reason to reject the whole object. When
  // present, it must be a plain object keyed by non-negative-integer Act
  // indices (JSON object keys are always strings, e.g. "0", "1") whose
  // values are arrays of character-name strings — same string-array shape
  // `availableCharacters` already required above, just one level deeper.
  if (raw.availabilityByAct !== undefined) {
    if (
      typeof raw.availabilityByAct !== "object" ||
      raw.availabilityByAct === null ||
      Array.isArray(raw.availabilityByAct)
    ) {
      return false;
    }
    for (const [actKey, names] of Object.entries(raw.availabilityByAct)) {
      if (!/^(0|[1-9]\d*)$/.test(actKey)) return false;
      if (!Array.isArray(names)) return false;
      if (!names.every((name) => typeof name === "string")) return false;
    }
  }
  return true;
}

/** Whether a RunState represents a finished run — the run's terminal state
 * (Phase 2.6.4 Section 2). Treats a missing field as `false` (pre-2.6.4
 * saved data), same convention `getCharacterVigor` already uses for a
 * missing Vigor entry — never throws on a partially-migrated object. */
function isRunCompleted(runState) {
  return !!(runState && runState.runCompleted);
}

/**
 * Phase A (Act-centric migration): build the `availabilityByAct` map for a
 * RunState that predates this field. The old flat `availableCharacters`
 * array only ever meant Act 0's availability (see computeTeamComposition's
 * `availableNames` doc: it only ever gated `currentActIndex === 0`), so it
 * becomes Act 0's entry and NOTHING else — no availability is invented for
 * any other Act, per the migration plan's explicit requirement. Pure, never
 * throws; a non-array input yields an empty Act 0 entry.
 */
function buildAvailabilityByActFromLegacy(availableCharacters) {
  const list = Array.isArray(availableCharacters) ? availableCharacters : [];
  return { 0: [...list] };
}

/**
 * Build a fresh RunState for a brand-new run, from the CURRENT roster.
 * Pure function — no DOM, no localStorage.
 *   - characterVigor: every current roster member starts at
 *     RUN_STATE_DEFAULT_VIGOR. Members with no (or a blank) `name` are
 *     skipped — mirrors the existing roster convention that `name` is the
 *     identity key (computeTeamPlan/CharacterScore key everything off it).
 *   - availableCharacters: roster members flagged `starting` (Opening/
 *     Trial Cast — same flag Task 9.10 already added to the roster) if any
 *     are flagged; otherwise the whole roster. This mirrors computeTeamPlan's
 *     own `anyStartingFlag` fallback (nobody flagged means don't gate) so
 *     RunState's initial availability agrees with what the planner already
 *     assumes for Act 1.
 *   - currentAct: 0 — an index into the same "plannable acts" ordering
 *     getPlannableActs()/computeTeamPlan already use. Not read by any
 *     algorithm yet this phase; stored for Phase 2.2 to consume.
 *   - availabilityByAct: Phase A (Act-centric migration) — a fresh run only
 *     ever knows its Act 0 availability up front (same `availableCharacters`
 *     value, kept for backward compatibility — see the RunState section
 *     comment above), so this seeds ONLY `{ 0: availableCharacters }`.
 *     Nothing is inferred for Act 1+; per-Act availability beyond Act 0 is
 *     out of scope for this phase (no UI/adapter wiring yet).
 */
function createInitialRunState(roster) {
  const list = Array.isArray(roster) ? roster : [];
  const named = list.filter((m) => m && typeof m.name === "string" && m.name);

  const characterVigor = {};
  for (const m of named) characterVigor[m.name] = RUN_STATE_DEFAULT_VIGOR;

  const startingFlagged = named.filter((m) => m.starting).map((m) => m.name);
  const availableCharacters = startingFlagged.length > 0 ? startingFlagged : named.map((m) => m.name);

  return {
    version: RUN_STATE_VERSION,
    currentAct: 0,
    characterVigor,
    availableCharacters,
    // Phase A: new persistent schema, seeded from the same value as
    // `availableCharacters` above (Act 0 only) — see buildAvailabilityByActFromLegacy
    // for the equivalent migration path for a pre-existing RunState.
    availabilityByAct: buildAvailabilityByActFromLegacy(availableCharacters),
    // Phase 2.6.4 Section 2: every brand-new run starts explicitly
    // un-completed. This is also the ONLY mechanism that ever clears a
    // completed run's terminal state (via startNewRun -> this function),
    // exactly per the spec's "use the existing 'Bắt đầu Run mới' action,
    // don't invent a second reset workflow".
    runCompleted: false,
  };
}

/** RunState -> JSON string. Plain JSON — no custom encoding, same
 * convention as roster (`JSON.stringify(roster)`). */
function serializeRunState(runState) {
  return JSON.stringify(runState);
}

/** JSON string -> RunState, or `null` if the string isn't valid JSON, or
 * parses to something that fails isValidRunState. Never throws.
 * Phase 2.6.4 Section 2 migration: a valid but pre-2.6.4 object (no
 * `runCompleted` key at all) is returned with `runCompleted: false` filled
 * in — LAZILY, i.e. this does not itself write anything back to
 * localStorage (same "lazy migration" precedent the roster loader already
 * uses for older roster entries) — the field only actually lands in
 * storage the next time something calls saveRunStateToStorage.
 * Phase A migration: same lazy treatment for `availabilityByAct` — a valid
 * pre-Phase-A object (no `availabilityByAct` key at all) is returned with
 * it filled in via buildAvailabilityByActFromLegacy(parsed.availableCharacters)
 * (Act 0 only, nothing inferred for later Acts), again without writing
 * anything back to storage itself. */
function deserializeRunState(json) {
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch (_) {
    return null;
  }
  if (!isValidRunState(parsed)) return null;
  let result = parsed;
  if (typeof result.runCompleted !== "boolean") {
    result = { ...result, runCompleted: false };
  }
  if (result.availabilityByAct === undefined) {
    result = { ...result, availabilityByAct: buildAvailabilityByActFromLegacy(result.availableCharacters) };
  }
  return result;
}

/** Persist a RunState. Best-effort, same convention as
 * saveRosterToStorage() — a failed write (storage full/disabled) just
 * means the run won't persist, never throws into the caller. Returns
 * whether the write succeeded, so loadOrInitRunState can tell a save
 * failure apart from "nothing to load" if it ever needs to. */
function saveRunStateToStorage(runState) {
  try {
    window.localStorage.setItem(RUN_STATE_STORAGE_KEY, serializeRunState(runState));
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Load the current run's RunState, or create+persist+return a fresh one if:
 *   - nothing has been saved yet (new install, or first run ever), or
 *   - what's saved is corrupt/invalid (bad JSON, wrong shape, hand-edited
 *     junk, a future/older `version`).
 * Always returns a usable RunState — never null/undefined, never throws.
 * This is the one function the rest of the app should call to get "the
 * current RunState"; it does NOT touch `gtc_roster_v1` in any way, so an
 * existing saved roster is completely unaffected by anything in this
 * section (requirement: roster stays backward compatible).
 */
function loadOrInitRunState(roster) {
  try {
    const raw = window.localStorage.getItem(RUN_STATE_STORAGE_KEY);
    if (raw) {
      const parsed = deserializeRunState(raw);
      if (parsed) return parsed;
    }
  } catch (_) {
    // localStorage unavailable (disabled, sandboxed iframe, ...) — fall
    // through to a fresh in-memory RunState below.
  }
  const fresh = createInitialRunState(roster);
  saveRunStateToStorage(fresh);
  return fresh;
}

/**
 * Phase 2.5 — explicit "New Run / Reset Run" action. Builds a brand-new
 * RunState from the CURRENT roster (via createInitialRunState — same
 * builder loadOrInitRunState already uses for a first-ever run, nothing
 * reinvented) and persists it, replacing whatever RunState was there
 * before (fresh Vigor for every current roster member, currentAct back to
 * 0, availableCharacters recomputed from the roster's `starting` flags).
 *   - Only ever READS `roster` (to seed Vigor/availability) — never
 *     mutates it and never touches `gtc_roster_v1`. Permanent roster data
 *     (name, element, power, starting, reserve) is completely untouched by
 *     this or any other RunState function.
 *   - Unlike loadOrInitRunState, this unconditionally starts fresh — it is
 *     the ONLY way an existing, valid RunState ever gets replaced; nothing
 *     else in the app resets RunState just because the page reloaded (see
 *     loadOrInitRunState, which reuses a valid saved RunState as-is).
 *   - Confirmation (so a stray click doesn't wipe an in-progress run) and
 *     the UI refresh afterward are the caller's job (DOM wiring below /
 *     renderRunStatePanel's New Run button) — this function itself is just
 *     "build fresh + persist + return", so it stays trivially testable.
 */
function startNewRun(roster) {
  const fresh = createInitialRunState(roster);
  saveRunStateToStorage(fresh);
  return fresh;
}

// ---------------------------------------------------------------------------
// Phase 2.2 — Current Act + Vigor tracking, wired ON TOP of the Phase 2.1
// RunState foundation above. Everything in this section is still pure
// (no DOM/fetch/localStorage) except the two explicit save calls in the
// DOM wiring further down — same split as the rest of this file (roster
// state vs renderRoster, RunState storage vs these mutators).
//
// Scope (see PROJECT_MEMORY.md Task 19 "Chưa làm" list — this section is
// exactly what was deferred there, nothing more):
//   - `currentAct`: now read by computeCharacterScore/computeTeamComposition
//     (via the `currentActIndex` parameter added to both — see the module
//     comment above computeCharacterScore's Task 14 section) instead of the
//     old fixed `DEFAULT_CURRENT_ACT_INDEX` proxy. `setCurrentAct` below is
//     the only way the player moves that pointer.
//   - `characterVigor`: now consumed by computeTeamComposition (via the
//     `vigorByName` parameter) to exclude exhausted characters from the
//     recommended team. `applyCombatEventVigor` below is the ONLY function
//     that reduces it — nothing in the render/compute path above ever
//     mutates RunState itself, only reads it, so simply displaying a
//     recommended team never costs Vigor (requirement: Vigor changes only
//     from an explicit action).
//   - Still NOT done (unchanged from Phase 2.1, still out of THIS phase):
//     no event history log, no boon tracking, no Encounter/simulation model,
//     `availableCharacters` (Companion-Event unlocks) still isn't written to
//     by anything — a name simply not being in `characterVigor` yet is
//     treated as "not exhausted" (see `getCharacterVigor`), not "locked".
// ---------------------------------------------------------------------------

/**
 * This run's remaining Vigor for one roster member, by name. Reads
 * `runState.characterVigor[name]` when it's a valid tracked value;
 * otherwise (member joined the roster after this run's RunState was
 * created, so `createInitialRunState` never seeded them) falls back to
 * RUN_STATE_DEFAULT_VIGOR rather than treating a missing entry as already
 * exhausted (0) — a character this app has never tracked spending shouldn't
 * silently show as unavailable.
 */
function getCharacterVigor(runState, name) {
  const v = runState && runState.characterVigor ? runState.characterVigor[name] : undefined;
  return Number.isInteger(v) && v >= 0 ? v : RUN_STATE_DEFAULT_VIGOR;
}

/** Build the `{ [name]: vigor }` map computeTeamComposition's `vigorByName`
 * parameter expects, for every named roster member, via getCharacterVigor
 * above (so members missing from `characterVigor` still get a sane
 * default instead of silently vanishing from the map). */
function buildVigorByName(runState, roster) {
  const map = {};
  for (const member of roster || []) {
    if (!member || !member.name) continue;
    map[member.name] = getCharacterVigor(runState, member.name);
  }
  return map;
}

/**
 * Move the run's `currentAct` pointer — the ONLY way it changes. Pure:
 * returns a NEW RunState object, never mutates `runState` (same convention
 * as createInitialRunState). `actIndex` must be a non-negative integer
 * (same shape rule isValidRunState already enforces for this field); an
 * invalid value is rejected and the ORIGINAL runState is returned
 * unchanged — no clamping/guessing at a "closest valid" index, since this
 * is a direct user selection (a bad value here is a caller bug, not
 * something to silently correct).
 */
function setCurrentAct(runState, actIndex) {
  if (!runState || !Number.isInteger(actIndex) || actIndex < 0) return runState;
  return { ...runState, currentAct: actIndex };
}

/**
 * Phase 2.6.10: the ONE authoritative mutator for `runState.characterVigor`
 * — every other Vigor-changing function in this file (currently just
 * `applyCombatEventVigor` below) delegates here instead of touching
 * `characterVigor` directly, per the Phase 2.6.9 audit's recommendation
 * (Audit section F): keep exactly one write path so Combat Event (negative
 * delta) and Vigor Restore (positive delta) can never drift out of sync on
 * seeding/flooring/persistence behavior.
 *
 * `deltas`: a `{ [name]: number }` map — positive increases, negative
 * decreases, per character. Pure: returns a NEW RunState, never mutates
 * `runState`.
 *   - Floors at 0 (same requirement `applyCombatEventVigor` already had —
 *     Vigor never goes negative). No upper cap is invented: the repository
 *     has no verified evidence of a maximum Vigor value (see
 *     PROJECT_MEMORY.md's Task 9.7 note — even the *default* of 2 is
 *     "chưa verify qua wiki chính thức"), so a positive delta is applied
 *     as-is.
 *   - A name not yet in `characterVigor` is seeded at
 *     RUN_STATE_DEFAULT_VIGOR first (same fallback as getCharacterVigor/the
 *     old applyCombatEventVigor), then the delta is applied from there — a
 *     mid-run roster addition can still be spent-from or restored-to
 *     correctly the first time.
 *   - A delta of exactly 0, a non-finite delta (NaN/Infinity), a
 *     non-string/blank name, or an empty `deltas` object are all no-ops for
 *     that entry — never throws, never corrupts unrelated entries.
 *   - Names not mentioned in `deltas` are left completely untouched (not
 *     even re-seeded) — this is what keeps a Combat Event/Restore scoped to
 *     exactly the characters named, per Phase 2.6.10 Section 5 ("must only
 *     mutate runState.characterVigor", and only for the named characters).
 */
function applyVigorDelta(runState, deltas) {
  if (!runState) return runState;
  const entries = Object.entries(deltas || {}).filter(
    ([name, delta]) => typeof name === "string" && name && Number.isFinite(delta) && delta !== 0
  );
  if (entries.length === 0) return runState;
  const characterVigor = { ...runState.characterVigor };
  for (const [name, delta] of entries) {
    const before = Number.isInteger(characterVigor[name]) && characterVigor[name] >= 0
      ? characterVigor[name]
      : RUN_STATE_DEFAULT_VIGOR;
    characterVigor[name] = Math.max(0, before + delta);
  }
  return { ...runState, characterVigor };
}

/**
 * Apply one Combat Event's Vigor cost: -1 Vigor for every character in
 * `teamNames` (the team actually fielded — see the Task 9.7 module comment
 * above computeTeamPlan: exactly one team + one Vigor cost per Act's
 * Combat Event). Pure: returns a NEW RunState, never mutates `runState` —
 * this must be called explicitly (a UI action), never as a side effect of
 * computing or displaying a recommendation.
 *   - Duplicate/blank/non-string entries in `teamNames` are ignored or
 *     de-duplicated — a character is billed once per Combat Event no
 *     matter how many times their name appears in the input.
 *
 * Phase 2.6.10: this function's OWN behavior/signature is unchanged (same
 * backward-compat guarantee the audit called for) — it now just delegates
 * the actual mutation to `applyVigorDelta` (a `-1` entry per de-duplicated
 * name) instead of touching `characterVigor` directly, so seeding/flooring
 * stays defined in exactly one place.
 */
function applyCombatEventVigor(runState, teamNames) {
  if (!runState) return runState;
  const names = Array.from(new Set((teamNames || []).filter((n) => typeof n === "string" && n)));
  if (names.length === 0) return runState;
  const deltas = {};
  for (const name of names) deltas[name] = -1;
  return applyVigorDelta(runState, deltas);
}

/**
 * Phase 2.2 UI: current-Act selector + per-character Vigor + the explicit
 * "record Combat Event" action. Pure w.r.t. globals other than `document`
 * (same convention as renderCoachRecommendation) — does not read/write
 * `runState`/localStorage itself; the two callbacks below (`onActChange`/
 * `onRecordCombatEvent`) are how the caller (refreshRosterUi) actually
 * persists a change, so this function stays testable from a plain fixture.
 *   - `plannableActs`: from getPlannableActs(lastActs) — same list
 *     currentActIndex indexes into everywhere else.
 *   - `teamNames`: the currently-recommended CORE+SUPPORT+FILLER team (from
 *     computeTeamComposition), i.e. exactly who the "record Combat Event"
 *     button will spend Vigor on if clicked.
 *   - `onNewRun` (Phase 2.5, optional — same "only wire if provided"
 *     convention as the other two callbacks): called with no arguments
 *     after the user confirms via window.confirm. The caller (DOM wiring)
 *     is responsible for actually calling startNewRun()/refreshing — this
 *     function only asks for confirmation and forwards the click. The
 *     button is appended LAST (after the Combat Event button + hint) so
 *     `container.querySelector("button")` still resolves to the Combat
 *     Event button, exactly as it did before this button existed —
 *     required so the Phase 2.2 renderRunStatePanel smoke test (which
 *     locates "the button" by first-match) keeps passing unchanged.
 */
function renderRunStatePanel(container, runState, plannableActs, teamNames, onActChange, onRecordCombatEvent, onNewRun) {
  container.innerHTML = "";
  if (!runState || Object.keys(runState.characterVigor).length === 0) return;

  const heading = document.createElement("h3");
  heading.className = "run-state__title";
  heading.textContent = "Trạng thái run";
  container.appendChild(heading);

  // --- Current Act selector ---
  const actRow = document.createElement("div");
  actRow.className = "run-state__act-row";
  const actLabel = document.createElement("label");
  actLabel.className = "run-state__act-label";
  actLabel.setAttribute("for", "run-state-act-select");
  actLabel.textContent = "Act hiện tại";
  actRow.appendChild(actLabel);

  const actSelect = document.createElement("select");
  actSelect.id = "run-state-act-select";
  actSelect.className = "run-state__act-select";
  (plannableActs || []).forEach((act, idx) => {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = act.isBoss ? `${act.actName} (Boss)` : act.actName;
    if (idx === runState.currentAct) opt.selected = true;
    actSelect.appendChild(opt);
  });
  if (typeof onActChange === "function") {
    actSelect.addEventListener("change", () => onActChange(Number(actSelect.value)));
  }
  actRow.appendChild(actSelect);
  container.appendChild(actRow);

  // --- Per-character Vigor ---
  const vigorList = document.createElement("ul");
  vigorList.className = "run-state__vigor-list";
  const names = Object.keys(runState.characterVigor).sort((a, b) => a.localeCompare(b));
  for (const name of names) {
    const left = runState.characterVigor[name];
    const li = document.createElement("li");
    li.className = "run-state__vigor-item";
    const chip = document.createElement("span");
    chip.className = "vigor-chip" + (left <= 0 ? " vigor-chip--empty" : "");
    chip.textContent = `${name}: ${left} Vigor${left <= 0 ? " (hết)" : ""}`;
    li.appendChild(chip);
    vigorList.appendChild(li);
  }
  container.appendChild(vigorList);

  // --- Record Combat Event action ---
  const eventBtn = document.createElement("button");
  eventBtn.type = "button";
  eventBtn.className = "btn run-state__combat-event-btn";
  eventBtn.textContent = "Ghi nhận Combat Event (trừ Vigor đội hình đang gợi ý)";
  const hasTeam = Array.isArray(teamNames) && teamNames.length > 0;
  eventBtn.disabled = !hasTeam;
  if (typeof onRecordCombatEvent === "function") {
    eventBtn.addEventListener("click", () => onRecordCombatEvent(teamNames));
  }
  container.appendChild(eventBtn);
  if (!hasTeam) {
    const hint = document.createElement("p");
    hint.className = "run-state__hint";
    hint.textContent = "Chưa có đội hình nào được gợi ý để ghi nhận.";
    container.appendChild(hint);
  }

  // --- New Run action (Phase 2.5) — always LAST in the container, see the
  // module comment above for why (keeps `querySelector("button")` pointing
  // at the Combat Event button for existing callers/tests). ---
  const newRunBtn = document.createElement("button");
  newRunBtn.type = "button";
  newRunBtn.className = "btn run-state__new-run-btn";
  newRunBtn.textContent = "Bắt đầu Run mới";
  if (typeof onNewRun === "function") {
    newRunBtn.addEventListener("click", () => {
      const confirmed =
        typeof window !== "undefined" && typeof window.confirm === "function"
          ? window.confirm(
              "Bắt đầu Run mới sẽ đặt lại Vigor và Act hiện tại của run này về mặc định. " +
                "Roster (nhân vật, Power, Hệ, cờ có sẵn từ đầu) sẽ KHÔNG bị thay đổi. Tiếp tục?"
            )
          : true;
      if (confirmed) onNewRun();
    });
  }
  container.appendChild(newRunBtn);

  return { actSelect, eventBtn, newRunBtn };
}

function renderRoster(container, list) {
  container.innerHTML = "";
  list.forEach((member, idx) => {
    const li = document.createElement("li");
    li.className = "roster-list__item";

    const label = document.createElement("span");
    label.className = "roster-list__label";
    const combatRole = normalizeCombatRole(member.combatRole);
    label.textContent =
      `${member.name} · ${member.element}` +
      `${combatRole !== COMBAT_ROLE_UNASSIGNED ? ` · ${combatRole}` : ""}` +
      `${member.starting ? " · có sẵn từ đầu" : ""}` +
      `${member.reserve ? " · giữ cho Boss" : ""}`;
    li.appendChild(label);

    // Task 13: Power (1-5) editable in place. Not read by any
    // scoring/plan logic yet (Task 14/15) -- just collected + persisted.
    const powerSelect = document.createElement("select");
    powerSelect.className = "roster-list__power";
    powerSelect.setAttribute("aria-label", `Power của ${member.name}`);
    for (let p = POWER_MIN; p <= POWER_MAX; p++) {
      const opt = document.createElement("option");
      opt.value = String(p);
      opt.textContent = `★${p}`;
      powerSelect.appendChild(opt);
    }
    powerSelect.value = String(normalizePower(member.power));
    powerSelect.addEventListener("change", () => {
      member.power = normalizePower(powerSelect.value);
      saveRosterToStorage();
    });
    li.appendChild(powerSelect);

    // Phase 2.6.1: Combat Role editable in place, same convention as
    // powerSelect above — permanent roster field, saved immediately on
    // change, read only as an explainable tiebreak by compositionCandidateSort
    // (see that function's doc) so changing it here can shift WHICH tied
    // candidate fills a SUPPORT/FILLER slot next time the Coach recalculates,
    // but never forces a specific Coach Role by itself.
    const combatRoleSelect = document.createElement("select");
    combatRoleSelect.className = "roster-list__combat-role";
    combatRoleSelect.setAttribute("aria-label", `Combat Role của ${member.name}`);
    const unassignedOpt = document.createElement("option");
    unassignedOpt.value = COMBAT_ROLE_UNASSIGNED;
    unassignedOpt.textContent = COMBAT_ROLE_UNASSIGNED;
    combatRoleSelect.appendChild(unassignedOpt);
    for (const role of COMBAT_ROLES) {
      const opt = document.createElement("option");
      opt.value = role;
      opt.textContent = role;
      combatRoleSelect.appendChild(opt);
    }
    combatRoleSelect.value = normalizeCombatRole(member.combatRole);
    combatRoleSelect.addEventListener("change", () => {
      member.combatRole = normalizeCombatRole(combatRoleSelect.value);
      saveRosterToStorage();
      refreshRosterUi();
    });
    li.appendChild(combatRoleSelect);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "roster-list__remove";
    removeBtn.setAttribute("aria-label", `Xoá ${member.name}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      roster.splice(idx, 1);
      saveRosterToStorage();
      refreshRosterUi();
    });
    li.appendChild(removeBtn);

    container.appendChild(li);
  });
}

function refreshRosterUi() {
  const listEl = document.getElementById("roster-list");
  const planEl = document.getElementById("team-plan");
  if (!listEl || !planEl) return;
  renderRoster(listEl, roster);
  const plan = computeTeamPlan(lastActs, roster);
  renderTeamPlan(planEl, plan, roster);

  // Phase 2.3: ONE recalculation from the current RunState — see
  // computeCoachAnalysis's module comment for the full RunState -> Coach
  // analysis -> CharacterScore -> KEEP/SAFE_TO_SPEND -> Team composition ->
  // recommendation flow this replaces (previously this function derived
  // currentActIndex/vigorByName by hand and called computeTeamComposition
  // directly). `runState` may be `null` (page not wired to a real RunState
  // yet) — computeCoachAnalysis already handles that the same way the old
  // inline fallback here did.
  const analysis = computeCoachAnalysis(runState, roster, lastActs);
  const { plannableActs, composition, currentActIndex } = analysis;

  // Phase 2.5: computeCoachAnalysis already recovered an out-of-range
  // currentAct (recoverCurrentAct) for THIS render — but that recovery is
  // pure/in-memory only. Persist it now so the bad pointer doesn't keep
  // coming back on every future load. A valid in-range currentAct is NEVER
  // touched (currentActIndex === runState.currentAct in that case, so this
  // is a no-op).
  if (runState && currentActIndex !== runState.currentAct) {
    runState = { ...runState, currentAct: currentActIndex };
    saveRunStateToStorage(runState);
  }

  // Task 16: coach recommendation (CORE/SUPPORT/FILLER + KEEP/SAFE TO
  // SPEND for the current Act) — separate container, optional element so
  // pages without it (test-app.html, test-team-plan.html, ...) stay inert.
  const coachEl = document.getElementById("coach-recommendation");
  if (coachEl) {
    renderCoachRecommendation(coachEl, composition, roster);
  }

  // Phase 2.2: RunState panel (current Act selector, per-character Vigor,
  // "record Combat Event" action) — same optional-element convention as
  // coachEl above, and only rendered once a RunState actually exists.
  const runStateEl = document.getElementById("run-state-panel");
  if (runStateEl && runState) {
    const teamNames = [...composition.core, ...composition.support, ...composition.filler].map((m) => m.name);
    renderRunStatePanel(
      runStateEl,
      runState,
      plannableActs,
      teamNames,
      (newActIndex) => {
        runState = setCurrentAct(runState, newActIndex);
        saveRunStateToStorage(runState);
        refreshRosterUi();
      },
      (fieldedTeamNames) => {
        runState = applyCombatEventVigor(runState, fieldedTeamNames);
        saveRunStateToStorage(runState);
        refreshRosterUi();
      },
      () => {
        // Phase 2.5: New Run. startNewRun already persists — this callback
        // only has to swap the in-memory pointer and re-render. Does not
        // touch `roster`/`gtc_roster_v1` in any way.
        runState = startNewRun(roster);
        refreshRosterUi();
      }
    );
  }

  // Phase 2.6.4: Run Coach dashboard (variant recommendation, alternatives,
  // team swap, Complete Act) — optional element, same convention as coachEl
  // above, so pages without it (test-app.html, older test-*.html) stay
  // inert. buildRunCoachModel() internally resets the UI-only
  // runCoachUiState when the current Act changed (see its doc comment), so
  // this call is always safe/idempotent even before any user interaction.
  const runCoachEl = document.getElementById("run-coach-dashboard");
  if (runCoachEl) {
    const model = buildRunCoachModel(runState, roster, lastActs);
    renderRunCoachDashboard(runCoachEl, model, {
      // Phase 2.6.8 (Section 3): Act navigation. Same shape as
      // run-state-panel's own Act selector above — changes only
      // `runState.currentAct`; the new Act's availability/Coach
      // recommendation follow automatically from the next
      // buildRunCoachModel() call inside refreshRosterUi(). Does NOT copy
      // the previous Act's availabilityByAct entry — an Act with no entry
      // of its own simply falls back to "whole roster" (Section 3: "Do NOT
      // silently copy Act 1 availability into Act 2").
      onActChange: (newActIndex) => {
        runState = setCurrentAct(runState, newActIndex);
        saveRunStateToStorage(runState);
        refreshRosterUi();
      },
      // Phase 2.6.8.1: [ COACH ] [ ĐỘI HÌNH ] [ NHÂN VẬT ] tab switch — pure
      // view-mode change, never touches RunState or runCoachUiState (Act,
      // selected Variant, team override, and the availability draft must all
      // survive a tab switch untouched).
      onSwitchTab: (tabId) => {
        dashboardActiveTab = tabId;
        refreshRosterUi();
      },
      // Phase 2.6.8 (Section 4), tab-refactored in 2.6.8.1: the NHÂN VẬT
      // tab's Act Availability editor. Only onSaveAvailability (LƯU) ever
      // touches RunState/localStorage — toggling, CHỌN TẤT CẢ/XÓA TẤT CẢ,
      // and HỦY are all pure UI-state edits against the draft, same "view
      // before you commit" convention as the variant/team override state
      // above. Every write starts from `model.availabilityDraftNames`
      // (already falls back to the real persisted effective set when no
      // draft is in progress yet), so the first toggle/select-all/clear-all
      // in a session always builds on what's actually showing on screen.
      onToggleAvailabilityName: (name) => {
        const draft = new Set(model.availabilityDraftNames);
        if (draft.has(name)) draft.delete(name);
        else draft.add(name);
        runCoachUiState = { ...runCoachUiState, draftAvailabilityNames: Array.from(draft) };
        refreshRosterUi();
      },
      // "CHỌN TẤT CẢ must select all characters from the permanent roster
      // for the current Act" — model.availability.rosterNames is exactly
      // that (current, valid roster only — never a stale saved ID).
      onSelectAllAvailability: () => {
        runCoachUiState = { ...runCoachUiState, draftAvailabilityNames: model.availability.rosterNames.slice() };
        refreshRosterUi();
      },
      // "XÓA TẤT CẢ must clear only the current Act's availability. It must
      // NOT modify other Acts." — this only ever touches the in-progress
      // DRAFT (not yet written anywhere); the actual write in
      // onSaveAvailability below is scoped to `model.currentActIndex` alone
      // via setActAvailability, so no other Act's entry is ever touched.
      onClearAllAvailability: () => {
        runCoachUiState = { ...runCoachUiState, draftAvailabilityNames: [] };
        refreshRosterUi();
      },
      // LƯU (Save): "Confirm/save writes only availabilityByAct[currentAct]".
      onSaveAvailability: () => {
        runState = setActAvailability(runState, model.currentActIndex, model.availabilityDraftNames);
        saveRunStateToStorage(runState);
        runCoachUiState = { ...runCoachUiState, draftAvailabilityNames: null };
        refreshRosterUi();
      },
      // HỦY (Cancel): "Cancel does not modify persisted availability" — only
      // the in-memory draft is discarded; RunState/localStorage untouched.
      onCancelAvailability: () => {
        runCoachUiState = { ...runCoachUiState, draftAvailabilityNames: null };
        refreshRosterUi();
      },
      onSelectVariant: (key) => {
        runCoachUiState = { ...runCoachUiState, selectedVariantKey: key, teamOverride: null };
        refreshRosterUi();
      },
      onResetOverrides: () => {
        runCoachUiState = { ...runCoachUiState, selectedVariantKey: null, teamOverride: null };
        refreshRosterUi();
      },
      onSwap: (oldName, newName) => {
        runCoachUiState = { ...runCoachUiState, teamOverride: swapTeamMember(model.pendingTeamNames, oldName, newName) };
        refreshRosterUi();
      },
      // Phase 2.6.10: SỰ KIỆN tab — Vigor Restore Event draft (UI-only,
      // never touches RunState until onApplyVigorRestore below).
      onToggleVigorRestoreName: (name) => {
        const selected = new Set(vigorRestoreDraft.selectedNames);
        if (selected.has(name)) selected.delete(name);
        else selected.add(name);
        vigorRestoreDraft = { ...vigorRestoreDraft, selectedNames: Array.from(selected) };
        refreshRosterUi();
      },
      onSetVigorRestoreDelta: (value) => {
        // Guard against a bad/blank input clearing the draft to NaN — keep
        // the previous value instead (never crash, never silently apply 0).
        const n = Number(value);
        if (!Number.isFinite(n)) return;
        vigorRestoreDraft = { ...vigorRestoreDraft, delta: n };
        refreshRosterUi();
      },
      // Phase 2.6.10 (Section 3/5): the ONLY place this phase mutates
      // Vigor upward. Builds a `{name: +delta}` map for exactly the checked
      // names (nobody else is touched — Section 5: "must only mutate
      // runState.characterVigor", scoped to the named characters), applies
      // it via the same `applyVigorDelta` Combat Event now delegates to,
      // persists, clears the draft's selection (delta is kept so a second
      // restore at the same amount doesn't require re-typing it), and
      // re-renders so the Coach recalculates from the new state
      // immediately (Section 3: "The Coach must recompute from that
      // state"). Does not touch currentAct/availabilityByAct/roster/
      // computeTeamPlan in any way — it only ever builds a RunState via
      // applyVigorDelta, which itself only ever spreads `characterVigor`.
      onApplyVigorRestore: () => {
        const names = vigorRestoreDraft.selectedNames;
        const delta = Number(vigorRestoreDraft.delta);
        if (!runState || names.length === 0 || !(delta > 0)) return;
        const deltas = {};
        for (const name of names) deltas[name] = delta;
        runState = applyVigorDelta(runState, deltas);
        saveRunStateToStorage(runState);
        vigorRestoreDraft = { ...vigorRestoreDraft, selectedNames: [] };
        refreshRosterUi();
      },
      onCompleteAct: (finalTeamNames) => {
        // Section 8 item 6 / Test 18: guard against a double submission.
        // Two checks, covering both ways a second (stale) click can still
        // reach this exact closure (e.g. a real double-click whose second
        // event was already queued against the pre-refresh button node):
        //   1. `completing` — set true immediately below; stays true across
        //      the whole synchronous refresh unless the Act actually
        //      changed (see resetRunCoachUiStateIfActChanged). This alone
        //      covers the "already on the last plannable Act" case, where
        //      currentAct is clamped and does NOT change on completion.
        //   2. `runState.currentAct !== model.currentActIndex` — covers the
        //      normal case, where completion DOES advance currentAct (which
        //      resets `completing` back to false for the NEW Act): a stale
        //      click captured the OLD model/currentActIndex in its closure,
        //      so once the real RunState has moved on, this check catches
        //      it even though `completing` itself was already reset.
        //   3. `isRunCompleted(runState)` — Phase 2.6.4 Fix, Section 2:
        //      covers a RELOAD, where `completing` is back to its default
        //      `false` (fresh page load, fresh module state) and
        //      `runState.currentAct` may equal `model.currentActIndex` too
        //      (a completed final Act stays clamped at the same index) —
        //      neither of the first two checks would catch a click here.
        //      The button itself is already permanently disabled once
        //      `model.runCompleted` is true (see renderRunCoachDashboard),
        //      so this only matters for a stale/synthetic invocation that
        //      bypasses the disabled attribute — but `completeAct()` itself
        //      rejects an already-completed RunState regardless (Section 2:
        //      "must be safe even if called directly"), so this early
        //      return is redundant-but-cheap defense-in-depth, not the only
        //      thing standing between a reload and double-spent Vigor.
        if (runCoachUiState.completing) return;
        if (!runState || runState.currentAct !== model.currentActIndex) return;
        if (isRunCompleted(runState)) return;
        runCoachUiState = { ...runCoachUiState, completing: true };
        const result = completeAct(runState, finalTeamNames, model.currentActIndex, model.plannableActs.length);
        if (result.success) {
          runState = result.runState;
          saveRunStateToStorage(runState);
        } else {
          runCoachUiState = { ...runCoachUiState, completing: false };
        }
        refreshRosterUi();
      },
    });
  }
}

// ---------------------------------------------------------------------------
// Status region helpers
// ---------------------------------------------------------------------------

/**
 * Phase 2.6.8 (LOADING STATE): `onRetry`, when provided, adds a "Thử lại"
 * button to an error-kind status — the spec's explicit
 * "[ Không tải được dữ liệu mùa hiện tại ] [ Thử lại ]" pairing. Purely
 * additive (new optional 4th param); every existing call site that doesn't
 * pass it (loading/empty/hidden, or an error call with no retry wired)
 * behaves exactly as before.
 */
function setStatus(statusEl, kind, message, onRetry) {
  statusEl.className = "status";
  if (kind === null) {
    statusEl.classList.add("status--hidden");
    statusEl.innerHTML = "";
    return;
  }
  statusEl.classList.add(`status--${kind}`);
  if (kind === "loading") {
    statusEl.innerHTML = '<span class="status__spinner" aria-hidden="true"></span><span></span>';
    statusEl.querySelector("span:last-child").textContent = message;
  } else {
    statusEl.textContent = message;
    if (kind === "error" && typeof onRetry === "function") {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "btn status__retry-btn";
      retryBtn.textContent = "Thử lại";
      retryBtn.addEventListener("click", onRetry);
      statusEl.appendChild(retryBtn);
    }
  }
}

// ---------------------------------------------------------------------------
// Fetch + wire-up (only runs in the browser, guarded so app.js stays
// importable from the test harness without side effects)
// ---------------------------------------------------------------------------

async function loadTheater(forceRefresh) {
  const statusEl = document.getElementById("status");
  const actsEl = document.getElementById("acts");
  const periodEl = document.getElementById("period-title");
  const refreshBtn = document.getElementById("btn-refresh");

  refreshBtn.disabled = true;
  setStatus(statusEl, "loading", "Đang tải dữ liệu mùa hiện tại…");

  try {
    const url = `/api/theater${forceRefresh ? "?force_refresh=true" : ""}`;
    const res = await fetch(url);

    if (!res.ok) {
      let detail = `Lỗi ${res.status}`;
      try {
        const body = await res.json();
        if (body && body.detail) detail = body.detail;
      } catch (_) {
        // ignore JSON parse failure, keep generic detail
      }
      throw new Error(detail);
    }

    const data = await res.json();
    periodEl.textContent = data.period_title || "—";

    if (!data.acts || data.acts.length === 0) {
      actsEl.innerHTML = "";
      setStatus(statusEl, "empty", "Chưa có dữ liệu act nào cho mùa này.");
      return;
    }

    renderActs(actsEl, data.acts);
    lastActs = data.acts;
    refreshRosterUi();
    setStatus(statusEl, null, "");
  } catch (err) {
    // Phase 2.6.8: wire the status region's own "Thử lại" button to the
    // same retry loadTheater(true) already supports (the refresh button
    // calls it too) — the error must be actionable from where it's shown,
    // near the top of the page, without hunting for the refresh button.
    setStatus(statusEl, "error", `Không tải được dữ liệu: ${err.message}`, () => loadTheater(true));
  } finally {
    refreshBtn.disabled = false;
  }
}

// Only auto-wire in a real page (test-app.html loads this file too, but
// calls renderActs directly with a fixture and never has #btn-refresh
// trigger a real fetch unless it opts in).
if (typeof document !== "undefined" && document.getElementById("btn-refresh")) {
  document.getElementById("btn-refresh").addEventListener("click", () => loadTheater(true));

  const rosterForm = document.getElementById("roster-form");
  if (rosterForm) {
    roster = loadRosterFromStorage();
    runState = loadOrInitRunState(roster);
    loadCharacterDb();

    // Task 9.8: exact-name match against the DB auto-fills the element
    // field so picking from the datalist is a 1-field action. Typing a
    // name that isn't in the DB (custom nickname, DB miss, etc.) leaves
    // the element field exactly as free-text as it always was.
    const nameInputEl = document.getElementById("roster-input-name");
    const elementInputEl = document.getElementById("roster-input-element");
    if (nameInputEl && elementInputEl) {
      nameInputEl.addEventListener("input", () => {
        const match = characterByName.get(nameInputEl.value.trim());
        if (match && match.element) elementInputEl.value = match.element;
      });
    }

    rosterForm.addEventListener("submit", (evt) => {
      evt.preventDefault();
      const nameEl = document.getElementById("roster-input-name");
      const elementEl = document.getElementById("roster-input-element");
      const reserveEl = document.getElementById("roster-input-reserve");
      const startingEl = document.getElementById("roster-input-starting");
      const powerEl = document.getElementById("roster-input-power");
      const combatRoleEl = document.getElementById("roster-input-combat-role");
      const name = nameEl.value.trim();
      const element = elementEl.value.trim();
      if (!name || !element) return;
      roster.push({
        name,
        element,
        reserve: reserveEl.checked,
        starting: startingEl ? startingEl.checked : false,
        power: normalizePower(powerEl ? powerEl.value : POWER_DEFAULT),
        combatRole: normalizeCombatRole(combatRoleEl ? combatRoleEl.value : COMBAT_ROLE_UNASSIGNED),
      });
      saveRosterToStorage();
      rosterForm.reset();
      refreshRosterUi();
    });
    refreshRosterUi();
  }

  window.addEventListener("DOMContentLoaded", () => loadTheater(false));
  // In case this script is loaded after DOMContentLoaded already fired.
  if (document.readyState !== "loading") {
    loadTheater(false);
  }
}
