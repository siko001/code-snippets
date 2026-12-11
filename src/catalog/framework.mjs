import { q } from "./format.mjs";
import { localPath, pathField } from "./ops-fields.mjs";
import nova from "./framework-nova.mjs";
import inertia from "./framework-inertia.mjs";

const select = (key, label, options) => ({
  key,
  label,
  type: "select",
  options,
  default: options[0],
});
const packageField = {
  key: "package",
  label: "Composer package",
  placeholder: "vendor/package",
  validate: (value) =>
    /^[a-z0-9][a-z0-9_.-]*\/[a-z0-9][a-z0-9_.-]*$/.test(value)
      ? ""
      : "Use a lowercase vendor/package name.",
};
const constraint = {
  key: "constraint",
  label: "Version constraint",
  placeholder: "^3.0",
  optional: true,
};
const packageSpec = (v) =>
  q(v.package + (v.constraint ? ":" + v.constraint.trim() : ""));
const appService = {
  key: "service",
  label: "Service",
  placeholder: "appserver",
  optional: true,
  validate: (v) =>
    !v || /^[a-z][a-z0-9_.-]*$/.test(v)
      ? ""
      : "Enter a service name from your Landofile.",
};
const number = (v) =>
  /^\d+$/.test(v) && Number.isSafeInteger(Number(v)) && Number(v) > 0
    ? ""
    : "Enter a positive whole number.";

