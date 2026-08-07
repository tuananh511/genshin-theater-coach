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
 * Task 9.6: enemy icon <img> with a retry-once safety net.
 *
 * Backend already does a server-side warm-up GET of the thumbnail URL
 * (app/enemy_icons.py) before ever handing it out, so this should rarely
 * fire — but it's a cheap belt-and-suspenders in case a particular icon is
 * still mid-generation on Fandom's side (e.g. very first time anyone, ever,
 * loads that enemy's page across a warm-up + page-load race). One retry
 * with a cache-busting query param; if that also fails, remove the broken
 * <img> instead of leaving a broken-image icon in the UI.
 */
function buildEnemyIconEl(iconUrl) {
  const icon = document.createElement("img");
  icon.className = "enemy__icon";
  icon.src = iconUrl;
  icon.alt = "";
  icon.loading = "lazy";

  let retried = false;
  icon.addEventListener("error", () => {
    if (!retried) {
      retried = true;
      const sep = iconUrl.includes("?") ? "&" : "?";
      icon.src = `${iconUrl}${sep}_retry=${Date.now()}`;
      return;
    }
    icon.remove();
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
  const planActs = [];
  const anyStartingFlag = roster.some((m) => m.starting);

  let actIndex = -1;
  for (const act of acts) {
    const battleCount = (act.battles || []).length;
    if (battleCount === 0) continue;
    actIndex += 1; // only counts acts that actually have a battle to plan for

    const isBoss = BOSS_ACT_NAMES.has(act.act_name);
    const advantages = collectActAdvantages(act);
    const wantReserve = isBoss;
    // Task 9.10: only the very first planned Act is gated to Opening/Trial
    // Cast — see module comment above for why later Acts aren't.
    const requireStarting = actIndex === 0 && anyStartingFlag;

    const available = roster.filter((m) => {
      if ((vigor.get(m.name) || 0) <= 0) return false;
      if (requireStarting && !m.starting) return false;
      return true;
    });
    const sortByMatch = (a, b) =>
      (matchesAdvantage(b, advantages) ? 1 : 0) - (matchesAdvantage(a, advantages) ? 1 : 0);

    // Only dip into the fallback pool when the primary pool is completely
    // empty — padding a team back up to TEAM_SIZE by pulling in a reserve
    // character "just because there's room" would defeat the whole point
    // of reserving them, even with a small roster.
    const primaryPool = available.filter((m) => m.reserve === wantReserve).sort(sortByMatch);
    const fallbackPool = available.filter((m) => m.reserve !== wantReserve).sort(sortByMatch);

    let team;
    let usedFallback = false;
    if (primaryPool.length > 0) {
      team = primaryPool.slice(0, TEAM_SIZE);
    } else if (fallbackPool.length > 0) {
      team = fallbackPool.slice(0, TEAM_SIZE);
      usedFallback = true;
    } else {
      team = [];
    }

    // Task 9.10: exactly one Vigor cost per Act, not once per battles[]
    // alternative — see module comment above.
    for (const m of team) vigor.set(m.name, (vigor.get(m.name) || 0) - 1);

    // Informational only (not costed separately) — e.g. ["Normal", "Elite Assault"].
    const battleOptions = (act.battles || []).map((b) => b.battle_name).filter(Boolean);

    planActs.push({
      actName: act.act_name,
      isBoss,
      advantages,
      team: team.map((m) => m.name),
      battleOptions,
      startingCastOnly: requireStarting,
      startingCastHint: actIndex === 0 && !anyStartingFlag,
      warning:
        team.length === 0
          ? requireStarting
            ? "Không nhân vật 'có sẵn từ đầu' nào còn Vigor — Act 1 chỉ chọn được từ Opening/Trial Cast."
            : "Không còn nhân vật nào đủ Vigor — cần Companion Event để bổ sung."
          : usedFallback
          ? isBoss
            ? "Không đủ nhân vật để dành — phải dùng tạm nhân vật thường cho Act Boss này."
            : "Đã phải dùng tạm nhân vật để dành cho Boss ở Act thường này."
          : null,
    });
  }

  const vigorLeft = roster.map((m) => ({ name: m.name, left: vigor.get(m.name) || 0 }));
  return { acts: planActs, vigorLeft };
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

  const tip = document.createElement("p");
  tip.className = "team-plan__tip";
  tip.innerHTML =
    "<strong>Mẹo dùng Fantasia Flowers:</strong> đội hình còn mỏng thì ưu tiên Companion Event " +
    "(thêm nhân vật) trước; khi đã đủ quân thì dồn vào Wondrous Boon — chọn boon nâng đúng hệ/phản ứng " +
    "ghi trong \"Lợi thế\" của Act sắp tới, nhất là ngay trước các Act Boss.";
  container.appendChild(tip);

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
  vigorTitle.textContent = "Vigor còn lại cuối mùa:";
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
// Roster state: localStorage-backed (this is a normal local web app, not a
// Claude artifact, so browser storage is fine/expected here).
// ---------------------------------------------------------------------------

const ROSTER_STORAGE_KEY = "gtc_roster_v1";
let roster = [];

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
    return raw ? JSON.parse(raw) : [];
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

function renderRoster(container, list) {
  container.innerHTML = "";
  list.forEach((member, idx) => {
    const li = document.createElement("li");
    li.className = "roster-list__item";

    const label = document.createElement("span");
    label.className = "roster-list__label";
    label.textContent =
      `${member.name} · ${member.element}` +
      `${member.starting ? " · có sẵn từ đầu" : ""}` +
      `${member.reserve ? " · giữ cho Boss" : ""}`;
    li.appendChild(label);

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
}

// ---------------------------------------------------------------------------
// Status region helpers
// ---------------------------------------------------------------------------

function setStatus(statusEl, kind, message) {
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
    setStatus(statusEl, "error", `Không tải được dữ liệu: ${err.message}`);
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
      const name = nameEl.value.trim();
      const element = elementEl.value.trim();
      if (!name || !element) return;
      roster.push({
        name,
        element,
        reserve: reserveEl.checked,
        starting: startingEl ? startingEl.checked : false,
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
