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

function buildEnemyEl(enemy) {
  const el = document.createElement("div");
  el.className = "enemy " + (enemy.unknown ? "enemy--unknown" : "enemy--has-data");

  const head = document.createElement("div");
  head.className = "enemy__head";

  const nameGroup = document.createElement("div");
  nameGroup.className = "enemy__name-group";

  if (enemy.icon_url) {
    const icon = document.createElement("img");
    icon.className = "enemy__icon";
    icon.src = enemy.icon_url;
    icon.alt = "";
    icon.loading = "lazy";
    nameGroup.appendChild(icon);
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
  window.addEventListener("DOMContentLoaded", () => loadTheater(false));
  // In case this script is loaded after DOMContentLoaded already fired.
  if (document.readyState !== "loading") {
    loadTheater(false);
  }
}
