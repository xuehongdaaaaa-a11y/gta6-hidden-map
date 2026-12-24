import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const UPSTREAM_BASE = "https://gta6.fbritoferreira.com/data/";
const FILES = ["locations.json", "districts.json", "labels.json"];
const DATA_FILES = ["hidden-locations.json", "extra-hidden.json", "excluded-ids.json", "meta.json", "fences.json", "districts.json", "labels.json"];

const ROOT = process.cwd();
const PUBLIC_DATA = path.join(ROOT, "public/data");
const STATE_DIR = path.join(ROOT, "data");
const STATE_PATH = path.join(STATE_DIR, "sync-state.json");
const CHANGELOG_PATH = path.join(PUBLIC_DATA, "changelog.json");

const args = new Set(process.argv.slice(2));
const FORCE = args.has("--force");
const DRY_RUN = args.has("--dry-run");
const NO_BUILD = args.has("--no-build");

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

async function fetchWithTimeout(url, opts = {}, ms = 25000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function computeDiff(prevCore, prevExtra, nextCore, nextExtra) {
  const prevCoreIds = new Set(prevCore.map((x) => x.id));
  const prevExtraIds = new Set(prevExtra.map((x) => x.id));
  const nextCoreIds = new Set(nextCore.map((x) => x.id));
  const nextExtraIds = new Set(nextExtra.map((x) => x.id));

  const addedCore = nextCore.filter((x) => !prevCoreIds.has(x.id));
  const addedExtra = nextExtra.filter((x) => !prevExtraIds.has(x.id));
  const removedCore = prevCore.filter((x) => !nextCoreIds.has(x.id));
  const removedExtra = prevExtra.filter((x) => !nextExtraIds.has(x.id));

  return {
    addedCoreCount: addedCore.length,
    addedExtraCount: addedExtra.length,
    removedCoreCount: removedCore.length,
    removedExtraCount: removedExtra.length,
    addedCoreSamples: addedCore.slice(0, 12).map((x) => ({ id: x.id, name: x.name, category: x.category })),
    addedExtraSamples: addedExtra.slice(0, 8).map((x) => ({ id: x.id, name: x.name, category: x.category })),
  };
}

function copyFiles(srcDir, dstDir, fileNames) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const name of fileNames) {
    fs.copyFileSync(path.join(srcDir, name), path.join(dstDir, name));
  }
}

