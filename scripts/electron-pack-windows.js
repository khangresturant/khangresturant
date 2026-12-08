/**
 * Windows pack: dir → patch runtime exe → NSIS (PowerShell-safe, no ";" in npm script).
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const outDir = path.join(root, "dist-electron", "win-unpacked");
const brandedExe = path.join(outDir, "Cook Swift.exe");

function runNpx(builderArgs, { allowFail = false } = {}) {
  const isWin = process.platform === "win32";
  const args = ["electron-builder@25.1.8", ...builderArgs];
  const result = spawnSync(isWin ? "npx.cmd" : "npx", args, {
    cwd: root,
    stdio: "inherit",
    shell: isWin,
    env: process.env,
  });
  if (!allowFail && (result.status ?? 1) !== 0) {
    console.error("[electron-pack-windows] electron-builder failed:", args.join(" "));
    process.exit(result.status ?? 1);
  }
  return result.status ?? 0;
}

function runNode(scriptRel) {
  const result = spawnSync(process.execPath, [path.join(root, scriptRel)], {
    cwd: root,
    stdio: "inherit",
  });
  if ((result.status ?? 1) !== 0) {
    console.error(`[electron-pack-windows] Failed: node ${scriptRel}`);
    process.exit(result.status ?? 1);
  }
}

function syncAppResources() {
  const appDir = path.join(outDir, "resources", "app");
  if (fs.existsSync(appDir)) {
    console.log("[electron-pack-windows] Cleaning stale resources/app...");
    fs.rmSync(appDir, { recursive: true, force: true });
  }
  fs.mkdirSync(appDir, { recursive: true });

  console.log("[electron-pack-windows] Syncing latest app source into resources/app...");

  const pkgPath = path.join(root, "package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  const appPkg = {
    name: pkg.build?.productName || pkg.name,
    version: pkg.version,
    description: pkg.description,
    author: pkg.author,
    private: pkg.private,
    main: pkg.main || "electron/main.js",
  };
  fs.writeFileSync(
    path.join(appDir, "package.json"),
    JSON.stringify(appPkg, null, 2)
  );

  const electronDest = path.join(appDir, "electron");
  fs.mkdirSync(electronDest, { recursive: true });
  fs.cpSync(path.join(root, "electron"), electronDest, {
    recursive: true,
    dereference: true,
  });

  if (fs.existsSync(path.join(root, "public"))) {
    const publicDest = path.join(appDir, "public");
    fs.mkdirSync(publicDest, { recursive: true });
    fs.cpSync(path.join(root, "public"), publicDest, {
      recursive: true,
      dereference: true,
    });
  }

  if (fs.existsSync(path.join(root, "runtime"))) {
    const runtimeDest = path.join(appDir, "runtime");
    fs.mkdirSync(runtimeDest, { recursive: true });
    fs.cpSync(path.join(root, "runtime"), runtimeDest, {
      recursive: true,
      dereference: true,
    });
  }

  const standaloneSrc = path.join(root, ".next", "standalone");
  const standaloneDest = path.join(appDir, ".next", "standalone");
  if (fs.existsSync(standaloneSrc)) {
    console.log(
      "[electron-pack-windows] Syncing fresh standalone to resources/app/.next/standalone..."
    );
    fs.mkdirSync(path.dirname(standaloneDest), { recursive: true });
    fs.cpSync(standaloneSrc, standaloneDest, {
      recursive: true,
      dereference: true,
      filter: (src) => {
        const rel = path.relative(standaloneSrc, src).replace(/\\/g, "/");
        return rel !== "dist-electron" && !rel.startsWith("dist-electron/");
      },
    });
  }

  const staticSrc = path.join(root, ".next", "static");
  const staticDest = path.join(appDir, ".next", "static");
  if (fs.existsSync(staticSrc)) {
    fs.mkdirSync(path.dirname(staticDest), { recursive: true });
    fs.cpSync(staticSrc, staticDest, {
      recursive: true,
      dereference: true,
    });
  }

  /** Next embedded server resolves chunks from standalone/.next/static — required for login UI. */
  const staticInStandalone = path.join(standaloneDest, ".next", "static");
  if (fs.existsSync(staticSrc) && fs.existsSync(standaloneDest)) {
    fs.mkdirSync(path.dirname(staticInStandalone), { recursive: true });
    fs.cpSync(staticSrc, staticInStandalone, {
      recursive: true,
      dereference: true,
    });
  }
  const publicSrc = path.join(root, "public");
  const publicInStandalone = path.join(standaloneDest, "public");
  if (fs.existsSync(publicSrc) && fs.existsSync(standaloneDest)) {
    fs.mkdirSync(publicInStandalone, { recursive: true });
    fs.cpSync(publicSrc, publicInStandalone, {
      recursive: true,
      dereference: true,
    });
  }
}

console.log("[electron-pack-windows] electron-builder --win --dir ...");
runNpx(["--win", "--dir"], { allowFail: true });

runNode("scripts/patch-electron-runtime.js");

if (fs.existsSync(path.join(root, ".next", "standalone", "server.js"))) {
  runNode("scripts/prepare_standalone.js");
}

syncAppResources();

if (!fs.existsSync(brandedExe)) {
  console.error("[electron-pack-windows] Missing", brandedExe);
  process.exit(1);
}

runNode("scripts/prune-electron-app.js");

const portableOnly =
  process.argv.includes("--portable") ||
  process.env.ELECTRON_PORTABLE_ONLY === "1";

if (portableOnly) {
  console.log(
    "[electron-pack-windows] Portable ready (skipped NSIS):",
    brandedExe
  );
  process.exit(0);
}

console.log(
  "[electron-pack-windows] NSIS installer (large app — may take several minutes)…"
);
runNpx(["--win", "nsis", "--prepackaged", "dist-electron/win-unpacked"]);

console.log("[electron-pack-windows] Done.");