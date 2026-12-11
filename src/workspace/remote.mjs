import { q } from "../catalog/format.mjs";
import {
  hostField,
  sshUser,
  portField,
  pathField,
  localPath,
} from "../catalog/ops-fields.mjs";

export const remoteFields = [
  { ...hostField, key: "sshHost" },
  { ...sshUser, key: "sshUser" },
  {
    ...portField("sshPort", "SSH port"),
    default: "",
    optional: true,
    profileKey: "port",
  },
  pathField("sshKey", "Identity file", "~/.ssh/id_ed25519", {
    optional: true,
    profileKey: "keyPath",
  }),
];
export function withRemote(recipe, mode) {
  if (
    mode !== "ssh" ||
    recipe.category !== "wordpress" ||
    (recipe.lang && recipe.lang !== "shell")
  )
    return recipe;
  return {
    ...recipe,
    fields: [...remoteFields, ...recipe.fields],
    build: (values) => {
      const host = values.sshHost.replace(/^\[(.*)\]$/, "$1");
      const target = (values.sshUser ? values.sshUser + "@" : "") + host;
      return [
        "ssh",
        "-t",
        values.sshPort && "-p " + values.sshPort,
        values.sshKey && "-i " + localPath(values.sshKey),
        q(target),
        q(recipe.build(values)),
      ]
        .filter(Boolean)
        .join(" ");
    },
  };
}
