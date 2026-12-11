import { q } from "./format.mjs";
import {
  field,
  select,
  matches,
  word,
  pathValue,
  localPath,
  positive,
  csv,
  lines,
  columnList,
  textList,
  outputFormat,
} from "./platform-fields.mjs";

const path = field("wpPath", "WordPress path", "/srv/www/site", {
  optional: true,
  profileKey: "wpPath",
  validate: pathValue,
  hint: "Leave blank when running in the WordPress directory.",
});
const invoke = (v) => "wp" + (v.wpPath ? ` --path=${localPath(v.wpPath)}` : "");
const wp = (id, title, description, fields, build, extra = {}) => ({
  id: "wp-" + id,
  category: "wordpress",
  title,
  description,
  fields: [...fields, path],
  build: (v) => build(v, invoke(v)),
  ...extra,
});
const simple = (id, title, description, args, extra) =>
  wp(id, title, description, [], (_, w) => w + " " + args, extra);
const list = (id, title, description, command) =>
  wp(
    id,
    title,
    description,
    [outputFormat],
    (v, w) => `${w} ${command} --format=${v.format}`,
  );
const yesNo = (key, label) => select(key, label, ["No", "Yes"]);
const account = field("account", "User login or ID", "alex", {
  validate: matches(/^[^\s-][^\s]*$/, "Enter one login or ID."),
});
const role = field("role", "Role slug", "editor", {
  default: "subscriber",
  validate: word,
  hint: "Use an installed role such as editor, administrator or a custom role slug.",
});
const username = field("username", "Username", "alex", {
  validate: matches(
    /^[A-Za-z0-9._][A-Za-z0-9._-]*$/,
    "Use a login without spaces or a leading hyphen.",
  ),
});
const email = field("email", "Email address", "alex@example.com", {
  validate: matches(
    /^[^\s@-][^\s@]*@[^\s@]+\.[^\s@]+$/,
    "Enter a complete email address.",
  ),
});
const choosePass = select("passwordMode", "Password", [
  "Generate automatically",
  "Supply at the terminal",
]);
const skipEmail = yesNo("skipEmail", "Skip notification email");
const noticeFlag = (v) => (v.skipEmail === "Yes" ? " --skip-email" : "");
const passFlag = (v) =>
  v.passwordMode === "Supply at the terminal" ? " --prompt=user_pass" : "";
const slugList = (value) =>
  csv(value).length && csv(value).every((s) => !word(s))
    ? ""
    : "Enter one or more plugin slugs, separated by commas.";
const plugins = field(
  "plugins",
  "Plugin slugs",
  "woocommerce, classic-editor",
  { validate: slugList },
);
const pluginArgs = (v) => csv(v.plugins).map(q).join(" ");
const network = yesNo("network", "Network-wide (multisite)");
const networkFlag = (v) => (v.network === "Yes" ? " --network" : "");
const skip = field("skip", "Skip loading these plugins", "broken-plugin", {
  optional: true,
  validate: slugList,
  hint: "Optional comma-separated slugs. Must-use plugins still load.",
});
const skipFlag = (v) =>
  v.skip ? ` --skip-plugins=${q(csv(v.skip).join(","))}` : "";
const bulkExclude = field(
  "excludePlugins",
  "Exclude from action",
  "woocommerce, classic-editor",
  {
    optional: true,
    validate: slugList,
    hint: "Skip these plugins when applying the bulk action.",
  },
);
const pluginOps = [];
for (const [action, title, detail] of [
  ["activate", "Activate", "Make the selected plugins active."],
  ["deactivate", "Deactivate", "Stop the selected plugins."],
  ["toggle", "Toggle", "Reverse each selected plugin’s activation state."],
  ["update", "Update", "Install available plugin updates."],
  ["delete", "Delete", "Remove the selected plugins from disk."],
]) {
  const net = ["activate", "deactivate", "toggle"].includes(action);
  const caution =
    action === "delete"
      ? {
          caution:
            "Deletes plugin files. Confirm the slugs and keep a recoverable copy.",
        }
      : {};
  pluginOps.push(
    wp(
      "plugin-" + action,
      title + " selected plugins",
      detail,
      [plugins, ...(net ? [network] : []), skip],
      (v, w) =>
        `${w} plugin ${action} ${pluginArgs(v)}${net ? networkFlag(v) : ""}${skipFlag(v)}`,
      caution,
    ),
  );
  if (action === "toggle") continue;
  pluginOps.push(
    wp(
      "plugin-" + action + "-all",
      title + " all plugins",
      detail.replace("selected plugins", "installed plugins"),
      [...(net ? [network] : []), bulkExclude, skip],
      (v, w) =>
        `${w} plugin ${action} --all${net ? networkFlag(v) : ""}${v.excludePlugins ? " --exclude=" + q(csv(v.excludePlugins).join(",")) : ""}${skipFlag(v)}`,
      {
        caution: `This applies to all installed plugins on the chosen installation.${action === "delete" ? " Deletes plugin files." : ""}`,
      },
    ),
  );
}

