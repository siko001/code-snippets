import { q } from "./format.mjs";
import {
  field,
  select,
  recipe,
  portField,
  pathField,
  localPath,
  identifier,
  match,
} from "./ops-fields.mjs";

const r = recipe("shell");
const herd = recipe("herd");
const os = select("os", "System", ["macOS", "Linux"]);
const intf = field("interface", "Network interface", "en0", {
  validate: identifier,
});
const shellProfile = select("file", "Shell configuration", [
  "~/.zshrc",
  "~/.bashrc",
  "~/.bash_profile",
]);
const domainPattern =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const domain = field("domain", "Public hostname", "preview.example.com", {
  validate: match(
    domainPattern,
    "Enter a hostname you control, without a scheme or port.",
  ),
});
const tunnel = field("tunnel", "Tunnel name or UUID", "project-preview", {
  validate: identifier,
});
const uuid = field(
  "uuid",
  "Tunnel UUID",
  "12345678-1234-4abc-8000-0123456789ab",
  {
    hint: "Use the UUID reported by cloudflared tunnel create.",
    validate: match(
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
      "Enter the UUID reported by cloudflared.",
    ),
  },
);
const tunnelConfig = pathField(
  "config",
  "Configuration file",
  "~/.cloudflared/config.yml",
);
const service = field("service", "Homebrew formula", "postgresql@16", {
  validate: match(
    /^[a-z0-9][a-z0-9+@._-]*(?:\/[a-z0-9][a-z0-9+@._-]*){0,2}$/i,
    "Enter a Homebrew formula name.",
  ),
});
const site = field("site", "Site name", "my-app", { validate: identifier });
const project = pathField("directory", "Project directory", "~/code/my-app", {
  profileKey: "localPath",
});
const routeLines = (v) =>
  (v || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.split(/\s+/));
function checkRoutes(value) {
  const routes = routeLines(value);
  const seen = new Set();
  for (const [host, port, ...extra] of routes) {
    if (
      !domainPattern.test(host) ||
      !/^\d+$/.test(port) ||
      Number(port) < 1 ||
      Number(port) > 65535 ||
      extra.length
    )
      return "Enter a hostname and local port on each line.";
    if (seen.has(host.toLowerCase()))
      return "Each hostname must appear only once.";
    seen.add(host.toLowerCase());
  }
  return routes.length ? "" : "Add at least one route.";
}

