const field = (key, label, placeholder, extra = {}) => ({
  key,
  label,
  placeholder,
  ...extra,
});
const select = (key, label, options) => ({
  key,
  label,
  type: "select",
  options,
  default: options[0],
});
const php = (value) =>
  "'" +
  String(value ?? "")
    .replaceAll("\\", "\\\\")
    .replaceAll("'", "\\'") +
  "'";
const csv = (value) =>
  String(value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const ident = /^[A-Za-z_][A-Za-z0-9_]*$/;
const path = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/;
const model = /^[A-Z][A-Za-z0-9]*(?:\\[A-Z][A-Za-z0-9]*)*$/;
const classes = [
  "Text",
  "Textarea",
  "Number",
  "Boolean",
  "DateTime",
  "Date",
  "Select",
  "Markdown",
  "Code",
  "Password",
  "Currency",
  "File",
  "Image",
  "KeyValue",
  "Trix",
  "Timezone",
  "URL",
  "BelongsTo",
  "BelongsToMany",
  "HasMany",
  "HasOne",
  "MorphMany",
  "MorphTo",
  "MorphToMany",
];
const fn = (name, expr) =>
  "public static function " + name + "()\n{\n    return " + expr + ";\n}";
const values = (list) => "[" + list.join(", ") + "]";
const opt = { optional: true };
const policyModel = field(
  "model",
  "Eloquent model class",
  "App\\Models\\Post",
  {
    validate: (v) =>
      model.test(v)
        ? ""
        : "Use a fully qualified model class such as App\\Models\\Post.",
  },
);
const listCheck = (v, regex) =>
  !v || csv(v).every((s) => regex.test(s))
    ? ""
    : "Use comma-separated names, such as name, author.email.";
const dataRows = (v) =>
  String(v ?? "")
    .split(/\r?\n/)
    .filter((s) => s.trim())
    .map((s) => s.split("|").map((p) => p.trim()));
const fieldsInput = {
  key: "fields",
  label: "Fields and relationships",
  type: "textarea",
  placeholder: "Text | Name | name\nBelongsTo | Author | author",
  hint:
    "Enter one field per line as Type | Label | attribute. The attribute is optional. Supported types include " +
    classes.join(", ") +
    ".",
  validate: (v) =>
    dataRows(v).every(
      ([type, label, key, ...rest]) =>
        classes.includes(type) &&
        !!label &&
        (!key || ident.test(key)) &&
        !rest.length,
    )
      ? ""
      : "Use a supported type and a label, with an optional attribute.",
};
const abilityOptions = [
  "viewAny",
  "view",
  "create",
  "update",
  "delete",
  "restore",
  "forceDelete",
];
const parentSlug = field("parent", "Parent resource URI key", "users", opt);
const relationCheck = (v) =>
  v.parent
    ? "$request->viaRelationship() && $request->viaResource === " +
      php(v.parent)
    : "$request->viaRelationship()";
const pageSizes = (v) =>
  /^\s*[1-9]\d*(?:\s*,\s*[1-9]\d*)*\s*$/.test(v) &&
  csv(v).every((n) => Number.isSafeInteger(Number(n)))
    ? ""
    : "Use positive whole numbers, separated by commas.";
const note = "Paste these members inside your Nova resource class.";

export default [
  {
    id: "nova-title",
    title: "Set a resource title",
    description:
      "Use a model attribute or a related value for the title shown in Nova.",
    fields: [
      field("relation", "Relationship path", "author", {
        ...opt,
        validate: (v) =>
          !v || path.test(v) ? "" : "Enter a dot-separated relationship path.",
      }),
      field("field", "Title attribute", "name", {
        default: "name",
        validate: (v) =>
          path.test(v) ? "" : "Enter an attribute or dot-separated path.",
      }),
      select("fallback", "Empty title", ["Use resource ID", "Use blank title"]),
    ],
    note,
    build: (v) =>
      "public function title()\n{\n    $title = data_get($this->resource, " +
      php([v.relation, v.field].filter(Boolean).join(".")) +
      ");\n\n    return filled($title) ? (string) $title : " +
      (v.fallback === "Use blank title"
        ? "''"
        : "static::singularLabel() . ' #' . $this->resource->getKey()") +
      ";\n}",
  },
  {
    id: "nova-search",
    title: "Search resource columns and relations",
    description:
      "Generate searchableColumns() for model attributes and related columns.",
    fields: [
      field("columns", "Searchable columns", "id, name", {
        default: "id, name",
        optional: true,
        validate: (v) => listCheck(v, ident),
      }),
      field("relations", "Related columns", "author.name, client.email", {
        optional: true,
        validate: (v) =>
          !v || csv(v).every((s) => s.includes(".") && path.test(s))
            ? ""
            : "Use relation.column names separated by commas.",
      }),
    ],
    validate: (v) =>
      csv(v.columns).length + csv(v.relations).length
        ? ""
        : "Enter a column or a related column.",
    note: "Paste the method inside your Nova resource. This uses Nova’s database search driver.",
    build: (v) => {
      const columns = csv(v.columns).map(php);
      for (const path of csv(v.relations)) {
        const name = path.split(".");
        const attr = name.pop();
        columns.push(
          "new \\Laravel\\Nova\\Query\\Search\\SearchableRelation(" +
            php(name.join(".")) +
            ", " +
            php(attr) +
            ")",
        );
      }
      return (
        "public static function searchableColumns(): array\n{\n    return [\n" +
        columns.map((s) => "        " + s + ",").join("\n") +
        "\n    ];\n}"
      );
    },
  },
  {
    id: "nova-index-fields",
    title: "Hide fields on a relationship index",
    description:
      "Conditionally hide one or more fields when a resource appears under a related parent.",
    fields: [fieldsInput, parentSlug],
    note: "Paste the entries into the array returned by fields(). You can add visibility modifiers to your existing fields to retain their configuration.",
    build: (v) =>
      dataRows(v.fields)
        .map(
          ([type, label, attr]) =>
            "\\Laravel\\Nova\\Fields\\" +
            type +
            "::make(" +
            php(label) +
            (attr ? ", " + php(attr) : "") +
            ")\n    ->hideFromIndex(fn ($request) => " +
            relationCheck(v) +
            "),",
        )
        .join("\n\n"),
  },
  {
    id: "nova-labels",
    title: "Name and group a resource",
    description:
      "Set plural and singular labels and group the resource in the default sidebar.",
    fields: [
      field("plural", "Plural label", "Invoices"),
      field("singular", "Singular label", "Invoice"),
      field("group", "Navigation group", "Billing"),
    ],
    note,
    build: (v) =>
      [
        fn("label", php(v.plural)),
        fn("singularLabel", php(v.singular)),
        "public static $group = " + php(v.group) + ";",
      ].join("\n\n"),
  },
  {
    id: "nova-menu",
    title: "Add a resource menu section",
    description:
      "Set an icon and place the section in the desired position in your custom Nova menu.",
    fields: [
      field("resource", "Nova resource class", "App\\Nova\\Invoice", {
        validate: (v) =>
          model.test(v) ? "" : "Use a fully qualified resource class.",
      }),
      field("icon", "Heroicon name", "receipt-tax", {
        validate: (v) =>
          /^[a-z0-9-]+$/.test(v) ? "" : "Enter a Heroicon name.",
      }),
    ],
    note: "Add this entry to the array returned by Nova::mainMenu() in your Nova service provider. Its array position sets its menu order.",
    build: (v) =>
      "\\Laravel\\Nova\\Menu\\MenuSection::resource(\\" +
      v.resource +
      "::class)\n    ->icon(" +
      php(v.icon) +
      "),",
  },
  {
    id: "nova-buttons",
    title: "Set create and update button labels",
    description: "Change the primary action labels for a single Nova resource.",
    note,
    fields: [
      field("create", "Create button", "Create invoice"),
      field("update", "Update button", "Save invoice"),
    ],
    build: (v) =>
      [
        fn("createButtonLabel", php(v.create)),
        fn("updateButtonLabel", php(v.update)),
      ].join("\n\n"),
  },
  {
    id: "nova-translation",
    title: "Translate delete and restore actions",
    description:
      "Change Nova’s translated delete, force-delete and restore labels across resources.",
    lang: "json",
    fields: [
      field("delete", "Delete label", "Remove :resource"),
      field("force", "Force delete label", "Permanently remove :resource"),
      field("restore", "Restore label", "Recover :resource"),
    ],
    note: "Merge these keys into your published Nova locale JSON file. Keep :resource where Nova should insert the resource label.",
    build: (v) =>
      JSON.stringify(
        {
          "Delete :resource": v.delete,
          "Force Delete :resource": v.force,
          "Restore :resource": v.restore,
        },
        null,
        2,
      ),
  },
  {
    id: "nova-order",
    title: "Set default index ordering",
    description:
      "Set the fallback sort while preserving the user’s selected column order.",
    fields: [
      field("column", "Database column", "created_at", {
        default: "created_at",
        validate: (v) => (ident.test(v) ? "" : "Enter a database column name."),
      }),
      select("direction", "Sort direction", ["desc", "asc"]),
    ],
    note: "Paste into a Nova 5 resource using the database driver.",
    build: (v) =>
      "public static function defaultOrderings(\\Illuminate\\Contracts\\Database\\Eloquent\\Builder $query)\n{\n    return $query->orderBy(" +
      php(v.column) +
      ", " +
      php(v.direction) +
      ");\n}",
  },
  {
    id: "nova-pagination",
    title: "Set resource page sizes",
    description:
      "Choose page sizes on the resource index and its related-resource tables.",
    fields: [
      field("sizes", "Index page sizes", "25, 50, 100", {
        default: "25, 50, 100",
        validate: pageSizes,
      }),
      field("related", "Relationship page sizes", "5, 10, 25", {
        default: "5, 10, 25",
        validate: pageSizes,
      }),
    ],
    note: "Paste into your Nova 5 resource. The first value in each list is the default.",
    build: (v) =>
      "public static $perPageOptions = " +
      values(csv(v.sizes)) +
      ";\n\npublic static $perPageViaRelationshipOptions = " +
      values(csv(v.related)) +
      ";",
  },
  {
    id: "nova-eager-load",
    title: "Eager-load index relationships",
    description: "Preload related models used by resource fields and titles.",
    note,
    fields: [
      field("relations", "Eloquent relationships", "author, category.parent", {
        validate: (v) => listCheck(v, path),
      }),
    ],
    build: (v) =>
      "public static $with = " + values(csv(v.relations).map(php)) + ";",
  },
  {
    id: "nova-policy",
    title: "Generate an Eloquent model policy",
    description:
      "Scaffold a policy with Laravel’s standard view, create, update and deletion methods.",
    lang: "shell",
    fields: [
      policyModel,
      field("policy", "Policy class name", "PostPolicy", {
        validate: (v) =>
          /^[A-Z][A-Za-z0-9]*Policy$/.test(v)
            ? ""
            : "Enter a class name ending in Policy.",
      }),
    ],
    note: "Implement the generated methods in app/Policies. Laravel discovers conventionally named policies automatically.",
    build: (v) =>
      "php artisan make:policy '" + v.policy + "' --model='" + v.model + "'",
  },
  {
    id: "nova-gates",
    title: "Map a Nova action to a Gate ability",
    description:
      "Apply an existing Laravel Gate or policy ability to a resource action.",
    fields: [
      select("action", "Nova action", abilityOptions),
      field("ability", "Existing ability", "publish-posts"),
    ],
    note,
    build: (v) => {
      const staticAction = ["create", "viewAny"].includes(v.action);
      const suffix = (v.action || "view").replace(/^./, (s) => s.toUpperCase());
      return (
        "public " +
        (staticAction ? "static " : "") +
        "function authorizedTo" +
        suffix +
        "(\\Illuminate\\Http\\Request $request)\n{\n    return $request->user()->can(" +
        php(v.ability) +
        ", " +
        (staticAction ? "static::$model" : "$this->resource") +
        ");\n}"
      );
    },
  },
  {
    id: "nova-related-policy",
    title: "Authorize a Nova relationship action",
    description:
      "Add an add, attach, attachAny or detach check to the parent model policy.",
    fields: [
      select("action", "Relationship action", [
        "add",
        "attach",
        "attachAny",
        "detach",
      ]),
      policyModel,
      field("related", "Related model class", "App\\Models\\Comment", {
        validate: (v) =>
          model.test(v) ? "" : "Enter a fully qualified related model.",
      }),
      field("ability", "Existing permission or ability", "manage-comments"),
    ],
    note: "Paste into the parent model policy. Define the named ability separately to implement your project’s permissions.",
    build: (v) => {
      const relatedName = (v.related || "").split("\\").pop();
      const both = ["attach", "detach"].includes(v.action);
      return (
        "public function " +
        v.action +
        relatedName +
        "(\\App\\Models\\User $user, \\" +
        v.model +
        " $parent" +
        (both ? ", \\" + v.related + " $related" : "") +
        "): bool\n{\n    return $user->can(" +
        php(v.ability) +
        ", " +
        (both ? "[$parent, $related]" : "$parent") +
        ");\n}"
      );
    },
  },
  {
    id: "nova-uri",
    title: "Set the resource URL and search visibility",
    description:
      "Choose a Nova URI key and whether the resource appears in global search.",
    fields: [
      field("slug", "URI key", "customer-orders", {
        validate: (v) =>
          /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)
            ? ""
            : "Use lowercase words separated by hyphens.",
      }),
      select("visible", "Global search", ["Include", "Exclude"]),
    ],
    note,
    build: (v) =>
      fn("uriKey", php(v.slug)) +
      "\n\npublic static $globallySearchable = " +
      (v.visible === "Exclude" ? "false" : "true") +
      ";",
  },
].map((r) => ({ category: "nova", lang: "php", ...r }));
