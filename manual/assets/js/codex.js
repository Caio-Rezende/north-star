(function () {
  "use strict";

  const LANG_KEY = "north_star_docs_lang";
  const SPOILER_KEY = "north_star_docs_spoilers";
  let curLang = "en";
  let spoilersUnlocked = false;
  let allGifsPinned = false;

  function readStorage(key, fallback) {
    try {
      const val = window.localStorage.getItem(key);
      if (val !== null) return val;
    } catch (_) {
      /* file:// privacy mode fallback */
    }
    return fallback;
  }

  function writeStorage(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (_) {
      /* ignore */
    }
  }

  function updateSpoilerButtonLabel() {
    const btn = document.getElementById("btnSpoilers");
    if (!btn) return;
    btn.setAttribute("aria-pressed", String(spoilersUnlocked));
    const enTxt = spoilersUnlocked ? "Spoilers: Shown" : "Spoilers: Hidden";
    const ptTxt = spoilersUnlocked ? "Spoilers: Visíveis" : "Spoilers: Ocultos";
    btn.setAttribute("data-en", enTxt);
    btn.setAttribute("data-pt", ptTxt);
    btn.textContent = curLang === "pt" ? ptTxt : enTxt;
  }

  function setSpoilers(unlocked, persist) {
    spoilersUnlocked = Boolean(unlocked);
    if (persist) {
      writeStorage(SPOILER_KEY, spoilersUnlocked ? "1" : "0");
    }
    document.documentElement.classList.toggle("spoilers-on", spoilersUnlocked);
    document.querySelectorAll("details.spoiler-vault").forEach(d => {
      d.open = spoilersUnlocked;
    });
    updateSpoilerButtonLabel();
  }

  function clearHighlights(root) {
    root.querySelectorAll("mark.search-hit").forEach(mark => {
      const parent = mark.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(mark.textContent), mark);
      parent.normalize();
    });
  }

  function highlightElement(root, query) {
    if (!query || query.length < 2) return;
    const lowerQ = query.toLowerCase();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let current;
    while ((current = walker.nextNode())) {
      const parentEl = current.parentElement;
      const parentTag = parentEl ? parentEl.tagName : "";
      if (
        parentTag === "SCRIPT" ||
        parentTag === "STYLE" ||
        parentTag === "MARK" ||
        (parentEl && parentEl.closest("svg"))
      ) {
        continue;
      }
      if (current.nodeValue && current.nodeValue.toLowerCase().includes(lowerQ)) {
        nodes.push(current);
      }
    }
    nodes.forEach(textNode => {
      const text = textNode.nodeValue;
      const lower = text.toLowerCase();
      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      let idx = lower.indexOf(lowerQ, lastIdx);
      while (idx !== -1) {
        if (idx > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, idx)));
        }
        const mark = document.createElement("mark");
        mark.className = "search-hit";
        mark.textContent = text.slice(idx, idx + query.length);
        frag.appendChild(mark);
        lastIdx = idx + query.length;
        idx = lower.indexOf(lowerQ, lastIdx);
      }
      if (lastIdx < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
      }
      if (textNode.parentNode) {
        textNode.parentNode.replaceChild(frag, textNode);
      }
    });
  }

  function updateMediaBadgeText(btn) {
    const badge = btn.querySelector(".media-badge");
    if (!badge) return;
    const playing = btn.classList.contains("is-playing");
    badge.textContent = playing ? (curLang === "pt" ? "● ATIVO" : "● LIVE") : "▶ GIF";
  }

  function setMediaPlaying(btn, play, pin) {
    const img = btn.querySelector("img[data-gif]");
    if (!img) return;
    if (pin !== undefined) {
      btn.dataset.pinned = pin ? "true" : "false";
      btn.setAttribute("aria-pressed", String(Boolean(pin)));
    }
    const targetSrc = play ? img.dataset.gif : img.dataset.cover;
    if (targetSrc && img.getAttribute("src") !== targetSrc) {
      img.setAttribute("src", targetSrc);
    }
    btn.classList.toggle("is-playing", play);
    updateMediaBadgeText(btn);
  }

  function initMediaToggles() {
    document.querySelectorAll(".media-toggle").forEach(btn => {
      btn.addEventListener("mouseenter", () => {
        if (btn.dataset.pinned !== "true") {
          setMediaPlaying(btn, true);
        }
      });
      btn.addEventListener("mouseleave", () => {
        if (btn.dataset.pinned !== "true") {
          setMediaPlaying(btn, false);
        }
      });
      btn.addEventListener("click", () => {
        const nextPin = btn.dataset.pinned !== "true";
        setMediaPlaying(btn, nextPin, nextPin);
      });
    });

    const toggleAllBtn = document.getElementById("btnToggleAllGifs");
    if (toggleAllBtn) {
      toggleAllBtn.addEventListener("click", () => {
        allGifsPinned = !allGifsPinned;
        toggleAllBtn.setAttribute("aria-pressed", String(allGifsPinned));
        const labelEn = allGifsPinned ? "Pause all GIFs" : "Play all GIFs";
        const labelPt = allGifsPinned ? "Pausar todos os GIFs" : "Reproduzir todos os GIFs";
        toggleAllBtn.setAttribute("data-en", labelEn);
        toggleAllBtn.setAttribute("data-pt", labelPt);
        toggleAllBtn.textContent = curLang === "pt" ? labelPt : labelEn;
        document.querySelectorAll(".media-toggle").forEach(btn => {
          setMediaPlaying(btn, allGifsPinned, allGifsPinned);
        });
      });
    }
  }

  function escapeHtml(s) {
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function applySearch(rawQuery) {
    const main = document.getElementById("main-content");
    if (!main) return;
    clearHighlights(main);

    const q = (rawQuery || "").trim();
    const lowerQ = q.toLowerCase();
    const pageId = document.body.dataset.page || "hub";

    main.querySelectorAll(".searchable").forEach(node => {
      if (!spoilersUnlocked && node.closest("details.spoiler-vault:not([open])")) {
        node.classList.remove("hidden-by-search");
        return;
      }
      if (node.tagName === "TABLE") {
        let anyRowMatch = false;
        node.querySelectorAll("tbody tr").forEach(row => {
          const match = !lowerQ || row.textContent.toLowerCase().includes(lowerQ);
          row.classList.toggle("hidden-by-search", !match);
          if (match) {
            anyRowMatch = true;
            if (lowerQ) highlightElement(row, q);
          }
        });
        node.classList.toggle("hidden-by-search", Boolean(lowerQ) && !anyRowMatch);
      } else {
        const match = !lowerQ || node.textContent.toLowerCase().includes(lowerQ);
        node.classList.toggle("hidden-by-search", !match);
        if (match && lowerQ) {
          highlightElement(node, q);
        }
      }
    });

    const index = Array.isArray(window.CODEX_SEARCH_INDEX) ? window.CODEX_SEARCH_INDEX : [];
    const countsBySection = {};
    const crossMatches = [];

    if (lowerQ) {
      index.forEach(base => {
        if (!spoilersUnlocked && base.spoiler) return;
        const entry = spoilersUnlocked && base.full ? { ...base, ...base.full } : base;
        const hay = ((curLang === "pt" ? entry.text_pt : entry.text_en) || "") + " " + (entry.code || "");
        if (hay.toLowerCase().includes(lowerQ)) {
          countsBySection[entry.section_id] = (countsBySection[entry.section_id] || 0) + 1;
          if (pageId === "hub" || entry.section_id !== pageId) {
            crossMatches.push(entry);
          }
        }
      });
    }

    document.querySelectorAll("nav.tabs a.tab-link[data-section]").forEach(tab => {
      const secId = tab.dataset.section;
      const badge = tab.querySelector(".tab-hit-badge");
      if (!secId || secId === "hub") return;
      if (!lowerQ) {
        tab.classList.remove("zero-hits");
        if (badge) badge.hidden = true;
      } else {
        const count = countsBySection[secId] || 0;
        tab.classList.toggle("zero-hits", count === 0);
        if (badge) {
          badge.textContent = String(count);
          badge.hidden = false;
        }
      }
    });

    const panel = document.getElementById("cross-search-panel");
    const container = document.getElementById("cross-search-results");
    const titleEl = document.getElementById("cross-search-title");
    if (!panel || !container || !titleEl) return;

    if (!lowerQ || crossMatches.length === 0) {
      panel.hidden = true;
      container.innerHTML = "";
      return;
    }

    const headingEn =
      pageId === "hub"
        ? `Matches across the World Guide (${crossMatches.length})`
        : `Matches in other sections (${crossMatches.length})`;
    const headingPt =
      pageId === "hub"
        ? `Resultados no Guia do Mundo (${crossMatches.length})`
        : `Resultados em outras seções (${crossMatches.length})`;
    titleEl.setAttribute("data-en", headingEn);
    titleEl.setAttribute("data-pt", headingPt);
    titleEl.textContent = curLang === "pt" ? headingPt : headingEn;

    container.innerHTML = crossMatches
      .slice(0, 18)
      .map(item => {
        const secLabel = curLang === "pt" ? item.section_pt : item.section_en;
        const title = curLang === "pt" ? item.title_pt : item.title_en;
        const snippet = curLang === "pt" ? item.snippet_pt : item.snippet_en;
        const href = `${item.file}#${item.anchor}`;
        return (
          `<a class="search-result-item" href="${escapeHtml(href)}">` +
          `<span class="badge">${escapeHtml(secLabel)}</span>` +
          `<span class="search-result-title">${escapeHtml(title)}</span>` +
          `<span class="search-result-snippet">${escapeHtml(snippet)}</span>` +
          `</a>`
        );
      })
      .join("");
    highlightElement(container, q);
    panel.hidden = false;
  }

  function setLang(lang) {
    curLang = lang === "pt" ? "pt" : "en";
    writeStorage(LANG_KEY, curLang);
    document.documentElement.lang = curLang === "pt" ? "pt-BR" : "en";

    const main = document.getElementById("main-content");
    if (main) clearHighlights(main);

    const btnEn = document.getElementById("btnEn");
    const btnPt = document.getElementById("btnPt");
    if (btnEn && btnPt) {
      btnEn.classList.toggle("active", curLang === "en");
      btnEn.setAttribute("aria-pressed", String(curLang === "en"));
      btnPt.classList.toggle("active", curLang === "pt");
      btnPt.setAttribute("aria-pressed", String(curLang === "pt"));
    }

    updateSpoilerButtonLabel();

    document.querySelectorAll("img[data-src-en]").forEach(img => {
      img.setAttribute("src", img.getAttribute(curLang === "pt" ? "data-src-pt" : "data-src-en"));
    });
    document.querySelectorAll("[data-en]").forEach(el => {
      const val = el.getAttribute("data-" + curLang);
      if (val !== null) el.textContent = val;
    });

    document.querySelectorAll("img[data-alt-en]").forEach(img => {
      const altVal = img.getAttribute("data-alt-" + curLang);
      if (altVal !== null) img.setAttribute("alt", altVal);
    });

    document.querySelectorAll("[data-aria-en]").forEach(el => {
      const ariaVal = el.getAttribute("data-aria-" + curLang);
      if (ariaVal !== null) el.setAttribute("aria-label", ariaVal);
    });

    document.querySelectorAll(".media-toggle").forEach(updateMediaBadgeText);

    const sb = document.getElementById("searchBox");
    if (sb) {
      sb.placeholder =
        curLang === "pt"
          ? "Buscar lugares, personagens, armas, criaturas..."
          : "Search places, people, weapons, creatures...";
      sb.setAttribute("aria-label", curLang === "pt" ? "Buscar no guia" : "Search world guide");
      applySearch(sb.value);
    }
  }

  function revealTargetIfInSpoiler(elem) {
    if (!elem) return;
    const vault = elem.closest("details.spoiler-vault");
    if (vault && !vault.open) {
      vault.open = true;
    }
  }

  function handleHashNavigation() {
    const raw = decodeURIComponent(window.location.hash.replace(/^#/, "")).trim();
    if (!raw) return;
    const direct = document.getElementById(raw);
    if (direct) {
      const wasHidden = Boolean(direct.closest("details.spoiler-vault:not([open])"));
      revealTargetIfInSpoiler(direct);
      if (wasHidden) direct.scrollIntoView({ behavior: "auto", block: "start" });
      return;
    }

    const parts = raw.split("/").filter(Boolean);
    const candidate = parts[parts.length - 1];
    const candEl = document.getElementById(candidate);
    if (candEl) {
      revealTargetIfInSpoiler(candEl);
      candEl.scrollIntoView({ behavior: "auto", block: "start" });
      return;
    }

    const map = window.CODEX_ANCHOR_MAP || {};
    const targetUrl = map[raw] || map[candidate] || map[parts[0]];
    if (targetUrl) {
      window.location.replace(targetUrl);
    }
  }

  function init() {
    handleHashNavigation();
    window.addEventListener("hashchange", handleHashNavigation);

    const btnEn = document.getElementById("btnEn");
    const btnPt = document.getElementById("btnPt");
    if (btnEn) btnEn.addEventListener("click", () => setLang("en"));
    if (btnPt) btnPt.addEventListener("click", () => setLang("pt"));

    const btnSpoilers = document.getElementById("btnSpoilers");
    const savedSpoilers = readStorage(SPOILER_KEY, "0") === "1";
    setSpoilers(savedSpoilers, false);
    if (btnSpoilers) {
      btnSpoilers.addEventListener("click", () => {
        setSpoilers(!spoilersUnlocked, true);
        const sb = document.getElementById("searchBox");
        if (sb && sb.value) applySearch(sb.value);
      });
    }

    const sb = document.getElementById("searchBox");
    if (sb) {
      const params = new URLSearchParams(window.location.search);
      if (params.get("q")) {
        sb.value = params.get("q");
      }
      sb.addEventListener("input", e => applySearch(e.target.value));
    }

    const clearBtn = document.getElementById("btnClearSearch");
    if (clearBtn && sb) {
      clearBtn.addEventListener("click", () => {
        sb.value = "";
        applySearch("");
        sb.focus();
      });
    }

    initMediaToggles();
    const savedLang = readStorage(LANG_KEY, "en");
    setLang(savedLang === "pt" ? "pt" : "en");
    handleHashNavigation();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

// City cards: one view at a time, the flight or the plan.
document.querySelectorAll(".town-card .view-switch").forEach(group => {
  const card = group.closest(".town-card");
  const show = view => {
    group.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
    card.querySelectorAll(".view-pane").forEach(pane => {
      pane.hidden = pane.dataset.pane !== view;
    });
    const video = card.querySelector("video");
    if (video) {
      if (view === "3d") video.play().catch(() => {});
      else video.pause();
    }
  };
  group.querySelectorAll("button").forEach(b => b.addEventListener("click", () => show(b.dataset.view)));
  show("3d");
});
