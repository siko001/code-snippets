export { localPath } from "./ops-fields.mjs";

export const field = (key, label, placeholder, settings = {}) => ({
  key,
  label,
  placeholder,
  ...settings,
});
export const select = (key, label, options) => ({
  key,
  label,
  type: "select",
  options,
  default: options[0],
});
export const optional = { optional: true };
export const matches = (pattern, message) => (value) =>
  pattern.test(value) ? "" : message;
export const word = matches(
  /^[A-Za-z0-9_][A-Za-z0-9._-]*$/,
  "Use letters, numbers, underscores, dots or hyphens.",
);
export const pathValue = matches(
  /^(?!~[^/])[^\r\n\x00]+$/,
  "Use a file path, such as ~/backups/site.sql or ./site.sql.",
);
export const positive = matches(/^[1-9]\d*$/, "Enter a positive whole number.");
export const portValue = (value) =>
  positive(value) ||
  (Number(value) > 65535 ? "Use a port between 1 and 65535." : "");
export const csv = (value) =>
  String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
export const lines = (value) =>
  String(value || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
export const columnList = matches(
  /^\s*[A-Za-z0-9_]+(?:\s*,\s*[A-Za-z0-9_]+)*\s*$/,
  "Separate table or column names with commas.",
);
export const textList = (key, label, hint) =>
  field(key, label, "", { type: "textarea", optional: true, hint });
export const outputFormat = select("format", "Output format", [
  "table",
  "json",
  "csv",
  "yaml",
]);
export const port = field("port", "Port", "3306", {
  optional: true,
  validate: portValue,
});
