import { q, sqlId } from "./format.mjs";
import {
  field,
  select,
  lines,
  port,
  pathValue,
  localPath,
} from "./platform-fields.mjs";

const database = field("database", "Database name", "app_db", {
  profileKey: "database",
});
const table = field("table", "Table name", "invoices");
const user = field("dbUser", "Database user", "app_user", {
  profileKey: "dbUser",
});
const host = field("dbHost", "Database host", "127.0.0.1", {
  profileKey: "dbHost",
  optional: true,
});
const connect = (v) =>
  "mysql --user=" +
  q(v.dbUser) +
  (v.dbHost ? " --host=" + q(v.dbHost) : "") +
  (v.port ? " --port=" + q(v.port) + " --protocol=TCP" : "") +
  (v.auth === "Prompt for password" ? " --password" : "") +
  (v.database ? " --database=" + q(v.database) : "");
const statement = (id, title, description, fields, build, extra = {}) => ({
  id: "sql-" + id,
  category: "sql",
  title,
  description,
  fields,
  build,
  lang: "sql",
  note: "Paste into the MySQL client or a SQL editor.",
  ...extra,
});
// Each row contributes exactly one quoted column name and one type declaration.
const numberType = String.raw`(?:(?:TINYINT|SMALLINT|MEDIUMINT|INT(?:EGER)?|BIGINT|BIT)(?:\(\d+\))?|DECIMAL(?:\(\d+(?:\s*,\s*\d+)?\))?|DOUBLE|FLOAT|BOOL(?:EAN)?)`;
const temporalType = String.raw`(?:DATE|YEAR|(?:DATETIME|TIMESTAMP|TIME)(?:\([0-6]\))?)`;
const quotedDefault = "'(?:[^'\\\\\\r\\n]|'')*'";
const choices = `(?:ENUM|SET)\\(\\s*${quotedDefault}(?:\\s*,\\s*${quotedDefault})*\\s*\\)`;
const textType = String.raw`(?:(?:VAR)?(?:CHAR|BINARY)\(\d+\)|(?:TINY|MEDIUM|LONG)?(?:TEXT|BLOB)|JSON)`;
const clock = String.raw`CURRENT_TIMESTAMP(?:\([0-6]?\))?`;
const modifiers = `(?:UNSIGNED|ZEROFILL|NOT NULL|NULL|AUTO_INCREMENT|UNIQUE(?: KEY)?|PRIMARY KEY|CHARACTER SET [a-z0-9_]+|COLLATE [a-z0-9_]+|DEFAULT (?:NULL|${clock}|TRUE|FALSE|[-+]?\\d+(?:\\.\\d+)?|${quotedDefault})|ON UPDATE ${clock})`;
const sqlSupport = new RegExp(
  `^(?:${numberType}|${temporalType}|${choices}|${textType})(?:\\s+${modifiers})*$`,
  "i",
);
const columnRows = (value) =>
  lines(value).map((line) => /^([A-Za-z_][A-Za-z0-9_$]*)\s+(.+)$/.exec(line));
const validColumns = (value) => {
  const rows = columnRows(value);
  if (!rows.length || rows.some((row) => !row || !sqlSupport.test(row[2])))
    return "Use one name and MySQL type per line, e.g. email VARCHAR(255) NOT NULL.";
  if (new Set(rows.map((row) => row[1].toLowerCase())).size !== rows.length)
    return "Give each column a unique name.";
  return "";
};
const createColumns = (value) =>
  columnRows(value)
    .filter(Boolean)
    .map((row) => "  " + sqlId(row[1]) + " " + row[2])
    .join(",\n");

