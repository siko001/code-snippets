import { q } from "./format.mjs";
import {
  field,
  select,
  recipe,
  portField,
  pathField,
  localPath,
  hostField,
  sshUser,
} from "./ops-fields.mjs";

const r = recipe("server");
const sshPort = {
  ...portField(),
  default: "",
  optional: true,
  profileKey: "port",
  hint: "Leave blank to use your SSH config or the default port.",
};
const portArg = (v, flag) => (v.port ? " " + flag + " " + v.port : "");
const key = pathField("keyPath", "Identity file", "~/.ssh/id_ed25519", {
  optional: true,
  profileKey: "keyPath",
});
const sshFields = [hostField, sshUser, sshPort, key];
const sshHost = (host) =>
  host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
const target = (v, scp = false) =>
  (v.user ? v.user + "@" : "") + (scp ? v.host : sshHost(v.host));
const identity = (v) => (v.keyPath ? " -i " + localPath(v.keyPath) : "");
const remote = (label) =>
  pathField("remotePath", label, "/var/www/app/releases", {
    profileKey: "remotePath",
    hint: "Absolute or home-relative path on the server. Uses modern OpenSSH SCP (SFTP transport).",
    validate: (value) =>
      /[\x00-\x1f\x7f*?\[\]\\]/.test(value)
        ? "Enter a literal remote path without wildcard or control characters."
        : "",
  });
const local = (label) =>
  pathField("localPath", label, "~/Downloads/site backup.zip", {
    profileKey: "localPath",
  });
