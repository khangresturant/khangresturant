/**
 * Ensures dist-electron/win-unpacked has a branded Cook Swift.exe.
 * electron-builder can fail to rename when the Electron cache zip is corrupt (no electron.exe).
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.join(__dirname, "..");
const pkg = require(path.join(root, "package.json"));
const electronVersion =
  (pkg.devDependencies && pkg.devDependencies.electron) || "32.2.8";
const ver = String(electronVersion).replace(/^\^/, "");

const outDir = path.join(root, "dist-electron", "win-unpacked");
const productName = (pkg.build && pkg.build.productName) || "Cook Swift";
const brandedExe = path.join(outDir, `${productName}.exe`);
const electronExe = path.join(outDir, "electron.exe");
const npmDist = path.join(root, "node_modules", "electron", "dist");
const npmElectronExe = path.join(npmDist, "electron.exe");

function hasRunnableExe() {
  return fs.existsSync(brandedExe) || fs.existsSync(electronExe);
}

function renameToBranded() {
  if (!fs.existsSync(electronExe) || fs.existsSync(brandedExe)) return;
  fs.renameSync(electronExe, brandedExe);
}

function copyRuntimeFromNodeModules() {
  if (!fs.existsSync(npmElectronExe)) {
    console.error("[patch-electron-runtime] Missing", npmElectronExe);
    return false;
  }
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  console.log("[patch-electron-runtime] Copying Electron runtime from node_modules...");
  for (const name of fs.readdirSync(npmDist)) {
    const from = path.join(npmDist, name);
    const to = path.join(outDir, name);
    const stat = fs.statSync(from);
    if (stat.isDirectory()) {
      if (!fs.existsSync(to)) {
        fs.cpSync(from, to, { recursive: true });
      }
      continue;
    }
    const mustRefresh = name === "electron.exe" || name === "ffmpeg.dll";
    if (!fs.existsSync(to) || mustRefresh) {
      fs.copyFileSync(from, to);
    }
  }
  return fs.existsSync(electronExe) || fs.existsSync(brandedExe);
}

function zipLooksValid(zipPath) {
  try {
    execFileSync("tar", ["-tf", zipPath], { stdio: "pipe", timeout: 60000 });
    return true;
  } catch {
    return false;
  }
}

function extractFromZip() {
  const zipName = `electron-v${ver}-win32-x64.zip`;
  const cacheZip = path.join(
    process.env.LOCALAPPDATA || "",
    "electron",
    "Cache",
    zipName
  );
  const localZip = path.join(root, `.cache-${zipName}`);
  let zipPath = fs.existsSync(cacheZip)
    ? cacheZip
    : fs.existsSync(localZip)
      ? localZip
      : null;

  if (!zipPath) {
    console.warn(`[patch-electron-runtime] No ${zipName} in cache.`);
    return false;
  }

  if (!zipLooksValid(zipPath)) {
    console.error(
      `[patch-electron-runtime] Corrupt cache zip (delete and rebuild): ${zipPath}`
    );
    try {
      fs.unlinkSync(zipPath);
      console.log("[patch-electron-runtime] Deleted corrupt zip — next build will re-download.");
    } catch {
      /* ignore */
    }
    return false;
  }

  console.log("[patch-electron-runtime] Extracting", zipPath, "→", outDir);
  execFileSync("tar", ["-xf", zipPath, "-C", outDir], { stdio: "inherit" });
  return fs.existsSync(electronExe);
}

function main() {
  if (!fs.existsSync(outDir)) {
    console.error("[patch-electron-runtime] Missing output dir:", outDir);
    process.exit(1);
  }

  if (hasRunnableExe()) {
    renameToBranded();
    console.log("[patch-electron-runtime] Runtime OK:", brandedExe);
    process.exit(0);
  }

  if (!copyRuntimeFromNodeModules()) {
    if (!extractFromZip()) {
      if (!copyRuntimeFromNodeModules()) {
        console.error(
          "[patch-electron-runtime] Could not restore electron.exe. Run: npm install electron"
        );
        process.exit(1);
      }
    }
  }

  renameToBranded();

  if (!hasRunnableExe()) {
    console.error("[patch-electron-runtime] Still no executable in", outDir);
    process.exit(1);
  }

  console.log("[patch-electron-runtime] Done:", brandedExe);
}

main();