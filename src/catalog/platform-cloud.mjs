import { q } from "./format.mjs";
import {
  field,
  select,
  matches,
  pathValue,
  portValue,
  localPath,
} from "./platform-fields.mjs";

const cloud = (id, title, description, fields, build, extra = {}) => ({
  id: "cloud-" + id,
  category: "cloud",
  title,
  description,
  fields,
  build,
  ...extra,
});
const profile = field("awsProfile", "AWS profile", "personal", {
  optional: true,
  profileKey: "awsProfile",
});
const region = field("region", "AWS region", "eu-central-1", {
  optional: true,
});
const aws = (v) =>
  "aws" +
  (v.awsProfile ? " --profile " + q(v.awsProfile) : "") +
  (v.region ? " --region " + q(v.region) : "");
const withAws = (id, title, description, fields, build, extra = {}) =>
  cloud(
    id,
    title,
    description,
    [...fields, profile, region],
    (v) => aws(v) + " " + build(v),
    {
      tags: ["aws"],
      ...extra,
    },
  );
const instance = field("instance", "Instance ID", "i-0123456789abcdef0", {
  validate: matches(
    /^i-(?:[0-9a-f]{8}|[0-9a-f]{17})$/,
    "Enter an EC2 instance ID.",
  ),
});
const keyFile = field(
  "keyFile",
  "Private key file",
  "/home/me/.ssh/project.pem",
  {
    validate: pathValue,
    profileKey: "keyPath",
    hint: "Enter the path only.",
  },
);
const bucket = field("bucket", "S3 bucket", "project-files", {
  validate: matches(
    /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/,
    "Enter a bucket name without the s3:// prefix.",
  ),
});
const object = field("object", "Object key", "exports/site.sql", {
  validate: matches(/^[^/]/, "Use a key without a leading slash."),
});
const local = field("local", "Local file", "./site.sql", {
  validate: pathValue,
});
const s3 = (v) => q("s3://" + v.bucket + "/" + (v.object || ""));
const prefix = {
  ...object,
  label: "Object prefix",
  placeholder: "backups/",
  optional: true,
};
const s3Ops = [
  withAws(
    "buckets",
    "List S3 buckets",
    "List buckets visible to your configured AWS account.",
    [],
    () => "s3 ls",
  ),
  withAws(
    "objects",
    "List S3 objects",
    "Browse a prefix or list every object beneath it.",
    [bucket, prefix, select("depth", "Listing", ["One level", "Recursive"])],
    (v) => "s3 ls " + s3(v) + (v.depth === "Recursive" ? " --recursive" : ""),
  ),
];
for (const upload of [true, false]) {
  const way = upload ? "to" : "from";
  const operands = (v) =>
    upload
      ? localPath(v.local) + " " + s3(v)
      : s3(v) + " " + localPath(v.local);
  s3Ops.push(
    withAws(
      "s3-copy-" + way,
      upload ? "Upload a file to S3" : "Download a file from S3",
      upload
        ? "Copy one local file into a bucket."
        : "Copy one object to a local destination.",
      [bucket, object, local],
      (v) => "s3 cp " + operands(v),
    ),
  );
  s3Ops.push(
    withAws(
      "s3-sync-" + way,
      upload ? "Sync a folder to S3" : "Sync an S3 prefix to disk",
      "Compare source and destination and transfer changed files.",
      [
        bucket,
        prefix,
        { ...local, label: "Local directory", placeholder: "./exports" },
        select("mode", "Action", ["Preview transfers", "Sync files"]),
      ],
      (v) =>
        "s3 sync " +
        operands(v) +
        (v.mode === "Preview transfers" ? " --dryrun" : ""),
      {
        note: "Run the preview first. Sync can overwrite files at the destination.",
      },
    ),
  );
}
const subscription = field(
  "subscription",
  "Azure subscription ID or name",
  "Development",
  {
    profileKey: "subscription",
  },
);
const group = field("group", "Resource group", "my-app-rg");
const app = field("app", "Web app name", "my-app-staging");
const appArgs = (v) =>
  " --subscription " +
  q(v.subscription) +
  " --resource-group " +
  q(v.group) +
  " --name " +
  q(v.app);