const mysqlRecipes = [
  {
    id: "sql-connect",
    category: "sql",
    title: "Connect to MySQL",
    description: "Open a MySQL session using project connection settings.",
    fields: [
      user,
      host,
      port,
      { ...database, optional: true },
      select("auth", "Authentication", [
        "Prompt for password",
        "Configured credentials",
      ]),
    ],
    build: connect,
    tags: ["mysql", "mariadb", "login"],
  },
  {
    id: "sql-connect-socket",
    category: "sql",
    title: "Connect to MySQL through a socket",
    description:
      "Open a local MySQL session over an explicit Unix socket, including Local development installations.",
    fields: [
      user,
      field("socket", "Unix socket path", "/path/to/mysql.sock", {
        validate: pathValue,
      }),
      { ...database, optional: true },
      select("auth", "Authentication", [
        "Prompt for password",
        "Configured credentials",
      ]),
    ],
    build: (v) =>
      connect(v) + " --protocol=SOCKET --socket=" + localPath(v.socket),
    tags: ["local", "macos", "mysql", "mariadb"],
  },
  statement(
    "databases",
    "List databases",
    "Show databases visible to the current MySQL account.",
    [],
    () => "SHOW DATABASES;",
  ),
  statement(
    "create-database",
    "Create a database",
    "Create a schema with utf8mb4 support.",
    [
      database,
      select("existing", "If the database already exists", [
        "Keep existing",
        "Report an error",
      ]),
    ],
    (v) =>
      `CREATE DATABASE ${v.existing === "Keep existing" ? "IF NOT EXISTS " : ""}${sqlId(v.database)} CHARACTER SET utf8mb4;`,
  ),
  statement(
    "use",
    "Select a database",
    "Choose the active schema for the current MySQL session.",
    [database],
    (v) => `USE ${sqlId(v.database)};`,
  ),
  statement(
    "drop-database",
    "Drop a database",
    "Delete a named schema.",
    [database],
    (v) => `DROP DATABASE ${sqlId(v.database)};`,
    {
      caution: "Permanently deletes every table and all data in this database.",
    },
  ),
  statement(
    "tables",
    "List tables",
    "Show tables in the current or a specified schema.",
    [{ ...database, optional: true }],
    (v) =>
      "SHOW TABLES" + (v.database ? " FROM " + sqlId(v.database) : "") + ";",
  ),
  statement(
    "describe",
    "Describe a table",
    "Inspect columns, defaults and keys in the active schema.",
    [table],
    (v) => `DESCRIBE ${sqlId(v.table)};`,
  ),
  statement(
    "create-table",
    "Create a table",
    "Define named columns with MySQL types, nullability and keys.",
    [
      table,
      field(
        "columns",
        "Column definitions",
        "id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY\nemail VARCHAR(255) NOT NULL",
        {
          type: "textarea",
          default: "id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY",
          hint: "One column per line. Supports common types and modifiers, including DECIMAL(10,2), NOT NULL and PRIMARY KEY.",
          validate: validColumns,
        },
      ),
    ],
    (v) => `CREATE TABLE ${sqlId(v.table)} (\n${createColumns(v.columns)}\n);`,
  ),
  statement(
    "drop-table",
    "Drop a table",
    "Remove one table from the active database.",
    [table],
    (v) => `DROP TABLE ${sqlId(v.table)};`,
    { caution: "Permanently deletes the table and all its rows." },
  ),
  statement(
    "truncate",
    "Empty a table",
    "Remove all rows and reset the auto-increment counter.",
    [table],
    (v) => `TRUNCATE TABLE ${sqlId(v.table)};`,
    { caution: "This DDL operation cannot be rolled back in MySQL." },
  ),
  statement(
    "show-create",
    "Show table definition",
    "Copy the exact CREATE TABLE statement, including indexes.",
    [table],
    (v) => `SHOW CREATE TABLE ${sqlId(v.table)};`,
  ),
  statement(
    "indexes",
    "List table indexes",
    "Inspect index order, column coverage and uniqueness.",
    [table],
    (v) => `SHOW INDEX FROM ${sqlId(v.table)};`,
  ),
  statement(
    "local-password",
    "Remove a local development account password",
    "Target one localhost-only MySQL development account.",
    [
      {
        ...user,
        validate: (v) =>
          /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(v) && v.toLowerCase() !== "root"
            ? ""
            : "Enter a named, non-root development user.",
      },
    ],
    (v) => `ALTER USER '${v.dbUser}'@'localhost' IDENTIFIED BY '';`,
    {
      caution:
        "This gives the local account an empty password. Use only in an isolated development database. Your server’s password policy may reject the change.",
    },
  ),
];

export default mysqlRecipes;
