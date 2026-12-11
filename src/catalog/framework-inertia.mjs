const choice = (key, label, options) => ({
  key,
  label,
  type: "select",
  options,
  default: options[0],
});
const adapter = choice("adapter", "Client adapter", [
  "Vue 3",
  "React",
  "Svelte",
]);
const adapterName = { "Vue 3": "vue3", React: "react", Svelte: "svelte" };
const importRouter = (v) =>
  "import { router } from " +
  JSON.stringify("@inertiajs/" + (adapterName[v.adapter] || "vue3")) +
  ";\n\n";
const keys = (text) =>
  String(text || "")
    .split(",")
    .map((key) => key.trim())
    .filter(Boolean);
const propKeys = {
  key: "props",
  label: "Prop names",
  placeholder: "users, filters",
  optional: true,
  hint: "Use server-side page prop keys, separated by commas.",
};
const route = {
  key: "url",
  label: "Application path",
  placeholder: "/users",
  validate: (v) =>
    /^\/(?![/\\])[^\\\r\n]*$/.test(v)
      ? ""
      : "Enter a same-site path beginning with one slash.",
};
const jsonObject = (raw) => {
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === "object" && !Array.isArray(obj) ? obj : null;
  } catch {
    return null;
  }
};
export default [
  {
    id: "inertia-reload",
    title: "Reload current page props",
    description:
      "Re-fetch the current page or selected props while keeping scroll position and component state.",
    fields: [
      adapter,
      propKeys,
      choice("filter", "Apply prop list", [
        "Only listed props",
        "Except listed props",
      ]),
    ],
    note: "Partial reloads reuse the same Inertia page component. Set prop names to resources or resource if your server returns those keys.",
    build: (v) =>
      importRouter(v) +
      "router.reload(" +
      (keys(v.props).length
        ? "{ " +
          (v.filter === "Except listed props" ? "except" : "only") +
          ": " +
          JSON.stringify(keys(v.props)) +
          " }"
        : "") +
      ");",
  },
  {
    id: "inertia-visit",
    title: "Visit a route with Inertia",
    description:
      "Build a visit with a request body, HTTP method and navigation options.",
    fields: [
      adapter,
      route,
      choice("method", "HTTP method", [
        "get",
        "post",
        "put",
        "patch",
        "delete",
      ]),
      {
        key: "payload",
        label: "Request data (JSON)",
        type: "textarea",
        optional: true,
        placeholder: '{"page": 2}',
        validate: (v) =>
          jsonObject(v)
            ? ""
            : 'Enter a valid JSON object, such as {"page": 2}.',
      },
      choice("scroll", "Scroll position", ["Reset", "Preserve"]),
      choice("state", "Component state", ["Reset", "Preserve"]),
      choice("history", "History", ["Push", "Replace"]),
      propKeys,
      choice("filter", "Apply prop list", [
        "Only listed props",
        "Except listed props",
      ]),
    ],
    build: (v) => {
      const options = {
        method: v.method || "get",
        data: jsonObject(v.payload) || {},
        preserveScroll: v.scroll === "Preserve",
        preserveState: v.state === "Preserve",
        replace: v.history === "Replace",
      };
      if (keys(v.props).length)
        options[v.filter === "Except listed props" ? "except" : "only"] = keys(
          v.props,
        );
      return (
        importRouter(v) +
        "router.visit(" +
        JSON.stringify(v.url || "") +
        ", " +
        JSON.stringify(options, null, 2) +
        ");"
      );
    },
  },
  {
    id: "inertia-refresh-nova",
    title: "Refresh a Nova resource index",
    description:
      "Refresh records on a mounted Nova index or lens after a custom component changes data.",
    tags: ["resource list", "Nova"],
    note: "Use inside a Nova 5 custom component after its request succeeds.",
    build: () => "Nova.$emit('refresh-resources');",
  },
  {
    id: "inertia-hard-refresh",
    title: "Refresh the entire browser page",
    description:
      "Reload the document and all mounted fields, including a Nova resource detail view.",
    tags: ["refresh resource fields", "full refresh"],
    build: () => "window.location.reload();",
  },
  {
    id: "inertia-back",
    title: "Go back to the previous page",
    description:
      "Return to the previous history entry from a client-side navigation handler.",
    build: () => "window.history.back();",
  },
].map((r) => ({ category: "inertia", lang: "javascript", ...r }));
