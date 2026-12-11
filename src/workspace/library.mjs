import { q } from "../catalog/format.mjs";

export const categories = {
  server: [
    "Server & SSH",
    "Connect to a host, transfer files and manage server tasks.",
  ],
  git: ["Git", "Work with repositories, branches and changes."],
  wordpress: ["WordPress", "Manage WordPress sites with WP-CLI."],
  sql: ["SQL", "Connect to MySQL and manage databases and tables."],
  shell: ["Shell", "Work with your terminal, network and shell configuration."],
  cloud: ["Cloud", "Manage cloud resources with AWS and Azure commands."],
  composer: ["Composer", "Install, update and inspect PHP packages."],
  lando: ["Lando", "Configure and run local development environments."],
  herd: ["Laravel Herd", "Manage local development services."],
  nova: ["Laravel Nova", "Configure resources, fields and queries."],
  inertia: ["Inertia", "Build page visits, reloads and form actions."],
  saved: ["Saved snippets", "Your bookmarked commands and code snippets."],
  recent: [
    "Recently copied",
    "Return to the snippets you have copied on this device.",
  ],
  personal: [
    "My snippets",
    "Create and manage your own reusable command templates.",
  ],
};

export const profileGroups = {
  Connection: {
    host: "SSH host",
    user: "SSH user",
    port: "SSH port",
    keyPath: "Identity file",
  },
  Project: {
    localPath: "Local path",
    remotePath: "Remote path",
    branch: "Git branch",
    wpPath: "WordPress path",
  },
  Database: {
    dbHost: "Database host",
    dbUser: "Database user",
    database: "Database name",
  },
  Cloud: { awsProfile: "AWS profile", subscription: "Azure subscription" },
};

export function defaults(recipe, profile = {}) {
  return Object.fromEntries(
    (recipe.fields || []).map((field) => [
      field.key,
      (field.type !== "password" &&
        field.profileKey &&
        profile[field.profileKey]) ||
        (field.default ?? (field.type === "select" ? field.options[0] : "")),
    ]),
  );
}

export function fieldError(field, value) {
  const text = String(value ?? "");
  if (!text.trim()) return field.optional ? "" : "Required";
  if (text.includes("\0") || (field.type !== "textarea" && /[\r\n]/.test(text)))
    return "Use a single line of text.";
  if (field.type === "select" && !field.options.includes(text))
    return "Choose an available option.";
  return field.validate?.(text) || "";
}

export function prepare(recipe, values) {
  const errors = {};
  for (const field of recipe.fields || []) {
    const error = fieldError(field, values[field.key]);
    if (error) errors[field.key] = error;
  }
  if (Object.keys(errors).length) return { output: "", errors };
  try {
    const problem = recipe.validate?.(values);
    if (problem) return { output: "", errors, problem };
    return { output: recipe.build(values), errors };
  } catch (error) {
    return {
      output: "",
      errors,
      problem: error.message || "Check the values and try again.",
    };
  }
}

export function example(recipe, values = {}) {
  const sample = { ...defaults(recipe), ...values };
  for (const field of recipe.fields || []) {
    if (!sample[field.key] && !field.optional)
      sample[field.key] = field.placeholder || field.key;
  }
  try {
    return String(recipe.build(sample) || "");
  } catch {
    return "";
  }
}

export function searchLibrary(recipes, query) {
  const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return recipes
    .map((recipe) => {
      const title = recipe.title.toLowerCase();
      const keywords = [
        recipe.category,
        categories[recipe.category]?.[0],
        ...(recipe.tags || []),
      ]
        .join(" ")
        .toLowerCase();
      const text = [
        recipe.id,
        recipe.description,
        ...(recipe.fields || []).map((f) => f.label),
        example(recipe),
      ]
        .join(" ")
        .toLowerCase();
      const matches = tokens.map((t) =>
        title.includes(t)
          ? 5
          : keywords.includes(t)
            ? 3
            : text.includes(t)
              ? 1
              : 0,
      );
      return {
        recipe,
        score: matches.every(Boolean) ? matches.reduce((a, b) => a + b, 0) : -1,
      };
    })
    .filter((r) => r.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.recipe);
}

const tokenPattern = /\{\{([a-zA-Z][a-zA-Z0-9_]*)\}\}/g;
export function templateKeys(template) {
  return [...new Set(Array.from(template.matchAll(tokenPattern), (m) => m[1]))];
}
export function customRecipe(item) {
  return {
    id: item.id,
    category: "personal",
    title: item.title,
    description: item.description || "Personal shell command.",
    fields: templateKeys(item.template).map((key) => ({
      key,
      label: key.replaceAll("_", " "),
    })),
    build: (values) =>
      item.template.replace(tokenPattern, (_, key) => q(values[key])),
  };
}

export const emptyLibrary = {
  version: 1,
  pins: [],
  recent: [],
  custom: [],
  profiles: [],
  active: "",
};
export const storeKey = "dev-snippets.workspace.v1";
export function readLibrary(raw) {
  try {
    const data = JSON.parse(raw);
    if (!data || data.version !== 1) return emptyLibrary;
    const ids = (key) =>
      Array.isArray(data[key])
        ? data[key].filter((x) => typeof x === "string")
        : [];
    const custom = (Array.isArray(data.custom) ? data.custom : []).filter(
      (x) =>
        x &&
        typeof x.id === "string" &&
        x.id.startsWith("custom-") &&
        typeof x.title === "string" &&
        typeof x.template === "string" &&
        (!x.description || typeof x.description === "string"),
    );
    const profiles = (Array.isArray(data.profiles) ? data.profiles : []).filter(
      (x) =>
        x &&
        typeof x.id === "string" &&
        typeof x.name === "string" &&
        x.values &&
        typeof x.values === "object",
    );
    return {
      version: 1,
      pins: ids("pins"),
      recent: ids("recent").slice(0, 30),
      custom,
      profiles,
      active: profiles.some((x) => x.id === data.active) ? data.active : "",
    };
  } catch {
    return emptyLibrary;
  }
}
