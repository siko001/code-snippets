"use client";
import { useState } from "react";
import {
  Terminal,
  Bookmark,
  Copy,
  Check,
  Link2,
  SlidersHorizontal,
  RotateCcw,
  AlertTriangle,
  Pencil,
  Trash2,
  Info,
  FileCode2,
  FolderPlus,
} from "lucide-react";
import NetworkLookup from "./NetworkLookup";
import { withRemote, remoteFields } from "./remote.mjs";
import { categories, defaults, prepare, example } from "./library.mjs";

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {}
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  const focused = document.activeElement;
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  focused?.focus?.();
  if (!ok) throw new Error("Clipboard unavailable");
}

export default function Builder({
  recipe: baseRecipe,
  profile,
  pinned,
  togglePin,
  onCopy,
  notify,
  edit,
  remove,
  getDraft,
  onDraft,
  saveProfile,
}) {
  const [draft] = useState(getDraft);
  const remoteEligible =
    baseRecipe.category === "wordpress" &&
    (!baseRecipe.lang || baseRecipe.lang === "shell");
  const [mode, setMode] = useState(draft?.mode || "direct");
  const recipe = withRemote(baseRecipe, mode);
  const initialValues = () => ({
    ...defaults(
      { fields: remoteEligible ? remoteFields : [] },
      profile?.values,
    ),
    ...defaults(baseRecipe, profile?.values),
  });
  const [values, setValues] = useState(() => ({
    ...initialValues(),
    ...draft?.values,
  }));
  const [touched, setTouched] = useState({});
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const fields = recipe.fields || [];
  const { output, errors, problem } = prepare(recipe, values);
  const ready = !!output && !problem;
  const sample = example(recipe, values);
  const code = output || sample;
  const reusable = Object.fromEntries(
    fields
      .filter(
        (f) =>
          f.profileKey &&
          f.type !== "password" &&
          !errors[f.key] &&
          values[f.key],
      )
      .map((f) => [f.profileKey, values[f.key]]),
  );
  const canSaveProfile = Object.keys(reusable).some(
    (k) => reusable[k] !== profile?.values?.[k],
  );
  const lang = recipe.lang || "Shell";
  const shell = /^(sh|bash|zsh|shell|terminal|shell script|command|cli)$/i.test(
    lang,
  );
  const label = shell ? "command" : "snippet";
  async function copy() {
    try {
      await copyText(output);
      setCopied(true);
      onCopy(recipe.id);
      notify("Copied to clipboard");
    } catch {
      notify("Clipboard unavailable. Select and copy the output manually.");
    }
  }
  async function share() {
    const url = new URL("/" + recipe.category, location.origin);
    url.hash = recipe.id;
    try {
      await copyText(url.href);
      notify("Snippet link copied");
    } catch {
      notify("Could not copy the snippet link");
    }
  }
  return (
    <article className="builder" id="builder" aria-label="Snippet builder">
      <div className="builder-head">
        <div className="builder-kicker">
          <span className="small-dot" />
          {categories[recipe.category]?.[0]} <span className="slash">/</span>{" "}
          {lang}
        </div>
        <div className="recipe-title">
          <h2>{recipe.title}</h2>
          <button
            className={"icon-btn pin " + (pinned ? "active" : "")}
            aria-pressed={pinned}
            aria-label={pinned ? "Remove bookmark" : "Bookmark snippet"}
            onClick={() => togglePin(recipe.id)}
          >
            <Bookmark size={18} fill={pinned ? "currentColor" : "none"} />
          </button>
        </div>
        <p>{recipe.description}</p>
      </div>
      {fields.length > 0 && (
        <section className="inputs">
          <div className="section-line">
            <h3>
              <SlidersHorizontal size={15} /> Parameters
            </h3>
            <button
              className="text-btn"
              onClick={() => {
                const next = initialValues();
                setValues(next);
                onDraft(next, mode);
                setCopied(false);
                setTouched({});
              }}
            >
              <RotateCcw size={12} /> Reset
            </button>
          </div>
          {remoteEligible && (
            <div className="run-mode">
              <span>Run from</span>
              <div>
                {[
                  ["direct", "Server shell"],
                  ["ssh", "Local shell via SSH"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    aria-pressed={mode === value}
                    onClick={() => {
                      setMode(value);
                      onDraft(values, value);
                      setCopied(false);
                      setTouched({});
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="field-grid">
            {fields.map((f) => {
              const error = touched[f.key] && errors[f.key];
              const props = {
                id: "param-" + f.key,
                value: values[f.key] ?? "",
                onBlur: () => setTouched((v) => ({ ...v, [f.key]: true })),
                onChange: (e) => {
                  const next = { ...values, [f.key]: e.target.value };
                  setValues(next);
                  onDraft(next, mode);
                  setCopied(false);
                },
                required: !f.optional,
                "aria-invalid": !!error,
                "aria-describedby":
                  f.hint || error ? "help-" + f.key : undefined,
              };
              return (
                <div
                  key={f.key}
                  className={"field " + (f.type === "textarea" ? "wide" : "")}
                >
                  <label htmlFor={props.id}>
                    {f.label}
                    {f.optional && <small>Optional</small>}
                  </label>
                  {f.type === "select" ? (
                    <select {...props}>
                      {f.options.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea
                      {...props}
                      placeholder={f.placeholder}
                      rows={3}
                      spellCheck={false}
                    />
                  ) : (
                    <input
                      {...props}
                      type={f.type || "text"}
                      placeholder={f.placeholder}
                      autoCapitalize="none"
                      autoComplete="off"
                      spellCheck={false}
                    />
                  )}
                  {(error || f.hint) && (
                    <span
                      id={"help-" + f.key}
                      className={error ? "error" : "field-hint"}
                    >
                      {error || f.hint}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
      {recipe.caution && (
        <p className="advice caution">
          <AlertTriangle size={15} />
          {recipe.caution}
        </p>
      )}
      {recipe.note && (
        <p className="advice">
          <Info size={15} />
          {recipe.note}
        </p>
      )}
      <div className="output-wrap">
        <div className="output">
          <div className="output-bar">
            <span>
              {shell ? <Terminal size={15} /> : <FileCode2 size={15} />}{" "}
              {ready ? "Generated " + label : "Example " + label}
            </span>
            <span className="lang">{lang}</span>
          </div>
          <pre tabIndex={0}>
            <code>{code || "Complete the parameters to generate output."}</code>
          </pre>
          <div className="output-foot">
            <span className={"status " + (ready ? "ready" : "")}>
              <i />
              {ready ? "Ready to copy" : problem || "Complete the parameters"}
            </span>
            <button className="copy-btn" disabled={!ready} onClick={copy}>
              {copied ? <Check size={15} /> : <Copy size={15} />}{" "}
              {copied ? "Copied" : "Copy " + label}
            </button>
          </div>
        </div>
      </div>
      {ready && ["shell-public-ip", "shell-ip-details"].includes(recipe.id) && (
        <NetworkLookup
          key={recipe.id + values.address}
          address={values.address || ""}
          details={recipe.id === "shell-ip-details"}
        />
      )}
      <div className="builder-foot">
        {recipe.category === "personal" ? (
          <>
            <button className="text-btn" onClick={edit}>
              <Pencil size={14} /> Edit snippet
            </button>
            <button
              className="text-btn"
              onClick={() => {
                if (confirm) remove();
                else setConfirm(true);
              }}
            >
              <Trash2 size={14} />
              {confirm ? "Confirm delete" : "Delete"}
            </button>
          </>
        ) : (
          <button className="text-btn" onClick={share}>
            <Link2 size={14} /> Copy snippet link
          </button>
        )}
        {canSaveProfile && (
          <button className="text-btn" onClick={() => saveProfile(reusable)}>
            <FolderPlus size={14} />
            {profile ? "Update profile" : "Save values to profile"}
          </button>
        )}
      </div>
    </article>
  );
}
