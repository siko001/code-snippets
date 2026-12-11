import server from "./ops-server.mjs";
import git from "./ops-git.mjs";
import { shellRecipes, herdRecipes } from "./ops-shell.mjs";

const opsRecipes = [...server, ...git, ...shellRecipes, ...herdRecipes];

export default opsRecipes;
