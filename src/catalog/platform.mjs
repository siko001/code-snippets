import wordpress from "./platform-wordpress.mjs";
import mysql from "./platform-sql.mjs";
import cloud from "./platform-cloud.mjs";

const platformRecipes = [...wordpress, ...mysql, ...cloud];

export default platformRecipes;