const composer = [
  {
    id: "composer-project-install",
    title: "Install project dependencies",
    description:
      "Install the versions pinned in composer.lock from the project directory.",
    fields: [
      select("mode", "Environment", ["Development", "Production"]),
      {
        key: "timeout",
        label: "Process timeout in seconds",
        type: "number",
        optional: true,
        placeholder: "600",
        validate: (v) => (!v ? "" : number(v)),
      },
    ],
    tags: ["vendor", "production", "timeout", "lockfile"],
    build: (v) =>
      (v.timeout ? "COMPOSER_PROCESS_TIMEOUT=" + q(v.timeout) + " " : "") +
      "composer install" +
      (v.mode === "Production"
        ? " --no-dev --prefer-dist --optimize-autoloader --no-interaction"
        : ""),
  },
  {
    id: "composer-require",
    title: "Add a PHP package",
    description: "Add a dependency and resolve its version.",
    fields: [
      packageField,
      constraint,
      select("scope", "Dependency group", ["Runtime", "Development"]),
    ],
    build: (v) =>
      "composer require" +
      (v.scope === "Development" ? " --dev" : "") +
      " -- " +
      packageSpec(v),
  },
  {
    id: "composer-remove",
    title: "Remove a PHP package",
    description:
      "Remove a runtime or development dependency from composer.json.",
    fields: [
      packageField,
      select("scope", "Dependency group", ["Runtime", "Development"]),
    ],
    build: (v) =>
      "composer remove" +
      (v.scope === "Development" ? " --dev" : "") +
      " -- " +
      q(v.package),
  },
  {
    id: "composer-update-package",
    title: "Update one PHP package",
    description:
      "Resolve a specific dependency within the project’s existing constraints.",
    fields: [
      packageField,
      constraint,
      select("changes", "Changes", ["Apply", "Preview"]),
    ],
    build: (v) =>
      "composer update" +
      (v.changes === "Preview" ? " --dry-run" : "") +
      " -- " +
      packageSpec(v),
  },
  {
    id: "composer-update",
    title: "Update project dependencies",
    description:
      "Resolve the dependency tree and review the resulting lockfile changes.",
    fields: [select("changes", "Changes", ["Preview", "Apply"])],
    build: (v) =>
      "composer update" + (v.changes === "Preview" ? " --dry-run" : ""),
  },
  {
    id: "composer-installer",
    title: "Install the Composer CLI",
    description:
      "Fetch the official installer, verify its current SHA-384 checksum and install the binary.",
    fields: [
      select("destination", "Install location", [
        "User bin (~/.local/bin)",
        "System bin (/usr/local/bin)",
        "Current project (composer.phar)",
      ]),
    ],
    note: "Requires PHP CLI, curl and a POSIX shell. For the user install, include ~/.local/bin in your PATH.",
    build: (v) => {
      const steps = [
        "(",
        "  set -eu",
        "  installer_dir=$(mktemp -d)",
        '  trap \'rm -f "$installer_dir/installer.php" "$installer_dir/composer.phar"; rmdir "$installer_dir"\' 0',
        '  curl -fsSL https://getcomposer.org/installer -o "$installer_dir/installer.php"',
        "  expected=$(curl -fsSL https://composer.github.io/installer.sig)",
        '  php -r \'exit(hash_equals($argv[1], hash_file("sha384", $argv[2])) ? 0 : 1);\' "$expected" "$installer_dir/installer.php" || { echo "Composer checksum mismatch" >&2; exit 1; }',
        '  php "$installer_dir/installer.php" --install-dir="$installer_dir" --filename=composer.phar',
      ];
      if (v.destination === "Current project (composer.phar)")
        steps.push(
          '  install -m 755 "$installer_dir/composer.phar" ./composer.phar',
          "  php ./composer.phar --version",
        );
      else if (v.destination === "System bin (/usr/local/bin)")
        steps.push(
          "  sudo install -d /usr/local/bin",
          '  sudo install -m 755 "$installer_dir/composer.phar" /usr/local/bin/composer',
          "  /usr/local/bin/composer --version",
        );
      else
        steps.push(
          '  mkdir -p "$HOME/.local/bin"',
          '  install -m 755 "$installer_dir/composer.phar" "$HOME/.local/bin/composer"',
          '  "$HOME/.local/bin/composer" --version',
        );
      return [...steps, ")"].join("\n");
    },
  },
  ...[
    [
      "version",
      "Check Composer version",
      "Display the installed Composer version.",
      "composer --version",
    ],
    [
      "validate",
      "Validate composer.json",
      "Check manifest syntax and lockfile consistency.",
      "composer validate --strict",
    ],
    [
      "platform",
      "Check PHP platform requirements",
      "Check the PHP version and extensions against the installed packages.",
      "composer check-platform-reqs",
    ],
    [
      "autoload",
      "Rebuild the Composer autoloader",
      "Regenerate optimized class maps after namespace or class changes.",
      "composer dump-autoload --optimize",
    ],
    [
      "outdated",
      "List outdated PHP packages",
      "Show direct dependencies with available updates.",
      "composer outdated --direct",
    ],
  ].map(([id, title, description, command]) => ({
    id: "composer-" + id,
    title,
    description,
    build: () => command,
  })),
];

const yamlString = (value) => JSON.stringify(String(value ?? ""));
function yamlEntries(object) {
  return Object.entries(object).flatMap(([key, value]) => {
    const name =
      /^[a-zA-Z_][a-zA-Z_0-9.-]*$/.test(key) &&
      !/^(?:yes|no|true|false|null|on|off)$/i.test(key)
        ? key
        : yamlString(key);
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.keys(value).length
    ) {
      return [name + ":", ...yamlEntries(value).map((line) => "  " + line)];
    }
    return [name + ": " + JSON.stringify(value)];
  });
}
const section = (name, lines) =>
  lines.length ? [name + ":", ...lines.map((line) => "  " + line)] : [];