const env = field("environment", "Trellis environment", "staging", {
  default: "staging",
  validate: matches(/^[\w][\w.-]*$/, "Use an inventory environment name."),
});
const site = field("site", "Site name", "example.com", {
  validate: matches(
    /^[A-Za-z0-9][A-Za-z0-9.-]*$/,
    "Enter the configured site name.",
  ),
});
const port = field("port", "Local tunnel port", "2222", {
  validate: portValue,
});
const netHost = field(
  "host",
  "Public hostname or IP address",
  "ec2.example.com",
  {
    validate: matches(
      /^(?:[a-zA-Z0-9][a-zA-Z0-9.-]*|[a-fA-F0-9]*:[a-fA-F0-9:]+)$/,
      "Enter a hostname or IP address without a protocol or user.",
    ),
  },
);
const cloudRecipes = [
  cloud(
    "aws-configure",
    "Configure an AWS CLI profile",
    "Set the default credentials, region and output format in your terminal.",
    [profile],
    (v) =>
      "aws configure" + (v.awsProfile ? " --profile " + q(v.awsProfile) : ""),
  ),
  withAws(
    "aws-identity",
    "Check AWS account identity",
    "Show the active account and principal before changing resources.",
    [],
    () => "sts get-caller-identity",
  ),
  withAws(
    "ec2-list",
    "List EC2 instances",
    "Show instance IDs, names, states and IP addresses.",
    [],
    () =>
      "ec2 describe-instances --query 'Reservations[].Instances[].[InstanceId,Tags[?Key==\u0060Name\u0060].Value | [0],State.Name,PublicIpAddress]' --output table",
  ),
  withAws(
    "ec2-start",
    "Start an EC2 instance",
    "Start a stopped instance by ID.",
    [instance],
    (v) => "ec2 start-instances --instance-ids " + q(v.instance),
    { caution: "Running instances can incur AWS charges." },
  ),
  withAws(
    "ec2-stop",
    "Stop an EC2 instance",
    "Stop a running instance by ID.",
    [instance],
    (v) => "ec2 stop-instances --instance-ids " + q(v.instance),
    { caution: "Interrupts services running on this instance." },
  ),
  cloud(
    "ec2-ssh",
    "SSH into an EC2 instance",
    "Use the AMI’s login user and local SSH key.",
    [
      netHost,
      field("user", "AMI user", "ec2-user", {
        default: "ec2-user",
        validate: matches(
          /^[a-z_][a-z0-9_-]*$/i,
          "Use the AMI login name, e.g. ubuntu.",
        ),
      }),
      keyFile,
    ],
    (v) => "ssh -i " + localPath(v.keyFile) + " " + q(v.user + "@" + v.host),
    { tags: ["aws", "amazon", "ec2"] },
  ),
  cloud(
    "ec2-local-user",
    "Switch to an EC2 login user",
    "Open a login shell as the selected local account on an EC2 instance.",
    [
      field("user", "Local Linux user", "ec2-user", {
        default: "ec2-user",
        validate: matches(
          /^[a-z_][a-z0-9_-]*$/i,
          "Enter a local account name.",
        ),
      }),
    ],
    (v) => "sudo --login --user=" + q(v.user),
    {
      tags: ["aws", "sudo", "switch user", "su"],
      note: "Run from a shell on the instance with sudo access.",
    },
  ),
  ...s3Ops,
  cloud(
    "azure-login",
    "Sign in to Azure",
    "Authenticate and optionally select your subscription.",
    [{ ...subscription, optional: true }],
    (v) =>
      "az login" +
      (v.subscription
        ? " && az account set --subscription " + q(v.subscription)
        : ""),
  ),
  cloud(
    "azure-account",
    "Inspect the active Azure subscription",
    "Show the current account and subscription details.",
    [],
    () => "az account show --output table",
  ),
  cloud(
    "azure-tunnel",
    "Open an Azure App Service tunnel",
    "Connect to a Linux web app through a local TCP port.",
    [subscription, group, app, { ...port, optional: true }],
    (v) =>
      "az webapp create-remote-connection" +
      appArgs(v) +
      (v.port ? " --port " + q(v.port) : ""),
    {
      note: "Leave this terminal open. Use the local port printed by Azure CLI in a second terminal. The app must support remote connections.",
    },
  ),
  cloud(
    "azure-ssh",
    "Open an Azure Web App shell",
    "Open the interactive SSH session through Azure CLI.",
    [subscription, group, app],
    (v) => "az webapp ssh" + appArgs(v),
  ),
  cloud(
    "azure-key",
    "Load a project SSH key",
    "Start an SSH agent in this shell and add the project key.",
    [keyFile],
    (v) => 'eval "$(ssh-agent -s)" && ssh-add ' + localPath(v.keyFile),
    { tags: ["azure", "deploy", "git"] },
  ),
  cloud(
    "azure-inventory",
    "Build a Trellis tunnel inventory entry",
    "Generate the host line for a Trellis Ansible inventory.",
    [
      field("alias", "Inventory host alias", "app-staging", {
        validate: matches(
          /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/,
          "Use an inventory hostname.",
        ),
      }),
      port,
    ],
    (v) => v.alias + " ansible_host=127.0.0.1 ansible_port=" + v.port,
    {
      lang: "ini",
      note: "Place inside the appropriate existing group in your Trellis hosts file. The port must match the local Azure tunnel.",
    },
  ),
  cloud(
    "trellis-deploy",
    "Deploy a Trellis site",
    "Deploy one configured site from the project directory.",
    [
      field("path", "Project directory", "/code/site", { validate: pathValue }),
      env,
      site,
    ],
    (v) =>
      "cd " +
      localPath(v.path) +
      " && trellis deploy " +
      q(v.environment) +
      " " +
      q(v.site),
    {
      caution: "Publishes the project to the selected environment.",
      tags: ["azure", "wordpress", "trellis"],
    },
  ),
  cloud(
    "cf-identity",
    "Check Cloudflare identity",
    "Verify the Wrangler account before a deployment.",
    [],
    () => "npx wrangler whoami",
    { tags: ["cloudflare", "workers", "wrangler"] },
  ),
  cloud(
    "cf-preview",
    "Build a Worker deployment preview",
    "Bundle and validate the Worker configuration locally.",
    [],
    () => "npx wrangler deploy --dry-run",
    { tags: ["cloudflare", "workers", "wrangler"] },
  ),
];

export default cloudRecipes;
