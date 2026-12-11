/** Quote an individual POSIX shell argument, including embedded apostrophes. */
export function q(value) {
  return "'" + String(value ?? "").replaceAll("'", "'\\''") + "'";
}

/** MySQL identifier, distinct from a string value. */
export function sqlId(value) {
  return "`" + String(value ?? "").replaceAll("`", "``") + "`";
}
