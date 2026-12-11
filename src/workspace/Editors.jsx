"use client";
import { useEffect, useRef, useState } from "react";
import { X, Plus, Trash2, FolderOpen, Braces, Save } from "lucide-react";
import { profileGroups, templateKeys } from "./library.mjs";

export function Dialog({ title, icon: Icon, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-head">
          <span className="mini-icon">
            <Icon size={20} />
          </span>
          <h2 id="dialog-title">{title}</h2>
          <button
            className="icon-btn push"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function ProfileDialog({ data, save, close, seed }) {
  const current = data.profiles.find((p) => p.id === data.active);
  const [id, setId] = useState(current?.id || "");
  const [name, setName] = useState(current?.name || "");
  const [values, setValues] = useState({ ...current?.values, ...seed });
  const [confirm, setConfirm] = useState(false);
  function choose(p) {
    setId(p?.id || "");
    setName(p?.name || "");
    setValues(p?.values || {});
    setConfirm(false);
  }
  function submit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    const key = id || crypto.randomUUID();
    const entry = { id: key, name: name.trim(), values };
    save((prev) => ({
      ...prev,
      profiles: [...prev.profiles.filter((p) => p.id !== key), entry],
      active: key,
    }));
    close();
  }
  return (
    <Dialog title="Project profiles" icon={FolderOpen} onClose={close}>
      <p className="dialog-intro">
        Save connection details on this device to prefill the commands you use
        for a project.
      </p>
      <div className="profile-tabs">
        {data.profiles.map((p) => (
          <button
            key={p.id}
            onClick={() => choose(p)}
            aria-pressed={p.id === id}
          >
            {p.name}
          </button>
        ))}
        <button onClick={() => choose(null)} aria-pressed={!id}>
          <Plus size={14} /> New profile
        </button>
      </div>
      <form onSubmit={submit}>
        <label className="field">
          Project name
          <input
            autoComplete="off"
            required
            maxLength={70}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Portfolio staging"
          />
        </label>
        {Object.entries(profileGroups).map(([group, fields], idx) => (
          <details key={group} open={idx === 0 || undefined}>
            <summary>{group}</summary>
            <div className="field-grid">
              {Object.entries(fields).map(([key, label]) => (
                <label key={key} className="field">
                  {label}
                  <input
                    autoComplete="off"
                    maxLength={500}
                    placeholder={
                      key === "host"
                        ? "staging.example.com"
                        : key === "keyPath"
                          ? "Path to your key file"
                          : undefined
                    }
                    value={values[key] || ""}
                    onChange={(e) =>
                      setValues({ ...values, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
            </div>
          </details>
        ))}
        <div className="dialog-actions">
          {id && (
            <button
              type="button"
              className="danger-btn"
              onClick={() => {
                if (!confirm) {
                  setConfirm(true);
                  return;
                }
                save((prev) => ({
                  ...prev,
                  profiles: prev.profiles.filter((p) => p.id !== id),
                  active: prev.active === id ? "" : prev.active,
                }));
                close();
              }}
            >
              <Trash2 size={15} />
              {confirm ? "Confirm delete" : "Delete"}
            </button>
          )}
          {data.active && (
            <button
              type="button"
              className="neutral-btn"
              onClick={() => {
                save((prev) => ({ ...prev, active: "" }));
                close();
              }}
            >
              Use no profile
            </button>
          )}
          <button className="solid-btn push" type="submit">
            <Save size={16} /> Save &amp; use
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function SnippetDialog({ item, save, close }) {
  const [title, setTitle] = useState(item?.title || "");
  const [description, setDescription] = useState(item?.description || "");
  const [template, setTemplate] = useState(item?.template || "");
  const [problem, setProblem] = useState("");
  function submit(e) {
    e.preventDefault();
    if (!title.trim() || !template.trim()) {
      setProblem("Add a name and a command template.");
      return;
    }
    if (
      /\{\{|\}\}/.test(template.replace(/\{\{[a-zA-Z][a-zA-Z0-9_]*\}\}/g, ""))
    ) {
      setProblem(
        "Use {{name}} for a parameter. Names may contain letters, numbers and underscores.",
      );
      return;
    }
    save({
      id: item?.id || "custom-" + crypto.randomUUID(),
      title: title.trim(),
      description: description.trim(),
      template: template.trim(),
    });
  }
  return (
    <Dialog
      title={item ? "Edit snippet" : "New personal snippet"}
      icon={Braces}
      onClose={close}
    >
      <p className="dialog-intro">
        Use <code>{"{{name}}"}</code> for a value you’ll enter later. Each value
        becomes one quoted shell argument. Keep credentials out of saved
        templates.
      </p>
      <form onSubmit={submit}>
        <label className="field">
          Name
          <input
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={90}
            placeholder="e.g. Tail a project log"
          />
        </label>
        <label className="field">
          Description <small>Optional</small>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={250}
          />
        </label>
        <label className="field">
          Shell template
          <textarea
            className="mono"
            rows={5}
            required
            spellCheck={false}
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            placeholder={"tail -n 100 -- {{log_path}}"}
          />
        </label>
        {templateKeys(template).length > 0 && (
          <p className="dialog-intro">
            Input fields · {templateKeys(template).join(", ")}
          </p>
        )}
        {problem && <p className="error">{problem}</p>}
        <div className="dialog-actions">
          <button type="button" className="neutral-btn" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="solid-btn">
            <Save size={16} /> Save snippet
          </button>
        </div>
      </form>
    </Dialog>
  );
}