const searchFields = [
  field("search", "Find", "https://old.example.com", {
    validate: matches(
      /^[^-]/,
      "Find text cannot start with a CLI option prefix.",
    ),
  }),
  field("replacement", "Replace with", "https://new.example.com", {
    optional: true,
    hint: "Leave empty to remove matching text.",
    validate: matches(
      /^[^-]/,
      "Replacement text cannot start with a CLI option prefix.",
    ),
  }),
  select("scope", "Table scope", [
    "Current site",
    "Multisite network",
    "All tables with prefix",
    "Entire database",
  ]),
  select("mode", "Match mode", ["Literal", "Regular expression"]),
  field("flags", "Regex flags", "i", {
    optional: true,
    validate: matches(
      /^[imsxuADSUXJ]+$/,
      "Enter valid PHP pattern modifiers, e.g. i.",
    ),
  }),
  field("excludeColumns", "Skip columns", "guid, user_pass", {
    default: "guid",
    optional: true,
    validate: columnList,
  }),
  field("includeColumns", "Include only columns", "post_content, post_title", {
    optional: true,
    validate: columnList,
  }),
  yesNo("precise", "Force PHP processing"),
];
const replaceCommand = (dry) => (v, w) => {
  const scopes = {
    "Multisite network": " --network",
    "All tables with prefix": " --all-tables-with-prefix",
    "Entire database": " --all-tables",
  };
  return (
    `${w} search-replace ${q(v.search)} ${q(v.replacement || "")}` +
    (dry ? " --dry-run" : "") +
    (scopes[v.scope] || "") +
    (v.precise === "Yes" ? " --precise" : "") +
    (v.mode === "Regular expression"
      ? " --regex" + (v.flags ? " --regex-flags=" + q(v.flags) : "")
      : "") +
    (v.excludeColumns
      ? " --skip-columns=" + q(csv(v.excludeColumns).join(","))
      : "") +
    (v.includeColumns
      ? " --include-columns=" + q(csv(v.includeColumns).join(","))
      : "")
  );
};
const dumpPath = field("file", "SQL file path", "/backups/site.sql", {
  validate: pathValue,
  hint: "Enter a path on the machine where WP-CLI runs.",
});
const compressed = yesNo("gzip", "Compress export with gzip");
const excludeTables = field(
  "exclude",
  "Exclude tables",
  "wp_sessions, wp_logs",
  {
    optional: true,
    validate: columnList,
    hint: "Enter full table names, including the actual prefix.",
  },
);
const hook = field("hook", "Hook name", "send_daily_report", {
  validate: word,
});
const profileFields = {
  "Email address": "user_email",
  "Display name": "display_name",
  "First name": "first_name",
  "Last name": "last_name",
  "Site URL": "user_url",
  Biography: "description",
};
const fileLines = (value) =>
  lines(value).length &&
  lines(value).every(
    (s) =>
      /^(?:[\w.-]+\/)*[\w.-]+\.php$/i.test(s) && !s.split("/").includes(".."),
  )
    ? ""
    : "Enter one plugin file per line, e.g. my-plugin/main.php.";
const manageComment =
  "Place in a project-specific must-use plugin. These plugins disappear from update reporting, so maintain them separately.";