async function main() {
  const prevState = readJsonSafe(STATE_PATH, {});
  const headRes = await fetchWithTimeout(`${UPSTREAM_BASE}locations.json`, { method: "HEAD" });
  if (!headRes.ok) {
    throw new Error(`Upstream HEAD failed: HTTP ${headRes.status}`);
  }

  const upstreamEtag = headRes.headers.get("etag");
  const upstreamLastModified = headRes.headers.get("last-modified");
  const upstreamLength = headRes.headers.get("content-length");

  log(`Upstream HEAD: last-modified="${upstreamLastModified || "n/a"}" etag=${upstreamEtag || "n/a"} len=${upstreamLength || "n/a"}`);

  const unchanged =
    !FORCE &&
    ((upstreamEtag && prevState.upstreamEtag === upstreamEtag) ||
      (upstreamLastModified && prevState.upstreamLastModified === upstreamLastModified && !upstreamEtag));

  if (unchanged) {
    log("No upstream changes detected. Skipping rebuild.");
    if (!DRY_RUN) {
      fs.mkdirSync(STATE_DIR, { recursive: true });
      fs.writeFileSync(
        STATE_PATH,
        JSON.stringify({ ...prevState, lastCheckedAt: new Date().toISOString() }, null, 2),
      );
    }
    return;
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "gta6-sync-"));
  const rawStage = path.join(tmpRoot, "raw");
  const outStage = path.join(tmpRoot, "out");
  const backupDir = path.join(tmpRoot, "backup");
  let preserveBackup = false;
  fs.mkdirSync(rawStage, { recursive: true });
  fs.mkdirSync(outStage, { recursive: true });

  try {
    // 1. Download upstream JSON files into isolated staging directory
    for (const file of FILES) {
      log(`Downloading ${file}...`);
      const res = await fetchWithTimeout(`${UPSTREAM_BASE}${file}`, {}, 45000);
      if (!res.ok) throw new Error(`Failed to download ${file}: HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(path.join(rawStage, file), buf);
    }

    const locHash = crypto
      .createHash("sha256")
      .update(fs.readFileSync(path.join(rawStage, "locations.json")))
      .digest("hex");

    if (!FORCE && prevState.locationsSha256 === locHash) {
      log("locations.json SHA-256 unchanged. Skipping rebuild.");
      if (!DRY_RUN) {
        fs.mkdirSync(STATE_DIR, { recursive: true });
        fs.writeFileSync(
          STATE_PATH,
          JSON.stringify(
            {
              ...prevState,
              upstreamEtag,
              upstreamLastModified,
              lastCheckedAt: new Date().toISOString(),
            },
            null,
            2,
          ),
        );
      }
      return;
    }

    // 2. Build curated datasets into isolated outStage
    log("Building curated core + extended datasets in staging...");
    execFileSync(process.execPath, [path.join(ROOT, "scripts/build-curated-data.mjs")], {
      stdio: "inherit",
      env: {
        ...process.env,
        RAW_DIR: rawStage,
        OUT_DIR: outStage,
        UPSTREAM_LAST_MODIFIED: upstreamLastModified || "",
        UPSTREAM_ETAG: upstreamEtag || "",
      },
    });

    // 3. Strict validation gate before promoting anything
    log("Running strict schema & exclusion validator on staging...");
    execFileSync(process.execPath, [path.join(ROOT, "scripts/validate-data.mjs")], {
      stdio: "inherit",
      env: { ...process.env, DATA_DIR: outStage },
    });

    const prevCore = readJsonSafe(path.join(PUBLIC_DATA, "hidden-locations.json"), []);
    const prevExtra = readJsonSafe(path.join(PUBLIC_DATA, "extra-hidden.json"), []);
    const nextCore = readJsonSafe(path.join(outStage, "hidden-locations.json"), []);
    const nextExtra = readJsonSafe(path.join(outStage, "extra-hidden.json"), []);
    const nextMeta = readJsonSafe(path.join(outStage, "meta.json"), {});

    const diff = computeDiff(prevCore, prevExtra, nextCore, nextExtra);
    log(
      `Diff summary: core +${diff.addedCoreCount}/-${diff.removedCoreCount}, extra +${diff.addedExtraCount}/-${diff.removedExtraCount}, grandTotal=${nextMeta.grandTotal}`,
    );

    if (DRY_RUN) {
      log("DRY RUN enabled — staging validated successfully; no live files modified.");
      return;
    }

    // 4. Backup live public/data & promote validated JSONs atomically with full rollback on any failure
    const existingDataFiles = DATA_FILES.filter((f) => fs.existsSync(path.join(PUBLIC_DATA, f)));
    copyFiles(PUBLIC_DATA, backupDir, existingDataFiles);
    const prevLog = readJsonSafe(CHANGELOG_PATH, []);
    const prevLogBackup = fs.existsSync(CHANGELOG_PATH) ? fs.readFileSync(CHANGELOG_PATH, "utf8") : null;
    const distDir = path.join(ROOT, "dist");
    const distNext = path.join(ROOT, "dist.next");
    const distPrev = path.join(ROOT, "dist.prev");
    const hasChanges =
      diff.addedCoreCount > 0 ||
      diff.addedExtraCount > 0 ||
      diff.removedCoreCount > 0 ||
      diff.removedExtraCount > 0 ||
      prevLog.length === 0;

    try {
      copyFiles(outStage, PUBLIC_DATA, DATA_FILES);

      // 5. Append compact changelog entry (keep latest 20)
      if (hasChanges) {
        const entry = {
          syncedAt: new Date().toISOString(),
          upstreamLastModified,
          upstreamTotal: nextMeta.upstreamTotal,
          coreTotal: nextMeta.coreTotal,
          extraTotal: nextMeta.extraTotal,
          grandTotal: nextMeta.grandTotal,
          ...diff,
        };
        const updatedLog = [entry, ...(Array.isArray(prevLog) ? prevLog : [])].slice(0, 20);
        fs.writeFileSync(CHANGELOG_PATH, JSON.stringify(updatedLog, null, 2));
      }

      // 6. Type-check & build into dist.next first, then swap dist atomically
      if (!NO_BUILD) {
        log("Type-checking & building into dist.next...");
        fs.rmSync(distNext, { recursive: true, force: true });
        fs.rmSync(distPrev, { recursive: true, force: true });
        const tscBin = path.join(ROOT, "node_modules/.bin/tsc");
        const viteBin = path.join(ROOT, "node_modules/.bin/vite");
        execFileSync(tscBin, ["-b"], { stdio: "inherit", cwd: ROOT });
        execFileSync(viteBin, ["build", "--outDir", "dist.next"], { stdio: "inherit", cwd: ROOT });

        const hadDist = fs.existsSync(distDir);
        if (hadDist) fs.renameSync(distDir, distPrev);
        try {
          fs.renameSync(distNext, distDir);
        } catch (swapErr) {
          if (hadDist && fs.existsSync(distPrev) && !fs.existsSync(distDir)) {
            fs.renameSync(distPrev, distDir);
          }
          throw swapErr;
        }
        if (fs.existsSync(distPrev)) fs.rmSync(distPrev, { recursive: true, force: true });
      }
    } catch (promoteErr) {
      log("Promotion or build FAILED — rolling back public/data and cleaning dist.next!");
      try {
        copyFiles(backupDir, PUBLIC_DATA, existingDataFiles);
        for (const name of DATA_FILES) {
          if (!existingDataFiles.includes(name) && fs.existsSync(path.join(PUBLIC_DATA, name))) {
            fs.unlinkSync(path.join(PUBLIC_DATA, name));
          }
        }
        if (prevLogBackup !== null) fs.writeFileSync(CHANGELOG_PATH, prevLogBackup);
        else if (fs.existsSync(CHANGELOG_PATH)) fs.unlinkSync(CHANGELOG_PATH);
        fs.rmSync(distNext, { recursive: true, force: true });
      } catch (rbErr) {
        preserveBackup = true;
        log(`Rollback encountered an error (backup preserved at ${backupDir}): ${rbErr instanceof Error ? rbErr.message : rbErr}`);
        throw promoteErr;
      }
      throw promoteErr;
    }

    // 7. Save sync state
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(
      STATE_PATH,
      JSON.stringify(
        {
          upstreamEtag,
          upstreamLastModified,
          locationsSha256: locHash,
          lastCheckedAt: new Date().toISOString(),
          lastSyncedAt: new Date().toISOString(),
          grandTotal: nextMeta.grandTotal,
        },
        null,
        2,
      ),
    );
    log("Auto-update completed successfully.");
  } finally {
    if (!preserveBackup) {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  }
}

main().catch((err) => {
  console.error(`[${new Date().toISOString()}] Auto-update FAILED:`, err instanceof Error ? err.message : err);
  process.exit(1);
});