const extraFields = [
  ["settings", "Extra configuration"],
  ["services", "Extra services"],
  ["tooling", "Extra tooling"],
].map(([key, label]) => ({
  key,
  label: label + " (JSON object)",
  type: "textarea",
  optional: true,
  placeholder: "{}",
  hint: "Use JSON for nested values. Each key adds or overrides an entry in this section.",
  validate: (value) => {
    if (!value) return "";
    try {
      const obj = JSON.parse(value);
      return obj && typeof obj === "object" && !Array.isArray(obj)
        ? ""
        : "Enter a JSON object.";
    } catch {
      return "Enter valid JSON.";
    }
  },
}));
const readExtras = (value) => {
  try {
    return value ? JSON.parse(value) : {};
  } catch {
    return {};
  }
};
function makeLandofile(v) {
  const recipe = v.recipe;
  const isCustom = recipe === "custom";
  const webroot =
    v.webroot ||
    (recipe === "laravel"
      ? "public"
      : recipe?.startsWith("drupal")
        ? "web"
        : ".");
  const db = v.database || "mariadb";
  const settings = {
    php: v.php,
    via: v.web,
    webroot,
    xdebug: v.xdebug === "Enabled",
    database: db,
  };
  const services = {};
  const tooling = {};
  if (isCustom) {
    services.appserver = {
      type: "php:" + v.php,
      via: v.web,
      webroot,
      xdebug: settings.xdebug,
      ...readExtras(v.settings),
    };
    services.database = { type: db };
  }
  if (recipe === "laravel") {
    services.node = { type: "node:22" };
    tooling.npm = { service: "node", cmd: "npm" };
  }
  if (v.pma === "Enabled" && db !== "postgres")
    services.pma = { type: "phpmyadmin", hosts: ["database"] };
  const entries = yamlEntries;
  return [
    "name: " + yamlString(v.name),
    ...(isCustom
      ? []
      : [
          "recipe: " + recipe,
          ...section(
            "config",
            entries({ ...settings, ...readExtras(v.settings) }),
          ),
        ]),
    ...section("services", entries({ ...services, ...readExtras(v.services) })),
    ...section(
      "proxy",
      services.pma
        ? yamlEntries({ pma: ["pma." + v.name + ".lndo.site"] })
        : [],
    ),
    ...section("tooling", entries({ ...tooling, ...readExtras(v.tooling) })),
  ].join("\n");
}