const wordpressRecipes = [
  wp(
    "create-user",
    "Create a WordPress user",
    "Create an account with the selected role. WP-CLI can prompt for a password.",
    [
      username,
      email,
      role,
      choosePass,
      yesNo("sendEmail", "Send account email"),
    ],
    (v, w) =>
      `${w} user create ${q(v.username)} ${q(v.email)} --role=${q(v.role)}${passFlag(v)}${v.sendEmail === "Yes" ? " --send-email" : ""}`,
  ),
  wp(
    "create-users",
    "Create multiple WordPress users",
    "Create numbered logins and matching email addresses using a common prefix.",
    [
      field("prefix", "Login prefix", "tester", { validate: word }),
      field("domain", "Email domain", "example.com", {
        validate: matches(
          /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}$/i,
          "Enter the domain only.",
        ),
      }),
      field("count", "Number of users", "3", {
        type: "number",
        validate: positive,
      }),
      role,
      choosePass,
    ],
    (v, w) =>
      `(\n  i=1\n  while [ "$i" -le ${q(v.count)} ]; do\n    login=${q(v.prefix)}"$i"\n    ${w} user create "$login" "\${login}@"${q(v.domain)} --role=${q(v.role)}${passFlag(v)} || exit 1\n    i=$((i + 1))\n  done\n)`,
    {
      note: "Each account gets a generated password by default. Terminal prompts let you supply a password individually. Stops at the first failed creation.",
    },
  ),
  wp(
    "import-users",
    "Import WordPress users from CSV",
    "Create users from an existing CSV, with individual usernames, emails and roles.",
    [
      field("file", "CSV path", "~/backups/users.csv", {
        validate: pathValue,
        hint: "CSV headers can include user_login, user_email, role and display_name.",
      }),
      select("existing", "Existing accounts", [
        "Skip existing users",
        "Update matched users",
      ]),
      yesNo("notify", "Send account email to new users"),
    ],
    (v, w) =>
      w +
      " user import-csv " +
      localPath(v.file) +
      (v.existing === "Skip existing users" ? " --skip-update" : "") +
      (v.notify === "Yes" ? " --send-email" : ""),
    {
      tags: ["batch", "bulk", "accounts"],
      note: "WP-CLI matches existing users by email address or login.",
    },
  ),
  wp(
    "update-user",
    "Update a user profile",
    "Update a profile field by login or user ID.",
    [
      account,
      select("property", "Field", Object.keys(profileFields)),
      field("value", "New value", "Alex"),
      skipEmail,
    ],
    (v, w) =>
      `${w} user update ${q(v.account)} --${profileFields[v.property]}=${q(v.value)}${noticeFlag(v)}`,
  ),
  wp(
    "set-role",
    "Change a user role",
    "Assign an installed role to one account.",
    [account, role],
    (v, w) => `${w} user set-role ${q(v.account)} ${q(v.role)}`,
  ),
  wp(
    "password",
    "Reset a WordPress password",
    "Choose a generated password or enter the new password at the terminal.",
    [account, choosePass, skipEmail],
    (v, w) =>
      v.passwordMode === "Supply at the terminal"
        ? `${w} user update ${q(v.account)} --prompt=user_pass${noticeFlag(v)}`
        : `${w} user reset-password ${q(v.account)}${noticeFlag(v)}${v.skipEmail === "Yes" ? " --show-password" : ""}`,
  ),
  list(
    "user-list",
    "List WordPress users",
    "Inspect accounts, roles and IDs.",
    "user list",
  ),
  wp(
    "replace-preview",
    "Preview a search and replace",
    "Count matches, including serialized WordPress data, before a migration.",
    searchFields,
    replaceCommand(true),
    { tags: ["migration", "url", "domain", "dry run"] },
  ),
  wp(
    "replace",
    "Apply a search and replace",
    "Replace matching values in the selected database scope.",
    searchFields,
    replaceCommand(false),
    {
      caution:
        "Changes database content. Preview the same values and export a backup first.",
      tags: ["migration", "url", "domain"],
    },
  ),
  wp(
    "db-export",
    "Export the WordPress database",
    "Save a SQL dump and optionally compress it or exclude tables.",
    [
      {
        ...dumpPath,
        hint: "Use a .sql output path; gzip adds .gz after a successful export.",
        validate: (v) =>
          pathValue(v) ||
          (/\.gz$/i.test(v)
            ? "Enter the SQL filename without .gz and choose gzip below."
            : ""),
      },
      compressed,
      excludeTables,
    ],
    (v, w) =>
      `${w} db export ${localPath(v.file)} --single-transaction --quick${v.exclude ? " --exclude_tables=" + q(csv(v.exclude).join(",")) : ""}${v.gzip === "Yes" ? " && gzip -- " + localPath(v.file) : ""}`,
  ),
  wp(
    "db-import",
    "Import a WordPress SQL dump",
    "Restore a .sql or .sql.gz file into the site database.",
    [
      dumpPath,
      select("backup", "Before import", [
        "Export a backup",
        "Use existing backup",
      ]),
      yesNo("reset", "Reset database before import"),
    ],
    (v, w) => {
      const input = localPath(v.file);
      const gzipped = /\.gz$/i.test(v.file);
      const commands = ["test -s " + input];
      if (gzipped) {
        commands.push(
          "tmp=$(mktemp)",
          `trap 'rm -f -- "$tmp"' 0`,
          "gzip -dc -- " + input + ' > "$tmp"',
          'test -s "$tmp"',
        );
      }
      if (v.backup === "Export a backup") {
        commands.push(
          `${w} db export "before-import-$(date +%Y%m%d-%H%M%S)-$$.sql"`,
        );
      }
      if (v.reset === "Yes") commands.push(w + " db reset --yes");
      commands.push(w + " db import " + (gzipped ? '"$tmp"' : input));
      return gzipped
        ? "(\n  " + commands.join(" &&\n  ") + "\n)"
        : commands.join(" &&\n");
    },
    {
      caution:
        "The dump can replace data. Resetting first removes every existing table in this database.",
    },
  ),
  simple(
    "db-check",
    "Check database tables",
    "Check tables using the database credentials in wp-config.php.",
    "db check",
  ),
  list(
    "plugins",
    "List installed plugins",
    "View plugin versions, activation state and available updates.",
    "plugin list",
  ),
  ...pluginOps,
  wp(
    "plugin-reinstall",
    "Reinstall plugin files",
    "Download fresh files for one or more WordPress.org plugins.",
    [plugins, skip],
    (v, w) => w + " plugin install " + pluginArgs(v) + " --force" + skipFlag(v),
    {
      caution:
        "Replaces the installed files and any local edits with the WordPress.org releases.",
    },
  ),
  wp(
    "plugin-update-preview",
    "Preview plugin updates",
    "Show available updates without changing the installed files.",
    [bulkExclude, skip],
    (v, w) =>
      w +
      " plugin update --all --dry-run" +
      (v.excludePlugins
        ? " --exclude=" + q(csv(v.excludePlugins).join(","))
        : "") +
      skipFlag(v),
  ),

  simple(
    "plugin-files",
    "Find plugin file paths",
    "Print installed plugin basenames for use in update filters.",
    "eval " +
      q(
        "require_once ABSPATH . 'wp-admin/includes/plugin.php'; echo implode(PHP_EOL, array_keys(get_plugins())) . PHP_EOL;",
      ),
  ),
  {
    id: "wp-managed-plugins",
    category: "wordpress",
    title: "Hide updates for externally managed plugins",
    description: "Generate a PHP update filter for selected plugin basenames.",
    lang: "php",
    fields: [
      field("paths", "Plugin files, one per line", "my-plugin/my-plugin.php", {
        type: "textarea",
        validate: fileLines,
      }),
    ],
    caution: manageComment,
    build: (v) =>
      `<?php\nadd_filter('site_transient_update_plugins', static function ($updates) {\n    if (isset($updates->response) && is_array($updates->response)) {\n        foreach ([${lines(
        v.paths,
      )
        .map((p) => "'" + p + "'")
        .join(
          ", ",
        )}] as $plugin) {\n            unset($updates->response[$plugin]);\n        }\n    }\n    return $updates;\n}, 999);`,
  },
  list(
    "cron-list",
    "List scheduled cron events",
    "Inspect hooks and their next run times.",
    "cron event list",
  ),
  list(
    "cron-schedules",
    "List cron schedules",
    "Find registered recurrence names, including custom schedules.",
    "cron schedule list",
  ),
  wp(
    "cron-schedule",
    "Schedule a cron event",
    "Schedule one hook with an optional recurrence and callback arguments.",
    [
      hook,
      field("when", "Next run", "+1 hour", {
        default: "now",
        validate: matches(
          /^[^-]/,
          "Enter a timestamp, now, or a time beginning with +.",
        ),
      }),
      field("repeat", "Recurrence", "daily", {
        optional: true,
        validate: word,
      }),
      textList(
        "args",
        "Hook arguments",
        "One argument per line, in callback order.",
      ),
    ],
    (v, w) =>
      `${w} cron event schedule ${q(v.hook)} ${q(v.when)}${v.repeat ? " " + q(v.repeat) : ""}${lines(
        v.args,
      )
        .map((a, i) => " --" + i + "=" + q(a))
        .join("")}`,
  ),
  wp(
    "cron-run",
    "Run a scheduled hook",
    "Execute the next scheduled event for a hook using its stored arguments.",
    [hook],
    (v, w) => `${w} cron event run ${q(v.hook)}`,
  ),
  simple(
    "cron-due",
    "Run due cron events",
    "Run all events currently due.",
    "cron event run --due-now",
  ),
  wp(
    "cron-delete",
    "Delete scheduled events for a hook",
    "Remove all scheduled instances of the specified hook.",
    [hook],
    (v, w) => `${w} cron event delete ${q(v.hook)}`,
  ),
  list(
    "themes",
    "List themes",
    "Find theme names, versions and update status.",
    "theme list",
  ),
  simple(
    "theme-status",
    "Show theme status",
    "Inspect installed themes and identify the active theme.",
    "theme status",
  ),
  simple(
    "theme-update",
    "Update all themes",
    "Install available updates for all themes.",
    "theme update --all",
  ),
  simple(
    "transient-list",
    "List transients",
    "Inspect cached WordPress values and expiration times.",
    "transient list",
  ),
  simple(
    "transient-expired",
    "Clear expired transients",
    "Delete expired transient records.",
    "transient delete --expired",
  ),
  simple(
    "transient-clear",
    "Clear all transients",
    "Remove all transient cache entries.",
    "transient delete --all",
    {
      caution:
        "Plugins may rebuild expensive cached values on the next request.",
    },
  ),
  simple(
    "rewrite-list",
    "List rewrite rules",
    "Inspect the rewrite rules used to resolve permalinks.",
    "rewrite list",
  ),
  simple(
    "rewrite-flush",
    "Refresh permalink rules",
    "Regenerate rewrite rules after changing custom post types or routes.",
    "rewrite flush",
  ),
  list(
    "network-sites",
    "List multisite sites",
    "List the sites, URLs and IDs on a network.",
    "site list",
  ),
  simple(
    "network-list",
    "Inspect WordPress networks",
    "Show registered networks with their domain and path.",
    "eval " +
      q("echo wp_json_encode(get_networks(), JSON_PRETTY_PRINT), PHP_EOL;"),
  ),
  wp(
    "site-create",
    "Create a multisite site",
    "Add a site to the current WordPress network.",
    [
      field("slug", "Site slug", "studio", { validate: word }),
      field("title", "Site title", "Studio"),
    ],
    (v, w) => `${w} site create --slug=${q(v.slug)} --title=${q(v.title)}`,
  ),
  ...["status", "activate", "deactivate"].map((action) =>
    simple(
      "maintenance-" + action,
      {
        status: "Check maintenance mode",
        activate: "Enable maintenance mode",
        deactivate: "Disable maintenance mode",
      }[action],
      "Manage the WordPress maintenance screen.",
      "maintenance-mode " + action,
    ),
  ),
  list(
    "languages",
    "List WordPress core translations",
    "Show available and installed translation packs.",
    "language core list",
  ),
  wp(
    "language-update",
    "Update installed translations",
    "Preview or install available core translation updates.",
    [select("action", "Action", ["Preview", "Update"])],
    (v, w) =>
      `${w} language core update${v.action === "Preview" ? " --dry-run" : ""}`,
  ),
  wp(
    "language-install",
    "Install a translation",
    "Install or refresh the core language files for one locale.",
    [field("locale", "Locale", "fr_FR", { validate: word })],
    (v, w) => `${w} language core install ${q(v.locale)}`,
  ),
];

export default wordpressRecipes;