export const shellRecipes = [
  r(
    "ports",
    "List listening ports",
    "See the local processes with a listening TCP socket.",
    [os],
    (v) => (v.os === "Linux" ? "ss -ltnp" : "lsof -nP -iTCP -sTCP:LISTEN"),
    { tags: ["network", "netstat", "lsof", "ss"] },
  ),
  r(
    "port-process",
    "Find the process using a port",
    "Look up a listening TCP service by port number.",
    [portField("port", "Local port", "3000")],
    (v) => `lsof -nP -iTCP:${v.port} -sTCP:LISTEN`,
    { tags: ["address in use", "pid", "network", "EADDRINUSE"] },
  ),
  r(
    "interfaces",
    "List local network addresses",
    "Display the addresses assigned to this machine’s network interfaces.",
    [os],
    (v) =>
      v.os === "Linux"
        ? "ip -brief address"
        : 'ifconfig | awk \'/^[^[:space:]]/ { iface=$1 } $1 == "inet" || $1 == "inet6" { print iface, $2 }\'',
  ),
  r(
    "interface-ip",
    "Read an interface IP address",
    "Show the IPv4 address assigned to a specific local interface.",
    [os, intf],
    (v) =>
      v.os === "Linux"
        ? "ip -4 address show dev " + q(v.interface)
        : "ipconfig getifaddr " + q(v.interface),
  ),
  r(
    "public-ip",
    "Check your public IP address",
    "Ask ipify for the public IP of the machine running the command.",
    [],
    () => "curl -fsS https://api.ipify.org && printf '\\n'",
    { tags: ["network", "external", "WAN", "ifconfig"] },
  ),
  r(
    "ip-details",
    "Look up a public IP address",
    "Read IPinfo’s public network information for an address or your current connection.",
    [
      field("address", "Public IP address", "1.1.1.1", {
        optional: true,
        validate: (v) => {
          if (!v) return "";
          if (
            /^(?:\d{1,3}\.){3}\d{1,3}$/.test(v) &&
            v.split(".").every((n) => Number(n) <= 255)
          )
            return "";
          try {
            if (
              /^[0-9a-f:]+$/i.test(v) &&
              v.includes(":") &&
              new URL("http://[" + v + "]").hostname
            )
              return "";
          } catch {}
          return "Enter an IPv4 or IPv6 address.";
        },
      }),
    ],
    (v) =>
      "curl -fsS " +
      q(
        "https://ipinfo.io/" +
          (v.address ? encodeURIComponent(v.address) + "/" : "") +
          "json",
      ),
    { tags: ["network", "geolocation", "hostname"] },
  ),
  r(
    "edit-config",
    "Edit a shell profile",
    "Open the startup file for zsh or Bash.",
    [shellProfile, select("editor", "Editor", ["nano", "vim"])],
    (v) => v.editor + " " + localPath(v.file),
  ),
  r(
    "reload-config",
    "Reload a shell profile",
    "Apply saved aliases and environment settings in your current shell.",
    [shellProfile],
    (v) => ". " + localPath(v.file),
    { tags: ["source", "zshrc", "bashrc"] },
  ),
  r(
    "alias",
    "Create a shell alias",
    "Define a shortcut for the current session or append it to your shell profile.",
    [
      field("name", "Alias name", "pa", {
        validate: match(
          /^[A-Za-z_][A-Za-z0-9_-]*$/,
          "Start with a letter or underscore, then use letters, numbers, underscores or hyphens.",
        ),
      }),
      field("command", "Command to run", "php artisan"),
      select("scope", "Apply to", [
        "Current shell",
        "Append to ~/.zshrc",
        "Append to ~/.bashrc",
      ]),
    ],
    (v) => {
      const alias = "alias " + v.name + "=" + q(v.command);
      if (v.scope === "Current shell") return alias;
      const file = v.scope.endsWith(".zshrc") ? "~/.zshrc" : "~/.bashrc";
      return (
        "printf '%s\\n' " + q(alias) + " >> " + localPath(file) + " && " + alias
      );
    },
    {
      note: "The alias runs the entered command when invoked. Appending also enables it in future sessions.",
    },
  ),
  r(
    "stop-process",
    "Stop a local process by PID",
    "Send TERM to a specific process after checking its PID with lsof or ps.",
    [
      field("pid", "Process ID", "4821", {
        type: "number",
        validate: (v) =>
          /^\d+$/.test(v) && Number(v) > 1 && Number(v) < 2147483648
            ? ""
            : "Use a single process ID greater than 1.",
      }),
      select("signal", "Signal", ["TERM (graceful)", "KILL (immediate)"]),
    ],
    (v) => `kill -${v.signal.startsWith("TERM") ? "TERM" : "KILL"} ${v.pid}`,
    {
      caution:
        "KILL stops the selected process immediately without allowing cleanup.",
      tags: ["pkill", "kill", "Herd", "process"],
    },
  ),
  r(
    "tunnel-login",
    "Sign in to Cloudflare Tunnel",
    "Authorise cloudflared for a zone in your own Cloudflare account.",
    [],
    () => "cloudflared tunnel login",
    { tags: ["cloudflared", "tunnel"] },
  ),
  r(
    "tunnel-create",
    "Create a Cloudflare Tunnel",
    "Create a locally managed tunnel and receive its UUID and credentials-file path.",
    [tunnel],
    (v) => "cloudflared tunnel create " + q(v.tunnel),
    {
      note: "Run once per tunnel. Each tunnel uses its own credentials file and configuration.",
    },
  ),
  r(
    "tunnel-config",
    "Configure Cloudflare Tunnel hostnames",
    "Generate an ingress configuration for one or more local HTTP services.",
    [
      uuid,
      pathField(
        "credentials",
        "Credentials JSON path",
        "/Users/you/.cloudflared/UUID.json",
        {
          validate: (v) =>
            v && (!v.startsWith("/") || /[\x00-\x1f]/.test(v))
              ? "Use the complete absolute file path."
              : "",
        },
      ),
      field(
        "routes",
        "Hostnames and ports",
        "preview.example.com 3000\napi.example.com 8000",
        {
          type: "textarea",
          hint: "Enter one hostname and local port per line, separated by a space.",
          validate: checkRoutes,
        },
      ),
    ],
    (v) =>
      [
        "tunnel: " + JSON.stringify(v.uuid),
        "credentials-file: " + JSON.stringify(v.credentials),
        "ingress:",
        ...routeLines(v.routes).map(
          ([h, p]) =>
            "  - hostname: " +
            JSON.stringify(h) +
            "\n    service: http://localhost:" +
            p,
        ),
        "  - service: http_status:404",
      ].join("\n"),
    {
      lang: "yaml",
      tags: ["cloudflared", "multihost", "multiple tunnels", "ingress"],
      note: "Save as a YAML file. For separate tunnels, generate a file for each UUID and run each with its own config.",
    },
  ),
  r(
    "tunnel-route",
    "Route a hostname to a tunnel",
    "Create a DNS record in your Cloudflare zone for a configured hostname.",
    [tunnel, domain],
    (v) => "cloudflared tunnel route dns " + q(v.tunnel) + " " + q(v.domain),
    { tags: ["cloudflared", "DNS"] },
  ),
  r(
    "tunnel-run",
    "Run a named Cloudflare Tunnel",
    "Start a locally managed tunnel with a name or UUID and optional config file.",
    [tunnel, { ...tunnelConfig, optional: true }],
    (v) =>
      v.config
        ? `cloudflared tunnel --config ${localPath(v.config)} ingress validate && cloudflared tunnel --config ${localPath(v.config)} run ${q(v.tunnel)}`
        : "cloudflared tunnel run " + q(v.tunnel),
    { tags: ["cloudflared", "named tunnel"] },
  ),
  r(
    "tunnel-run-config",
    "Run a tunnel from its configuration",
    "Validate a local configuration and run the tunnel UUID defined in the file.",
    [tunnelConfig],
    (v) =>
      `cloudflared tunnel --config ${localPath(v.config)} ingress validate && cloudflared tunnel --config ${localPath(v.config)} run`,
    { tags: ["cloudflared", "named tunnel", "multiple tunnels"] },
  ),
  r(
    "ngrok",
    "Share a local development site",
    "Forward a development HTTP or HTTPS service through your ngrok account.",
    [
      select("protocol", "Local scheme", ["http", "https"]),
      field("host", "Local host", "localhost", {
        default: "localhost",
        validate: identifier,
      }),
      portField("port", "Local port", "3000"),
      { ...domain, optional: true, label: "Reserved ngrok hostname" },
      select("header", "Upstream Host header", [
        "Keep original",
        "Rewrite to local host",
      ]),
      {
        ...pathField("policy", "Traffic policy file", "./ngrok-policy.yml"),
        optional: true,
        hint: "Optional ngrok Traffic Policy for authentication or access rules.",
      },
    ],
    (v) =>
      "ngrok http " +
      q(v.protocol + "://" + v.host + ":" + v.port) +
      (v.domain ? " --url=" + q("https://" + v.domain) : "") +
      (v.header === "Rewrite to local host" ? " --host-header=rewrite" : "") +
      (v.policy ? " --traffic-policy-file=" + localPath(v.policy) : ""),
    {
      tags: ["ngrok", "tunnel", "http", "https", "share", "Herd"],
      note: "This creates an externally reachable endpoint for the selected development service. The agent chooses its region automatically.",
    },
  ),
  r(
    "ngrok-check",
    "Check ngrok configuration",
    "Validate the current agent configuration file.",
    [],
    () => "ngrok config check",
  ),
  r(
    "ngrok-list",
    "List ngrok tunnels",
    "Read tunnel details using an ngrok CLI configured with account API access.",
    [],
    () => "ngrok api tunnels list",
  ),
];

