"use client";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  ArrowDownUp,
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Command,
  FolderOpen,
  Menu,
  Plus,
  Search,
  Terminal,
  X,
} from "lucide-react";
import { recipes } from "@/catalog/index.mjs";
import {
  categories,
  customRecipe,
  emptyLibrary,
  readLibrary,
  searchLibrary,
  storeKey,
} from "./library.mjs";
import { categoryIcons, taskIcon } from "./icons";
import { ProfileDialog, SnippetDialog } from "./Editors";
import Builder from "./Builder";
import { legacyHashes } from "./legacy.mjs";

const groups = [
  ["Workspace", ["saved", "recent", "personal"]],
  ["Library", ["server", "shell", "git", "wordpress", "sql", "cloud"]],
  ["Development", ["composer", "lando", "herd", "nova", "inertia"]],
];

export default function Workspace({ initialCategory }) {
  const [category, setCategory] = useState(initialCategory);
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [alpha, setAlpha] = useState(false);
  const [data, setData] = useState(emptyLibrary);
  const [mobileNav, setMobileNav] = useState(false);
  const [mobileDetail, setMobileDetail] = useState(false);
  const [dialog, setDialog] = useState("");
  const [editItem, setEditItem] = useState(null);
  const [profileSeed, setProfileSeed] = useState(null);
  const [toast, setToast] = useState("");
  const search = useRef(null);
  const timer = useRef(null);
  const drafts = useRef(new Map());
  const notify = useCallback((message) => {
    clearTimeout(timer.current);
    setToast(message);
    timer.current = setTimeout(() => setToast(""), 2800);
  }, []);
  const stateRef = useRef(emptyLibrary);
  function save(update) {
    const value = update(stateRef.current);
    stateRef.current = value;
    setData(value);
    try {
      localStorage.setItem(storeKey, JSON.stringify(value));
    } catch {
      notify("Browser storage is unavailable. Changes last for this visit.");
    }
  }
  useEffect(() => {
    function read() {
      let d = emptyLibrary;
      try {
        d = readLibrary(localStorage.getItem(storeKey));
      } catch {}
      stateRef.current = d;
      setData(d);
    }
    function sync() {
      const path = location.pathname.split("/").filter(Boolean)[0];
      const hash = location.hash.slice(1);
      const id = recipes.some((r) => r.id === hash)
        ? hash
        : legacyHashes[hash] || hash;
      const match = recipes.find((r) => r.id === id);
      setCategory(
        ["saved", "recent", "personal"].includes(path)
          ? path
          : match?.category ||
              (Object.hasOwn(categories, path) ? path : initialCategory),
      );
      setSelected(id);
      setMobileDetail(!!id);
      setMobileNav(false);
      setQuery("");
    }
    function shortcut(e) {
      if (
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") ||
        (e.key === "/" &&
          !["INPUT", "TEXTAREA", "SELECT"].includes(
            document.activeElement?.tagName,
          ))
      ) {
        if (document.querySelector("dialog[open]")) return;
        e.preventDefault();
        search.current?.focus();
        search.current?.select();
      }
    }
    read();
    sync();
    window.addEventListener("keydown", shortcut);
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("keydown", shortcut);
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("storage", read);
      clearTimeout(timer.current);
    };
  }, [initialCategory]);

  const library = useMemo(
    () => [...recipes, ...data.custom.map(customRecipe)],
    [data.custom],
  );
  const profile = data.profiles.find((p) => p.id === data.active);
  const trimmed = query.trim();
  const results = useMemo(() => {
    let list = trimmed
      ? searchLibrary(library, trimmed)
      : category === "saved"
        ? library.filter((r) => data.pins.includes(r.id))
        : category === "recent"
          ? data.recent
              .map((id) => library.find((r) => r.id === id))
              .filter(Boolean)
          : library.filter((r) => r.category === category);
    if (alpha) list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    return list;
  }, [category, trimmed, library, data.pins, data.recent, alpha]);
  const active = results.find((r) => r.id === selected) || results[0];
  const draftId = active
    ? JSON.stringify([
        profile || {},
        active.id === "wp-replace" ? "wp-replace-preview" : active.id,
        active.category === "personal" ? active.fields.map((f) => f.key) : [],
      ])
    : "";
  const title = trimmed ? "Search results" : categories[category][0];
  const pageIcon = trimmed ? Search : categoryIcons[category];
  const PageIcon = pageIcon;
  const total = (id) =>
    id === "saved"
      ? data.pins.length
      : id === "recent"
        ? data.recent.length
        : library.filter((r) => r.category === id).length;
  useEffect(() => {
    document.title = title + " · Dev Snippets";
  }, [title]);
  function go(id) {
    setCategory(id);
    setSelected("");
    setQuery("");
    setMobileNav(false);
    setMobileDetail(false);
    if (location.pathname !== "/" + id || location.hash)
      history.pushState(null, "", "/" + id);
    window.scrollTo({ top: 0 });
  }
  function select(r) {
    if (trimmed) setCategory(r.category);
    setSelected(r.id);
    setMobileDetail(true);
    const path = "/" + (trimmed ? r.category : category) + "#" + r.id;
    if (location.pathname + location.hash !== path)
      history.pushState(null, "", path);
  }
  function navigate(e, id) {
    if (
      e.button === 0 &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey
    ) {
      e.preventDefault();
      go(id);
    }
  }
  function add() {
    setEditItem(null);
    setDialog("snippet");
  }
  function saveCustom(item) {
    save((p) => ({
      ...p,
      custom: [...p.custom.filter((r) => r.id !== item.id), item],
    }));
    setCategory("personal");
    setSelected(item.id);
    setQuery("");
    setMobileDetail(true);
    setDialog("");
    const destination = "/personal#" + item.id;
    if (location.pathname + location.hash !== destination)
      history.pushState(null, "", destination);
    notify("Snippet saved");
  }
  function remove() {
    save((p) => ({
      ...p,
      custom: p.custom.filter((x) => x.id !== active.id),
      pins: p.pins.filter((x) => x !== active.id),
      recent: p.recent.filter((x) => x !== active.id),
    }));
    go("personal");
    notify("Snippet deleted");
  }
  return (
    <div className="app">
      <a className="skip" href="#content">
        Skip to library
      </a>
      <header className="masthead">
        <a
          className="brand"
          href="/server"
          onClick={(e) => navigate(e, "server")}
        >
          <span className="brand-mark">
            <Terminal size={24} strokeWidth={2.8} />
          </span>
          Dev<span>Snippets</span>
        </a>
        <div className="header-search">
          <Search size={17} />
          <input
            ref={search}
            aria-label="Search all snippets"
            placeholder="Search commands, tools or tasks…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected("");
              setMobileDetail(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setQuery("");
                search.current.blur();
              }
              if (e.key === "Enter" && results[0]) {
                select(results[0]);
                search.current.blur();
              }
            }}
          />
          {query ? (
            <button
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                search.current.focus();
              }}
            >
              <X size={15} />
            </button>
          ) : (
            <kbd>
              <Command size={11} /> K
            </kbd>
          )}
        </div>
        <button
          className="profile-button"
          onClick={() => {
            setProfileSeed(null);
            setDialog("profile");
          }}
        >
          <FolderOpen size={16} />{" "}
          <span>{profile?.name || "Project profiles"}</span>
          <ChevronDown size={13} />
        </button>
        <button
          className="mobile-menu"
          aria-label="Toggle navigation"
          aria-expanded={mobileNav}
          onClick={() => setMobileNav((v) => !v)}
        >
          {mobileNav ? <X /> : <Menu />}
        </button>
      </header>
      <div className="app-body">
        {mobileNav && (
          <button
            className="scrim"
            onClick={() => setMobileNav(false)}
            aria-label="Close navigation"
          />
        )}
        <aside className={"sidebar " + (mobileNav ? "open" : "")}>
          <nav aria-label="Library navigation">
            {groups.map(([label, ids]) => (
              <div className="nav-group" key={label}>
                <h2>{label}</h2>
                {ids.map((id) => {
                  const Icon = categoryIcons[id];
                  return (
                    <a
                      key={id}
                      href={"/" + id}
                      onClick={(e) => navigate(e, id)}
                      className={id === category && !trimmed ? "current" : ""}
                      aria-current={
                        id === category && !trimmed ? "page" : undefined
                      }
                    >
                      <Icon size={16} />
                      <span>{categories[id][0]}</span>
                      <small>{total(id)}</small>
                    </a>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>
        <main id="content">
          <div className="content">
            <div className="bread">
              <span>Workspace</span>
              <ChevronRight size={13} />
              <span>{trimmed ? "Search" : title}</span>
            </div>
            <div className="page-title">
              <div>
                <h1>{title}</h1>
                <p>
                  {trimmed
                    ? "Matches across your entire snippet library."
                    : categories[category][1]}
                </p>
              </div>
              <button className="neutral-btn add-btn" onClick={add}>
                <Plus size={16} /> New snippet
              </button>
            </div>
            <div
              className={
                "work-area " + (mobileDetail && active ? "detail-open" : "")
              }
            >
              <section className="result-pane">
                <div className="list-tools">
                  <h2>
                    {trimmed ? "Matches" : "Snippets"}{" "}
                    <span>{results.length}</span>
                  </h2>
                  <button
                    className={"sort " + (alpha ? "on" : "")}
                    aria-label="Sort alphabetically"
                    aria-pressed={alpha}
                    title={
                      alpha ? "Restore default order" : "Sort alphabetically"
                    }
                    onClick={() => setAlpha(!alpha)}
                  >
                    <ArrowDownUp size={14} />
                    <span>A–Z</span>
                  </button>
                </div>
                {results.length ? (
                  <div className="results">
                    {results.map((r) => {
                      const Icon = taskIcon(r);
                      return (
                        <button
                          key={r.id}
                          className={
                            "result " + (active?.id === r.id ? "selected" : "")
                          }
                          onClick={() => select(r)}
                          aria-current={
                            active?.id === r.id ? "true" : undefined
                          }
                        >
                          <span className="result-icon">
                            <Icon size={16} />
                          </span>
                          <span className="result-text">
                            <strong>{r.title}</strong>
                            <small>
                              {trimmed || ["saved", "recent"].includes(category)
                                ? categories[r.category][0]
                                : r.description}
                            </small>
                          </span>
                          {data.pins.includes(r.id) ? (
                            <Bookmark
                              className="list-pin"
                              size={12}
                              fill="currentColor"
                            />
                          ) : active?.id === r.id ? (
                            <ChevronRight className="row-chevron" size={14} />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="empty-list">
                    <PageIcon size={21} />
                    <p>
                      {trimmed
                        ? "No matches"
                        : category === "saved"
                          ? "No saved snippets yet"
                          : category === "recent"
                            ? "No copied snippets yet"
                            : "No personal snippets yet"}
                    </p>
                  </div>
                )}
              </section>
              <div className="detail-pane">
                <button
                  className="back-btn"
                  onClick={() => setMobileDetail(false)}
                >
                  <ArrowLeft size={15} /> Snippet list
                </button>
                {active ? (
                  <Builder
                    key={active.id + draftId}
                    recipe={active}
                    profile={profile}
                    getDraft={() => drafts.current.get(draftId)}
                    onDraft={(values, mode) => {
                      const copy = { ...values };
                      for (const f of active.fields || [])
                        if (f.type === "password") delete copy[f.key];
                      drafts.current.set(draftId, { values: copy, mode });
                    }}
                    pinned={data.pins.includes(active.id)}
                    togglePin={(id) =>
                      save((p) => ({
                        ...p,
                        pins: p.pins.includes(id)
                          ? p.pins.filter((x) => x !== id)
                          : [...p.pins, id],
                      }))
                    }
                    onCopy={(id) =>
                      save((p) => ({
                        ...p,
                        recent: [id, ...p.recent.filter((x) => x !== id)].slice(
                          0,
                          30,
                        ),
                      }))
                    }
                    notify={notify}
                    saveProfile={(seed) => {
                      setProfileSeed(seed);
                      setDialog("profile");
                    }}
                    edit={() => {
                      setEditItem(data.custom.find((x) => x.id === active.id));
                      setDialog("snippet");
                    }}
                    remove={remove}
                  />
                ) : (
                  <div className="empty-builder">
                    <span className="empty-icon">
                      <PageIcon size={25} />
                    </span>
                    <h2>
                      {trimmed
                        ? "Try another search"
                        : category === "saved"
                          ? "Keep your go-to snippets here"
                          : category === "recent"
                            ? "Your copied snippets appear here"
                            : "Create your first snippet"}
                    </h2>
                    <p>
                      {trimmed
                        ? "Search by task, command or technology."
                        : category === "saved"
                          ? "Use the bookmark beside a snippet title to save it."
                          : category === "recent"
                            ? "Copy any command to add it to your history."
                            : "Add a shell template and reuse it with different values."}
                    </p>
                    <button
                      className="neutral-btn"
                      onClick={
                        trimmed
                          ? () => setQuery("")
                          : category === "personal"
                            ? add
                            : () => go("server")
                      }
                    >
                      {trimmed
                        ? "Clear search"
                        : category === "personal"
                          ? "New snippet"
                          : "Browse server commands"}
                    </button>
                  </div>
                )}
              </div>
            </div>
            {category === "server" && (
              <footer className="credit">
                Built by <a href="https://neilmallia.com/">Neil Mallia</a>,
                co-founder of <a href="https://atxdigital.mt/">ATX Digital</a>.
              </footer>
            )}
          </div>
        </main>
      </div>
      {dialog === "profile" && (
        <ProfileDialog
          seed={profileSeed}
          data={data}
          save={save}
          close={() => setDialog("")}
        />
      )}
      {dialog === "snippet" && (
        <SnippetDialog
          item={editItem}
          save={saveCustom}
          close={() => setDialog("")}
        />
      )}
      <div aria-live="polite" className={"toast " + (toast ? "shown" : "")}>
        {toast && (
          <>
            <Check size={15} />
            {toast}
          </>
        )}
      </div>
    </div>
  );
}