const lando = [
  {
    id: "lando-config",
    title: "Generate a Landofile",
    description:
      "Configure a WordPress, Laravel, Drupal or custom PHP development environment.",
    lang: "yaml",
    fields: [
      {
        key: "name",
        label: "Project name",
        placeholder: "my-site",
        validate: (v) =>
          /^[a-z][a-z0-9-]*$/.test(v)
            ? ""
            : "Use a lowercase name, beginning with a letter.",
      },
      select("recipe", "Recipe", [
        "wordpress",
        "laravel",
        "drupal10",
        "drupal11",
        "drupal9",
        "custom",
      ]),
      select("php", "PHP version", ["8.3", "8.4", "8.2", "8.1", "8.0", "7.4"]),
      select("web", "Web server", ["nginx", "apache:2.4"]),
      {
        key: "webroot",
        label: "Document root",
        placeholder: "public",
        optional: true,
        hint: "Defaults to public for Laravel, web for Drupal, or the project root.",
      },
      select("database", "Database", ["mariadb", "mysql", "postgres"]),
      select("pma", "phpMyAdmin", ["Disabled", "Enabled"]),
      select("xdebug", "Xdebug", ["Disabled", "Enabled"]),
      ...extraFields,
    ],
    note: "Save as .lando.yml at the project root. Choose a PHP version supported by your app and recipe. WordPress needs MySQL or MariaDB. phpMyAdmin is available for those engines.",
    validate: (v) =>
      v.database === "postgres" &&
      (v.recipe === "wordpress" || v.pma === "Enabled")
        ? "Choose MariaDB or MySQL for WordPress and phpMyAdmin."
        : "",
    build: makeLandofile,
  },
  ...[
    [
      "start",
      "Start the local app",
      "Start the services in the current Landofile.",
      "lando start",
    ],
    [
      "stop",
      "Stop the local app",
      "Stop services for the current project.",
      "lando stop",
    ],
    [
      "restart",
      "Restart the local app",
      "Restart all services in the current project.",
      "lando restart",
    ],
    [
      "list",
      "Check Lando app status",
      "List local Lando apps and their running services.",
      "lando list",
    ],
    [
      "version",
      "Check Lando version",
      "Show the installed Lando version.",
      "lando version",
    ],
  ].map(([id, title, description, cmd]) => ({
    id: "lando-" + id,
    title,
    description,
    build: () => cmd,
  })),
  {
    id: "lando-poweroff",
    title: "Power off all Lando services",
    description: "Stop every running Lando app on this machine.",
    caution: "All running Lando apps and shared services will stop.",
    build: () => "lando poweroff",
  },
  {
    id: "lando-ssh",
    title: "Open a Lando service shell",
    description:
      "Open a shell in an appserver, database or phpMyAdmin container.",
    fields: [{ ...appService, optional: false, default: "appserver" }],
    build: (v) => "lando ssh --service " + q(v.service),
  },
  {
    id: "lando-rebuild",
    title: "Rebuild Lando services",
    description: "Recreate the environment after editing .lando.yml.",
    fields: [
      appService,
      select("cache", "Task cache", ["Keep", "Clear"]),
      select("confirm", "Confirmation", ["Ask first", "Skip prompt"]),
    ],
    caution:
      "Selected services restart. Save persistent data in mounted volumes.",
    build: (v) =>
      "lando rebuild" +
      (v.service ? " --service " + q(v.service) : "") +
      (v.cache === "Clear" ? " --clear" : "") +
      (v.confirm === "Skip prompt" ? " --yes" : ""),
  },
  {
    id: "lando-info",
    title: "Inspect Lando service information",
    description:
      "Show service URLs, versions, ports and credentials for the current project.",
    fields: [
      appService,
      select("format", "Format", ["Default", "JSON", "Table"]),
    ],
    build: (v) =>
      "lando info" +
      (v.service ? " --service " + q(v.service) : "") +
      (v.format && v.format !== "Default"
        ? " --format " + v.format.toLowerCase()
        : ""),
  },
  {
    id: "lando-logs",
    title: "Read Lando service logs",
    description: "View recent output or follow a service’s stdout and stderr.",
    fields: [
      appService,
      select("mode", "Output", ["Snapshot", "Follow"]),
      {
        key: "lines",
        label: "Lines in snapshot",
        optional: true,
        type: "number",
        placeholder: "100",
        validate: (v) => (v ? number(v) : ""),
      },
    ],
    note: "Follow streams live until Ctrl+C. The line limit applies to snapshots.",
    build: (v) =>
      "lando logs" +
      (v.service ? " --service " + q(v.service) : "") +
      (v.mode === "Follow"
        ? " --follow"
        : v.lines
          ? " 2>&1 | tail -n " + q(v.lines)
          : ""),
  },
];

const project = pathField(
  "directory",
  "Project directory",
  "~/Code/my-project",
  {
    optional: true,
    profileKey: "localPath",
    hint: "Leave blank to run in the current directory.",
  },
);
const globalTasks = new Set([
  "composer-installer",
  "composer-version",
  "lando-poweroff",
  "lando-version",
  "lando-list",
]);
function addDirectoryOption(recipe) {
  if ((recipe.lang && recipe.lang !== "shell") || globalTasks.has(recipe.id))
    return recipe;
  return {
    ...recipe,
    fields: [...(recipe.fields || []), project],
    build: (values) => {
      const command = recipe.build(values);
      return values.directory
        ? "(cd " + localPath(values.directory) + " && " + command + ")"
        : command;
    },
  };
}

export default [
  ...composer.map((r) => ({ ...r, category: "composer" })),
  ...lando.map((r) => ({ ...r, category: "lando" })),
  ...nova,
  ...inertia,
].map(addDirectoryOption);
