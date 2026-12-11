import { q } from "./format.mjs";
import {
  field,
  select,
  recipe,
  pathField,
  localPath,
  identifier,
} from "./ops-fields.mjs";

const r = recipe("git");
// Git rejects these in branch names. Branches passed as operands must also be distinct from options.
function checkBranch(value) {
  if (!value) return "";
  const invalid =
    /(^[-/]|[\x00-\x20\x7f~^:?*\[\\]|\.\.|@\{|\/$|\.$|\/\/|(?:^|\/)\.|\.lock(?:\/|$))/;
  return value === "@" || invalid.test(value)
    ? "Enter a valid branch name, such as feature/navigation."
    : "";
}
const branch = field("branch", "Branch name", "feature/navigation", {
  profileKey: "branch",
  validate: checkBranch,
});
const remote = field("remote", "Remote", "origin", {
  default: "origin",
  validate: identifier,
});
const dir = pathField("directory", "Local directory", "~/code/my-project", {
  profileKey: "localPath",
});
const rev = field("revision", "Commit or ref", "HEAD~1", {
  validate: (value) =>
    value && (/^[-:]/.test(value) || /[\s\x00-\x1f]/.test(value))
      ? "Enter a commit, tag, branch or revision without a leading option."
      : "",
});
const file = pathField("file", "File path", "src/app.js");
const optional = (f) => ({ ...f, optional: true });
const stash = field("stash", "Stash entry", "stash@{0}", {
  default: "stash@{0}",
  validate: (value) =>
    /^stash@\{\d+\}$/.test(value)
      ? ""
      : "Use a stash reference such as stash@{0}.",
});
const output = select("output", "Show", [
  "Summary",
  "File names",
  "Statistics",
  "Patch",
  "Patch and statistics",
]);
const changes = {
  Summary: "",
  "File names": " --name-only",
  Statistics: " --stat",
  Patch: " -p",
  "Patch and statistics": " -p --stat",
};
const confirmFiles = pathField("files", "File paths", "src/app.js\nREADME.md", {
  type: "textarea",
  optional: true,
  hint: "One path per line. Leave blank for the current directory.",
  validate: (value) => (/[\0\r]/.test(value) ? "Use one path per line." : ""),
});
const stages = select("stage", "Stage", [
  "All changes",
  "Tracked changes",
  "Choose hunks",
]);
const stageFlags = {
  "All changes": "-A",
  "Tracked changes": "-u",
  "Choose hunks": "-p",
};
const paths = (text) =>
  (text || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(q);
const stage = (v) =>
  "git --literal-pathspecs add " +
  stageFlags[v.stage] +
  " -- " +
  (paths(v.files).join(" ") || ".");
function pushRef(v) {
  const local = v.branch || "HEAD";
  return v.destination ? q(local + ":refs/heads/" + v.destination) : q(local);
}

const gitRecipes = [
  r(
    "clone",
    "Clone a repository",
    "Check out a repository using its HTTPS or SSH URL.",
    [
      field("url", "Repository URL", "git@github.com:team/project.git", {
        validate: (v) =>
          !v ||
          /^(?:https:\/\/[^\s]+|ssh:\/\/[^\s]+|[\w.-]+@[\w.-]+:[^\s]+)$/.test(v)
            ? ""
            : "Use an HTTPS or SSH repository URL.",
      }),
      optional(dir),
    ],
    (v) =>
      `git clone -- ${q(v.url)}${v.directory ? " " + localPath(v.directory) : ""}`,
  ),
  r(
    "init",
    "Initialise a repository",
    "Create a Git repository and name its initial branch.",
    [dir, { ...branch, default: "main" }],
    (v) => `git init -b ${q(v.branch)} ${localPath(v.directory)}`,
    { tags: ["initialize", "init"] },
  ),
  r(
    "status",
    "Check working tree status",
    "Show the current branch, tracking status and changed paths.",
    [],
    () => "git status --short --branch",
  ),
  r(
    "branches",
    "List branches",
    "List local branches or include remote-tracking branches and their upstreams.",
    [select("scope", "Scope", ["Local", "Local and remote", "Remote only"])],
    (v) =>
      "git branch -vv" +
      { Local: "", "Local and remote": " -a", "Remote only": " -r" }[v.scope],
  ),
  r(
    "branch-create",
    "Create and switch to a branch",
    "Create a local branch at the current commit or another starting point.",
    [branch, { ...rev, optional: true, label: "Start from" }],
    (v) =>
      `git switch -c ${q(v.branch)}${v.revision ? " " + q(v.revision) : ""}`,
    { tags: ["checkout", "branching"] },
  ),
  r(
    "branch-switch",
    "Switch branches",
    "Switch your working tree to another local branch.",
    [
      branch,
      select("changes", "Working tree", ["Keep changes", "Discard changes"]),
    ],
    (v) =>
      `git switch${v.changes === "Discard changes" ? " --discard-changes" : ""} ${q(v.branch)}`,
    {
      tags: ["checkout"],
      caution:
        "Discard changes replaces tracked working-tree and index edits with the target branch.",
    },
  ),
  r(
    "branch-delete",
    "Delete a local branch",
    "Remove a local branch after merging or choose to discard an unmerged branch.",
    [
      branch,
      select("mode", "Deletion", ["Merged branches only", "Force delete"]),
    ],
    (v) =>
      `git branch ${v.mode === "Force delete" ? "-D" : "-d"} -- ${q(v.branch)}`,
    {
      caution:
        "Force delete removes the branch reference even if commits have not been merged.",
    },
  ),
  r(
    "stage",
    "Stage files for commit",
    "Stage selected paths, tracked modifications or individual hunks.",
    [stages, confirmFiles],
    stage,
    { tags: ["git add", "patch", "index"] },
  ),
  r(
    "commit",
    "Stage and commit changes",
    "Stage paths and create a commit with the supplied message.",
    [
      field("message", "Commit message", "Fix invoice totals"),
      stages,
      confirmFiles,
    ],
    (v) => `${stage(v)} && git commit -m ${q(v.message)}`,
  ),
  r(
    "amend",
    "Amend the last commit",
    "Include currently staged changes in the last commit and optionally replace its message.",
    [
      field("message", "Replacement message", "Keep existing message", {
        optional: true,
      }),
    ],
    (v) =>
      "git commit --amend " + (v.message ? "-m " + q(v.message) : "--no-edit"),
    {
      caution:
        "Amending rewrites the latest commit. Coordinate first if it was already published.",
    },
  ),
  r(
    "push",
    "Push a branch",
    "Publish the current or a named branch, with optional upstream tracking.",
    [
      remote,
      {
        ...branch,
        optional: true,
        hint: "Leave empty to push the current branch.",
      },
      field("destination", "Remote branch name", "Same as local branch", {
        optional: true,
        validate: checkBranch,
      }),
      select("upstream", "Tracking", ["Set upstream", "Keep current"]),
    ],
    (v) =>
      `git push${v.upstream === "Set upstream" ? " --set-upstream" : ""} ${q(v.remote)} ${pushRef(v)}`,
  ),
  r(
    "pull",
    "Pull from a remote",
    "Bring changes into the current branch with an explicit integration strategy.",
    [
      remote,
      {
        ...branch,
        optional: true,
        hint: "Leave empty to use the configured upstream.",
      },
      select("mode", "Integration", ["Fast-forward only", "Rebase", "Merge"]),
    ],
    (v) =>
      `git pull ${{ "Fast-forward only": "--ff-only", Rebase: "--rebase", Merge: "--no-rebase" }[v.mode]} ${q(v.remote)}${v.branch ? " " + q(v.branch) : ""}`,
  ),
  r(
    "fetch",
    "Fetch remote changes",
    "Refresh remote-tracking references without changing your working files.",
    [
      remote,
      optional(branch),
      select("prune", "Deleted remote branches", [
        "Keep local references",
        "Prune references",
      ]),
    ],
    (v) =>
      `git fetch${v.prune === "Prune references" ? " --prune" : ""} ${q(v.remote)}${v.branch ? " " + q(v.branch) : ""}`,
  ),
  r(
    "remote-list",
    "List configured remotes",
    "Check fetch and push URLs before publishing a branch.",
    [],
    () => "git remote -v",
  ),
  r(
    "stash-save",
    "Stash unfinished changes",
    "Save work temporarily and optionally include untracked files.",
    [
      field("message", "Stash label", "WIP checkout flow", { optional: true }),
      select("untracked", "Untracked files", ["Exclude", "Include"]),
    ],
    (v) =>
      "git stash push" +
      (v.untracked === "Include" ? " -u" : "") +
      (v.message ? " -m " + q(v.message) : ""),
  ),
  r(
    "stash-list",
    "List saved stashes",
    "Find the stash index and description of saved changes.",
    [],
    () => "git stash list",
  ),
  r(
    "stash-restore",
    "Restore a stash",
    "Apply a stash or pop it, optionally restoring its staged state.",
    [
      stash,
      select("action", "Action", ["Apply and keep", "Pop"]),
      select("index", "Staged state", [
        "Ignore original staging",
        "Restore original staging",
      ]),
    ],
    (v) =>
      `git stash ${v.action === "Pop" ? "pop" : "apply"}${v.index === "Restore original staging" ? " --index" : ""} ${q(v.stash)}`,
  ),
  r(
    "stash-drop",
    "Drop a stash",
    "Remove one stash by its list index.",
    [stash],
    (v) => "git stash drop " + q(v.stash),
    { caution: "Drops the specified saved changes." },
  ),
  r(
    "restore",
    "Restore a working-tree file",
    "Discard unstaged changes to the chosen path using its staged version.",
    [file],
    (v) => "git --literal-pathspecs restore -- " + q(v.file),
    { caution: "This overwrites unstaged changes to the selected path." },
  ),
  r(
    "unstage",
    "Unstage a file",
    "Keep working-tree changes and remove the selected path from the next commit.",
    [file],
    (v) => "git --literal-pathspecs restore --staged -- " + q(v.file),
  ),
  r(
    "reset",
    "Reset the current branch",
    "Move the branch to a revision and choose how to handle the index and working tree.",
    [
      rev,
      select("mode", "Reset mode", [
        "Soft (keep staged)",
        "Mixed (unstage)",
        "Hard (discard tracked edits)",
      ]),
    ],
    (v) =>
      `git reset ${{ "Soft (keep staged)": "--soft", "Mixed (unstage)": "--mixed", "Hard (discard tracked edits)": "--hard" }[v.mode]} ${q(v.revision)}`,
    {
      caution:
        "Reset rewrites branch history. Hard reset also discards tracked working-tree edits.",
    },
  ),
  r(
    "revert",
    "Revert a commit",
    "Create a new commit that reverses an earlier non-merge commit.",
    [rev],
    (v) => "git revert " + q(v.revision),
  ),
  r(
    "log",
    "Browse commit history",
    "Filter the log by author, date, revision and file, with optional graph and patch views.",
    [
      select("style", "History view", [
        "Graph, one line",
        "Graph, full details",
        "One line",
        "Full details",
      ]),
      select("scope", "History scope", ["Current revision", "All refs"]),
      output,
      optional(rev),
      optional(file),
      field("author", "Author", "name or email", { optional: true }),
      field("since", "Since", "2025-01-01", { optional: true }),
      field("until", "Until", "2025-01-31", { optional: true }),
    ],
    (v) =>
      "git --literal-pathspecs log" +
      {
        "Graph, one line": " --graph --oneline --decorate",
        "Graph, full details": " --graph --decorate",
        "One line": " --oneline",
        "Full details": "",
      }[v.style] +
      (v.scope === "All refs" ? " --all" : "") +
      changes[v.output] +
      (v.author ? " --author=" + q(v.author) : "") +
      (v.since ? " --since=" + q(v.since) : "") +
      (v.until ? " --until=" + q(v.until) : "") +
      (v.revision ? " " + q(v.revision) : "") +
      (v.file ? " -- " + q(v.file) : ""),
  ),
  r(
    "diff",
    "Compare changes",
    "Compare edits against HEAD or inspect a revision range, optionally for a single file.",
    [
      { ...rev, label: "Revision or range", default: "HEAD" },
      select("output", "Show", [
        "Patch",
        "File names",
        "Statistics",
        "Patch and statistics",
      ]),
      optional(file),
    ],
    (v) =>
      "git --literal-pathspecs diff" +
      changes[v.output] +
      " " +
      q(v.revision) +
      (v.file ? " -- " + q(v.file) : ""),
  ),
  r(
    "show",
    "Inspect a commit",
    "Show commit metadata and changes for a revision.",
    [
      { ...rev, default: "HEAD" },
      select("output", "Show", [
        "Patch",
        "Statistics",
        "File names",
        "Patch and statistics",
      ]),
      optional(file),
    ],
    (v) =>
      "git --literal-pathspecs show" +
      changes[v.output] +
      " " +
      q(v.revision) +
      (v.file ? " -- " + q(v.file) : ""),
  ),
  r(
    "blame",
    "Find who changed a line",
    "Annotate file contents with the commit and author for each line at a chosen revision.",
    [file, optional(rev)],
    (v) =>
      "git blame" +
      (v.revision ? " " + q(v.revision) : "") +
      " -- " +
      q(v.file),
  ),
];

export default gitRecipes;