export const herdRecipes = [
  herd(
    "sites",
    "List Herd sites",
    "Show parked and linked sites in your local Laravel Herd installation.",
    [],
    () => "herd sites",
  ),
  herd(
    "site-link",
    "Link a project with Herd",
    "Serve an existing project from its own local .test domain.",
    [project, site],
    (v) => "cd " + localPath(v.directory) + " && herd link " + q(v.site),
  ),
  herd(
    "site-open",
    "Open a Herd site",
    "Open the site for a project directory in the default browser.",
    [project],
    (v) => "cd " + localPath(v.directory) + " && herd open",
  ),
  herd(
    "secure",
    "Secure a local Herd site",
    "Enable local HTTPS for a linked or parked project.",
    [project],
    (v) => "cd " + localPath(v.directory) + " && herd secure",
  ),
  herd(
    "php",
    "Set a site’s PHP version",
    "Isolate a Herd site to a specific installed PHP version.",
    [
      project,
      field("version", "PHP version", "8.3", {
        validate: match(/^\d+\.\d+$/, "Use a major.minor version such as 8.3."),
      }),
    ],
    (v) => "cd " + localPath(v.directory) + " && herd isolate " + q(v.version),
  ),
  herd(
    "services",
    "List Homebrew services",
    "Display all services managed by Homebrew on this machine.",
    [],
    () => "brew services list",
    { tags: ["brew", "macOS", "service status"] },
  ),
  herd(
    "service",
    "Manage a Homebrew service",
    "Inspect, start, stop or restart a service installed with Homebrew.",
    [
      service,
      select("action", "Action", ["Inspect", "Start", "Stop", "Restart"]),
    ],
    (v) =>
      "brew services " +
      { Inspect: "info", Start: "start", Stop: "stop", Restart: "restart" }[
        v.action
      ] +
      " " +
      q(v.service),
    {
      tags: ["brew", "macOS", "service status", "nginx", "PHP"],
      note: "Homebrew manages these services separately from the processes managed by Herd.",
    },
  ),
];
