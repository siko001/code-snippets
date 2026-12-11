import { q } from "./format.mjs";

export const field = (key, label, placeholder = "", extra = {}) => ({
  key,
  label,
  placeholder,
  type: "text",
  ...extra,
});
export const select = (key, label, options) => ({
  key,
  label,
  type: "select",
  options,
  default: options[0],
});
export const recipe =
  (category) =>
  (id, title, description, fields, build, extra = {}) => ({
    id: category + "-" + id,
    category,
    title,
    description,
    fields,
    build,
    ...extra,
  });
export const match = (pattern, error) => (value) =>
  !value || pattern.test(value) ? "" : error;
export const portField = (
  key = "port",
  label = "SSH port",
  defaultPort = "22",
) => ({
  ...field(key, label, defaultPort),
  type: "number",
  default: defaultPort,
  validate: (value) =>
    /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 65535
      ? ""
      : "Use a port from 1 to 65535.",
});
export const pathField = (key, label, placeholder, extra = {}) =>
  field(key, label, placeholder, {
    validate: (value) =>
      !/[\x00-\x1f\x7f]/.test(value)
        ? ""
        : "Use one path with no control characters.",
    ...extra,
  });

// Keep the entered path literal while allowing the familiar ~/ prefix in local shells.
export function localPath(value) {
  if (value === "~") return '"$HOME"';
  if (value.startsWith("~/")) return '"$HOME"/' + q(value.slice(2));
  if (value.startsWith("-")) return q("./" + value);
  return q(value);
}

export const identifier = match(
  /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/,
  "Use letters, numbers, periods, underscores or hyphens.",
);
export const hostField = field("host", "SSH host", "app.example.com", {
  profileKey: "host",
  hint: "Use a DNS name, SSH config alias, IPv4 address or bracketed IPv6 address.",
  validate: (value) => {
    if (!value) return "";
    if (value.startsWith("[") && value.endsWith("]")) {
      try {
        return new URL("http://" + value).hostname.startsWith("[")
          ? ""
          : "Check the IPv6 address.";
      } catch {
        return "Check the IPv6 address.";
      }
    }
    return /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(value)
      ? ""
      : "Enter a host without a username, scheme or port.";
  },
});
export const sshUser = field("user", "SSH username", "deploy", {
  optional: true,
  profileKey: "user",
  validate: identifier,
  hint: "Leave blank to use your SSH config or current username.",
});
