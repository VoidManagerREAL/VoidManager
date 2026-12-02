// Makes VoidManager's release signing key, once: the built-in updater only installs an update signed with it.
// - Writes the public half into src-tauri/src/self_update.rs (PUBLIC_KEY): commit that.
// - Writes the private half to voidmanager-update-key.pem (git-ignored). Put its whole text in a GitHub
//   secret named VOIDMANAGER_UPDATE_KEY (Settings > Secrets and variables > Actions), then keep the file
//   somewhere safe, off the repository. Whoever has it can push updates to every installed VoidManager.
// `--force` replaces a key already set: copies installed with the old key then can't update.
import { generateKeyPairSync } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const rs = join(root, "src-tauri", "src", "self_update.rs");
const pem = join(root, "voidmanager-update-key.pem");
const src = readFileSync(rs, "utf8");
const current = src.match(/const PUBLIC_KEY: &str = "([0-9a-f]*)";/);
if (!current) throw new Error("PUBLIC_KEY not found in self_update.rs");
if (current[1] && !process.argv.includes("--force")) {
  console.error("A release key is already set in self_update.rs. Use --force to replace it (installed copies would stop updating).");
  process.exit(1);
}
if (existsSync(pem) && !process.argv.includes("--force")) {
  console.error(`${pem} already exists: keep it, or use --force.`);
  process.exit(1);
}

const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = publicKey.export({ format: "jwk" });
const hex = Buffer.concat([Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]).toString("hex");
writeFileSync(rs, src.replace(current[0], `const PUBLIC_KEY: &str = "${hex}";`));
writeFileSync(pem, privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });
console.log(`Public key written to src-tauri/src/self_update.rs (commit it).`);
console.log(`Private key written to ${pem}: add its text as the VOIDMANAGER_UPDATE_KEY secret, then move it somewhere safe.`);