const source = pathField("source", "Source path", "./dist");
const dest = pathField("destination", "Destination path", "./backup");
const zipfile = pathField("archive", "ZIP file", "site-backup.zip", {
  validate: (value) =>
    !value || (/\.zip$/i.test(value) && !/[\r\n\0]/.test(value))
      ? ""
      : "Use a filename ending in .zip.",
});
const overwrite = select("overwrite", "Existing files", [
  "Ask before replacing",
  "Skip existing",
  "Replace existing",
  "Only newer (GNU)",
]);
const options = Object.freeze({
  "Ask before replacing": "-i",
  "Skip existing": "-n",
  "Replace existing": "",
  "Only newer (GNU)": "-u",
});
const verbose = select("details", "Output", ["Normal", "Verbose"]);
const knownFile = pathField(
  "knownFile",
  "Known hosts file",
  "~/.ssh/known_hosts",
  { default: "~/.ssh/known_hosts" },
);
const keyTypes = {
  Ed25519: "ed25519",
  "RSA 4096": "rsa -b 4096",
  "RSA 3072": "rsa -b 3072",
  "RSA 2048": "rsa -b 2048",
  "ECDSA 256": "ecdsa -b 256",
  "ECDSA 384": "ecdsa -b 384",
  "ECDSA 521": "ecdsa -b 521",
};
const serverRecipes = [
  r(
    "connect",
    "Connect to a server",
    "Open an SSH session using a hostname, account, port and optional identity file.",
    sshFields,
    (v) => `ssh${portArg(v, "-p")}${identity(v)} ${q(target(v))}`,
    { tags: ["ssh", "login", "terminal", "Hostinger"] },
  ),
  ...["Download", "Upload"].map((action) => {
    const download = action === "Download";
    return r(
      action.toLowerCase(),
      download ? "Download from a server" : "Upload to a server",
      download
        ? "Copy a file or directory from a server to your machine."
        : "Copy a local file or directory to a server over SSH.",
      [
        ...sshFields,
        select("kind", "Source type", ["File", "Directory"]),
        ...(download
          ? [remote("Remote source"), local("Local destination")]
          : [local("Local source"), remote("Remote destination")]),
      ],
      (v) => {
        const remotePath = q(target(v, true) + ":" + v.remotePath);
        const file = localPath(
          /^[^/]+:/.test(v.localPath) ? "./" + v.localPath : v.localPath,
        );
        return `scp${v.kind === "Directory" ? " -r" : ""}${portArg(v, "-P")}${identity(v)} ${download ? remotePath + " " + file : file + " " + remotePath}`;
      },
      {
        tags: [
          "scp",
          "ssh",
          "copy",
          "file transfer",
          download ? "server to desktop" : "machine to server",
        ],
        caution:
          "SCP can replace an existing destination file with the same name.",
      },
    );
  }),
  ...["Copy", "Move"].map((action) =>
    r(
      action.toLowerCase(),
      action + " a file or directory",
      action === "Copy"
        ? "Copy a file or a directory tree with explicit overwrite behaviour."
        : "Rename a path or move it into a directory.",
      [
        source,
        dest,
        ...(action === "Copy"
          ? [select("kind", "Source type", ["File", "Directory"])]
          : []),
        overwrite,
        verbose,
      ],
      (v) =>
        [
          action === "Copy" ? "cp" : "mv",
          v.kind === "Directory" && action === "Copy" && "-R",
          options[v.overwrite],
          v.details === "Verbose" && "-v",
          localPath(v.source),
          localPath(v.destination),
        ]
          .filter(Boolean)
          .join(" "),
      {
        note: "“Only newer” requires GNU coreutils. Use either of the first three options on macOS.",
      },
    ),
  ),
  r(
    "zip",
    "Create a ZIP archive",
    "Archive a file or directory, with optional compression level and password prompt.",
    [
      source,
      zipfile,
      select("level", "Compression", ["Default", "Maximum"]),
      select("encryption", "Password", ["None", "Prompt at terminal"]),
      verbose,
    ],
    (v) =>
      [
        "zip",
        "-r",
        v.level === "Maximum" && "-9",
        v.encryption === "Prompt at terminal" && "-e",
        v.details === "Verbose" && "-v",
        localPath(v.archive),
        localPath(v.source),
      ]
        .filter(Boolean)
        .join(" "),
    {
      note: "Save the archive outside the source directory. The optional Info-ZIP password uses legacy ZipCrypto.",
    },
  ),
  r(
    "unzip",
    "Extract a ZIP archive",
    "Unpack a trusted ZIP file into a chosen folder.",
    [
      zipfile,
      dest,
      select("policy", "Existing files", [
        "Ask before replacing",
        "Keep existing",
        "Replace existing",
      ]),
    ],
    (v) =>
      [
        "unzip",
        v.policy === "Keep existing" && "-n",
        v.policy === "Replace existing" && "-o",
        localPath(v.archive),
        "-d",
        localPath(v.destination),
      ]
        .filter(Boolean)
        .join(" "),
  ),
  r(
    "zip-list",
    "Inspect a ZIP archive",
    "List archive members, sizes and compression details before extracting.",
    [zipfile],
    (v) => "unzip -v " + localPath(v.archive),
  ),
  r(
    "gzip",
    "Compress a file with gzip",
    "Keep the original file and write compressed data to a new file.",
    [
      pathField("source", "Source file", "backup.sql"),
      pathField("output", "New compressed file", "backup.sql.gz", {
        optional: true,
        hint: "Leave blank to append .gz to the source name.",
      }),
      select("level", "Compression", ["Default", "Maximum"]),
      verbose,
    ],
    (v) =>
      `(set -C; gzip -c${v.level === "Maximum" ? " -9" : ""}${v.details === "Verbose" ? " -v" : ""} ${localPath(v.source)} > ${localPath(v.output || v.source + ".gz")})`,
    {
      note: "The command refuses to overwrite an existing regular output file.",
    },
  ),
  r(
    "gunzip",
    "Decompress a gzip file",
    "Keep the compressed original and write the result to a new file.",
    [source, pathField("output", "New output file", "backup.sql")],
    (v) => `(set -C; gzip -dc ${localPath(v.source)} > ${localPath(v.output)})`,
  ),
  r(
    "ssh-key",
    "Generate an SSH key pair",
    "Create a key pair for Git or SSH, with a filename and optional comment.",
    [
      select("algorithm", "Key algorithm", Object.keys(keyTypes)),
      pathField("file", "New private key file", "~/.ssh/project_ed25519"),
      field("comment", "Key comment", "work laptop", { optional: true }),
    ],
    (v) =>
      `ssh-keygen -t ${keyTypes[v.algorithm]} -f ${localPath(v.file)}${v.comment ? " -C " + q(v.comment) : ""}`,
    { note: "ssh-keygen prompts for the passphrase in your terminal." },
  ),
  r(
    "known-host",
    "Remove a changed SSH host key",
    "Remove the saved fingerprint for one host and port after verifying a planned key change.",
    [hostField, sshPort, knownFile],
    (v) =>
      `ssh-keygen -f ${localPath(v.knownFile)} -R ${q(Number(v.port || 22) === 22 ? sshHost(v.host) : "[" + sshHost(v.host) + "]:" + v.port)}`,
    {
      tags: [
        "ssh-keygen",
        "known_hosts",
        "host key verification",
        "regenerate",
      ],
      caution:
        "Confirm the new fingerprint with the server owner through a trusted channel before accepting it on your next connection.",
    },
  ),
  r(
    "ssh-agent",
    "Load a key into the SSH agent",
    "Load an existing private key into your session for SSH and Git.",
    [
      pathField("keyPath", "Identity file", "~/.ssh/id_ed25519", {
        profileKey: "keyPath",
      }),
      select("agent", "Agent", ["Use running agent", "Start new agent"]),
    ],
    (v) =>
      (v.agent === "Start new agent" ? 'eval "$(ssh-agent -s)" && ' : "") +
      "ssh-add " +
      localPath(v.keyPath),
    { tags: ["git", "ssh-agent", "ssh-add", "identity"] },
  ),
  r(
    "agent-list",
    "List loaded SSH identities",
    "Show fingerprints for keys loaded into the current SSH agent.",
    [],
    () => "ssh-add -l",
  ),
  r(
    "openssh",
    "Install the OpenSSH client",
    "Install SSH, SCP and ssh-keygen using the package manager on the target machine.",
    [select("distribution", "Distribution", ["Debian / Ubuntu", "Alpine"])],
    (v) =>
      v.distribution === "Alpine"
        ? "apk add --no-cache openssh-client"
        : "sudo apt-get update && sudo apt-get install openssh-client",
    { note: "The Alpine command runs as root." },
  ),
  r(
    "log",
    "Follow an application log",
    "Print the last lines of a log and keep following it across rotation.",
    [
      pathField("file", "Log file", "/var/log/nginx/error.log"),
      field("lines", "Starting lines", "100", {
        type: "number",
        default: "100",
        validate: (v) =>
          /^\d{1,6}$/.test(v) && Number(v) > 0
            ? ""
            : "Enter 1 to 999999 lines.",
      }),
    ],
    (v) => `tail -n ${v.lines} -F ${localPath(v.file)}`,
    { tags: ["logs", "tail", "error", "debug"] },
  ),
  r(
    "disk",
    "Check available disk space",
    "Show filesystem capacity and available space for a directory.",
    [pathField("path", "Directory", ".", { default: "." })],
    (v) => "df -h " + localPath(v.path),
    { tags: ["storage", "disk usage", "df"] },
  ),
];

export default serverRecipes;
