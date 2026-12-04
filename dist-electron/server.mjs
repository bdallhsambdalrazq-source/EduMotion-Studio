// server.ts
import express from "express";
import fs7 from "node:fs";
import os3 from "node:os";
import path7 from "node:path";

// src/utils/studioLogic.ts
var STUDIO_VERSION = "1.0.0";
var SCHEMA_VERSION = 4;
var SCENE_COLOR_PRESETS = [
  { hex: "#0F172A", label: "\u0643\u062D\u0644\u064A \u0644\u064A\u0644\u064A" },
  { hex: "#1E3A8A", label: "\u0623\u0632\u0631\u0642 \u0623\u0643\u0627\u062F\u064A\u0645\u064A" },
  { hex: "#065F46", label: "\u0623\u062E\u0636\u0631 \u0632\u0645\u0631\u062F\u064A" },
  { hex: "#7C2D12", label: "\u0637\u064A\u0646\u064A \u062F\u0627\u0641\u0626" },
  { hex: "#312E81", label: "\u0646\u064A\u0644\u064A \u0639\u0645\u064A\u0642" },
  { hex: "#F8FAFC", label: "\u0623\u0628\u064A\u0636 \u0633\u062D\u0627\u0628\u064A" },
  { hex: "#FEF3C7", label: "\u0643\u0631\u064A\u0645\u064A \u062F\u0627\u0641\u0626" },
  { hex: "#E0F2FE", label: "\u0633\u0645\u0627\u0648\u064A \u0641\u0627\u062A\u062D" }
];
function generateId(prefix) {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}
function sanitizeDuration(value) {
  if (!Number.isFinite(value)) return 5;
  const rounded = Math.round(value);
  if (rounded < 1) return 1;
  if (rounded > 300) return 300;
  return rounded;
}
function sanitizeHexColor(hex) {
  const trimmed = hex.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return "#0F172A";
}
function createDefaultScene3D(preset = "atom") {
  return {
    enabled: false,
    preset,
    primaryColor: "#38BDF8",
    secondaryColor: "#F59E0B",
    orbitSpeed: 0.7,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    keyframes: []
  };
}
function createDefaultEnvironment() {
  return {
    preset: "solid",
    lightingTint: "#FFFFFF",
    lightingIntensity: 0,
    spotlightEnabled: false,
    spotlightX: 50,
    spotlightY: 45,
    vignette: 0.12,
    parallaxStrength: 0.4
  };
}
function createDefaultCamera() {
  return {
    keyframes: [],
    followCharacterId: null,
    shakeIntensity: 0
  };
}
function createDefaultScene(index) {
  const paletteIndex = index % SCENE_COLOR_PRESETS.length;
  return {
    id: generateId("scn"),
    title: `\u0627\u0644\u0645\u0634\u0647\u062F ${index + 1}`,
    narrationText: "",
    durationSec: 8,
    backgroundColor: SCENE_COLOR_PRESETS[paletteIndex].hex,
    notes: "",
    audio: null,
    audioVolume: 1,
    audioStartOffsetSec: 0,
    audioFadeInSec: 0,
    audioFadeOutSec: 0,
    sfxClips: [],
    transition: "fade",
    transitionDurationSec: 0.5,
    elements: [],
    scene3d: createDefaultScene3D("atom"),
    subtitles: [],
    environment: createDefaultEnvironment(),
    camera: createDefaultCamera(),
    particles: { type: "none", intensity: 0.5 },
    characters: [],
    chalkboards: [],
    charts: [],
    maps: [],
    simulations: [],
    processSteps: []
  };
}
function buildProjectExportPayload(project, exportedAt = (/* @__PURE__ */ new Date()).toISOString()) {
  return {
    exportedAt,
    studioVersion: STUDIO_VERSION,
    schemaVersion: SCHEMA_VERSION,
    project
  };
}
function makeSafeExportFilename(title, ext = "json") {
  const cleaned = title.trim().replace(/[^\p{L}\p{N}\s_-]+/gu, "").replace(/\s+/g, "-");
  return `${cleaned || "edumotion-project"}-edumotion.${ext}`;
}
var VALID_LOGO_POSITIONS = [
  "top-right",
  "top-left",
  "bottom-right",
  "bottom-left"
];
function normalizeChannelLogo(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw;
  const fileName = typeof obj.fileName === "string" ? obj.fileName.trim() : "";
  if (!fileName || !/^[a-zA-Z0-9_-]{1,80}\.(png|jpg|jpeg|webp|gif|svg)$/.test(fileName)) {
    return null;
  }
  const rawPos = obj.position;
  const position = VALID_LOGO_POSITIONS.includes(rawPos) ? rawPos : "top-left";
  const sizeNum = Number(obj.sizePct);
  const sizePct = Number.isFinite(sizeNum) ? Math.max(4, Math.min(32, Math.round(sizeNum))) : 12;
  const opNum = Number(obj.opacity);
  const opacity = Number.isFinite(opNum) ? Math.max(0.1, Math.min(1, Math.round(opNum * 100) / 100)) : 0.9;
  const marginNum = Number(obj.marginPct);
  const marginPct = Number.isFinite(marginNum) ? Math.max(1, Math.min(12, Math.round(marginNum * 10) / 10)) : 3;
  const brandColorHex = (val) => {
    if (typeof val !== "string") return void 0;
    const t = val.trim();
    return /^#[0-9A-Fa-f]{6}$/.test(t) ? t.toUpperCase() : void 0;
  };
  return {
    enabled: obj.enabled === true,
    fileName,
    originalName: typeof obj.originalName === "string" && obj.originalName.trim() ? obj.originalName.trim().slice(0, 140) : fileName,
    position,
    sizePct,
    opacity,
    marginPct,
    channelName: typeof obj.channelName === "string" && obj.channelName.trim() ? obj.channelName.trim().slice(0, 80) : void 0,
    primaryColor: brandColorHex(obj.primaryColor),
    secondaryColor: brandColorHex(obj.secondaryColor),
    brandFont: typeof obj.brandFont === "string" && obj.brandFont.trim() ? obj.brandFont.trim().slice(0, 40) : void 0,
    updatedAt: typeof obj.updatedAt === "string" && obj.updatedAt ? obj.updatedAt : (/* @__PURE__ */ new Date()).toISOString()
  };
}

// src/utils/proceduralAudio.ts
function encodeWavPcm16(samples, sampleRate = 22050) {
  const numSamples = samples.length;
  const byteLength = 44 + numSamples * 2;
  const buf = new ArrayBuffer(byteLength);
  const view = new DataView(buf);
  const writeStr = (offset, s) => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);
  let pos = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, s < 0 ? s * 32768 : s * 32767, true);
    pos += 2;
  }
  return new Uint8Array(buf);
}
function synthesizeBuiltInWav(id) {
  const sampleRate = 22050;
  let durationSec = 1.4;
  if (id === "pad_calm" || id === "pad_science") durationSec = 10;
  else if (id === "upbeat_kids") durationSec = 8;
  else if (id === "sfx_success") durationSec = 1.6;
  else if (id === "sfx_pop") durationSec = 0.45;
  else if (id === "sfx_chalk") durationSec = 0.85;
  else if (id === "sfx_whoosh") durationSec = 0.75;
  const total = Math.floor(sampleRate * durationSec);
  const samples = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    const progress = t / durationSec;
    let v = 0;
    if (id === "pad_calm") {
      const env = Math.min(1, t * 1.8) * Math.min(1, (durationSec - t) * 1.8);
      const freqs = [261.63, 329.63, 392, 493.88];
      v = freqs.reduce((acc, f, idx) => acc + Math.sin(2 * Math.PI * f * t + idx) * 0.14, 0) * (0.85 + 0.15 * Math.sin(t * 1.2)) * env;
    } else if (id === "pad_science") {
      const env = Math.min(1, t * 2) * Math.min(1, (durationSec - t) * 2);
      const pulse = 0.55 + 0.45 * Math.sin(2 * Math.PI * 2 * t);
      v = (Math.sin(2 * Math.PI * 220 * t) * 0.22 + Math.sin(2 * Math.PI * 330 * t) * 0.15 + Math.sin(2 * Math.PI * 523.25 * t) * 0.08 * pulse) * env;
    } else if (id === "upbeat_kids") {
      const notes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 783.99];
      const stepDur = 0.25;
      const stepIdx = Math.floor(t / stepDur) % notes.length;
      const localStepT = t % stepDur;
      const noteEnv = Math.exp(-localStepT * 10);
      const loopFade = Math.min(1, t * 4) * Math.min(1, (durationSec - t) * 4);
      v = Math.sin(2 * Math.PI * notes[stepIdx] * t) * 0.32 * noteEnv * loopFade;
    } else if (id === "sfx_chime") {
      const env = Math.exp(-t * 3.5);
      v = (Math.sin(2 * Math.PI * 880 * t) * 0.35 + Math.sin(2 * Math.PI * 1318.5 * t) * 0.22) * env;
    } else if (id === "sfx_success") {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const idx = Math.min(3, Math.floor(t / 0.14));
      const localT = t - idx * 0.14;
      const env = Math.exp(-localT * 4.5) * Math.min(1, (durationSec - t) * 5);
      v = Math.sin(2 * Math.PI * notes[idx] * t) * 0.36 * env;
    } else if (id === "sfx_pop") {
      const freq = 320 + progress * 480;
      const env = Math.exp(-t * 14);
      v = Math.sin(2 * Math.PI * freq * t) * 0.45 * env;
    } else if (id === "sfx_chalk") {
      const grain = Math.sin(i * 1.7) * Math.cos(i * 0.31);
      const env = Math.sin(progress * Math.PI) * (0.6 + 0.4 * Math.sin(t * 28));
      v = grain * 0.18 * env;
    } else if (id === "sfx_whoosh") {
      const noise = Math.sin(i * 2.13) * Math.cos(i * 0.77);
      const sweep = Math.sin(2 * Math.PI * (140 + progress * 240) * t);
      const env = Math.sin(progress * Math.PI);
      v = (noise * 0.22 + sweep * 0.14) * env;
    }
    samples[i] = Math.max(-0.95, Math.min(0.95, v));
  }
  return { wavBytes: encodeWavPcm16(samples, sampleRate), durationSec };
}

// server/migrations.ts
import fs from "node:fs";
import path from "node:path";
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function migrateScene(raw, fromVersion) {
  const scene = raw;
  const migrated = {
    ...scene,
    audioVolume: typeof scene.audioVolume === "number" ? scene.audioVolume : 1,
    audioStartOffsetSec: typeof scene.audioStartOffsetSec === "number" ? scene.audioStartOffsetSec : 0,
    audioFadeInSec: typeof scene.audioFadeInSec === "number" ? scene.audioFadeInSec : 0,
    audioFadeOutSec: typeof scene.audioFadeOutSec === "number" ? scene.audioFadeOutSec : 0,
    sfxClips: Array.isArray(scene.sfxClips) ? scene.sfxClips : [],
    transition: scene.transition ?? "fade",
    transitionDurationSec: typeof scene.transitionDurationSec === "number" ? scene.transitionDurationSec : 0.5,
    elements: Array.isArray(scene.elements) ? scene.elements : [],
    subtitles: Array.isArray(scene.subtitles) ? scene.subtitles : [],
    scene3d: scene.scene3d ?? createDefaultScene3D("atom"),
    environment: scene.environment ?? createDefaultEnvironment(),
    camera: scene.camera ?? createDefaultCamera(),
    particles: scene.particles ?? { type: "none", intensity: 0.5 },
    characters: Array.isArray(scene.characters) ? scene.characters : [],
    chalkboards: Array.isArray(scene.chalkboards) ? scene.chalkboards : [],
    charts: Array.isArray(scene.charts) ? scene.charts : [],
    maps: Array.isArray(scene.maps) ? scene.maps : [],
    simulations: Array.isArray(scene.simulations) ? scene.simulations : [],
    processSteps: Array.isArray(scene.processSteps) ? scene.processSteps : []
  };
  if (fromVersion < 2 && migrated.elements) {
    migrated.elements = migrated.elements.map((el) => ({
      ...el,
      keyframes: Array.isArray(el.keyframes) ? el.keyframes : []
    }));
  }
  return migrated;
}
function migrateProject(raw, fromVersion) {
  const proj = raw;
  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  return {
    ...proj,
    language: proj.language === "en" ? "en" : "ar",
    aspectRatio: proj.aspectRatio === "9:16" || proj.aspectRatio === "1:1" ? proj.aspectRatio : "16:9",
    learningObjectives: Array.isArray(proj.learningObjectives) ? proj.learningObjectives : [],
    quizzes: Array.isArray(proj.quizzes) ? proj.quizzes : [],
    mediaAssets: Array.isArray(proj.mediaAssets) ? proj.mediaAssets : [],
    editorMode: proj.editorMode === "beginner" ? "beginner" : "pro",
    scenes: rawScenes.map(
      (s) => isRecord(s) ? migrateScene(s, fromVersion) : s
    )
  };
}
function migrateProjectsStore(rawData, targetSchemaVersion = SCHEMA_VERSION) {
  if (!isRecord(rawData) || !Array.isArray(rawData.projects)) {
    throw new Error("Cannot migrate invalid store payload");
  }
  const fromVersion = typeof rawData.schemaVersion === "number" && Number.isFinite(rawData.schemaVersion) ? rawData.schemaVersion : 1;
  if (fromVersion >= targetSchemaVersion) {
    return {
      migrated: false,
      fromVersion,
      toVersion: fromVersion,
      store: rawData,
      notes: []
    };
  }
  const notes = [];
  if (fromVersion < 2) notes.push("v1->v2: initialized scene3d, elements keyframes, and mediaAssets");
  if (fromVersion < 3) notes.push("v2->v3: initialized characters, environment, camera, and chalkboards");
  if (fromVersion < 4) {
    notes.push("v3->v4: added charts, interactive maps, science simulations, and process/code diagrams");
  }
  const migratedProjects = rawData.projects.map((p) => {
    if (!isRecord(p)) throw new Error("Invalid project entry encountered during migration");
    return migrateProject(p, fromVersion);
  });
  const store = {
    schemaVersion: targetSchemaVersion,
    appVersion: STUDIO_VERSION,
    updatedAt: typeof rawData.updatedAt === "string" && rawData.updatedAt ? rawData.updatedAt : (/* @__PURE__ */ new Date()).toISOString(),
    projects: migratedProjects
  };
  return {
    migrated: true,
    fromVersion,
    toVersion: targetSchemaVersion,
    store,
    notes
  };
}
function getMigrationHistoryPath(baseDir) {
  return path.join(path.resolve(baseDir), "migration-history.json");
}
function readMigrationHistory(baseDir) {
  const filePath = getMigrationHistoryPath(baseDir);
  if (!fs.existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function recordMigrationEvent(baseDir, entry) {
  const existing = readMigrationHistory(baseDir);
  const nextRecord = {
    id: generateId("mig"),
    migratedAt: (/* @__PURE__ */ new Date()).toISOString(),
    ...entry
  };
  const next = [nextRecord, ...existing].slice(0, 25);
  fs.mkdirSync(path.resolve(baseDir), { recursive: true });
  fs.writeFileSync(getMigrationHistoryPath(baseDir), JSON.stringify(next, null, 2), "utf8");
  return next;
}

// server/storage.ts
import crypto from "node:crypto";
import fs2 from "node:fs";
import os from "node:os";
import path2 from "node:path";
import JSZip from "jszip";
var StorageCorruptionError = class extends Error {
  constructor(details) {
    super(details.message);
    this.name = "StorageCorruptionError";
    this.details = details;
  }
};
function createStoragePaths(baseDir) {
  const resolvedBase = path2.resolve(baseDir);
  return {
    baseDir: resolvedBase,
    projectsFile: path2.join(resolvedBase, "projects.json"),
    backupFile: path2.join(resolvedBase, "projects.json.bak"),
    projectsDataDir: path2.join(resolvedBase, "projects"),
    channelLogosDir: path2.join(resolvedBase, "channel-logos"),
    charactersFile: path2.join(resolvedBase, "characters.json"),
    templatesFile: path2.join(resolvedBase, "templates.json"),
    settingsFile: path2.join(resolvedBase, "settings.json"),
    reusableAssetsDir: path2.join(resolvedBase, "reusable-assets"),
    reusableAssetsFile: path2.join(resolvedBase, "reusable-assets.json")
  };
}
function assertSafeIdentifier(value, label) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) {
    throw new Error(`Invalid ${label}`);
  }
  return value;
}
function assertSafeAudioFilename(fileName) {
  if (typeof fileName !== "string" || !/^[a-zA-Z0-9_-]{1,80}\.(webm|ogg|mp4|wav|m4a|mp3)$/.test(fileName)) {
    throw new Error("Invalid audio filename");
  }
  return fileName;
}
function assertSafeMediaFilename(fileName) {
  if (typeof fileName !== "string" || !/^[a-zA-Z0-9_-]{1,80}\.(png|jpg|jpeg|webp|gif|mp3|wav|ogg|webm|m4a|mp4|svg|pdf|zip)$/.test(
    fileName
  )) {
    throw new Error("Invalid media filename");
  }
  return fileName;
}
function assertSafeChannelLogoFilename(fileName) {
  if (typeof fileName !== "string" || !/^[a-zA-Z0-9_-]{1,80}\.(png|jpg|jpeg|webp|gif|svg)$/.test(fileName)) {
    throw new Error("Invalid logo filename");
  }
  return fileName;
}
function resolveConfinedPath(baseDir, ...segments) {
  const normalizedBase = path2.resolve(baseDir);
  const resolvedTarget = path2.resolve(normalizedBase, ...segments);
  if (!resolvedTarget.startsWith(normalizedBase + path2.sep)) {
    throw new Error("Path traversal rejected");
  }
  return resolvedTarget;
}
function isRecord2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function validateAudioMeta(audio) {
  if (!isRecord2(audio)) return false;
  return typeof audio.fileName === "string" && typeof audio.mimeType === "string" && typeof audio.durationSec === "number" && Number.isFinite(audio.durationSec) && typeof audio.sizeBytes === "number" && Number.isFinite(audio.sizeBytes) && typeof audio.recordedAt === "string";
}
function validateScene(scene) {
  if (!isRecord2(scene)) return false;
  return typeof scene.id === "string" && scene.id.length > 0 && typeof scene.title === "string" && typeof scene.narrationText === "string" && typeof scene.durationSec === "number" && Number.isFinite(scene.durationSec) && typeof scene.backgroundColor === "string" && typeof scene.notes === "string" && (scene.audio === null || scene.audio === void 0 || validateAudioMeta(scene.audio)) && (scene.elements === void 0 || Array.isArray(scene.elements)) && (scene.subtitles === void 0 || Array.isArray(scene.subtitles)) && (scene.scene3d === void 0 || isRecord2(scene.scene3d)) && (scene.characters === void 0 || Array.isArray(scene.characters)) && (scene.chalkboards === void 0 || Array.isArray(scene.chalkboards)) && (scene.charts === void 0 || Array.isArray(scene.charts)) && (scene.maps === void 0 || Array.isArray(scene.maps)) && (scene.simulations === void 0 || Array.isArray(scene.simulations)) && (scene.processSteps === void 0 || Array.isArray(scene.processSteps));
}
function validateProject(project) {
  if (!isRecord2(project)) return false;
  if (typeof project.id !== "string" || project.id.length === 0 || typeof project.title !== "string" || typeof project.description !== "string" || typeof project.createdAt !== "string" || typeof project.updatedAt !== "string" || !Array.isArray(project.scenes)) {
    return false;
  }
  if (project.mediaAssets !== void 0 && !Array.isArray(project.mediaAssets)) {
    return false;
  }
  return project.scenes.every(validateScene);
}
function validateProjectsStoreData(data) {
  if (!isRecord2(data)) return false;
  if (typeof data.schemaVersion !== "number" || typeof data.updatedAt !== "string" || !Array.isArray(data.projects)) {
    return false;
  }
  return data.projects.every(validateProject);
}
function createStarterStoreData() {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    appVersion: STUDIO_VERSION,
    updatedAt: now,
    projects: [
      {
        id: "proj_water_cycle",
        title: "\u062F\u0648\u0631\u0629 \u0627\u0644\u0645\u0627\u0621 \u0641\u064A \u0627\u0644\u0637\u0628\u064A\u0639\u0629",
        description: "\u0648\u062D\u062F\u0629 \u062A\u0639\u0644\u064A\u0645\u064A\u0629 \u0645\u0628\u0633\u0637\u0629 \u0644\u0637\u0644\u0627\u0628 \u0627\u0644\u0635\u0641 \u0627\u0644\u0631\u0627\u0628\u0639 \u0627\u0644\u0627\u0628\u062A\u062F\u0627\u0626\u064A \u062A\u0634\u0631\u062D \u0627\u0644\u062A\u0628\u062E\u0631 \u0648\u0627\u0644\u062A\u0643\u0627\u062B\u0641 \u0648\u0627\u0644\u0647\u0637\u0648\u0644.",
        language: "ar",
        aspectRatio: "16:9",
        subject: "\u0627\u0644\u0639\u0644\u0648\u0645",
        gradeLevel: "\u0627\u0644\u0631\u0627\u0628\u0639 \u0627\u0644\u0627\u0628\u062A\u062F\u0627\u0626\u064A",
        createdAt: now,
        updatedAt: now,
        mediaAssets: [],
        scenes: [
          {
            id: "scn_water_1",
            title: "\u0627\u0644\u062A\u0628\u062E\u0631 \u0645\u0646 \u0627\u0644\u0645\u0633\u0637\u062D\u0627\u062A \u0627\u0644\u0645\u0627\u0626\u064A\u0629",
            narrationText: "\u062A\u0633\u062E\u0646 \u0623\u0634\u0639\u0629 \u0627\u0644\u0634\u0645\u0633 \u0645\u064A\u0627\u0647 \u0627\u0644\u0628\u062D\u0627\u0631 \u0648\u0627\u0644\u0645\u062D\u064A\u0637\u0627\u062A\u060C \u0641\u064A\u062A\u062D\u0648\u0644 \u0627\u0644\u0645\u0627\u0621 \u0627\u0644\u0633\u0627\u0626\u0644 \u0625\u0644\u0649 \u0628\u062E\u0627\u0631 \u062E\u0641\u064A\u0641 \u064A\u0635\u0639\u062F \u0625\u0644\u0649 \u0637\u0628\u0642\u0627\u062A \u0627\u0644\u062C\u0648 \u0627\u0644\u0639\u0644\u064A\u0627.",
            durationSec: 8,
            backgroundColor: "#1E3A8A",
            notes: "\u0625\u0628\u0631\u0627\u0632 \u062D\u0631\u0643\u0629 \u062A\u0635\u0627\u0639\u062F \u0627\u0644\u0628\u062E\u0627\u0631 \u0645\u0639 \u0646\u0628\u0631\u0629 \u0635\u0648\u062A \u0647\u0627\u062F\u0626\u0629 \u0648\u0648\u0627\u0636\u062D\u0629.",
            audio: null,
            audioVolume: 1,
            audioStartOffsetSec: 0,
            transition: "fade",
            transitionDurationSec: 0.5,
            elements: [],
            environment: { ...createDefaultEnvironment(), preset: "ocean" },
            camera: createDefaultCamera(),
            particles: { type: "bubbles", intensity: 0.35 },
            characters: [],
            chalkboards: [],
            scene3d: {
              ...createDefaultScene3D("water_molecule"),
              enabled: true,
              primaryColor: "#38BDF8",
              secondaryColor: "#F8FAFC",
              orbitSpeed: 0.8
            },
            subtitles: [
              {
                id: "sub_w1_1",
                startSec: 0.4,
                endSec: 4.2,
                text: "\u062A\u0633\u062E\u0646 \u0623\u0634\u0639\u0629 \u0627\u0644\u0634\u0645\u0633 \u0645\u064A\u0627\u0647 \u0627\u0644\u0628\u062D\u0627\u0631 \u0648\u0627\u0644\u0645\u062D\u064A\u0637\u0627\u062A"
              },
              {
                id: "sub_w1_2",
                startSec: 4.3,
                endSec: 7.7,
                text: "\u0641\u064A\u062A\u062D\u0648\u0644 \u0627\u0644\u0645\u0627\u0621 \u0627\u0644\u0633\u0627\u0626\u0644 \u0625\u0644\u0649 \u0628\u062E\u0627\u0631 \u064A\u0635\u0639\u062F \u0625\u0644\u0649 \u0627\u0644\u0633\u0645\u0627\u0621"
              }
            ]
          },
          {
            id: "scn_water_2",
            title: "\u0627\u0644\u062A\u0643\u0627\u062B\u0641 \u0648\u062A\u0643\u0648\u0651\u0646 \u0627\u0644\u0633\u062D\u0628",
            narrationText: "\u0639\u0646\u062F\u0645\u0627 \u064A\u0628\u0631\u062F \u0628\u062E\u0627\u0631 \u0627\u0644\u0645\u0627\u0621 \u0641\u064A \u0627\u0644\u0623\u0639\u0644\u0649\u060C \u064A\u062A\u0643\u0627\u062B\u0641 \u0639\u0644\u0649 \u0634\u0643\u0644 \u0642\u0637\u064A\u0631\u0627\u062A \u062F\u0642\u064A\u0642\u0629 \u062A\u062A\u062C\u0645\u0639 \u0645\u0639\u064B\u0627 \u0644\u062A\u0634\u0643\u064A\u0644 \u0627\u0644\u0633\u062D\u0628.",
            durationSec: 10,
            backgroundColor: "#0F172A",
            notes: "\u0627\u0644\u062A\u0648\u0642\u0641 \u062B\u0627\u0646\u064A\u0629 \u0648\u0627\u062D\u062F\u0629 \u0628\u0639\u062F \u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u062D\u0628 \u0644\u0625\u062A\u0627\u062D\u0629 \u0627\u0644\u062A\u0623\u0645\u0644 \u0627\u0644\u0628\u0635\u0631\u064A.",
            audio: null,
            audioVolume: 1,
            audioStartOffsetSec: 0,
            transition: "slide-left",
            transitionDurationSec: 0.5,
            elements: [],
            environment: { ...createDefaultEnvironment(), preset: "solid" },
            camera: createDefaultCamera(),
            particles: { type: "smoke", intensity: 0.45 },
            characters: [],
            chalkboards: [],
            scene3d: createDefaultScene3D("atom"),
            subtitles: []
          },
          {
            id: "scn_water_3",
            title: "\u0627\u0644\u0647\u0637\u0648\u0644 \u0648\u0639\u0648\u062F\u0629 \u0627\u0644\u0645\u064A\u0627\u0647",
            narrationText: "\u062A\u0632\u062F\u0627\u062F \u0643\u062A\u0644\u0629 \u0642\u0637\u0631\u0627\u062A \u0627\u0644\u0633\u062D\u0628 \u0641\u062A\u0633\u0642\u0637 \u0639\u0644\u0649 \u0647\u064A\u0626\u0629 \u0623\u0645\u0637\u0627\u0631 \u062A\u063A\u0630\u064A \u0627\u0644\u0623\u0646\u0647\u0627\u0631 \u0648\u0627\u0644\u062A\u0631\u0628\u0629 \u0648\u062A\u0628\u062F\u0623 \u0627\u0644\u062F\u0648\u0631\u0629 \u0645\u0646 \u062C\u062F\u064A\u062F.",
            durationSec: 9,
            backgroundColor: "#065F46",
            notes: "\u0631\u0628\u0637 \u0646\u0647\u0627\u064A\u0629 \u0627\u0644\u0645\u0634\u0647\u062F \u0628\u0633\u0624\u0627\u0644 \u062A\u0641\u0627\u0639\u0644\u064A \u0644\u0644\u0637\u0644\u0627\u0628 \u0641\u064A \u0627\u0644\u0635\u0641.",
            audio: null,
            audioVolume: 1,
            audioStartOffsetSec: 0,
            transition: "fade",
            transitionDurationSec: 0.5,
            elements: [],
            environment: { ...createDefaultEnvironment(), preset: "park" },
            camera: createDefaultCamera(),
            particles: { type: "rain", intensity: 0.55 },
            characters: [],
            chalkboards: [],
            scene3d: createDefaultScene3D("terrain_grid"),
            subtitles: []
          }
        ]
      },
      {
        id: "proj_fractions_intro",
        title: "\u0645\u0642\u062F\u0645\u0629 \u0641\u064A \u0627\u0644\u0643\u0633\u0648\u0631 \u0627\u0644\u0631\u064A\u0627\u0636\u064A\u0629",
        description: "\u0634\u0631\u062D \u0645\u0631\u0626\u064A \u0644\u0645\u0641\u0647\u0648\u0645 \u0627\u0644\u0628\u0633\u0637 \u0648\u0627\u0644\u0645\u0642\u0627\u0645 \u0648\u062A\u0642\u0633\u064A\u0645 \u0627\u0644\u0623\u0634\u0643\u0627\u0644 \u0625\u0644\u0649 \u0623\u062C\u0632\u0627\u0621 \u0645\u062A\u0633\u0627\u0648\u064A\u0629.",
        language: "ar",
        aspectRatio: "16:9",
        subject: "\u0627\u0644\u0631\u064A\u0627\u0636\u064A\u0627\u062A",
        gradeLevel: "\u0627\u0644\u062B\u0627\u0644\u062B \u0627\u0644\u0627\u0628\u062A\u062F\u0627\u0626\u064A",
        createdAt: now,
        updatedAt: now,
        mediaAssets: [],
        scenes: [
          {
            id: "scn_frac_1",
            title: "\u0645\u0627 \u0647\u0648 \u0627\u0644\u0643\u0633\u0631\u061F",
            narrationText: "\u0627\u0644\u0643\u0633\u0631 \u064A\u0639\u0628\u0651\u0631 \u0639\u0646 \u062C\u0632\u0621 \u0648\u0627\u062D\u062F \u0623\u0648 \u0623\u0643\u062B\u0631 \u0645\u0646 \u0643\u0644\u064D\u0651 \u0645\u0642\u0633\u0651\u0645 \u0625\u0644\u0649 \u0623\u062C\u0632\u0627\u0621 \u0645\u062A\u0633\u0627\u0648\u064A\u0629 \u062A\u0645\u0627\u0645\u064B\u0627.",
            durationSec: 7,
            backgroundColor: "#312E81",
            notes: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0634\u0631\u0637 \u062A\u0633\u0627\u0648\u064A \u0627\u0644\u0623\u062C\u0632\u0627\u0621 \u0642\u0628\u0644 \u062A\u0639\u0631\u064A\u0641 \u0627\u0644\u0628\u0633\u0637.",
            audio: null,
            audioVolume: 1,
            audioStartOffsetSec: 0,
            transition: "fade",
            transitionDurationSec: 0.5,
            elements: [],
            environment: { ...createDefaultEnvironment(), preset: "classroom" },
            camera: createDefaultCamera(),
            particles: { type: "none", intensity: 0.3 },
            characters: [],
            chalkboards: [],
            scene3d: {
              ...createDefaultScene3D("geometric_prism"),
              enabled: true,
              primaryColor: "#A78BFA",
              secondaryColor: "#FBBF24"
            },
            subtitles: []
          },
          {
            id: "scn_frac_2",
            title: "\u0627\u0644\u0628\u0633\u0637 \u0648\u0627\u0644\u0645\u0642\u0627\u0645",
            narrationText: "\u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0639\u0644\u0648\u064A \u064A\u064F\u0633\u0645\u0649 \u0627\u0644\u0628\u0633\u0637 \u0648\u064A\u062F\u0644 \u0639\u0644\u0649 \u0627\u0644\u0623\u062C\u0632\u0627\u0621 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629\u060C \u0623\u0645\u0627 \u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0633\u0641\u0644\u064A \u0641\u0647\u0648 \u0627\u0644\u0645\u0642\u0627\u0645 \u0648\u064A\u0645\u062B\u0644 \u0625\u062C\u0645\u0627\u0644\u064A \u0627\u0644\u0623\u062C\u0632\u0627\u0621 \u0627\u0644\u0645\u062A\u0633\u0627\u0648\u064A\u0629.",
            durationSec: 12,
            backgroundColor: "#FEF3C7",
            notes: "\u062E\u0644\u0641\u064A\u0629 \u0641\u0627\u062A\u062D\u0629 \u0644\u0644\u062A\u0628\u0627\u064A\u0646 \u0645\u0639 \u0627\u0644\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0631\u064A\u0627\u0636\u064A\u0629.",
            audio: null,
            audioVolume: 1,
            audioStartOffsetSec: 0,
            transition: "zoom",
            transitionDurationSec: 0.5,
            elements: [],
            environment: { ...createDefaultEnvironment(), preset: "solid" },
            camera: createDefaultCamera(),
            particles: { type: "none", intensity: 0.3 },
            characters: [],
            chalkboards: [],
            scene3d: createDefaultScene3D("geometric_prism"),
            subtitles: []
          }
        ]
      }
    ]
  };
}
function writeFileAtomicSync(targetPath, content) {
  const dir = path2.dirname(targetPath);
  fs2.mkdirSync(dir, { recursive: true });
  const tmpName = `${path2.basename(targetPath)}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}`;
  const tmpPath = path2.join(dir, tmpName);
  let fd = null;
  try {
    fd = fs2.openSync(tmpPath, "w");
    if (typeof content === "string") {
      fs2.writeSync(fd, content, 0, "utf8");
    } else {
      const buf = Buffer.isBuffer(content) ? content : Buffer.from(content);
      fs2.writeSync(fd, buf, 0, buf.length);
    }
    fs2.fsyncSync(fd);
    fs2.closeSync(fd);
    fd = null;
    fs2.renameSync(tmpPath, targetPath);
  } catch (error) {
    if (fd !== null) {
      try {
        fs2.closeSync(fd);
      } catch {
      }
    }
    if (fs2.existsSync(tmpPath)) {
      try {
        fs2.unlinkSync(tmpPath);
      } catch {
      }
    }
    throw error;
  }
}
function inspectBackup(backupFile) {
  if (!fs2.existsSync(backupFile)) {
    return { exists: false, valid: false, data: null };
  }
  try {
    const raw = fs2.readFileSync(backupFile, "utf8");
    const parsed = JSON.parse(raw);
    if (!validateProjectsStoreData(parsed)) {
      return { exists: true, valid: false, data: null };
    }
    return { exists: true, valid: true, data: parsed };
  } catch {
    return { exists: true, valid: false, data: null };
  }
}
function parseStoreFileStrict(filePath, backupFile) {
  const raw = fs2.readFileSync(filePath, "utf8");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const backup = inspectBackup(backupFile);
    throw new StorageCorruptionError({
      errorCode: "DATA_CORRUPTED",
      message: "\u062A\u0639\u0630\u0651\u0631 \u0642\u0631\u0627\u0621\u0629 \u0645\u0644\u0641 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0634\u0631\u0648\u0639\u0627\u062A \u0644\u0623\u0646 \u0635\u064A\u063A\u0629 JSON \u062A\u0627\u0644\u0641\u0629.",
      reason: err instanceof Error ? err.message : "JSON parse error",
      hasValidBackup: backup.valid,
      backupProjectCount: backup.data ? backup.data.projects.length : null,
      backupUpdatedAt: backup.data ? backup.data.updatedAt : null,
      rawPreview: raw.slice(0, 320)
    });
  }
  if (!validateProjectsStoreData(parsed)) {
    const backup = inspectBackup(backupFile);
    throw new StorageCorruptionError({
      errorCode: "DATA_CORRUPTED",
      message: "\u0628\u0646\u064A\u0629 \u0645\u0644\u0641 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0634\u0631\u0648\u0639\u0627\u062A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0623\u0648 \u0646\u0627\u0642\u0635\u0629.",
      reason: "Schema validation failed for projects store",
      hasValidBackup: backup.valid,
      backupProjectCount: backup.data ? backup.data.projects.length : null,
      backupUpdatedAt: backup.data ? backup.data.updatedAt : null,
      rawPreview: raw.slice(0, 320)
    });
  }
  if (parsed.schemaVersion < SCHEMA_VERSION) {
    const preMigBackupName = `projects.json.pre-v${parsed.schemaVersion}.bak`;
    const preMigBackupPath = path2.join(path2.dirname(filePath), preMigBackupName);
    try {
      writeFileAtomicSync(preMigBackupPath, raw);
    } catch {
    }
    const migratedResult = migrateProjectsStore(parsed, SCHEMA_VERSION);
    if (migratedResult.migrated) {
      writeFileAtomicSync(filePath, JSON.stringify(migratedResult.store, null, 2));
      writeFileAtomicSync(backupFile, JSON.stringify(migratedResult.store, null, 2));
      recordMigrationEvent(path2.dirname(filePath), {
        fromSchemaVersion: migratedResult.fromVersion,
        toSchemaVersion: migratedResult.toVersion,
        projectCount: migratedResult.store.projects.length,
        backupFileName: preMigBackupName,
        notes: migratedResult.notes.join(" | ")
      });
      return migratedResult.store;
    }
  }
  return parsed;
}
function ensureInitializedAndReadStrict(paths) {
  fs2.mkdirSync(paths.baseDir, { recursive: true });
  fs2.mkdirSync(paths.projectsDataDir, { recursive: true });
  if (!fs2.existsSync(paths.projectsFile)) {
    const starter = createStarterStoreData();
    writeFileAtomicSync(paths.projectsFile, JSON.stringify(starter, null, 2));
    writeFileAtomicSync(paths.backupFile, JSON.stringify(starter, null, 2));
    return starter;
  }
  return parseStoreFileStrict(paths.projectsFile, paths.backupFile);
}
function readProjectsStrict(paths) {
  if (!fs2.existsSync(paths.projectsFile)) {
    return ensureInitializedAndReadStrict(paths);
  }
  return parseStoreFileStrict(paths.projectsFile, paths.backupFile);
}
function writeProjectsAtomic(paths, nextStore) {
  if (!validateProjectsStoreData(nextStore)) {
    throw new Error("Refusing to persist invalid projects store payload");
  }
  fs2.mkdirSync(paths.baseDir, { recursive: true });
  fs2.mkdirSync(paths.projectsDataDir, { recursive: true });
  if (fs2.existsSync(paths.projectsFile)) {
    const existingValid = parseStoreFileStrict(paths.projectsFile, paths.backupFile);
    writeFileAtomicSync(paths.backupFile, JSON.stringify(existingValid, null, 2));
  }
  const stamped = {
    ...nextStore,
    schemaVersion: SCHEMA_VERSION,
    appVersion: STUDIO_VERSION,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  writeFileAtomicSync(paths.projectsFile, JSON.stringify(stamped, null, 2));
  return stamped;
}
function archiveCorruptedFileIfExists(paths) {
  if (!fs2.existsSync(paths.projectsFile)) return null;
  const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
  const archivePath = path2.join(paths.baseDir, `projects.json.corrupt.${stamp}`);
  fs2.renameSync(paths.projectsFile, archivePath);
  return archivePath;
}
function restoreFromBackup(paths) {
  const backup = inspectBackup(paths.backupFile);
  if (!backup.exists || !backup.valid || !backup.data) {
    throw new Error("\u0644\u0627 \u062A\u0648\u062C\u062F \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0635\u0627\u0644\u062D\u0629 \u0644\u0644\u0627\u0633\u062A\u0639\u0627\u062F\u0629.");
  }
  archiveCorruptedFileIfExists(paths);
  writeFileAtomicSync(paths.projectsFile, JSON.stringify(backup.data, null, 2));
  return backup.data;
}
function resetCleanStorage(paths) {
  archiveCorruptedFileIfExists(paths);
  const cleanStore = {
    schemaVersion: SCHEMA_VERSION,
    appVersion: STUDIO_VERSION,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    projects: []
  };
  writeFileAtomicSync(paths.projectsFile, JSON.stringify(cleanStore, null, 2));
  writeFileAtomicSync(paths.backupFile, JSON.stringify(cleanStore, null, 2));
  return cleanStore;
}
function getStorageStatus(paths) {
  const dataExists = fs2.existsSync(paths.projectsFile);
  const dataSize = dataExists ? fs2.statSync(paths.projectsFile).size : 0;
  const backup = inspectBackup(paths.backupFile);
  let projectCount = 0;
  if (dataExists) {
    const store = parseStoreFileStrict(paths.projectsFile, paths.backupFile);
    projectCount = store.projects.length;
  }
  return {
    dataFilePath: path2.relative(process.cwd(), paths.projectsFile) || "data/projects.json",
    backupFilePath: path2.relative(process.cwd(), paths.backupFile) || "data/projects.json.bak",
    dataFileExists: dataExists,
    dataFileSizeBytes: dataSize,
    backupExists: backup.exists,
    backupValid: backup.valid,
    backupProjectCount: backup.data ? backup.data.projects.length : null,
    backupUpdatedAt: backup.data ? backup.data.updatedAt : null,
    projectCount
  };
}
function mimeTypeToExtension(mimeType) {
  const lower = mimeType.toLowerCase();
  if (lower.includes("mpeg") || lower.includes("mp3")) return "mp3";
  if (lower.includes("ogg")) return "ogg";
  if (lower.includes("mp4") || lower.includes("m4a")) return "mp4";
  if (lower.includes("wav")) return "wav";
  return "webm";
}
function saveSceneAudioFile(paths, projectId, sceneId, mimeType, durationSec, audioBuffer, source = "microphone") {
  const safeProjectId = assertSafeIdentifier(projectId, "projectId");
  const safeSceneId = assertSafeIdentifier(sceneId, "sceneId");
  const store = readProjectsStrict(paths);
  const projectIndex = store.projects.findIndex((p) => p.id === safeProjectId);
  if (projectIndex === -1) {
    throw new Error("Project not found");
  }
  const project = store.projects[projectIndex];
  const sceneIndex = project.scenes.findIndex((s) => s.id === safeSceneId);
  if (sceneIndex === -1) {
    throw new Error("Scene not found");
  }
  const ext = mimeTypeToExtension(mimeType);
  const fileName = assertSafeAudioFilename(`${safeSceneId}.${ext}`);
  const recordingsDir = resolveConfinedPath(
    paths.projectsDataDir,
    safeProjectId,
    "recordings"
  );
  fs2.mkdirSync(recordingsDir, { recursive: true });
  const prevAudio = project.scenes[sceneIndex].audio;
  if (prevAudio && prevAudio.fileName !== fileName) {
    try {
      const prevSafeName = assertSafeAudioFilename(prevAudio.fileName);
      const prevPath = resolveConfinedPath(recordingsDir, prevSafeName);
      if (fs2.existsSync(prevPath)) fs2.unlinkSync(prevPath);
    } catch {
    }
  }
  const targetAudioPath = resolveConfinedPath(recordingsDir, fileName);
  writeFileAtomicSync(targetAudioPath, audioBuffer);
  const audioMeta = {
    fileName,
    mimeType: mimeType.split(";")[0].trim() || "audio/webm",
    durationSec: Number.isFinite(durationSec) && durationSec > 0 ? Math.round(durationSec * 10) / 10 : 1,
    sizeBytes: audioBuffer.length,
    recordedAt: (/* @__PURE__ */ new Date()).toISOString(),
    source
  };
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const updatedScenes = [...project.scenes];
  updatedScenes[sceneIndex] = {
    ...updatedScenes[sceneIndex],
    audio: audioMeta
  };
  const updatedProject = {
    ...project,
    updatedAt: now,
    scenes: updatedScenes
  };
  const nextProjects = [...store.projects];
  nextProjects[projectIndex] = updatedProject;
  writeProjectsAtomic(paths, { ...store, projects: nextProjects });
  return { project: updatedProject, audio: audioMeta };
}
function deleteSceneAudioFile(paths, projectId, sceneId) {
  const safeProjectId = assertSafeIdentifier(projectId, "projectId");
  const safeSceneId = assertSafeIdentifier(sceneId, "sceneId");
  const store = readProjectsStrict(paths);
  const projectIndex = store.projects.findIndex((p) => p.id === safeProjectId);
  if (projectIndex === -1) {
    throw new Error("Project not found");
  }
  const project = store.projects[projectIndex];
  const sceneIndex = project.scenes.findIndex((s) => s.id === safeSceneId);
  if (sceneIndex === -1) {
    throw new Error("Scene not found");
  }
  const existingAudio = project.scenes[sceneIndex].audio;
  if (existingAudio) {
    const safeName = assertSafeAudioFilename(existingAudio.fileName);
    const audioPath = resolveConfinedPath(
      paths.projectsDataDir,
      safeProjectId,
      "recordings",
      safeName
    );
    if (fs2.existsSync(audioPath)) {
      fs2.unlinkSync(audioPath);
    }
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const updatedScenes = [...project.scenes];
  updatedScenes[sceneIndex] = {
    ...updatedScenes[sceneIndex],
    audio: null
  };
  const updatedProject = {
    ...project,
    updatedAt: now,
    scenes: updatedScenes
  };
  const nextProjects = [...store.projects];
  nextProjects[projectIndex] = updatedProject;
  writeProjectsAtomic(paths, { ...store, projects: nextProjects });
  return updatedProject;
}
function extensionFromMimeOrName(mimeType, originalName) {
  const extFromName = path2.extname(originalName).toLowerCase().replace(".", "");
  const allowed = ["png", "jpg", "jpeg", "webp", "gif", "mp3", "wav", "ogg", "webm", "m4a", "mp4", "svg", "pdf", "zip"];
  if (allowed.includes(extFromName)) return extFromName;
  if (mimeType.includes("pdf")) return "pdf";
  if (mimeType.includes("svg")) return "svg";
  if (mimeType.includes("png")) return "png";
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
  if (mimeType.includes("webp")) return "webp";
  if (mimeType.includes("gif")) return "gif";
  if (mimeType.includes("mp4")) return "mp4";
  if (mimeType.includes("wav")) return "wav";
  if (mimeType.includes("mpeg")) return "mp3";
  return "png";
}
function saveProjectMediaFile(paths, projectId, kind, originalName, mimeType, buffer) {
  const safeProjectId = assertSafeIdentifier(projectId, "projectId");
  const store = readProjectsStrict(paths);
  const projectIndex = store.projects.findIndex((p) => p.id === safeProjectId);
  if (projectIndex === -1) {
    throw new Error("Project not found");
  }
  const assetId = generateId("med");
  const ext = extensionFromMimeOrName(mimeType, originalName);
  const fileName = assertSafeMediaFilename(`${assetId}.${ext}`);
  const mediaDir = resolveConfinedPath(paths.projectsDataDir, safeProjectId, "media");
  fs2.mkdirSync(mediaDir, { recursive: true });
  const targetPath = resolveConfinedPath(mediaDir, fileName);
  writeFileAtomicSync(targetPath, buffer);
  const asset = {
    id: assetId,
    kind,
    originalName: originalName.slice(0, 140),
    fileName,
    mimeType,
    sizeBytes: buffer.length,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const project = store.projects[projectIndex];
  const updatedProject = {
    ...project,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    mediaAssets: [asset, ...project.mediaAssets ?? []]
  };
  const nextProjects = [...store.projects];
  nextProjects[projectIndex] = updatedProject;
  writeProjectsAtomic(paths, { ...store, projects: nextProjects });
  return { project: updatedProject, asset };
}
function duplicateProjectInStore(paths, sourceProjectId) {
  const safeSourceId = assertSafeIdentifier(sourceProjectId, "projectId");
  const store = readProjectsStrict(paths);
  const source = store.projects.find((p) => p.id === safeSourceId);
  if (!source) {
    throw new Error("Project not found");
  }
  const newId = generateId("proj");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const sourceDir = resolveConfinedPath(paths.projectsDataDir, safeSourceId);
  const targetDir = resolveConfinedPath(paths.projectsDataDir, newId);
  if (fs2.existsSync(sourceDir)) {
    fs2.cpSync(sourceDir, targetDir, { recursive: true, force: true });
  }
  const copySuffix = source.language === "en" ? " (Copy)" : " (\u0646\u0633\u062E\u0629)";
  const clonedProject = {
    ...JSON.parse(JSON.stringify(source)),
    id: newId,
    title: `${source.title}${copySuffix}`.slice(0, 140),
    createdAt: now,
    updatedAt: now
  };
  const updatedStore = writeProjectsAtomic(paths, {
    ...store,
    projects: [clonedProject, ...store.projects]
  });
  const status = getStorageStatus(paths);
  return { project: clonedProject, projects: updatedStore.projects, status };
}
function removeProjectDataFolder(paths, projectId) {
  const safeProjectId = assertSafeIdentifier(projectId, "projectId");
  const projectDir = resolveConfinedPath(paths.projectsDataDir, safeProjectId);
  if (fs2.existsSync(projectDir)) {
    fs2.rmSync(projectDir, { recursive: true, force: true });
  }
}
function resolveRecordingPath(paths, projectId, fileName) {
  const safeProjectId = assertSafeIdentifier(projectId, "projectId");
  const safeName = assertSafeAudioFilename(fileName);
  return resolveConfinedPath(paths.projectsDataDir, safeProjectId, "recordings", safeName);
}
function resolveMediaPath(paths, projectId, fileName) {
  const safeProjectId = assertSafeIdentifier(projectId, "projectId");
  const safeName = assertSafeMediaFilename(fileName);
  return resolveConfinedPath(paths.projectsDataDir, safeProjectId, "media", safeName);
}
function saveChannelLogoFile(paths, originalName, mimeType, buffer) {
  const rawExt = path2.extname(originalName).toLowerCase().replace(".", "");
  const allowedImageExts = ["png", "jpg", "jpeg", "webp", "gif", "svg"];
  let ext = allowedImageExts.includes(rawExt) ? rawExt : "";
  if (!ext) {
    const lowerMime = mimeType.toLowerCase();
    if (lowerMime.includes("svg")) ext = "svg";
    else if (lowerMime.includes("webp")) ext = "webp";
    else if (lowerMime.includes("gif")) ext = "gif";
    else if (lowerMime.includes("jpeg") || lowerMime.includes("jpg")) ext = "jpg";
    else ext = "png";
  }
  const logoId = generateId("logo");
  const fileName = assertSafeChannelLogoFilename(`${logoId}.${ext}`);
  fs2.mkdirSync(paths.channelLogosDir, { recursive: true });
  const targetPath = resolveConfinedPath(paths.channelLogosDir, fileName);
  writeFileAtomicSync(targetPath, buffer);
  return {
    fileName,
    originalName: (originalName || fileName).slice(0, 140),
    mimeType: mimeType || "image/png",
    sizeBytes: buffer.length
  };
}
function resolveChannelLogoPath(paths, fileName) {
  const safeName = assertSafeChannelLogoFilename(fileName);
  return resolveConfinedPath(paths.channelLogosDir, safeName);
}
function deleteChannelLogoFile(paths, fileName) {
  const target = resolveChannelLogoPath(paths, fileName);
  if (fs2.existsSync(target)) {
    fs2.unlinkSync(target);
    return true;
  }
  return false;
}
function readCustomCharacters(paths) {
  if (!fs2.existsSync(paths.charactersFile)) return [];
  try {
    const parsed = JSON.parse(fs2.readFileSync(paths.charactersFile, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveCustomCharacter(paths, tpl) {
  const existing = readCustomCharacters(paths).filter((c) => c.id !== tpl.id);
  const next = [{ ...tpl, isBuiltIn: false, createdAt: tpl.createdAt || (/* @__PURE__ */ new Date()).toISOString() }, ...existing];
  writeFileAtomicSync(paths.charactersFile, JSON.stringify(next, null, 2));
  return next;
}
function deleteCustomCharacter(paths, charId) {
  const next = readCustomCharacters(paths).filter((c) => c.id !== charId);
  writeFileAtomicSync(paths.charactersFile, JSON.stringify(next, null, 2));
  return next;
}
function readCustomTemplates(paths) {
  if (!fs2.existsSync(paths.templatesFile)) return [];
  try {
    const parsed = JSON.parse(fs2.readFileSync(paths.templatesFile, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveCustomTemplate(paths, tpl) {
  const existing = readCustomTemplates(paths).filter((t) => t.id !== tpl.id);
  const next = [{ ...tpl, isBuiltIn: false, createdAt: tpl.createdAt || (/* @__PURE__ */ new Date()).toISOString() }, ...existing];
  writeFileAtomicSync(paths.templatesFile, JSON.stringify(next, null, 2));
  return next;
}
function deleteCustomTemplate(paths, templateId) {
  const next = readCustomTemplates(paths).filter((t) => t.id !== templateId);
  writeFileAtomicSync(paths.templatesFile, JSON.stringify(next, null, 2));
  return next;
}
var DEFAULT_STUDIO_SETTINGS = {
  editorMode: "pro",
  previewQuality: "high",
  defaultAspectRatio: "16:9",
  autoSaveIntervalMs: 450,
  defaultFps: 24,
  aiModel: "gemini-4-hydrogen",
  enableAutoLipSync: true,
  enableAutoBlink: true,
  licensePlan: "free_desktop",
  savedChannelLogo: null
};
var MAX_REUSABLE_ASSET_BYTES = 25 * 1024 * 1024;
function readReusableLibraryAssets(paths) {
  if (!fs2.existsSync(paths.reusableAssetsFile)) return [];
  try {
    const parsed = JSON.parse(fs2.readFileSync(paths.reusableAssetsFile, "utf8"));
    if (!Array.isArray(parsed)) throw new Error("Reusable assets library is not an array");
    return parsed.filter((asset) => {
      if (!asset || typeof asset.id !== "string" || typeof asset.fileName !== "string" || typeof asset.originalName !== "string" || typeof asset.mimeType !== "string" || typeof asset.createdAt !== "string" || !Number.isSafeInteger(asset.sizeBytes) || asset.sizeBytes < 0 || !["image", "audio", "video"].includes(asset.kind)) return false;
      const mime = asset.mimeType.toLowerCase();
      if (asset.kind === "image") return /^image\/(?:png|jpeg|webp|gif)$/.test(mime);
      if (asset.kind === "audio") return /^audio\/(?:mpeg|mp3|wav|ogg|mp4|m4a|x-m4a|aac)$/.test(mime);
      return /^video\/(?:mp4|webm)$/.test(mime);
    });
  } catch {
    throw new Error("Reusable assets library is corrupted; the library file was not changed.");
  }
}
function reusableAssetExtension(kind, mimeType) {
  const allowedByKind = {
    image: /^image\/(?:png|jpeg|webp|gif)$/i,
    audio: /^audio\/(?:mpeg|mp3|wav|ogg|mp4|m4a|x-m4a|aac)$/i,
    video: /^video\/(?:mp4|webm)$/i
  };
  if (!allowedByKind[kind].test(mimeType)) throw new Error("Invalid reusable asset MIME type for the selected category");
  const mimeExtensions = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/wav": "wav",
    "audio/ogg": "ogg",
    "audio/mp4": "m4a",
    "audio/m4a": "m4a",
    "audio/x-m4a": "m4a",
    "audio/aac": "m4a",
    "video/mp4": "mp4",
    "video/webm": "webm"
  };
  const extension = mimeExtensions[mimeType.toLowerCase()];
  if (!extension) throw new Error("Unsupported reusable asset MIME type");
  return extension;
}
function saveReusableLibraryAsset(paths, kind, originalName, mimeType, buffer, meta) {
  if (!buffer.length || buffer.length > MAX_REUSABLE_ASSET_BYTES) {
    throw new Error("Invalid reusable asset size: maximum is 25 MB");
  }
  if (!["image", "audio", "video"].includes(kind)) throw new Error("Invalid reusable asset kind");
  const cleanName = path2.basename(String(originalName || "asset")).replace(/[\r\n\0]/g, "").slice(0, 140) || "asset";
  const normalizedMimeType = String(mimeType).split(";", 1)[0].trim().toLowerCase();
  const extension = reusableAssetExtension(kind, normalizedMimeType);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const existingAssets = readReusableLibraryAssets(paths);
  const duplicate = existingAssets.find((item) => item.sha256 === sha256 && item.kind === kind);
  if (duplicate) {
    try {
      const dupPath = resolveConfinedPath(paths.reusableAssetsDir, assertSafeMediaFilename(duplicate.fileName));
      if (fs2.existsSync(dupPath)) {
        return { asset: duplicate, assets: existingAssets, deduplicated: true };
      }
    } catch {
    }
  }
  if (existingAssets.length >= 500) throw new Error("Invalid reusable asset library: maximum of 500 assets reached");
  const id = generateId("lib");
  const fileName = assertSafeMediaFilename(`${id}.${extension}`);
  fs2.mkdirSync(paths.reusableAssetsDir, { recursive: true });
  const targetPath = resolveConfinedPath(paths.reusableAssetsDir, fileName);
  writeFileAtomicSync(targetPath, buffer);
  const cleanTags = Array.isArray(meta?.tags) ? meta.tags.map((t) => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 15) : void 0;
  const asset = {
    id,
    kind,
    originalName: cleanName,
    fileName,
    mimeType: normalizedMimeType,
    sizeBytes: buffer.length,
    sha256,
    tags: cleanTags,
    description: typeof meta?.description === "string" ? meta.description.trim().slice(0, 400) : void 0,
    category: typeof meta?.category === "string" ? meta.category.trim().slice(0, 60) : void 0,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const assets = [asset, ...existingAssets];
  try {
    writeFileAtomicSync(paths.reusableAssetsFile, JSON.stringify(assets, null, 2));
  } catch (error) {
    fs2.rmSync(targetPath, { force: true });
    throw error;
  }
  return { asset, assets, deduplicated: false };
}
function updateReusableLibraryAssetMetadata(paths, assetId, patch) {
  const safeId = assertSafeIdentifier(assetId, "assetId");
  const assets = readReusableLibraryAssets(paths);
  const idx = assets.findIndex((a) => a.id === safeId);
  if (idx === -1) throw new Error("Reusable asset not found");
  const current = assets[idx];
  const updated = {
    ...current,
    originalName: typeof patch.originalName === "string" && patch.originalName.trim() ? path2.basename(patch.originalName.trim()).replace(/[\r\n\0]/g, "").slice(0, 140) : current.originalName,
    tags: Array.isArray(patch.tags) ? patch.tags.map((t) => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 15) : current.tags,
    description: typeof patch.description === "string" ? patch.description.trim().slice(0, 400) : current.description,
    category: typeof patch.category === "string" ? patch.category.trim().slice(0, 60) : current.category
  };
  const next = [...assets];
  next[idx] = updated;
  writeFileAtomicSync(paths.reusableAssetsFile, JSON.stringify(next, null, 2));
  return next;
}
function assertSafeBundleZipEntries(zip) {
  const allEntries = Object.values(zip.files);
  if (allEntries.length > 2e3) throw new Error("Archive contains too many entries");
  for (const entry of allEntries) {
    const rawName = String(entry.unsafeOriginalName ?? entry.name ?? "");
    const norm = rawName.replace(/\\/g, "/");
    if (!norm || norm.includes("\0") || norm.startsWith("/") || /^[a-z]:/i.test(norm) || norm.split("/").some((s) => s === "..")) {
      throw new Error("Archive contains unsafe file path");
    }
    const unixMode = typeof entry.unixPermissions === "number" ? entry.unixPermissions & 61440 : 0;
    if (unixMode === 40960) throw new Error("Archive contains disallowed symbolic link");
  }
}
async function exportReusableLibraryBundle(paths) {
  const assets = readReusableLibraryAssets(paths);
  const zip = new JSZip();
  zip.file("manifest.json", JSON.stringify({ version: 1, exportedAt: (/* @__PURE__ */ new Date()).toISOString(), assets }, null, 2));
  for (const asset of assets) {
    try {
      const filePath = resolveConfinedPath(paths.reusableAssetsDir, assertSafeMediaFilename(asset.fileName));
      if (fs2.existsSync(filePath)) {
        zip.file(`files/${asset.fileName}`, fs2.readFileSync(filePath));
      }
    } catch {
    }
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
async function importReusableLibraryBundle(paths, zipBuffer) {
  const zip = await JSZip.loadAsync(zipBuffer, { checkCRC32: true, createFolders: false });
  assertSafeBundleZipEntries(zip);
  const manifestFile = zip.file("manifest.json");
  if (!manifestFile) throw new Error("Library bundle missing manifest.json");
  const parsed = JSON.parse(await manifestFile.async("string"));
  const entries = Array.isArray(parsed?.assets) ? parsed.assets : [];
  let importedCount = 0;
  let deduplicatedCount = 0;
  let currentAssets = readReusableLibraryAssets(paths);
  for (const item of entries) {
    if (!item || typeof item.fileName !== "string" || !["image", "audio", "video"].includes(item.kind)) continue;
    const safeName = assertSafeMediaFilename(item.fileName);
    const fileEntry = zip.file(`files/${safeName}`);
    if (!fileEntry || fileEntry.dir) continue;
    const buf = await fileEntry.async("nodebuffer");
    const res = saveReusableLibraryAsset(paths, item.kind, item.originalName || safeName, item.mimeType || "application/octet-stream", buf, {
      tags: item.tags,
      description: item.description,
      category: item.category
    });
    currentAssets = res.assets;
    if (res.deduplicated) deduplicatedCount += 1;
    else importedCount += 1;
  }
  return { importedCount, deduplicatedCount, assets: currentAssets };
}
async function exportProjectShareBundle(paths, projectId) {
  const safeId = assertSafeIdentifier(projectId, "projectId");
  const store = readProjectsStrict(paths);
  const project = store.projects.find((p) => p.id === safeId);
  if (!project) throw new Error("Project not found");
  const zip = new JSZip();
  zip.file("project.json", JSON.stringify({ studioVersion: STUDIO_VERSION, schemaVersion: SCHEMA_VERSION, project }, null, 2));
  const recDir = resolveConfinedPath(paths.projectsDataDir, safeId, "recordings");
  if (fs2.existsSync(recDir)) {
    for (const name of fs2.readdirSync(recDir)) {
      const full = resolveConfinedPath(recDir, name);
      if (fs2.statSync(full).isFile()) zip.file(`recordings/${name}`, fs2.readFileSync(full));
    }
  }
  const mediaDir = resolveConfinedPath(paths.projectsDataDir, safeId, "media");
  if (fs2.existsSync(mediaDir)) {
    for (const name of fs2.readdirSync(mediaDir)) {
      const full = resolveConfinedPath(mediaDir, name);
      if (fs2.statSync(full).isFile()) zip.file(`media/${name}`, fs2.readFileSync(full));
    }
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
async function importProjectShareBundle(paths, zipBuffer) {
  const zip = await JSZip.loadAsync(zipBuffer, { checkCRC32: true, createFolders: false });
  assertSafeBundleZipEntries(zip);
  const projFile = zip.file("project.json");
  if (!projFile) throw new Error("Project bundle missing project.json");
  const parsed = JSON.parse(await projFile.async("string"));
  const incoming = parsed?.project ?? parsed;
  if (!incoming || typeof incoming.title !== "string" || !Array.isArray(incoming.scenes)) {
    throw new Error("Invalid project structure in bundle");
  }
  const newId = generateId("proj");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const importedProject = {
    ...incoming,
    id: newId,
    title: `${incoming.title} (\u0645\u0633\u062A\u0648\u0631\u062F)`,
    createdAt: now,
    updatedAt: now
  };
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const name = String(entry.name || "");
    if (name.startsWith("recordings/") && !name.includes("..")) {
      const base2 = assertSafeAudioFilename(path2.basename(name));
      const dest = resolveConfinedPath(paths.projectsDataDir, newId, "recordings", base2);
      fs2.mkdirSync(path2.dirname(dest), { recursive: true });
      writeFileAtomicSync(dest, await entry.async("nodebuffer"));
    } else if (name.startsWith("media/") && !name.includes("..")) {
      const base2 = assertSafeMediaFilename(path2.basename(name));
      const dest = resolveConfinedPath(paths.projectsDataDir, newId, "media", base2);
      fs2.mkdirSync(path2.dirname(dest), { recursive: true });
      writeFileAtomicSync(dest, await entry.async("nodebuffer"));
    }
  }
  const store = readProjectsStrict(paths);
  writeProjectsAtomic(paths, { ...store, projects: [importedProject, ...store.projects] });
  return importedProject;
}
function resolveReusableLibraryAssetPath(paths, assetId) {
  const safeId = assertSafeIdentifier(assetId, "assetId");
  const asset = readReusableLibraryAssets(paths).find((item) => item.id === safeId);
  if (!asset) throw new Error("Reusable asset not found");
  const safeName = assertSafeMediaFilename(asset.fileName);
  return resolveConfinedPath(paths.reusableAssetsDir, safeName);
}
function deleteReusableLibraryAsset(paths, assetId) {
  const safeId = assertSafeIdentifier(assetId, "assetId");
  const assets = readReusableLibraryAssets(paths);
  const target = assets.find((asset) => asset.id === safeId);
  if (!target) throw new Error("Reusable asset not found");
  const next = assets.filter((asset) => asset.id !== safeId);
  writeFileAtomicSync(paths.reusableAssetsFile, JSON.stringify(next, null, 2));
  const filePath = resolveConfinedPath(paths.reusableAssetsDir, assertSafeMediaFilename(target.fileName));
  if (fs2.existsSync(filePath)) fs2.rmSync(filePath, { force: true });
  return next;
}
function readStudioSettings(paths) {
  if (!fs2.existsSync(paths.settingsFile)) {
    return { ...DEFAULT_STUDIO_SETTINGS };
  }
  try {
    const parsed = JSON.parse(fs2.readFileSync(paths.settingsFile, "utf8"));
    return { ...DEFAULT_STUDIO_SETTINGS, ...isRecord2(parsed) ? parsed : {} };
  } catch {
    return { ...DEFAULT_STUDIO_SETTINGS };
  }
}
function writeStudioSettings(paths, patch) {
  const merged = {
    ...readStudioSettings(paths),
    ...patch
  };
  writeFileAtomicSync(paths.settingsFile, JSON.stringify(merged, null, 2));
  return merged;
}
function listProjectSnapshots(paths, projectId) {
  const safeId = assertSafeIdentifier(projectId, "projectId");
  const snapPath = resolveConfinedPath(paths.projectsDataDir, safeId, "snapshots.json");
  if (!fs2.existsSync(snapPath)) return [];
  try {
    const parsed = JSON.parse(fs2.readFileSync(snapPath, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function createProjectSnapshot(paths, projectId, label) {
  const safeId = assertSafeIdentifier(projectId, "projectId");
  const store = readProjectsStrict(paths);
  const project = store.projects.find((p) => p.id === safeId);
  if (!project) throw new Error("Project not found");
  const existing = listProjectSnapshots(paths, safeId);
  const newSnap = {
    id: generateId("snap"),
    projectId: safeId,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    label: label.trim().slice(0, 100) || "Snapshot",
    project: JSON.parse(JSON.stringify(project))
  };
  const next = [newSnap, ...existing].slice(0, 15);
  const snapPath = resolveConfinedPath(paths.projectsDataDir, safeId, "snapshots.json");
  writeFileAtomicSync(snapPath, JSON.stringify(next, null, 2));
  return next;
}
function restoreProjectSnapshot(paths, projectId, snapshotId) {
  const safeId = assertSafeIdentifier(projectId, "projectId");
  const snaps = listProjectSnapshots(paths, safeId);
  const target = snaps.find((s) => s.id === snapshotId);
  if (!target) throw new Error("Snapshot not found");
  const store = readProjectsStrict(paths);
  const idx = store.projects.findIndex((p) => p.id === safeId);
  if (idx === -1) throw new Error("Project not found");
  const restored = {
    ...JSON.parse(JSON.stringify(target.project)),
    id: safeId,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const nextProjects = [...store.projects];
  nextProjects[idx] = restored;
  writeProjectsAtomic(paths, { ...store, projects: nextProjects });
  return restored;
}
function collectDiagnostics(paths, ffmpegAvailable) {
  let missingMediaCount = 0;
  const missingFiles = [];
  try {
    const store = readProjectsStrict(paths);
    for (const proj of store.projects) {
      for (const sc of proj.scenes) {
        if (sc.audio) {
          try {
            const p = resolveRecordingPath(paths, proj.id, sc.audio.fileName);
            if (!fs2.existsSync(p)) {
              missingMediaCount += 1;
              missingFiles.push({
                projectId: proj.id,
                projectTitle: proj.title,
                fileName: sc.audio.fileName
              });
            }
          } catch {
            missingMediaCount += 1;
          }
        }
        for (const el of sc.elements ?? []) {
          if (el.type === "image" && el.assetFileName) {
            try {
              const mp = resolveMediaPath(paths, proj.id, el.assetFileName);
              if (!fs2.existsSync(mp)) {
                missingMediaCount += 1;
                missingFiles.push({
                  projectId: proj.id,
                  projectTitle: proj.title,
                  fileName: el.assetFileName
                });
              }
            } catch {
              missingMediaCount += 1;
            }
          }
        }
      }
    }
  } catch {
  }
  let reusableAssetCount = 0;
  let reusableAssetBytes = 0;
  let missingReusableAssetCount = 0;
  let reusableAssetsLibraryCorrupted = false;
  try {
    const reusableAssets = readReusableLibraryAssets(paths);
    reusableAssetCount = reusableAssets.length;
    reusableAssetBytes = reusableAssets.reduce((sum, asset) => sum + asset.sizeBytes, 0);
    for (const asset of reusableAssets) {
      try {
        const assetPath = resolveConfinedPath(paths.reusableAssetsDir, assertSafeMediaFilename(asset.fileName));
        if (!fs2.existsSync(assetPath)) missingReusableAssetCount += 1;
      } catch {
        missingReusableAssetCount += 1;
      }
    }
  } catch {
    reusableAssetsLibraryCorrupted = true;
  }
  const mem = process.memoryUsage();
  const migrationHistory = readMigrationHistory(paths.baseDir);
  const issues = [];
  if (!ffmpegAvailable) {
    issues.push({
      id: "diag_ffmpeg_missing",
      severity: "warning",
      category: "ffmpeg",
      titleAr: "\u0645\u062D\u0631\u0643 FFmpeg \u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631",
      titleEn: "FFmpeg binary unavailable",
      causeAr: "\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 FFmpeg \u0641\u064A \u062D\u0632\u0645\u0629 ffmpeg-static \u0623\u0648 \u0645\u0633\u0627\u0631 \u0627\u0644\u0646\u0638\u0627\u0645 PATH.",
      causeEn: "FFmpeg was not found in ffmpeg-static or system PATH.",
      suggestedFixAr: "\u062A\u0623\u0643\u062F \u0645\u0646 \u062A\u062B\u0628\u064A\u062A \u0627\u0644\u0627\u0639\u062A\u0645\u0627\u062F\u064A\u0627\u062A \u0623\u0648 \u0623\u0636\u0641 ffmpeg \u0625\u0644\u0649 PATH \u0644\u062A\u0641\u0639\u064A\u0644 \u062A\u0635\u062F\u064A\u0631 MP4 H.264/AAC.",
      suggestedFixEn: "Ensure dependencies are installed or add ffmpeg to PATH to enable MP4 H.264/AAC export."
    });
  }
  if (missingMediaCount > 0) {
    issues.push({
      id: "diag_missing_media",
      severity: "error",
      category: "media",
      titleAr: `\u0645\u0644\u0641\u0627\u062A \u0648\u0633\u0627\u0626\u0637 \u0645\u0641\u0642\u0648\u062F\u0629 (${missingMediaCount})`,
      titleEn: `Missing project media files (${missingMediaCount})`,
      causeAr: "\u062A\u0634\u064A\u0631 \u0628\u0639\u0636 \u0627\u0644\u0645\u0634\u0627\u0647\u062F \u0625\u0644\u0649 \u062A\u0633\u062C\u064A\u0644\u0627\u062A \u0635\u0648\u062A\u064A\u0629 \u0623\u0648 \u0635\u0648\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629 \u0641\u064A \u0645\u062C\u0644\u062F \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0634\u0631\u0648\u0639.",
      causeEn: "Some scenes reference audio recordings or images missing from the project data folder.",
      suggestedFixAr: "\u0627\u0633\u062A\u0639\u062F \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0633\u0627\u0628\u0642\u0629 \u0623\u0648 \u0623\u0639\u062F \u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0627\u0644\u0645\u0644\u0641\u0627\u062A \u0627\u0644\u0645\u0641\u0642\u0648\u062F\u0629 \u0645\u0646 \u0645\u0643\u062A\u0628\u0629 \u0627\u0644\u0623\u0635\u0648\u0644.",
      suggestedFixEn: "Restore a previous backup or re-import the missing files from the Asset Library.",
      details: missingFiles.slice(0, 10).map((m) => `${m.projectTitle}: ${m.fileName}`).join(", ")
    });
  }
  if (reusableAssetsLibraryCorrupted || missingReusableAssetCount > 0) {
    issues.push({
      id: "diag_assets_health",
      severity: reusableAssetsLibraryCorrupted ? "error" : "warning",
      category: "storage",
      titleAr: reusableAssetsLibraryCorrupted ? "\u062A\u0644\u0641 \u0641\u0647\u0631\u0633 \u0645\u0643\u062A\u0628\u0629 \u0627\u0644\u0623\u0635\u0648\u0644" : `\u0645\u0644\u0641\u0627\u062A \u0645\u0641\u0642\u0648\u062F\u0629 \u0641\u064A \u0645\u0643\u062A\u0628\u0629 \u0627\u0644\u0623\u0635\u0648\u0644 (${missingReusableAssetCount})`,
      titleEn: reusableAssetsLibraryCorrupted ? "Reusable asset library index corrupted" : `Missing reusable asset files (${missingReusableAssetCount})`,
      causeAr: "\u0641\u0647\u0631\u0633 \u0645\u0643\u062A\u0628\u0629 \u0627\u0644\u0623\u0635\u0648\u0644 \u0644\u0627 \u064A\u0637\u0627\u0628\u0642 \u0627\u0644\u0645\u0644\u0641\u0627\u062A \u0627\u0644\u0641\u0639\u0644\u064A\u0629 \u0639\u0644\u0649 \u0627\u0644\u0642\u0631\u0635.",
      causeEn: "The asset library index does not match the files on disk.",
      suggestedFixAr: "\u0627\u0633\u062A\u0639\u062F \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0623\u0648 \u0627\u062D\u0630\u0641 \u0627\u0644\u0633\u062C\u0644\u0627\u062A \u0627\u0644\u064A\u062A\u064A\u0645\u0629 \u0648\u0623\u0639\u062F \u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0627\u0644\u0623\u0635\u0648\u0644.",
      suggestedFixEn: "Restore a backup or remove orphaned entries and re-import assets."
    });
  }
  const heapMb = Math.round(mem.heapUsed / (1024 * 1024));
  if (heapMb > 1024) {
    issues.push({
      id: "diag_high_memory",
      severity: "warning",
      category: "offline",
      titleAr: `\u0627\u0633\u062A\u0647\u0644\u0627\u0643 \u0630\u0627\u0643\u0631\u0629 \u0645\u0631\u062A\u0641\u0639 (${heapMb} MB)`,
      titleEn: `High memory usage (${heapMb} MB)`,
      causeAr: "\u0627\u0644\u0645\u0634\u0631\u0648\u0639 \u0623\u0648 \u062C\u0644\u0633\u0629 \u0627\u0644\u0639\u0645\u0644 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u062A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0648\u0633\u0627\u0626\u0637 \u0623\u0648 \u0635\u0641\u062D\u0627\u062A \u0643\u0628\u064A\u0631\u0629 \u0641\u064A \u0627\u0644\u0630\u0627\u0643\u0631\u0629.",
      causeEn: "The current workspace holds large media or workbook pages in memory.",
      suggestedFixAr: "\u0627\u062D\u0641\u0638 \u0627\u0644\u0645\u0634\u0631\u0648\u0639 \u0648\u0623\u0639\u062F \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0623\u0648 \u0642\u0644\u0644 \u062F\u0642\u0629 \u0627\u0644\u0645\u0639\u0627\u064A\u0646\u0629 \u0641\u064A \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A.",
      suggestedFixEn: "Save the project and restart the app, or switch preview quality to low in Settings."
    });
  }
  return {
    studioVersion: STUDIO_VERSION,
    schemaVersion: SCHEMA_VERSION,
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    cpus: os.cpus().length,
    uptimeSec: Math.round(process.uptime()),
    memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
    heapUsedMb: heapMb,
    dataDir: paths.baseDir,
    ffmpegAvailable,
    missingMediaCount,
    missingFiles,
    reusableAssetCount,
    reusableAssetBytes,
    missingReusableAssetCount,
    reusableAssetsLibraryCorrupted,
    migrationHistory,
    issues
  };
}

// server/ai.ts
import { Type } from "@google/genai";

// server/providers/audio.ts
function pcm16ToWav(pcm, sampleRate = 24e3, channels = 1) {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * 2;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(channels * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
function parsePcmRate(mime, fallback = 24e3) {
  const m = /rate=(\d{4,6})/i.exec(mime || "");
  return m ? Number(m[1]) : fallback;
}
function extractJsonText(raw) {
  let t = raw.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);
  if (fence) t = fence[1].trim();
  if (t.startsWith("{") || t.startsWith("[")) return t;
  const first = t.search(/[\[{]/);
  const lastObj = t.lastIndexOf("}");
  const lastArr = t.lastIndexOf("]");
  const last = Math.max(lastObj, lastArr);
  if (first >= 0 && last > first) return t.slice(first, last + 1);
  return t;
}
function toJsonSchema(schema) {
  if (Array.isArray(schema)) return schema.map(toJsonSchema);
  if (schema && typeof schema === "object") {
    const out = {};
    for (const [k, v] of Object.entries(schema)) {
      if (k === "type" && typeof v === "string") out[k] = v.toLowerCase();
      else out[k] = toJsonSchema(v);
    }
    return out;
  }
  return schema;
}

// server/providers/registry.ts
import fs3 from "node:fs";
import path3 from "node:path";

// server/providers/types.ts
var ALL_TASKS = [
  "lesson",
  "script",
  "quiz",
  "ocr",
  "tutor",
  "image",
  "video",
  "tts"
];
var TASK_CAPABILITY = {
  lesson: "text",
  script: "text",
  quiz: "text",
  ocr: "vision",
  tutor: "text",
  image: "image",
  video: "video",
  tts: "tts"
};
var ProviderError = class extends Error {
  constructor(code, message, status = 502, provider, retryable = false) {
    super(message);
    this.code = code;
    this.status = status;
    this.provider = provider;
    this.retryable = retryable;
    this.name = "ProviderError";
  }
};

// server/providers/http.ts
var SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_\-]{12,}/g,
  /sk-ant-[A-Za-z0-9_\-]{12,}/g,
  /AIza[0-9A-Za-z_\-]{20,}/g,
  /key_[A-Za-z0-9]{16,}/g,
  /Bearer\s+[A-Za-z0-9._\-]{12,}/gi,
  /eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}/g
];
function redactSecrets(text, extra = []) {
  let out = text;
  for (const s of extra) {
    if (s && s.length >= 6) out = out.split(s).join("[REDACTED]");
  }
  for (const re of SECRET_PATTERNS) out = out.replace(re, "[REDACTED]");
  return out;
}
function mapStatus(provider, status, bodyText, secrets2) {
  const snippet = redactSecrets(bodyText.slice(0, 300), secrets2);
  if (status === 401)
    return new ProviderError("INVALID_KEY", `\u0645\u0641\u062A\u0627\u062D ${provider} \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u0645\u0646\u062A\u0647\u064A (401).`, 401, provider);
  if (status === 403)
    return new ProviderError("FORBIDDEN", `\u0631\u064F\u0641\u0636\u062A \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629 \u0644\u062F\u0649 ${provider} (403). \u062A\u062D\u0642\u0642 \u0645\u0646 \u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u0645\u0641\u062A\u0627\u062D. ${snippet}`, 403, provider);
  if (status === 402)
    return new ProviderError("QUOTA_OR_BILLING", `\u062D\u0633\u0627\u0628 ${provider} \u064A\u062D\u062A\u0627\u062C \u0631\u0635\u064A\u062F\u064B\u0627 \u0623\u0648 \u0627\u0634\u062A\u0631\u0627\u0643\u064B\u0627 (402).`, 402, provider);
  if (status === 429) {
    const billing = /quota|billing|credit|insufficient/i.test(bodyText);
    return new ProviderError(
      billing ? "QUOTA_OR_BILLING" : "RATE_LIMITED",
      billing ? `\u0646\u0641\u062F \u0627\u0644\u0631\u0635\u064A\u062F/\u0627\u0644\u062D\u0635\u0629 \u0644\u062F\u0649 ${provider}. \u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u0641\u0648\u062A\u0631\u0629.` : `\u062A\u062C\u0627\u0648\u0632\u062A \u062D\u062F \u0627\u0644\u0637\u0644\u0628\u0627\u062A \u0644\u062F\u0649 ${provider}. \u0623\u0639\u062F \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0628\u0639\u062F \u0642\u0644\u064A\u0644.`,
      429,
      provider,
      !billing
    );
  }
  if (status >= 500)
    return new ProviderError("UPSTREAM", `\u062E\u0637\u0623 \u0645\u0624\u0642\u062A \u0645\u0646 \u062E\u0627\u062F\u0645 ${provider} (${status}).`, 502, provider, true);
  return new ProviderError("BAD_REQUEST", `\u0631\u0641\u0636 ${provider} \u0627\u0644\u0637\u0644\u0628 (${status}): ${snippet}`, 400, provider);
}
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function fetchProvider(url, opts) {
  const secrets2 = opts.secrets ?? [];
  const retries = opts.retries ?? 2;
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 6e4);
    const onAbort = () => controller.abort();
    opts.signal?.addEventListener("abort", onAbort);
    try {
      let parsedUrl;
      try {
        parsedUrl = new URL(url);
      } catch {
        throw new ProviderError("BAD_REQUEST", "\u0631\u0627\u0628\u0637 \u0627\u0644\u0645\u0632\u0648\u062F \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.", 400, opts.provider);
      }
      const loopbackHosts = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "[::1]"]);
      const localOllama = opts.provider === "ollama" && parsedUrl.protocol === "http:" && loopbackHosts.has(parsedUrl.hostname);
      if (parsedUrl.protocol !== "https:" && !localOllama) {
        throw new ProviderError("BAD_REQUEST", "\u064A\u064F\u0633\u0645\u062D \u0628\u0627\u062A\u0635\u0627\u0644\u0627\u062A HTTPS \u0641\u0642\u0637\u060C \u0628\u0627\u0633\u062A\u062B\u0646\u0627\u0621 Ollama \u0627\u0644\u0645\u062D\u0644\u064A \u0639\u0644\u0649 loopback.", 400, opts.provider);
      }
      const res = await fetch(url, {
        method: opts.method ?? (opts.body === void 0 ? "GET" : "POST"),
        headers: {
          ...opts.body !== void 0 ? { "Content-Type": "application/json" } : {},
          ...opts.headers
        },
        body: opts.body === void 0 ? void 0 : JSON.stringify(opts.body),
        signal: controller.signal
      });
      const contentType = res.headers.get("content-type") || "";
      if (!res.ok) {
        const text2 = await res.text().catch(() => "");
        const pe = mapStatus(opts.provider, res.status, text2, secrets2);
        const retryAfterRaw = res.headers.get("retry-after");
        if (pe.retryable && retryAfterRaw) {
          const sec = Number(retryAfterRaw);
          if (Number.isFinite(sec) && sec > 0 && sec <= 15) {
            await sleep(sec * 1e3);
          }
        }
        throw pe;
      }
      if (opts.raw) {
        return { status: res.status, buffer: Buffer.from(await res.arrayBuffer()), contentType };
      }
      const text = await res.text();
      let json = void 0;
      try {
        json = text ? JSON.parse(text) : void 0;
      } catch {
        throw new ProviderError("UPSTREAM", `\u0627\u0633\u062A\u062C\u0627\u0628\u0629 \u063A\u064A\u0631 \u0645\u0641\u0647\u0648\u0645\u0629 \u0645\u0646 ${opts.provider}.`, 502, opts.provider);
      }
      return { status: res.status, json, contentType };
    } catch (err) {
      let mapped;
      if (err instanceof ProviderError) mapped = err;
      else if (err?.name === "AbortError") {
        mapped = opts.signal?.aborted ? new ProviderError("TIMEOUT", "\u0623\u064F\u0644\u063A\u064A \u0627\u0644\u0637\u0644\u0628.", 499, opts.provider) : new ProviderError("TIMEOUT", `\u0627\u0646\u062A\u0647\u062A \u0645\u0647\u0644\u0629 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u0640 ${opts.provider}.`, 504, opts.provider, true);
      } else {
        mapped = new ProviderError(
          "NETWORK",
          opts.provider === "ollama" ? "\u062A\u0639\u0630\u0631 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u062E\u062F\u0645\u0629 Ollama \u0627\u0644\u0645\u062D\u0644\u064A\u0629. \u062A\u0623\u0643\u062F \u0623\u0646 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u064A\u0639\u0645\u0644 \u0648\u0623\u0646 \u0627\u0644\u0645\u0646\u0641\u0630 \u0627\u0644\u0645\u062D\u0644\u064A \u0645\u062A\u0627\u062D." : `\u062A\u0639\u0630\u0631 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u0640 ${opts.provider}. \u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u0625\u0646\u062A\u0631\u0646\u062A.`,
          503,
          opts.provider,
          true
        );
      }
      lastErr = mapped;
      if (!mapped.retryable || attempt === retries || opts.signal?.aborted) throw mapped;
      await sleep(700 * 2 ** attempt);
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
    }
  }
  throw lastErr;
}

// server/providers/adapters/gemini.ts
var BASE = "https://generativelanguage.googleapis.com/v1beta";
var h = (c) => ({ "x-goog-api-key": c.apiKey });
var call = (c, path8, body, signal, timeoutMs) => fetchProvider(`${BASE}${path8}`, { provider: "gemini", headers: h(c), body, signal, secrets: [c.apiKey], timeoutMs });
var geminiAdapter = {
  meta: {
    id: "gemini",
    name: "Google Gemini",
    capabilities: ["text", "vision", "image", "tts"],
    envKeys: ["GEMINI_API_KEY"],
    docsUrl: "https://ai.google.dev/gemini-api/docs",
    billingNote: "\u064A\u0648\u062C\u062F \u0645\u0633\u062A\u0648\u0649 \u0645\u062C\u0627\u0646\u064A \u0645\u062D\u062F\u0648\u062F\u061B \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0644\u0623\u0639\u0644\u0649 \u064A\u062A\u0637\u0644\u0628 \u062A\u0641\u0639\u064A\u0644 \u0627\u0644\u0641\u0648\u062A\u0631\u0629 \u0641\u064A Google AI Studio.",
    defaultModels: {
      text: "gemini-2.5-flash",
      vision: "gemini-2.5-flash",
      image: "gemini-2.5-flash-image",
      tts: "gemini-2.5-flash-preview-tts"
    }
  },
  async listModels(c, signal) {
    const r = await call(c, "/models?pageSize=200", void 0, signal);
    return (r.json?.models ?? []).map((m) => ({
      id: String(m.name).replace(/^models\//, ""),
      label: m.displayName
    }));
  },
  async testConnection(c, signal) {
    const models = await geminiAdapter.listModels(c, signal);
    return { detail: `${models.length} \u0646\u0645\u0648\u0630\u062C\u064B\u0627 \u0645\u062A\u0627\u062D\u064B\u0627` };
  },
  async generateText(c, model, r, signal) {
    const parts = [{ text: r.prompt }];
    for (const img of r.images ?? []) parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
    const generationConfig = {};
    if (r.jsonSchema) {
      generationConfig.responseMimeType = "application/json";
      generationConfig.responseSchema = r.jsonSchema;
    }
    if (r.maxTokens) generationConfig.maxOutputTokens = r.maxTokens;
    if (r.temperature !== void 0) generationConfig.temperature = r.temperature;
    const res = await call(
      c,
      `/models/${encodeURIComponent(model)}:generateContent`,
      {
        ...r.system ? { systemInstruction: { parts: [{ text: r.system }] } } : {},
        contents: [{ role: "user", parts }],
        generationConfig
      },
      signal,
      12e4
    );
    const text = (res.json?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    if (!text) {
      const reason = res.json?.promptFeedback?.blockReason || res.json?.candidates?.[0]?.finishReason;
      throw new ProviderError("UPSTREAM", `\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 Gemini \u0646\u0635\u064B\u0627${reason ? ` (${reason})` : ""}.`, 502, "gemini");
    }
    return text;
  },
  async generateImage(c, model, r, signal) {
    const res = await call(
      c,
      `/models/${encodeURIComponent(model)}:generateContent`,
      {
        contents: [{ role: "user", parts: [{ text: r.prompt }] }],
        generationConfig: { responseModalities: ["IMAGE", "TEXT"] }
      },
      signal,
      12e4
    );
    const part = (res.json?.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData?.data);
    if (!part) throw new ProviderError("UPSTREAM", "\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 Gemini \u0635\u0648\u0631\u0629.", 502, "gemini");
    return { mimeType: part.inlineData.mimeType || "image/png", base64: part.inlineData.data };
  },
  async generateSpeech(c, model, r, signal) {
    const voice = r.voice && /^[A-Za-z]+$/.test(r.voice) ? r.voice : "Kore";
    const res = await call(
      c,
      `/models/${encodeURIComponent(model)}:generateContent`,
      {
        contents: [{ role: "user", parts: [{ text: r.text }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } }
        }
      },
      signal,
      12e4
    );
    const part = (res.json?.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData?.data);
    if (!part) throw new ProviderError("UPSTREAM", "\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 Gemini \u0628\u064A\u0627\u0646\u0627\u062A \u0635\u0648\u062A\u064A\u0629.", 502, "gemini");
    const pcm = Buffer.from(part.inlineData.data, "base64");
    const mime = part.inlineData.mimeType || "";
    if (/wav|mpeg|mp3/i.test(mime)) return { buffer: pcm, mimeType: mime };
    return { buffer: pcm16ToWav(pcm, parsePcmRate(mime)), mimeType: "audio/wav" };
  }
};

// server/providers/adapters/openai.ts
function getOpenAiBaseUrl() {
  const raw = (process.env.OPENAI_COMPAT_BASE_URL || process.env.OPENAI_BASE_URL || "").trim();
  if (!raw) return "https://api.openai.com/v1";
  try {
    const parsed = new URL(raw);
    if (!["http:", "https:"].includes(parsed.protocol)) return "https://api.openai.com/v1";
    if (parsed.hostname === "169.254.169.254" || parsed.hostname === "metadata.google.internal") {
      return "https://api.openai.com/v1";
    }
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return "https://api.openai.com/v1";
  }
}
var hdr = (c) => ({ Authorization: `Bearer ${c.apiKey}` });
var openaiAdapter = {
  meta: {
    id: "openai",
    name: "OpenAI",
    capabilities: ["text", "vision", "image", "tts"],
    envKeys: ["OPENAI_API_KEY"],
    docsUrl: "https://platform.openai.com/docs",
    billingNote: "\u0648\u0627\u062C\u0647\u0629 API \u0645\u0646\u0641\u0635\u0644\u0629 \u0639\u0646 \u0627\u0634\u062A\u0631\u0627\u0643 ChatGPT \u0648\u062A\u062A\u0637\u0644\u0628 \u0631\u0635\u064A\u062F\u064B\u0627/\u0641\u0648\u062A\u0631\u0629 \u0641\u064A platform.openai.com.",
    defaultModels: { text: "gpt-4.1", vision: "gpt-4.1", image: "gpt-image-1", tts: "gpt-4o-mini-tts" }
  },
  async listModels(c, signal) {
    const r = await fetchProvider(`${getOpenAiBaseUrl()}/models`, { provider: "openai", headers: hdr(c), signal, secrets: [c.apiKey] });
    return (r.json?.data ?? []).map((m) => ({ id: String(m.id) })).sort((a, b) => a.id.localeCompare(b.id));
  },
  async testConnection(c, signal) {
    const models = await openaiAdapter.listModels(c, signal);
    return { detail: `${models.length} \u0646\u0645\u0648\u0630\u062C\u064B\u0627 \u0645\u062A\u0627\u062D\u064B\u0627` };
  },
  async generateText(c, model, r, signal) {
    const wantsJson = Boolean(r.jsonSchema);
    const userText = wantsJson ? `${r.prompt}

Return ONLY valid JSON matching this JSON Schema:
${JSON.stringify(toJsonSchema(r.jsonSchema))}` : r.prompt;
    const content = [{ type: "text", text: userText }];
    for (const img of r.images ?? [])
      content.push({ type: "image_url", image_url: { url: `data:${img.mimeType};base64,${img.base64}` } });
    const body = {
      model,
      messages: [
        ...r.system ? [{ role: "system", content: r.system }] : [],
        { role: "user", content }
      ]
    };
    if (wantsJson) body.response_format = { type: "json_object" };
    if (r.maxTokens) body.max_completion_tokens = r.maxTokens;
    const res = await fetchProvider(`${getOpenAiBaseUrl()}/chat/completions`, {
      provider: "openai",
      headers: hdr(c),
      body,
      signal,
      secrets: [c.apiKey],
      timeoutMs: 12e4
    });
    const text = res.json?.choices?.[0]?.message?.content;
    if (!text) throw new ProviderError("UPSTREAM", "\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 OpenAI \u0646\u0635\u064B\u0627.", 502, "openai");
    return wantsJson ? extractJsonText(text) : text;
  },
  async generateImage(c, model, r, signal) {
    const res = await fetchProvider(`${getOpenAiBaseUrl()}/images/generations`, {
      provider: "openai",
      headers: hdr(c),
      signal,
      secrets: [c.apiKey],
      timeoutMs: 18e4,
      body: { model, prompt: r.prompt, size: r.size || "1024x1024", n: 1 }
    });
    const item = res.json?.data?.[0];
    if (item?.b64_json) return { mimeType: "image/png", base64: item.b64_json };
    if (item?.url) {
      const img = await fetchProvider(item.url, { provider: "openai", raw: true, signal });
      return { mimeType: img.contentType || "image/png", base64: img.buffer.toString("base64") };
    }
    throw new ProviderError("UPSTREAM", "\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 OpenAI \u0635\u0648\u0631\u0629.", 502, "openai");
  },
  async generateSpeech(c, model, r, signal) {
    const res = await fetchProvider(`${getOpenAiBaseUrl()}/audio/speech`, {
      provider: "openai",
      headers: hdr(c),
      signal,
      secrets: [c.apiKey],
      timeoutMs: 12e4,
      raw: true,
      body: {
        model,
        input: r.text,
        voice: r.voice || "alloy",
        response_format: "mp3",
        ...model.startsWith("gpt-4o") ? { instructions: r.language === "ar" ? "Speak clear, warm Modern Standard Arabic like an educational narrator." : "Speak clearly like an educational narrator." } : {}
      }
    });
    return { buffer: res.buffer, mimeType: "audio/mpeg" };
  }
};

// server/providers/adapters/anthropic.ts
var BASE2 = "https://api.anthropic.com/v1";
var hdr2 = (c) => ({ "x-api-key": c.apiKey, "anthropic-version": "2023-06-01" });
var anthropicAdapter = {
  meta: {
    id: "anthropic",
    name: "Anthropic Claude",
    capabilities: ["text", "vision"],
    envKeys: ["ANTHROPIC_API_KEY"],
    docsUrl: "https://docs.claude.com",
    billingNote: "\u0648\u0627\u062C\u0647\u0629 API \u0645\u0646\u0641\u0635\u0644\u0629 \u0639\u0646 \u0627\u0634\u062A\u0631\u0627\u0643 Claude.ai \u0648\u062A\u062A\u0637\u0644\u0628 \u0631\u0635\u064A\u062F\u064B\u0627 \u0641\u064A console.anthropic.com.",
    defaultModels: { text: "claude-sonnet-5-5", vision: "claude-sonnet-5-5" }
  },
  async listModels(c, signal) {
    const r = await fetchProvider(`${BASE2}/models?limit=100`, { provider: "anthropic", headers: hdr2(c), signal, secrets: [c.apiKey] });
    return (r.json?.data ?? []).map((m) => ({ id: String(m.id), label: m.display_name }));
  },
  async testConnection(c, signal) {
    const models = await anthropicAdapter.listModels(c, signal);
    return { detail: `${models.length} \u0646\u0645\u0648\u0630\u062C\u064B\u0627 \u0645\u062A\u0627\u062D\u064B\u0627` };
  },
  async generateText(c, model, r, signal) {
    const wantsJson = Boolean(r.jsonSchema);
    const userText = wantsJson ? `${r.prompt}

Return ONLY valid JSON (no markdown fences, no commentary) matching this JSON Schema:
${JSON.stringify(toJsonSchema(r.jsonSchema))}` : r.prompt;
    const content = [];
    for (const img of r.images ?? [])
      content.push({ type: "image", source: { type: "base64", media_type: img.mimeType, data: img.base64 } });
    content.push({ type: "text", text: userText });
    const res = await fetchProvider(`${BASE2}/messages`, {
      provider: "anthropic",
      headers: hdr2(c),
      signal,
      secrets: [c.apiKey],
      timeoutMs: 18e4,
      body: {
        model,
        max_tokens: r.maxTokens ?? 8192,
        ...r.system ? { system: r.system } : {},
        ...r.temperature !== void 0 ? { temperature: r.temperature } : {},
        messages: [{ role: "user", content }]
      }
    });
    const text = (res.json?.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("");
    if (!text) throw new ProviderError("UPSTREAM", "\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 Claude \u0646\u0635\u064B\u0627.", 502, "anthropic");
    return wantsJson ? extractJsonText(text) : text;
  }
};

// server/providers/adapters/elevenlabs.ts
var BASE3 = "https://api.elevenlabs.io/v1";
var hdr3 = (c) => ({ "xi-api-key": c.apiKey });
var elevenlabsAdapter = {
  meta: {
    id: "elevenlabs",
    name: "ElevenLabs (TTS)",
    capabilities: ["tts"],
    envKeys: ["ELEVENLABS_API_KEY"],
    docsUrl: "https://elevenlabs.io/docs",
    billingNote: "\u064A\u0648\u062C\u062F \u0645\u0633\u062A\u0648\u0649 \u0645\u062C\u0627\u0646\u064A \u0645\u062D\u062F\u0648\u062F\u061B \u0628\u0639\u0636 \u0627\u0644\u0623\u0635\u0648\u0627\u062A \u0648\u0645\u0639\u062F\u0644\u0627\u062A \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u062A\u062A\u0637\u0644\u0628 \u0627\u0634\u062A\u0631\u0627\u0643\u064B\u0627 \u0645\u062F\u0641\u0648\u0639\u064B\u0627.",
    defaultModels: { tts: "eleven_multilingual_v2" }
  },
  async listModels(c, signal) {
    const r = await fetchProvider(`${BASE3}/models`, { provider: "elevenlabs", headers: hdr3(c), signal, secrets: [c.apiKey] });
    return (Array.isArray(r.json) ? r.json : []).filter((m) => m.can_do_text_to_speech !== false).map((m) => ({ id: String(m.model_id), label: m.name }));
  },
  async testConnection(c, signal) {
    const models = await elevenlabsAdapter.listModels(c, signal);
    return { detail: `${models.length} \u0646\u0645\u0648\u0630\u062C \u0635\u0648\u062A\u064A` };
  },
  async generateSpeech(c, model, r, signal) {
    let voiceId = r.voice && /^[A-Za-z0-9]{10,40}$/.test(r.voice) ? r.voice : "";
    if (!voiceId) {
      const v = await fetchProvider(`${BASE3}/voices`, { provider: "elevenlabs", headers: hdr3(c), signal, secrets: [c.apiKey] });
      voiceId = v.json?.voices?.[0]?.voice_id;
      if (!voiceId) throw new ProviderError("BAD_REQUEST", "\u0644\u0627 \u062A\u0648\u062C\u062F \u0623\u0635\u0648\u0627\u062A \u0645\u062A\u0627\u062D\u0629 \u0641\u064A \u062D\u0633\u0627\u0628 ElevenLabs.", 400, "elevenlabs");
    }
    const res = await fetchProvider(
      `${BASE3}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        provider: "elevenlabs",
        headers: hdr3(c),
        signal,
        secrets: [c.apiKey],
        timeoutMs: 12e4,
        raw: true,
        body: { text: r.text, model_id: model, language_code: r.language }
      }
    );
    return { buffer: res.buffer, mimeType: "audio/mpeg" };
  }
};

// server/providers/adapters/runway.ts
var BASE4 = "https://api.dev.runwayml.com/v1";
var hdr4 = (c) => ({ Authorization: `Bearer ${c.apiKey}`, "X-Runway-Version": "2024-11-06" });
var RATIOS = { "16:9": "1280:720", "9:16": "720:1280", "1:1": "960:960" };
var runwayAdapter = {
  meta: {
    id: "runway",
    name: "Runway",
    capabilities: ["video"],
    envKeys: ["RUNWAYML_API_SECRET", "RUNWAY_API_KEY"],
    docsUrl: "https://docs.dev.runwayml.com",
    billingNote: "\u062A\u062A\u0637\u0644\u0628 \u062D\u0633\u0627\u0628 \u0645\u0637\u0648\u0631\u064A\u0646 \u0641\u064A dev.runwayml.com \u0648\u0631\u0635\u064A\u062F Credits \u0645\u062F\u0641\u0648\u0639\u064B\u0627. \u062A\u062D\u062A\u0627\u062C \u0627\u0644\u0646\u0645\u0627\u0630\u062C \u0627\u0644\u0645\u062F\u0639\u0648\u0645\u0629 \u0647\u0646\u0627 \u0625\u0644\u0649 \u0635\u0648\u0631\u0629 \u0628\u062F\u0627\u064A\u0629.",
    defaultModels: { video: "gen4_turbo" }
  },
  async listModels() {
    return [
      { id: "gen4_turbo", label: "Gen-4 Turbo (Image \u2192 Video)" },
      { id: "gen3a_turbo", label: "Gen-3 Alpha Turbo (Image \u2192 Video)" }
    ];
  },
  async testConnection(c, signal) {
    const r = await fetchProvider(`${BASE4}/organization`, { provider: "runway", headers: hdr4(c), signal, secrets: [c.apiKey] });
    const credits = r.json?.creditBalance;
    return { detail: credits !== void 0 ? `\u0631\u0635\u064A\u062F: ${credits} Credits` : "\u0627\u062A\u0635\u0627\u0644 \u0646\u0627\u062C\u062D" };
  },
  async startVideo(c, model, r, signal) {
    if (!r.imageBase64) {
      throw new ProviderError("UNSUPPORTED", "Runway (image_to_video) \u064A\u062D\u062A\u0627\u062C \u0635\u0648\u0631\u0629 \u0628\u062F\u0627\u064A\u0629. \u0648\u0644\u0651\u062F \u0635\u0648\u0631\u0629 \u0623\u0648 \u0627\u0631\u0641\u0639 \u0635\u0648\u0631\u0629 \u0623\u0648\u0644\u064B\u0627.", 400, "runway");
    }
    const res = await fetchProvider(`${BASE4}/image_to_video`, {
      provider: "runway",
      headers: hdr4(c),
      signal,
      secrets: [c.apiKey],
      body: {
        model,
        promptImage: `data:${r.imageMimeType || "image/png"};base64,${r.imageBase64}`,
        promptText: r.prompt.slice(0, 1e3),
        ratio: RATIOS[r.aspectRatio || "16:9"],
        duration: r.durationSec && r.durationSec >= 8 ? 10 : 5
      }
    });
    if (!res.json?.id) throw new ProviderError("UPSTREAM", "\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 Runway \u0645\u0639\u0631\u0651\u0641 \u0645\u0647\u0645\u0629.", 502, "runway");
    return { taskId: String(res.json.id) };
  },
  async getVideo(c, _model, taskId, signal) {
    const res = await fetchProvider(`${BASE4}/tasks/${encodeURIComponent(taskId)}`, { provider: "runway", headers: hdr4(c), signal, secrets: [c.apiKey] });
    const s = String(res.json?.status || "").toUpperCase();
    if (s === "SUCCEEDED") return { state: "succeeded", progress: 1, videoUrl: res.json?.output?.[0] };
    if (s === "FAILED" || s === "CANCELLED") return { state: "failed", error: String(res.json?.failure || "\u0641\u0634\u0644 \u0627\u0644\u062A\u0648\u0644\u064A\u062F") };
    return { state: s === "RUNNING" ? "running" : "pending", progress: typeof res.json?.progress === "number" ? res.json.progress : void 0 };
  }
};

// server/providers/adapters/luma.ts
var BASE5 = "https://api.lumalabs.ai/dream-machine/v1";
var hdr5 = (c) => ({ Authorization: `Bearer ${c.apiKey}`, Accept: "application/json" });
var lumaAdapter = {
  meta: {
    id: "luma",
    name: "Luma Dream Machine",
    capabilities: ["video"],
    envKeys: ["LUMA_API_KEY"],
    docsUrl: "https://docs.lumalabs.ai",
    billingNote: "\u062A\u062A\u0637\u0644\u0628 \u0645\u0641\u062A\u0627\u062D API \u0648\u0641\u0648\u062A\u0631\u0629 \u0645\u0646 \u0644\u0648\u062D\u0629 Luma API. \u0627\u0644\u0625\u062F\u062E\u0627\u0644 \u0645\u0646 \u0635\u0648\u0631\u0629 \u064A\u062D\u062A\u0627\u062C \u0631\u0627\u0628\u0637 \u0635\u0648\u0631\u0629 \u0639\u0627\u0645\u064B\u0627 \u0648\u0644\u0627 \u064A\u064F\u062F\u0639\u0645 \u0647\u0646\u0627 (\u0646\u0635 \u2192 \u0641\u064A\u062F\u064A\u0648 \u0641\u0642\u0637).",
    defaultModels: { video: "ray-2" }
  },
  async listModels() {
    return [
      { id: "ray-2", label: "Luma Ray 2" },
      { id: "ray-flash-2", label: "Luma Ray Flash 2" }
    ];
  },
  async testConnection(c, signal) {
    await fetchProvider(`${BASE5}/generations?limit=1`, { provider: "luma", headers: hdr5(c), signal, secrets: [c.apiKey] });
    return { detail: "\u0627\u062A\u0635\u0627\u0644 \u0646\u0627\u062C\u062D" };
  },
  async startVideo(c, model, r, signal) {
    const res = await fetchProvider(`${BASE5}/generations`, {
      provider: "luma",
      headers: hdr5(c),
      signal,
      secrets: [c.apiKey],
      body: {
        prompt: r.prompt,
        model,
        aspect_ratio: r.aspectRatio || "16:9",
        duration: r.durationSec && r.durationSec >= 8 ? "9s" : "5s"
      }
    });
    if (!res.json?.id) throw new ProviderError("UPSTREAM", "\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 Luma \u0645\u0639\u0631\u0651\u0641 \u0645\u0647\u0645\u0629.", 502, "luma");
    return { taskId: String(res.json.id) };
  },
  async getVideo(c, _m, taskId, signal) {
    const res = await fetchProvider(`${BASE5}/generations/${encodeURIComponent(taskId)}`, { provider: "luma", headers: hdr5(c), signal, secrets: [c.apiKey] });
    const s = String(res.json?.state || "");
    if (s === "completed") return { state: "succeeded", progress: 1, videoUrl: res.json?.assets?.video };
    if (s === "failed") return { state: "failed", error: String(res.json?.failure_reason || "\u0641\u0634\u0644 \u0627\u0644\u062A\u0648\u0644\u064A\u062F") };
    return { state: s === "dreaming" ? "running" : "pending" };
  }
};

// server/providers/adapters/kling.ts
import { createHmac } from "node:crypto";
var base = () => process.env.EDUMOTION_KLING_BASE_URL?.replace(/\/+$/, "") || "https://api.klingai.com";
var b64url = (b) => Buffer.from(b).toString("base64").replace(/=+$/g, "").replace(/\+/g, "-").replace(/\//g, "_");
function klingToken(accessKey, secretKey, nowSec = Math.floor(Date.now() / 1e3)) {
  const head = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({ iss: accessKey, exp: nowSec + 1800, nbf: nowSec - 5 }));
  const sig = b64url(createHmac("sha256", secretKey).update(`${head}.${body}`).digest());
  return `${head}.${body}.${sig}`;
}
function auth(c) {
  if (!c.secretKey) throw new ProviderError("NOT_CONFIGURED", "Kling \u064A\u062D\u062A\u0627\u062C Access Key \u0648 Secret Key \u0645\u0639\u064B\u0627.", 503, "kling");
  return { Authorization: `Bearer ${klingToken(c.apiKey, c.secretKey)}` };
}
var secrets = (c) => [c.apiKey, c.secretKey || ""];
var klingAdapter = {
  meta: {
    id: "kling",
    name: "Kling AI",
    capabilities: ["video"],
    envKeys: ["KLING_ACCESS_KEY"],
    needsSecretKey: true,
    docsUrl: "https://app.klingai.com/global/dev/document-api",
    billingNote: "\u062A\u062A\u0637\u0644\u0628 \u062D\u0632\u0645\u0629 \u0645\u0648\u0627\u0631\u062F \u0645\u062F\u0641\u0648\u0639\u0629 \u0641\u064A \u0628\u0648\u0627\u0628\u0629 \u0645\u0637\u0648\u0631\u064A Kling. \u0646\u0637\u0627\u0642 \u0627\u0644\u062E\u062F\u0645\u0629 \u0642\u062F \u064A\u062E\u062A\u0644\u0641 \u0628\u062D\u0633\u0628 \u0627\u0644\u0645\u0646\u0637\u0642\u0629 (\u064A\u0645\u0643\u0646 \u0636\u0628\u0637 EDUMOTION_KLING_BASE_URL). \u0644\u0645 \u062A\u064F\u062E\u062A\u0628\u0631 \u0639\u0644\u0649 \u062D\u0633\u0627\u0628 \u062D\u064A.",
    defaultModels: { video: "kling-v1-6" }
  },
  async listModels() {
    return [
      { id: "kling-v1-6", label: "Kling v1.6" },
      { id: "kling-v1-5", label: "Kling v1.5" },
      { id: "kling-v2-master", label: "Kling v2 Master" }
    ];
  },
  async testConnection(c, signal) {
    await fetchProvider(`${base()}/v1/videos/text2video?pageNum=1&pageSize=1`, { provider: "kling", headers: auth(c), signal, secrets: secrets(c) });
    return { detail: "\u0627\u062A\u0635\u0627\u0644 \u0646\u0627\u062C\u062D" };
  },
  async startVideo(c, model, r, signal) {
    const withImage = Boolean(r.imageBase64);
    const res = await fetchProvider(`${base()}/v1/videos/${withImage ? "image2video" : "text2video"}`, {
      provider: "kling",
      headers: auth(c),
      signal,
      secrets: secrets(c),
      body: {
        model_name: model,
        prompt: r.prompt,
        duration: r.durationSec && r.durationSec >= 8 ? "10" : "5",
        aspect_ratio: r.aspectRatio || "16:9",
        mode: "std",
        ...withImage ? { image: r.imageBase64 } : {}
      }
    });
    const id = res.json?.data?.task_id;
    if (res.json?.code !== 0 || !id) {
      throw new ProviderError("UPSTREAM", `\u0631\u0641\u0636 Kling \u0627\u0644\u0637\u0644\u0628: ${String(res.json?.message || "\u062E\u0637\u0623 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641").slice(0, 200)}`, 502, "kling");
    }
    return { taskId: `${withImage ? "i" : "t"}:${id}` };
  },
  async getVideo(c, _m, taskId, signal) {
    const [kind, id] = taskId.split(":");
    const res = await fetchProvider(`${base()}/v1/videos/${kind === "i" ? "image2video" : "text2video"}/${encodeURIComponent(id)}`, {
      provider: "kling",
      headers: auth(c),
      signal,
      secrets: secrets(c)
    });
    const s = String(res.json?.data?.task_status || "");
    if (s === "succeed") return { state: "succeeded", progress: 1, videoUrl: res.json?.data?.task_result?.videos?.[0]?.url };
    if (s === "failed") return { state: "failed", error: String(res.json?.data?.task_status_msg || "\u0641\u0634\u0644 \u0627\u0644\u062A\u0648\u0644\u064A\u062F") };
    return { state: s === "processing" ? "running" : "pending" };
  }
};

// server/providers/adapters/openrouter.ts
var BASE6 = "https://openrouter.ai/api/v1";
var headers = (c) => ({
  Authorization: `Bearer ${c.apiKey}`,
  "HTTP-Referer": "https://edumotion.studio",
  "X-Title": "EduMotion Studio"
});
var openrouterAdapter = {
  meta: {
    id: "openrouter",
    name: "OpenRouter",
    capabilities: ["text", "vision"],
    envKeys: ["OPENROUTER_API_KEY"],
    docsUrl: "https://openrouter.ai/docs",
    billingNote: "\u064A\u0636\u0645 \u0646\u0645\u0627\u0630\u062C \u0645\u062C\u0627\u0646\u064A\u0629 \u0648\u0623\u062E\u0631\u0649 \u0645\u062F\u0641\u0648\u0639\u0629\u061B \u062A\u0648\u0627\u0641\u0631 \u0627\u0644\u0646\u0645\u0627\u0630\u062C \u0648\u062D\u062F\u0648\u062F\u0647\u0627 \u064A\u062A\u063A\u064A\u0631. \u0627\u062E\u062A\u0631 \u0627\u0644\u0646\u0645\u0627\u0630\u062C \u0630\u0627\u062A \u0639\u0644\u0627\u0645\u0629 :free \u0645\u0646 \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0646\u0645\u0627\u0630\u062C \u0648\u0631\u0627\u062C\u0639 \u0644\u0648\u062D\u0629 \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645.",
    defaultModels: { text: "openrouter/free", vision: "openrouter/free" }
  },
  async listModels(c, signal) {
    const response = await fetchProvider(`${BASE6}/models`, {
      provider: "openrouter",
      headers: headers(c),
      signal,
      secrets: [c.apiKey],
      timeoutMs: 45e3
    });
    const models = (response.json?.data ?? []).map((model) => ({
      id: String(model.id ?? ""),
      label: typeof model.name === "string" ? model.name : String(model.id ?? "")
    })).filter((model) => model.id.length > 0);
    return models.sort((a, b) => Number(!a.id.endsWith(":free")) - Number(!b.id.endsWith(":free")) || a.id.localeCompare(b.id)).slice(0, 500);
  },
  async testConnection(c, signal) {
    const models = await openrouterAdapter.listModels(c, signal);
    return { detail: `${models.length} \u0646\u0645\u0648\u0630\u062C\u064B\u0627 \u0645\u062A\u0627\u062D\u064B\u0627\u061B \u0642\u062F \u062A\u062A\u0637\u0644\u0628 \u0628\u0639\u0636 \u0627\u0644\u0646\u0645\u0627\u0630\u062C \u0631\u0635\u064A\u062F\u064B\u0627` };
  },
  async generateText(c, model, request, signal) {
    const wantsJson = Boolean(request.jsonSchema);
    const prompt = wantsJson ? `${request.prompt}

Return ONLY valid JSON matching this JSON Schema:
${JSON.stringify(toJsonSchema(request.jsonSchema))}` : request.prompt;
    const content = [{ type: "text", text: prompt }];
    for (const image of request.images ?? []) {
      content.push({ type: "image_url", image_url: { url: `data:${image.mimeType};base64,${image.base64}` } });
    }
    const body = {
      model,
      messages: [
        ...request.system ? [{ role: "system", content: request.system }] : [],
        { role: "user", content }
      ],
      ...request.maxTokens ? { max_tokens: request.maxTokens } : {},
      ...request.temperature !== void 0 ? { temperature: request.temperature } : {},
      ...wantsJson ? { response_format: { type: "json_object" } } : {}
    };
    const response = await fetchProvider(`${BASE6}/chat/completions`, {
      provider: "openrouter",
      headers: headers(c),
      body,
      signal,
      secrets: [c.apiKey],
      timeoutMs: 12e4
    });
    const text = response.json?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) {
      throw new ProviderError("UPSTREAM", "\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 OpenRouter \u0646\u0635\u064B\u0627.", 502, "openrouter");
    }
    return wantsJson ? extractJsonText(text) : text;
  }
};

// server/providers/adapters/ollama.ts
function baseUrl() {
  const configured = process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434";
  let url;
  try {
    url = new URL(configured);
  } catch {
    throw new ProviderError("BAD_REQUEST", "OLLAMA_BASE_URL \u0644\u064A\u0633 \u0631\u0627\u0628\u0637\u064B\u0627 \u0635\u0627\u0644\u062D\u064B\u0627.", 400, "ollama");
  }
  if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new ProviderError("BAD_REQUEST", "Ollama \u0645\u0633\u0645\u0648\u062D \u0628\u0647 \u0645\u062D\u0644\u064A\u064B\u0627 \u0641\u0642\u0637 \u0639\u0628\u0631 localhost \u0623\u0648 loopback.", 400, "ollama");
  }
  return url.toString().replace(/\/+$/, "");
}
function ensureLocal(c) {
  if (c.apiKey !== "local") throw new ProviderError("NOT_CONFIGURED", "Ollama \u0627\u0644\u0645\u062D\u0644\u064A \u063A\u064A\u0631 \u0645\u0647\u064A\u0623.", 503, "ollama");
}
var ollamaAdapter = {
  meta: {
    id: "ollama",
    name: "Ollama (Local / Offline)",
    capabilities: ["text", "vision"],
    envKeys: [],
    docsUrl: "https://ollama.com/",
    billingNote: "\u062A\u0634\u063A\u064A\u0644 \u0645\u062D\u0644\u064A \u0645\u062C\u0627\u0646\u064A \u0628\u0639\u062F \u062A\u0646\u0632\u064A\u0644 Ollama \u0648\u0627\u0644\u0646\u0645\u0648\u0630\u062C. \u0644\u0627 \u064A\u062D\u062A\u0627\u062C \u0645\u0641\u062A\u0627\u062D API \u0623\u0648 \u0625\u0646\u062A\u0631\u0646\u062A \u0623\u062B\u0646\u0627\u0621 \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645\u060C \u0644\u0643\u0646\u0647 \u064A\u062D\u062A\u0627\u062C \u0645\u0633\u0627\u062D\u0629 \u0648\u0630\u0627\u0643\u0631\u0629 RAM/VRAM \u0645\u0646\u0627\u0633\u0628\u0629.",
    defaultModels: { text: "llama3.2", vision: "llava" }
  },
  async listModels(c, signal) {
    ensureLocal(c);
    const response = await fetchProvider(`${baseUrl()}/api/tags`, { provider: "ollama", signal, timeoutMs: 15e3, retries: 0 });
    return (response.json?.models ?? []).map((model) => ({
      id: String(model.name ?? model.model ?? ""),
      label: typeof model.details?.family === "string" ? `${model.name} \xB7 ${model.details.family}` : String(model.name ?? model.model ?? "")
    })).filter((model) => model.id.length > 0);
  },
  async testConnection(c, signal) {
    const models = await ollamaAdapter.listModels(c, signal);
    return { detail: models.length ? `${models.length} \u0646\u0645\u0648\u0630\u062C\u064B\u0627 \u0645\u062D\u0644\u064A\u064B\u0627 \u0645\u062B\u0628\u062A\u064B\u0627` : "Ollama \u064A\u0639\u0645\u0644\u061B \u0644\u0645 \u064A\u062A\u0645 \u062A\u0646\u0632\u064A\u0644 \u0623\u064A \u0646\u0645\u0648\u0630\u062C \u0628\u0639\u062F" };
  },
  async generateText(c, model, request, signal) {
    ensureLocal(c);
    const wantsJson = Boolean(request.jsonSchema);
    const prompt = wantsJson ? `${request.prompt}

Return ONLY valid JSON matching this JSON Schema:
${JSON.stringify(toJsonSchema(request.jsonSchema))}` : request.prompt;
    const userMessage = { role: "user", content: prompt };
    if (request.images?.length) userMessage.images = request.images.map((image) => image.base64);
    const response = await fetchProvider(`${baseUrl()}/api/chat`, {
      provider: "ollama",
      body: {
        model,
        messages: [
          ...request.system ? [{ role: "system", content: request.system }] : [],
          userMessage
        ],
        stream: false,
        ...wantsJson ? { format: "json" } : {},
        options: {
          ...request.maxTokens ? { num_predict: request.maxTokens } : {},
          ...request.temperature !== void 0 ? { temperature: request.temperature } : {}
        }
      },
      signal,
      timeoutMs: 3e5,
      retries: 0
    });
    const text = response.json?.message?.content;
    if (typeof text !== "string" || !text.trim()) throw new ProviderError("UPSTREAM", "\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 Ollama \u0646\u0635\u064B\u0627.", 502, "ollama");
    return wantsJson ? extractJsonText(text) : text;
  }
};

// server/providers/registry.ts
var ADAPTERS = {
  gemini: geminiAdapter,
  openai: openaiAdapter,
  anthropic: anthropicAdapter,
  elevenlabs: elevenlabsAdapter,
  runway: runwayAdapter,
  luma: lumaAdapter,
  kling: klingAdapter,
  openrouter: openrouterAdapter,
  ollama: ollamaAdapter
};
var PROVIDER_IDS = Object.keys(ADAPTERS);
function isProviderId(v) {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(ADAPTERS, v);
}
var runtimeKeys = /* @__PURE__ */ new Map();
function replaceRuntimeKeys(keys) {
  runtimeKeys.clear();
  for (const id of PROVIDER_IDS) {
    const k = keys[id];
    if (k?.apiKey?.trim()) runtimeKeys.set(id, { apiKey: k.apiKey.trim(), secretKey: k.secretKey?.trim() || void 0 });
  }
}
function getCredentials(id) {
  if (id === "ollama") return { apiKey: "local" };
  const rt = runtimeKeys.get(id);
  if (rt) return rt;
  const meta = ADAPTERS[id].meta;
  for (const name of meta.envKeys) {
    const v = process.env[name]?.trim();
    if (v) {
      const secret = meta.needsSecretKey ? process.env[name.replace("ACCESS", "SECRET")]?.trim() : void 0;
      return { apiKey: v, secretKey: secret };
    }
  }
  return null;
}
function keySource(id) {
  if (id === "ollama") return "local";
  if (runtimeKeys.has(id)) return "app";
  return getCredentials(id) ? "env" : "none";
}
function isComplete(id, c) {
  if (!c) return false;
  if (id === "ollama") return c.apiKey === "local";
  return ADAPTERS[id].meta.needsSecretKey ? Boolean(c.secretKey) : true;
}
var settingsPath = null;
var settings = emptySettings();
function emptySettings() {
  return { version: 1, enabled: {}, models: {}, routing: {}, fallbacks: {} };
}
function initProviderSettings(dataDir) {
  settingsPath = path3.join(dataDir, "provider-settings.json");
  try {
    const raw = JSON.parse(fs3.readFileSync(settingsPath, "utf8"));
    settings = sanitizeSettings(raw);
  } catch {
    settings = emptySettings();
  }
}
function sanitizeSettings(raw) {
  const out = emptySettings();
  if (!raw || typeof raw !== "object") return out;
  for (const id of PROVIDER_IDS) {
    if (typeof raw.enabled?.[id] === "boolean") out.enabled[id] = raw.enabled[id];
    const m = raw.models?.[id];
    if (m && typeof m === "object") {
      const clean = {};
      for (const cap of ["text", "vision", "image", "video", "tts"]) {
        if (typeof m[cap] === "string" && /^[\w.\-:/]{1,120}$/.test(m[cap])) clean[cap] = m[cap];
      }
      out.models[id] = clean;
    }
  }
  for (const t of ALL_TASKS) {
    if (isProviderId(raw.routing?.[t])) out.routing[t] = raw.routing[t];
    if (Array.isArray(raw.fallbacks?.[t])) {
      out.fallbacks[t] = raw.fallbacks[t].filter(isProviderId).slice(0, 6);
    }
  }
  if (isProviderId(raw.defaultProvider)) out.defaultProvider = raw.defaultProvider;
  return out;
}
function getSettings() {
  return JSON.parse(JSON.stringify(settings));
}
function mergeSettings(base2, patch) {
  const p = patch && typeof patch === "object" ? patch : {};
  const next = JSON.parse(JSON.stringify(base2));
  if (p.enabled && typeof p.enabled === "object") next.enabled = { ...next.enabled, ...p.enabled };
  if (p.models && typeof p.models === "object") {
    for (const [id, caps] of Object.entries(p.models)) {
      if (caps && typeof caps === "object") next.models[id] = { ...next.models[id] ?? {}, ...caps };
    }
  }
  if (p.routing && typeof p.routing === "object") next.routing = p.routing;
  if (p.fallbacks && typeof p.fallbacks === "object") next.fallbacks = p.fallbacks;
  if ("defaultProvider" in p) next.defaultProvider = p.defaultProvider ?? void 0;
  return sanitizeSettings(next);
}
function updateSettings(patch) {
  settings = mergeSettings(settings, patch);
  if (settingsPath) {
    fs3.mkdirSync(path3.dirname(settingsPath), { recursive: true });
    const tmp = `${settingsPath}.tmp`;
    fs3.writeFileSync(tmp, JSON.stringify(settings, null, 2), "utf8");
    fs3.renameSync(tmp, settingsPath);
  }
  return getSettings();
}
function isEnabled(id) {
  return settings.enabled[id] ?? id !== "ollama";
}
function modelFor(id, cap) {
  const chosen = settings.models[id]?.[cap];
  if (chosen) return chosen;
  const def = ADAPTERS[id].meta.defaultModels[cap] ?? ADAPTERS[id].meta.defaultModels[cap === "vision" ? "text" : cap];
  if (!def) throw new ProviderError("UNSUPPORTED", `${id} \u0644\u0627 \u064A\u062F\u0639\u0645 ${cap}.`, 400, id);
  return def;
}
var health = /* @__PURE__ */ new Map();
var h2 = (id) => {
  let x = health.get(id);
  if (!x) health.set(id, x = { calls: 0, failures: 0 });
  return x;
};
function safeMessage(err, id) {
  const c = getCredentials(id);
  const msg = err instanceof Error ? err.message : String(err);
  return redactSecrets(msg, [c?.apiKey ?? "", c?.secretKey ?? ""]);
}
async function tracked(id, fn) {
  const st = h2(id);
  const t0 = Date.now();
  st.calls += 1;
  try {
    const r = await fn();
    st.lastLatencyMs = Date.now() - t0;
    return r;
  } catch (e) {
    st.failures += 1;
    st.lastError = safeMessage(e, id);
    throw e;
  }
}
function publicStatus() {
  const providers = PROVIDER_IDS.map((id) => {
    const meta = ADAPTERS[id].meta;
    const st = h2(id);
    const models = {};
    for (const cap of meta.capabilities) models[cap] = settings.models[id]?.[cap] ?? meta.defaultModels[cap];
    return {
      id,
      name: meta.name,
      capabilities: meta.capabilities,
      needsSecretKey: Boolean(meta.needsSecretKey),
      docsUrl: meta.docsUrl,
      billingNote: meta.billingNote,
      configured: isComplete(id, getCredentials(id)),
      keySource: keySource(id),
      enabled: isEnabled(id),
      models,
      defaultModels: meta.defaultModels,
      lastTest: st.lastTest,
      calls: st.calls,
      failures: st.failures,
      lastError: st.lastError,
      lastLatencyMs: st.lastLatencyMs
    };
  });
  return { providers, settings: getSettings(), tasks: { ...TASK_CAPABILITY } };
}
async function testProvider(id, signal) {
  const c = getCredentials(id);
  if (!isComplete(id, c)) throw new ProviderError("NOT_CONFIGURED", `\u0644\u0645 \u064A\u064F\u0636\u0628\u0637 \u0645\u0641\u062A\u0627\u062D ${ADAPTERS[id].meta.name}.`, 503, id);
  const st = h2(id);
  try {
    const r = await ADAPTERS[id].testConnection(c, signal);
    st.lastTest = { ok: true, at: (/* @__PURE__ */ new Date()).toISOString(), detail: r.detail };
    return st.lastTest;
  } catch (e) {
    st.lastTest = {
      ok: false,
      at: (/* @__PURE__ */ new Date()).toISOString(),
      error: safeMessage(e, id),
      code: e instanceof ProviderError ? e.code : "NETWORK"
    };
    return st.lastTest;
  }
}
async function listProviderModels(id, signal) {
  const c = getCredentials(id);
  if (!isComplete(id, c)) throw new ProviderError("NOT_CONFIGURED", "\u0627\u0644\u0645\u0641\u062A\u0627\u062D \u063A\u064A\u0631 \u0645\u0636\u0628\u0648\u0637.", 503, id);
  const a = ADAPTERS[id];
  if (!a.listModels) return Object.values(a.meta.defaultModels).map((m) => ({ id: m }));
  return a.listModels(c, signal);
}
function resolveChain(task) {
  const cap = TASK_CAPABILITY[task];
  const supports = (id) => ADAPTERS[id].meta.capabilities.includes(cap === "vision" ? "vision" : cap);
  const usable = (id) => isEnabled(id) && isComplete(id, getCredentials(id)) && supports(id);
  const ordered = [];
  const push = (id) => {
    if (id && !ordered.includes(id) && usable(id)) ordered.push(id);
  };
  push(settings.routing[task]);
  for (const f of settings.fallbacks[task] ?? []) push(f);
  push(settings.defaultProvider);
  push("gemini");
  for (const id of PROVIDER_IDS) push(id);
  return ordered;
}
async function withChain(task, run) {
  const chain = resolveChain(task);
  if (chain.length === 0) {
    throw new ProviderError(
      "NOT_CONFIGURED",
      "\u0644\u0627 \u064A\u0648\u062C\u062F \u0645\u0632\u0648\u062F \u0645\u0641\u0639\u0651\u0644 \u0644\u0647\u0630\u0647 \u0627\u0644\u0645\u0647\u0645\u0629. \u0623\u0636\u0641 \u0645\u0641\u062A\u0627\u062D API \u0645\u0646 \u0635\u0641\u062D\u0629 \xAB\u0645\u0632\u0648\u062F\u0648 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A\xBB.",
      503
    );
  }
  const cap = TASK_CAPABILITY[task];
  let last;
  for (const id of chain) {
    try {
      return await tracked(id, () => run(id, getCredentials(id), modelFor(id, cap)));
    } catch (e) {
      const pe = e instanceof ProviderError ? e : new ProviderError("UPSTREAM", safeMessage(e, id), 502, id);
      last = pe;
      if (pe.code === "BAD_REQUEST" && pe.provider === void 0) break;
    }
  }
  if (chain.length > 1) {
    throw new ProviderError("ALL_PROVIDERS_FAILED", `\u0641\u0634\u0644\u062A \u0643\u0644 \u0627\u0644\u0645\u0632\u0648\u062F\u0627\u062A (${chain.join("\u060C ")}). \u0622\u062E\u0631 \u062E\u0637\u0623: ${last?.message}`, last?.status ?? 502, void 0);
  }
  throw last;
}
function runText(task, req, signal) {
  return withChain(task, async (id, c, model) => {
    const a = ADAPTERS[id];
    if (!a.generateText) throw new ProviderError("UNSUPPORTED", `${id} \u0644\u0627 \u064A\u0648\u0644\u0651\u062F \u0646\u0635\u0648\u0635\u064B\u0627.`, 400, id);
    return { text: await a.generateText(c, model, req, signal), provider: id, model };
  });
}
function runImage(req, signal) {
  return withChain("image", async (id, c, model) => {
    const a = ADAPTERS[id];
    if (!a.generateImage) throw new ProviderError("UNSUPPORTED", `${id} \u0644\u0627 \u064A\u0648\u0644\u0651\u062F \u0635\u0648\u0631\u064B\u0627.`, 400, id);
    return { ...await a.generateImage(c, model, req, signal), provider: id, model };
  });
}
function runTts(req, signal) {
  return withChain("tts", async (id, c, model) => {
    const a = ADAPTERS[id];
    if (!a.generateSpeech) throw new ProviderError("UNSUPPORTED", `${id} \u0644\u0627 \u064A\u062F\u0639\u0645 \u062A\u062D\u0648\u064A\u0644 \u0627\u0644\u0646\u0635 \u0625\u0644\u0649 \u0635\u0648\u062A.`, 400, id);
    return { ...await a.generateSpeech(c, model, req, signal), provider: id, model };
  });
}
async function startVideoJob(req, signal) {
  return withChain("video", async (id, c, model) => {
    const a = ADAPTERS[id];
    if (!a.startVideo) throw new ProviderError("UNSUPPORTED", `${id} \u0644\u0627 \u064A\u0648\u0644\u0651\u062F \u0641\u064A\u062F\u064A\u0648.`, 400, id);
    const { taskId } = await a.startVideo(c, model, req, signal);
    return { jobId: `${id}~${taskId}`, provider: id, model };
  });
}
async function getVideoJob(jobId, signal) {
  const sep = jobId.indexOf("~");
  const id = jobId.slice(0, sep);
  const taskId = jobId.slice(sep + 1);
  if (sep < 1 || !isProviderId(id) || !taskId || taskId.length > 200) {
    throw new ProviderError("BAD_REQUEST", "\u0645\u0639\u0631\u0651\u0641 \u0645\u0647\u0645\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D.", 400);
  }
  const c = getCredentials(id);
  const a = ADAPTERS[id];
  if (!isComplete(id, c) || !a.getVideo) throw new ProviderError("NOT_CONFIGURED", "\u0627\u0644\u0645\u0632\u0648\u062F \u063A\u064A\u0631 \u0645\u0647\u064A\u0623.", 503, id);
  const status = await tracked(id, () => a.getVideo(c, modelFor(id, "video"), taskId, signal));
  return { ...status, provider: id };
}

// server/providers/bridge.ts
function flattenContents(contents) {
  const texts = [];
  const images = [];
  const visit = (node) => {
    if (node == null) return;
    if (typeof node === "string") {
      texts.push(node);
    } else if (Array.isArray(node)) {
      node.forEach(visit);
    } else if (typeof node === "object") {
      const o = node;
      if (typeof o.text === "string") texts.push(o.text);
      if (o.inlineData?.data && typeof o.inlineData.mimeType === "string") {
        images.push({ mimeType: o.inlineData.mimeType, base64: String(o.inlineData.data) });
      }
      if (o.parts) visit(o.parts);
    }
  };
  visit(contents);
  return { prompt: texts.join("\n"), images };
}
function createRoutedClient(task) {
  return {
    models: {
      async generateContent(args) {
        const { prompt, images } = flattenContents(args.contents);
        const wantsJson = args.config?.responseMimeType === "application/json" || Boolean(args.config?.responseSchema);
        const result = await runText(task, {
          system: args.config?.systemInstruction,
          prompt,
          images,
          jsonSchema: wantsJson ? args.config?.responseSchema ?? { type: "OBJECT" } : void 0,
          temperature: args.config?.temperature,
          maxTokens: args.config?.maxOutputTokens
        });
        return { text: wantsJson ? extractJsonText(result.text) : result.text };
      }
    }
  };
}

// server/ai.ts
function getAiClient(task) {
  if (resolveChain(task).length === 0) {
    throw new AiServiceError(
      "AI_NOT_CONFIGURED",
      "\u0644\u0627 \u064A\u0648\u062C\u062F \u0645\u0632\u0648\u062F \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0645\u0641\u0639\u0651\u0644. \u0623\u0636\u0641 \u0645\u0641\u062A\u0627\u062D API \u0645\u0646 \xAB\u0645\u0632\u0648\u062F\u0648 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A\xBB \u0641\u064A \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A.",
      503
    );
  }
  return createRoutedClient(task);
}
var AiServiceError = class extends Error {
  constructor(code, message, statusCode = 500) {
    super(message);
    this.name = "AiServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
};
function isAiConfigured() {
  return resolveChain("lesson").length > 0;
}
async function withBackoffRetry(fn, retries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (err instanceof ProviderError) {
        break;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /503|500|429|RESOURCE_EXHAUSTED|UNAVAILABLE|fetch/i.test(msg);
      if (!isTransient || attempt === retries) {
        break;
      }
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw mapGeminiError(lastError);
}
function mapGeminiError(err) {
  if (err instanceof AiServiceError) return err;
  if (err instanceof ProviderError) {
    return new AiServiceError(
      err.code === "NOT_CONFIGURED" ? "AI_NOT_CONFIGURED" : err.code,
      err.message,
      err.status
    );
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/PERMISSION_DENIED|API_KEY_INVALID|401|403/i.test(msg)) {
    return new AiServiceError(
      "INVALID_API_KEY",
      "\u0645\u0641\u062A\u0627\u062D Gemini API \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u0645\u0631\u0641\u0648\u0636 \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0627\u062A. \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 GEMINI_API_KEY \u0641\u064A Settings > Secrets.",
      403
    );
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
    return new AiServiceError(
      "QUOTA_EXCEEDED",
      "\u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u062D\u062F \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0644\u0645\u0624\u0642\u062A \u0644\u062E\u062F\u0645\u0629 Gemini API. \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0628\u0639\u062F \u0642\u0644\u064A\u0644 \u0623\u0648 \u0627\u0644\u062A\u0631\u0642\u064A\u0629 \u0644\u0628\u0627\u0642\u0629 \u0623\u0639\u0644\u0649.",
      429
    );
  }
  return new AiServiceError(
    "AI_REQUEST_FAILED",
    `\u062A\u0639\u0630\u0651\u0631 \u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0637\u0644\u0628 \u0639\u0628\u0631 Gemini API: ${msg}`,
    502
  );
}
async function generateEducationalStoryboard(input) {
  const ai = getAiClient("lesson");
  const safeCount = Math.max(2, Math.min(8, Math.round(input.sceneCount || 4)));
  const langLabel = input.language === "ar" ? "Arabic (\u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0627\u0644\u0641\u0635\u062D\u0649 \u0627\u0644\u0645\u0628\u0633\u0637\u0629)" : "English";
  const promptParts = [
    `Create a structured educational video lesson storyboard in ${langLabel}.`,
    `Topic: "${input.topic}".`,
    input.gradeLevel ? `Target audience / grade: "${input.gradeLevel}".` : "",
    `Number of scenes: ${safeCount}.`,
    input.sourceText ? `Reference material excerpt:
"""
${input.sourceText.slice(0, 6e3)}
"""` : "",
    `For each scene provide: title, narrationText (25-45 words), durationSec (6-15), backgroundColor (hex from '#0F172A','#1E3A8A','#065F46','#7C2D12','#312E81','#FEF3C7'), notes, visualSuggestion, suggested3dPreset, keyPointText.`
  ].filter(Boolean).join("\n");
  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: promptParts,
      config: {
        systemInstruction: "You are an instructional designer and educational motion director. Output accurate, pedagogical, classroom-ready content strictly following the requested JSON schema.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectTitle: { type: Type.STRING },
            projectDescription: { type: Type.STRING },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  narrationText: { type: Type.STRING },
                  durationSec: { type: Type.INTEGER },
                  backgroundColor: { type: Type.STRING },
                  notes: { type: Type.STRING },
                  visualSuggestion: { type: Type.STRING },
                  suggested3dPreset: { type: Type.STRING },
                  keyPointText: { type: Type.STRING }
                },
                required: [
                  "title",
                  "narrationText",
                  "durationSec",
                  "backgroundColor",
                  "notes",
                  "visualSuggestion",
                  "suggested3dPreset",
                  "keyPointText"
                ]
              }
            }
          },
          required: ["projectTitle", "projectDescription", "scenes"]
        }
      }
    });
    const raw = (response.text ?? "").trim();
    if (!raw) {
      throw new AiServiceError("EMPTY_AI_RESPONSE", "\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0645\u062D\u062A\u0648\u0649.", 502);
    }
    return JSON.parse(raw);
  });
}
async function generateDirectorProductionPlan(input) {
  const ai = getAiClient("script");
  const safeCount = Math.max(2, Math.min(8, Math.round(input.sceneCount || 4)));
  const langLabel = input.language === "ar" ? "Arabic" : "English";
  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        `Design an educational lesson production draft in ${langLabel} for user review before applying.`,
        `Idea: "${input.idea}"`,
        input.subject ? `Subject: "${input.subject}"` : "",
        input.gradeLevel ? `Grade: "${input.gradeLevel}"` : "",
        `Aspect Ratio: ${input.aspectRatio || "16:9"}`,
        `Scenes count: ${safeCount}`,
        `Choose the most pedagogically appropriate visual mode per scene (recommendedVisualMode: chalkboard, chart, map, simulation, code_steps, 3d, text, character). Do NOT force cartoon characters unless useful for explanation (set useCharacter=false when clean charts/maps/diagrams/chalkboards are clearer).`,
        `Allowed environmentPreset: solid, classroom, science_lab, home, park, forest, street, city, space, ocean, hospital`,
        `Allowed characterTemplateId: char_teacher_male, char_teacher_female, char_student_boy, char_student_girl, char_scientist, char_doctor, char_engineer, char_robot, char_owl_mascot`,
        `Allowed characterAction: idle, walk, run, jump, sit, wave, point, explain, laugh, think, surprised, sad`,
        `Allowed characterExpression: neutral, happy, thinking, surprised, sad, speaking`,
        `Allowed preset3D: water_molecule, atom, solar_system, dna_helix, geometric_prism, terrain_grid, cartoon_tutor`
      ].filter(Boolean).join("\n"),
      config: {
        systemInstruction: "You are an expert educational instructional designer assisting a teacher or trainer. Propose clear, accurate educational scenes using chalkboards, charts/comparison tables, maps, science simulations, step-by-step walkthroughs, 3D models, or optional characters only where appropriate.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectTitle: { type: Type.STRING },
            projectDescription: { type: Type.STRING },
            visualStyleSummary: { type: Type.STRING },
            recommendedMusicId: { type: Type.STRING },
            learningObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  narrationText: { type: Type.STRING },
                  durationSec: { type: Type.INTEGER },
                  environmentPreset: { type: Type.STRING },
                  useCharacter: { type: Type.BOOLEAN },
                  recommendedVisualMode: { type: Type.STRING },
                  characterTemplateId: { type: Type.STRING },
                  characterAction: { type: Type.STRING },
                  characterExpression: { type: Type.STRING },
                  chalkboardEquations: { type: Type.ARRAY, items: { type: Type.STRING } },
                  enable3D: { type: Type.BOOLEAN },
                  preset3D: { type: Type.STRING },
                  keyPointText: { type: Type.STRING }
                },
                required: [
                  "title",
                  "narrationText",
                  "durationSec",
                  "environmentPreset",
                  "useCharacter",
                  "recommendedVisualMode",
                  "characterTemplateId",
                  "characterAction",
                  "characterExpression",
                  "chalkboardEquations",
                  "enable3D",
                  "preset3D",
                  "keyPointText"
                ]
              }
            }
          },
          required: [
            "projectTitle",
            "projectDescription",
            "visualStyleSummary",
            "recommendedMusicId",
            "learningObjectives",
            "scenes"
          ]
        }
      }
    });
    return JSON.parse((response.text ?? "").trim());
  });
}
async function convertScriptToAnimation(input) {
  const ai = getAiClient("script");
  const langLabel = input.language === "ar" ? "Arabic" : "English";
  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        `Convert the following action/dialogue script into a scene-by-scene 2D/3D animation choreography JSON in ${langLabel}.`,
        `Script:
"""
${input.script.slice(0, 7e3)}
"""`,
        `Allowed environmentPreset: solid, classroom, science_lab, home, park, forest, street, city, space, ocean, hospital`,
        `Allowed characterTemplateId: char_teacher_male, char_teacher_female, char_student_boy, char_student_girl, char_scientist, char_doctor, char_engineer, char_robot, char_owl_mascot`,
        `Allowed characterAction: idle, walk, run, jump, sit, wave, point, explain, laugh, think, surprised, sad`,
        `Allowed characterExpression: neutral, happy, thinking, surprised, sad, speaking`,
        `Allowed preset3D: water_molecule, atom, solar_system, dna_helix, geometric_prism, terrain_grid, cartoon_tutor`
      ].join("\n"),
      config: {
        systemInstruction: "You parse descriptive scripts into explicit animated scenes, choosing the closest matching environment, character rig, joint action, facial expression, narration, and chalkboard points.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectTitle: { type: Type.STRING },
            projectDescription: { type: Type.STRING },
            visualStyleSummary: { type: Type.STRING },
            recommendedMusicId: { type: Type.STRING },
            learningObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  narrationText: { type: Type.STRING },
                  durationSec: { type: Type.INTEGER },
                  environmentPreset: { type: Type.STRING },
                  characterTemplateId: { type: Type.STRING },
                  characterAction: { type: Type.STRING },
                  characterExpression: { type: Type.STRING },
                  chalkboardEquations: { type: Type.ARRAY, items: { type: Type.STRING } },
                  enable3D: { type: Type.BOOLEAN },
                  preset3D: { type: Type.STRING },
                  keyPointText: { type: Type.STRING }
                },
                required: [
                  "title",
                  "narrationText",
                  "durationSec",
                  "environmentPreset",
                  "characterTemplateId",
                  "characterAction",
                  "characterExpression",
                  "chalkboardEquations",
                  "enable3D",
                  "preset3D",
                  "keyPointText"
                ]
              }
            }
          },
          required: [
            "projectTitle",
            "projectDescription",
            "visualStyleSummary",
            "recommendedMusicId",
            "learningObjectives",
            "scenes"
          ]
        }
      }
    });
    return JSON.parse((response.text ?? "").trim());
  });
}
async function generateCharacterBlueprint(input) {
  const ai = getAiClient("script");
  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        `Create a customizable 2D cartoon character rig configuration matching this description: "${input.prompt}"`,
        `Allowed role: student_boy, student_girl, teacher_male, teacher_female, scientist, doctor, engineer, robot, owl_mascot, custom`,
        `Allowed gender: male, female, neutral`,
        `Allowed ageGroup: child, teen, adult`,
        `Allowed hairStyle: short, curly, bun, hijab, long, spiky, bob, bald`,
        `Allowed outfitStyle: casual, suit, lab_coat, doctor_coat, overalls, school_uniform, robot_chassis, feathers`,
        `Allowed accessory: none, glasses, graduation_cap, headphones, hardhat, stethoscope, bow`,
        `Allowed defaultExpression: neutral, happy, thinking, surprised, sad, speaking`,
        `Return valid hex colors (#RRGGBB) for skinColor, hairColor, eyeColor, outfitPrimary, outfitSecondary.`
      ].join("\n"),
      config: {
        systemInstruction: "Design clean appealing cartoon character palettes and traits in strict JSON.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            nameAr: { type: Type.STRING },
            nameEn: { type: Type.STRING },
            descriptionAr: { type: Type.STRING },
            descriptionEn: { type: Type.STRING },
            defaultExpression: { type: Type.STRING },
            role: { type: Type.STRING },
            gender: { type: Type.STRING },
            ageGroup: { type: Type.STRING },
            skinColor: { type: Type.STRING },
            hairStyle: { type: Type.STRING },
            hairColor: { type: Type.STRING },
            eyeColor: { type: Type.STRING },
            outfitStyle: { type: Type.STRING },
            outfitPrimary: { type: Type.STRING },
            outfitSecondary: { type: Type.STRING },
            accessory: { type: Type.STRING }
          },
          required: [
            "nameAr",
            "nameEn",
            "descriptionAr",
            "descriptionEn",
            "defaultExpression",
            "role",
            "gender",
            "ageGroup",
            "skinColor",
            "hairStyle",
            "hairColor",
            "eyeColor",
            "outfitStyle",
            "outfitPrimary",
            "outfitSecondary",
            "accessory"
          ]
        }
      }
    });
    const p = JSON.parse((response.text ?? "").trim());
    return {
      nameAr: p.nameAr,
      nameEn: p.nameEn,
      descriptionAr: p.descriptionAr,
      descriptionEn: p.descriptionEn,
      defaultExpression: p.defaultExpression || "happy",
      appearance: {
        role: p.role || "custom",
        gender: p.gender || "neutral",
        ageGroup: p.ageGroup || "adult",
        skinColor: p.skinColor || "#E5B28A",
        hairStyle: p.hairStyle || "short",
        hairColor: p.hairColor || "#1E293B",
        eyeColor: p.eyeColor || "#1E293B",
        outfitStyle: p.outfitStyle || "casual",
        outfitPrimary: p.outfitPrimary || "#2563EB",
        outfitSecondary: p.outfitSecondary || "#F59E0B",
        accessory: p.accessory || "none",
        heightScale: 1,
        widthScale: 1
      }
    };
  });
}
async function generateEducationalQuiz(input) {
  const ai = getAiClient("quiz");
  const safeCount = Math.max(2, Math.min(10, Math.round(input.questionCount || 4)));
  const langLabel = input.language === "ar" ? "Arabic" : "English";
  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        `Generate ${safeCount} educational assessment questions in ${langLabel}.`,
        `Topic: "${input.topic}"`,
        input.lessonText ? `Lesson content:
"""
${input.lessonText.slice(0, 5e3)}
"""` : "",
        `Include a mix of type: 'mcq', 'true_false', and 'short_answer'. For mcq provide 4 options. Provide exact correctAnswer and concise explanation.`
      ].filter(Boolean).join("\n"),
      config: {
        systemInstruction: "Create clear, unambiguous student assessment questions strictly grounded in educational accuracy.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING }
                },
                required: ["type", "question", "options", "correctAnswer", "explanation"]
              }
            }
          },
          required: ["items"]
        }
      }
    });
    const parsed = JSON.parse((response.text ?? "").trim());
    return (parsed.items ?? []).map((item, idx) => ({
      id: `quiz_${Date.now().toString(36)}_${idx}`,
      type: item.type === "true_false" || item.type === "short_answer" ? item.type : "mcq",
      question: item.question,
      options: item.options ?? [],
      correctAnswer: item.correctAnswer,
      explanation: item.explanation,
      timeLimitSec: 12
    }));
  });
}
async function enhanceSceneContent(input) {
  const ai = getAiClient("lesson");
  const langLabel = input.language === "ar" ? "Arabic" : "English";
  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Improve and clarify this educational scene in ${langLabel}.
Title: "${input.sceneTitle}"
Narration: "${input.narrationText}"`,
      config: {
        systemInstruction: "Refine educational scripts for clarity, spoken cadence, and visual storytelling.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            improvedTitle: { type: Type.STRING },
            improvedNarration: { type: Type.STRING },
            visualSuggestion: { type: Type.STRING },
            keyPointText: { type: Type.STRING }
          },
          required: ["improvedTitle", "improvedNarration", "visualSuggestion", "keyPointText"]
        }
      }
    });
    const raw = (response.text ?? "").trim();
    return JSON.parse(raw);
  });
}
async function regenerateSingleScene(input) {
  const ai = getAiClient("script");
  const langLabel = input.language === "ar" ? "Arabic" : "English";
  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        `Regenerate and strengthen this single educational scene in ${langLabel} for project "${input.projectTitle}".`,
        `Current Title: "${input.sceneTitle}"`,
        `Current Narration: "${input.narrationText}"`,
        `User Improvement Request: "${input.instruction || "Make explanation clearer, richer visually, and engaging"}"`,
        `Allowed environmentPreset: solid, classroom, science_lab, home, park, forest, street, city, space, ocean, hospital`,
        `Allowed characterTemplateId: char_teacher_male, char_teacher_female, char_student_boy, char_student_girl, char_scientist, char_doctor, char_engineer, char_robot, char_owl_mascot`,
        `Allowed characterAction: idle, walk, run, jump, sit, wave, point, explain, laugh, think, surprised, sad`,
        `Allowed characterExpression: neutral, happy, thinking, surprised, sad, speaking`,
        `Allowed preset3D: water_molecule, atom, solar_system, dna_helix, geometric_prism, terrain_grid, cartoon_tutor`
      ].join("\n"),
      config: {
        systemInstruction: "Output a single upgraded animated educational scene in strict JSON.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            narrationText: { type: Type.STRING },
            durationSec: { type: Type.INTEGER },
            environmentPreset: { type: Type.STRING },
            useCharacter: { type: Type.BOOLEAN },
            recommendedVisualMode: { type: Type.STRING },
            characterTemplateId: { type: Type.STRING },
            characterAction: { type: Type.STRING },
            characterExpression: { type: Type.STRING },
            chalkboardEquations: { type: Type.ARRAY, items: { type: Type.STRING } },
            enable3D: { type: Type.BOOLEAN },
            preset3D: { type: Type.STRING },
            keyPointText: { type: Type.STRING }
          },
          required: [
            "title",
            "narrationText",
            "durationSec",
            "environmentPreset",
            "useCharacter",
            "recommendedVisualMode",
            "characterTemplateId",
            "characterAction",
            "characterExpression",
            "chalkboardEquations",
            "enable3D",
            "preset3D",
            "keyPointText"
          ]
        }
      }
    });
    return JSON.parse((response.text ?? "").trim());
  });
}
async function reviewLessonQualityAi(input) {
  const ai = getAiClient("lesson");
  const langLabel = input.language === "ar" ? "Arabic" : "English";
  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        `Audit this educational lesson script in ${langLabel} for grammar, spelling, clarity, and scientific/historical claims that the educator should verify.`,
        `Title: "${input.projectTitle}"`,
        `Scenes:
${input.scenesSummary.map((s, i) => `Scene ${i + 1} (${s.title}): ${s.narrationText}`).join("\n")}`,
        `IMPORTANT: Do not invent external citations. Only flag claims in the script that need human/curriculum verification or correction.`
      ].join("\n"),
      config: {
        systemInstruction: "You are a careful educational editor and fact-checking assistant. Flag potential spelling/grammar errors and any factual statements requiring verification.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            linguisticSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            pedagogicalAdvice: { type: Type.ARRAY, items: { type: Type.STRING } },
            factCheckFlags: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sceneIndex: { type: Type.INTEGER },
                  claim: { type: Type.STRING },
                  note: { type: Type.STRING }
                },
                required: ["sceneIndex", "claim", "note"]
              }
            }
          },
          required: ["linguisticSuggestions", "pedagogicalAdvice", "factCheckFlags"]
        }
      }
    });
    return JSON.parse((response.text ?? "").trim());
  });
}
async function generateSpeechVoiceover(input) {
  const cleanText = input.text.trim();
  if (!cleanText) {
    throw new AiServiceError("EMPTY_TTS_TEXT", "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0646\u0635 \u0627\u0644\u0634\u0631\u062D \u0623\u0648\u0644\u064B\u0627 \u0642\u0628\u0644 \u062A\u0648\u0644\u064A\u062F \u0627\u0644\u0635\u0648\u062A.", 400);
  }
  if (cleanText.length > 8e3) {
    throw new AiServiceError("TTS_TEXT_TOO_LONG", "\u0627\u0644\u0646\u0635 \u0637\u0648\u064A\u0644 \u062C\u062F\u064B\u0627 \u0644\u0645\u0642\u0637\u0639 \u0635\u0648\u062A\u064A \u0648\u0627\u062D\u062F. \u0642\u0633\u0651\u0645\u0647 \u0625\u0644\u0649 \u0645\u0634\u0627\u0647\u062F \u0623\u0642\u0635\u0631.", 400);
  }
  try {
    const r = await runTts({ text: cleanText, language: input.language, voice: input.voiceName });
    return { buffer: r.buffer, mimeType: r.mimeType, provider: r.provider };
  } catch (err) {
    throw mapGeminiError(err);
  }
}
async function extractOcrFromImage(input) {
  const ai = getAiClient("ocr");
  const cleanBase64 = input.imageBase64.replace(/^data:[^;]+;base64,/, "").trim();
  if (!cleanBase64) {
    throw new AiServiceError("EMPTY_IMAGE", "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0635\u0648\u0631\u0629 \u0641\u0627\u0631\u063A\u0629 \u0648\u0644\u0627 \u064A\u0645\u0643\u0646 \u0625\u062C\u0631\u0627\u0621 OCR.", 400);
  }
  const safeMime = input.mimeType === "image/jpeg" || input.mimeType === "image/webp" || input.mimeType === "image/png" ? input.mimeType : "image/png";
  const langHint = input.language === "ar" ? "Arabic and English mixed educational workbook page" : "Educational workbook page";
  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                data: cleanBase64,
                mimeType: safeMime
              }
            },
            {
              text: [
                `Perform careful OCR transcription on this ${langHint}.`,
                `1. Preserve exact wording, punctuation, numbering, headings, and paragraph structure in extractedText.`,
                `2. List mathematical/scientific formulas separately in equations.`,
                `3. Extract any printed tables cleanly into tables (headers + rows).`,
                `4. Flag any blurry, handwritten, cropped, or ambiguous words in uncertainSpans with reason; do NOT guess silently.`
              ].join("\n")
            }
          ]
        }
      ],
      config: {
        systemInstruction: "You are an accurate bilingual Arabic/English academic OCR transcription engine. Never invent missing text; mark unreadable parts in uncertainSpans.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            extractedText: { type: Type.STRING },
            equations: { type: Type.ARRAY, items: { type: Type.STRING } },
            tables: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                  rows: {
                    type: Type.ARRAY,
                    items: { type: Type.ARRAY, items: { type: Type.STRING } }
                  }
                },
                required: ["headers", "rows"]
              }
            },
            confidenceLevel: { type: Type.STRING },
            uncertainSpans: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  line: { type: Type.STRING },
                  reason: { type: Type.STRING }
                },
                required: ["line", "reason"]
              }
            }
          },
          required: ["extractedText", "equations", "tables", "confidenceLevel", "uncertainSpans"]
        }
      }
    });
    const parsed = JSON.parse((response.text ?? "").trim());
    const conf = parsed.confidenceLevel === "low" || parsed.confidenceLevel === "medium" ? parsed.confidenceLevel : "high";
    return {
      extractedText: parsed.extractedText ?? "",
      equations: Array.isArray(parsed.equations) ? parsed.equations : [],
      tables: Array.isArray(parsed.tables) ? parsed.tables : [],
      confidenceLevel: conf,
      uncertainSpans: Array.isArray(parsed.uncertainSpans) ? parsed.uncertainSpans : []
    };
  });
}
async function runWorkbookStudyTutor(input) {
  const ai = getAiClient("tutor");
  const excerpt = input.sourceExcerpt.trim().slice(0, 6e3);
  if (!excerpt) {
    throw new AiServiceError(
      "EMPTY_PAGE_TEXT",
      "\u0627\u0644\u0635\u0641\u062D\u0629 \u0627\u0644\u0645\u062D\u062F\u062F\u0629 \u0644\u0627 \u062A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0646\u0635 \u0644\u062A\u062D\u0644\u064A\u0644\u0647. \u0642\u0645 \u0628\u0627\u0633\u062A\u062E\u0631\u0627\u062C \u0627\u0644\u0646\u0635 \u0623\u0648 \u062A\u062D\u0631\u064A\u0631\u0647 \u0623\u0648\u0644\u064B\u0627.",
      400
    );
  }
  const langLabel = input.language === "ar" ? "Arabic" : "English";
  const taskMap = {
    explain: "Explain the concepts on this page clearly with step-by-step clarity.",
    summarize: "Produce a concise structured summary separating definitions, rules, and examples.",
    solve_steps: "Solve or walk through the problems/exercises found on this page step by step.",
    generate_questions: "Generate 3 practice questions grounded in this page (in generatedQuestions).",
    compare_attempt: `Compare the student's attempt strictly against this page and give constructive feedback. Student attempt: "${(input.userAttempt || "").slice(0, 1500)}"`
  };
  return withBackoffRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        `Respond in ${langLabel}.`,
        `Page Number: ${input.pageNumber}`,
        `Source Page Text:
"""
${excerpt}
"""`,
        `Task: ${taskMap[input.action]}`,
        `CRITICAL RULE: Strictly separate facts directly stated on page ${input.pageNumber} (sourceFacts) from external explanatory clarifications or examples you add (additionalNotes). Always cite page ${input.pageNumber}.`
      ].join("\n"),
      config: {
        systemInstruction: "You are a rigorous bilingual academic study tutor tied to an open textbook page. Ground answers in the page text and clearly separate source facts from extra explanations.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            sourceFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
            additionalNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
            citedPage: { type: Type.INTEGER },
            generatedQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING }
                },
                required: ["type", "question", "options", "correctAnswer", "explanation"]
              }
            }
          },
          required: ["answer", "sourceFacts", "additionalNotes", "citedPage"]
        }
      }
    });
    const parsed = JSON.parse((response.text ?? "").trim());
    return {
      answer: parsed.answer ?? "",
      sourceFacts: Array.isArray(parsed.sourceFacts) ? parsed.sourceFacts : [],
      additionalNotes: Array.isArray(parsed.additionalNotes) ? parsed.additionalNotes : [],
      citedPage: Number(parsed.citedPage) || input.pageNumber,
      generatedQuestions: Array.isArray(parsed.generatedQuestions) ? parsed.generatedQuestions : void 0
    };
  });
}

// server/importer.ts
import fs4 from "node:fs";
import path4 from "node:path";
import mammoth from "mammoth";
import JSZip2 from "jszip";
import { extractText } from "unpdf";
function decodeXmlEntities(str) {
  return str.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}
function xmlAttribute(attrs, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = attrs.match(new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*(["'])(.*?)\\1`, "i"));
  return match ? decodeXmlEntities(match[2].trim()) : "";
}
function safeScormResourcePath(value) {
  let decoded;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  const normalized = decoded.replace(/\\/g, "/").split(/[?#]/, 1)[0].trim();
  if (!normalized || normalized.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(normalized)) return null;
  const segments = normalized.split("/");
  if (segments.some((segment) => segment === "..")) return null;
  const safeSegments = segments.filter((segment) => segment && segment !== ".");
  return safeSegments.length ? safeSegments.join("/") : null;
}
function htmlToPlainText(html) {
  return decodeXmlEntities(html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|svg|iframe)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?\s*>/gi, "\n").replace(/<\/(p|div|h[1-6]|li|tr|section|article|td|th)>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ")).replace(/[\t\f\v ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
function parseScormItemTree(xmlFragment, resourceHrefById) {
  const items = [];
  const tokenRe = /<(\/?)(item|title)\b([^>]*)>/gi;
  const stack = [];
  let lastIndex = 0;
  let match;
  while ((match = tokenRe.exec(xmlFragment)) !== null) {
    const isClose = match[1] === "/";
    const tag = match[2].toLowerCase();
    const attrs = match[3] || "";
    if (tag === "title") {
      if (!isClose && stack.length > 0) {
        stack[stack.length - 1].readingTitle = true;
        lastIndex = tokenRe.lastIndex;
      } else if (isClose && stack.length > 0 && stack[stack.length - 1].readingTitle) {
        const rawTitle = xmlFragment.slice(lastIndex, match.index).replace(/<[^>]+>/g, "");
        if (!stack[stack.length - 1].item.title) {
          stack[stack.length - 1].item.title = decodeXmlEntities(rawTitle).trim();
        }
        stack[stack.length - 1].readingTitle = false;
      }
      continue;
    }
    if (tag === "item") {
      if (!isClose) {
        const id = xmlAttribute(attrs, "identifier") || `item_${items.length + 1}`;
        const identifierRef = xmlAttribute(attrs, "identifierref") || void 0;
        const rawLaunch = identifierRef ? resourceHrefById.get(identifierRef) : void 0;
        const item = {
          id,
          title: "",
          identifierRef,
          launchPath: rawLaunch,
          children: []
        };
        if (attrs.trim().endsWith("/")) {
          if (stack.length > 0) stack[stack.length - 1].item.children.push(item);
          else items.push(item);
        } else {
          stack.push({ item, readingTitle: false });
        }
      } else if (stack.length > 0) {
        const finished = stack.pop().item;
        if (!finished.title) finished.title = finished.id;
        if (stack.length > 0) stack[stack.length - 1].item.children.push(finished);
        else items.push(finished);
      }
    }
  }
  while (stack.length > 0) {
    const leftover = stack.pop().item;
    if (!leftover.title) leftover.title = leftover.id;
    if (stack.length > 0) stack[stack.length - 1].item.children.push(leftover);
    else items.push(leftover);
  }
  return items;
}
function buildScormManifestSummary(manifest, title, resourceBlocks, launchPaths) {
  const versionMatch = manifest.match(/<schemaversion[^>]*>([\s\S]*?)<\/schemaversion>/i);
  const version = versionMatch ? decodeXmlEntities(versionMatch[1].replace(/<[^>]+>/g, "").trim()) : "1.2";
  const resources = [];
  const resourceHrefById = /* @__PURE__ */ new Map();
  for (const rb of resourceBlocks) {
    const id = xmlAttribute(rb.attrs, "identifier");
    const type = xmlAttribute(rb.attrs, "type") || "webcontent";
    const rawScormType = (xmlAttribute(rb.attrs, "adlcp:scormtype") || xmlAttribute(rb.attrs, "scormtype")).toLowerCase();
    const scormType = rawScormType === "sco" ? "sco" : rawScormType === "asset" ? "asset" : "other";
    const rawHref = xmlAttribute(rb.attrs, "href");
    const safeHref = rawHref ? safeScormResourcePath(rawHref) || "" : "";
    if (id) {
      if (safeHref) resourceHrefById.set(id, safeHref);
      resources.push({ id, type, scormType, href: safeHref });
    }
  }
  const organizations = [];
  const orgMatches = [...manifest.matchAll(/<organization\b([^>]*)>([\s\S]*?)<\/organization>/gi)];
  for (let i = 0; i < orgMatches.length; i += 1) {
    const attrs = orgMatches[i][1] || "";
    const body = orgMatches[i][2] || "";
    const orgId = xmlAttribute(attrs, "identifier") || `org_${i + 1}`;
    const orgTitleMatch = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const orgTitle = orgTitleMatch ? decodeXmlEntities(orgTitleMatch[1].replace(/<[^>]+>/g, "").trim()) : title || orgId;
    organizations.push({
      id: orgId,
      title: orgTitle,
      items: parseScormItemTree(body, resourceHrefById)
    });
  }
  return {
    title: title || organizations[0]?.title || "SCORM Package",
    version,
    organizations,
    resources,
    defaultLaunchPath: launchPaths[0] || resources.find((r) => r.href)?.href
  };
}
async function extractScormPackage(originalName, buffer) {
  if (buffer.length > 25 * 1024 * 1024) throw new Error("\u062D\u0632\u0645\u0629 SCORM \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D (25 \u0645\u064A\u062C\u0627\u0628\u0627\u064A\u062A).");
  const zip = await JSZip2.loadAsync(buffer, { checkCRC32: true, createFolders: false });
  const allEntries = Object.values(zip.files);
  const entries = allEntries.filter((entry) => !entry.dir);
  if (entries.length > 2e3) throw new Error("\u062D\u0632\u0645\u0629 SCORM \u062A\u062D\u062A\u0648\u064A \u0639\u062F\u062F \u0645\u0644\u0641\u0627\u062A \u064A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0622\u0645\u0646.");
  const seenPaths = /* @__PURE__ */ new Set();
  for (const entry of allEntries) {
    const originalPath = String(entry.unsafeOriginalName ?? entry.name ?? "");
    const normalizedPath = originalPath.replace(/\\/g, "/");
    if (!normalizedPath || normalizedPath.includes("\0") || normalizedPath.startsWith("/") || /^[a-z]:/i.test(normalizedPath) || normalizedPath.split("/").some((part) => part === "..")) {
      throw new Error("\u062D\u0632\u0645\u0629 SCORM \u062A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0645\u0633\u0627\u0631 \u0645\u0644\u0641 \u063A\u064A\u0631 \u0622\u0645\u0646.");
    }
    const canonicalPath = normalizedPath.replace(/\/{2,}/g, "/").replace(/^\.\//, "").toLowerCase();
    if (seenPaths.has(canonicalPath)) throw new Error("\u062D\u0632\u0645\u0629 SCORM \u062A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0623\u0633\u0645\u0627\u0621 \u0645\u0644\u0641\u0627\u062A \u0645\u0643\u0631\u0631\u0629 \u0623\u0648 \u0645\u062A\u0639\u0627\u0631\u0636\u0629.");
    seenPaths.add(canonicalPath);
    const unixMode = typeof entry.unixPermissions === "number" ? entry.unixPermissions & 61440 : 0;
    if (unixMode === 40960) throw new Error("\u062D\u0632\u0645\u0629 SCORM \u062A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0631\u0627\u0628\u0637 \u0631\u0645\u0632\u064A \u063A\u064A\u0631 \u0645\u0633\u0645\u0648\u062D.");
  }
  const totalUncompressed = entries.reduce((sum, entry) => sum + Number(entry._data?.uncompressedSize ?? 0), 0);
  if (entries.some((entry) => Number(entry._data?.uncompressedSize ?? 0) > 50 * 1024 * 1024)) {
    throw new Error("\u0623\u062D\u062F \u0645\u0644\u0641\u0627\u062A \u062D\u0632\u0645\u0629 SCORM \u064A\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0622\u0645\u0646 \u0644\u062D\u062C\u0645 \u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0648\u0627\u062D\u062F.");
  }
  if (totalUncompressed > 150 * 1024 * 1024) throw new Error("\u0627\u0644\u062D\u062C\u0645 \u0628\u0639\u062F \u0641\u0643 \u0636\u063A\u0637 \u062D\u0632\u0645\u0629 SCORM \u064A\u062A\u062C\u0627\u0648\u0632 150 \u0645\u064A\u062C\u0627\u0628\u0627\u064A\u062A.");
  const manifestEntry = entries.find((entry) => entry.name.toLowerCase() === "imsmanifest.xml");
  if (!manifestEntry) throw new Error("\u0645\u0644\u0641 ZIP \u0644\u064A\u0633 \u062D\u0632\u0645\u0629 SCORM \u0635\u0627\u0644\u062D\u0629: \u0645\u0644\u0641 imsmanifest.xml \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u062C\u0630\u0631.");
  if (Number(manifestEntry._data?.uncompressedSize ?? 0) > 2 * 1024 * 1024) {
    throw new Error("\u0645\u0644\u0641 imsmanifest.xml \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D.");
  }
  const manifest = await manifestEntry.async("string");
  if (manifest.length > 2 * 1024 * 1024) throw new Error("\u0645\u0644\u0641 imsmanifest.xml \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D.");
  if (!/<manifest\b/i.test(manifest) || !/<resources\b/i.test(manifest) || !/<organizations\b/i.test(manifest)) {
    throw new Error("\u0645\u0644\u0641 imsmanifest.xml \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644 \u0623\u0648 \u063A\u064A\u0631 \u0645\u062A\u0648\u0627\u0641\u0642 \u0645\u0639 \u0628\u0646\u064A\u0629 SCORM.");
  }
  const manifestTitle = manifest.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title = manifestTitle ? decodeXmlEntities(manifestTitle.replace(/<[^>]+>/g, "").trim()) : "";
  const resourceBlocks = [...manifest.matchAll(/<resource\b([^>]*?)(?:\/>|>([\s\S]*?)<\/resource>)/gi)];
  const scoResources = resourceBlocks.map((match) => ({ attrs: match[1], body: match[2] ?? "" })).filter((resource) => /(?:^|\s)(?:adlcp:)?scormtype\s*=\s*(["'])sco\1/i.test(resource.attrs));
  const launchPaths = scoResources.map((resource) => {
    const rawHref = xmlAttribute(resource.attrs, "href");
    const safePath = safeScormResourcePath(rawHref);
    if (!safePath) throw new Error("\u0645\u0644\u0641 manifest \u064A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0645\u0633\u0627\u0631 \u0625\u0637\u0644\u0627\u0642 SCO \u063A\u064A\u0631 \u0622\u0645\u0646 \u0623\u0648 \u0641\u0627\u0631\u063A.");
    if (!zip.file(safePath)) throw new Error(`\u0627\u0644\u0645\u0648\u0631\u062F \u0627\u0644\u0645\u0634\u0627\u0631 \u0625\u0644\u064A\u0647 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u062D\u0632\u0645\u0629 SCORM: ${safePath}`);
    return safePath;
  });
  const candidates = launchPaths.length ? launchPaths : entries.map((entry) => entry.name).filter((name) => /\.(?:html?|xhtml)$/i.test(name) && safeScormResourcePath(name));
  const uniquePaths = [...new Set(candidates)].slice(0, 30);
  const sections = [];
  let extractedBytes = 0;
  let remainingTextChars = 5e5;
  for (const resourcePath of uniquePaths) {
    const entry = zip.file(resourcePath);
    if (!entry || entry.dir) continue;
    const size = Number(entry._data?.uncompressedSize ?? 0);
    if (size > 5 * 1024 * 1024) continue;
    const content = await entry.async("string");
    extractedBytes += Buffer.byteLength(content, "utf8");
    if (content.length > 5 * 1024 * 1024 || extractedBytes > 150 * 1024 * 1024) continue;
    const text = /\.(?:html?|xhtml)$/i.test(resourcePath) ? htmlToPlainText(content) : content.trim();
    if (text && remainingTextChars > 0) {
      const limitedText = text.slice(0, Math.min(6e4, remainingTextChars));
      sections.push({ title: resourcePath.split("/").pop() || resourcePath, text: limitedText });
      remainingTextChars -= limitedText.length;
    }
  }
  if (!sections.length) throw new Error("\u062D\u0632\u0645\u0629 SCORM \u0635\u0627\u0644\u062D\u0629 \u0628\u0646\u064A\u0648\u064A\u064B\u0627\u060C \u0644\u0643\u0646 \u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0635\u0641\u062D\u0627\u062A HTML \u062A\u0639\u0644\u064A\u0645\u064A\u0629 \u0642\u0627\u0628\u0644\u0629 \u0644\u0644\u0642\u0631\u0627\u0621\u0629.");
  const scormManifest = buildScormManifestSummary(
    manifest,
    title,
    resourceBlocks.map((m) => ({ attrs: m[1], body: m[2] ?? "" })),
    launchPaths
  );
  return {
    fileName: originalName,
    title: title || void 0,
    fileType: "scorm",
    extractedText: sections.map((section) => `## ${section.title}
${section.text}`).join("\n\n").slice(0, 5e5),
    sections,
    scormManifest,
    warning: "\u062A\u0645 \u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0627\u0644\u0646\u0635\u0648\u0635 \u0627\u0644\u0642\u0627\u0628\u0644\u0629 \u0644\u0644\u0642\u0631\u0627\u0621\u0629 \u0648\u0647\u064A\u0643\u0644 SCORM. \u0644\u0645 \u064A\u062A\u0645 \u062A\u0634\u063A\u064A\u0644 JavaScript \u0623\u062B\u0646\u0627\u0621 \u0627\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F (\u064A\u062A\u0627\u062D \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0641\u0642\u0637 \u062F\u0627\u062E\u0644 \u0627\u0644\u0645\u0634\u063A\u0644 \u0627\u0644\u0645\u0639\u0632\u0648\u0644)."
  };
}
async function extractScormPackageToDir(originalName, buffer, targetDir) {
  const imported = await extractScormPackage(originalName, buffer);
  const zip = await JSZip2.loadAsync(buffer, { checkCRC32: true, createFolders: false });
  const resolvedRoot = path4.resolve(targetDir);
  fs4.mkdirSync(resolvedRoot, { recursive: true });
  let extractedFiles = 0;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const safeRel = safeScormResourcePath(String(entry.unsafeOriginalName ?? entry.name ?? ""));
    if (!safeRel) continue;
    const unixMode = typeof entry.unixPermissions === "number" ? entry.unixPermissions & 61440 : 0;
    if (unixMode === 40960) continue;
    const destPath = path4.resolve(resolvedRoot, safeRel);
    if (!destPath.startsWith(resolvedRoot + path4.sep)) {
      throw new Error("\u0645\u062D\u0627\u0648\u0644\u0629 \u0643\u062A\u0627\u0628\u0629 \u062E\u0627\u0631\u062C \u0645\u062C\u0644\u062F \u062D\u0632\u0645\u0629 SCORM.");
    }
    const fileBuf = await entry.async("nodebuffer");
    fs4.mkdirSync(path4.dirname(destPath), { recursive: true });
    fs4.writeFileSync(destPath, fileBuf);
    extractedFiles += 1;
  }
  return { imported, extractedFiles };
}
function extractPptxSlideNumber(filePath) {
  const match = filePath.match(/slide(\d+)\.xml$/i);
  return match ? Number(match[1]) : 0;
}
async function extractDocumentContent(originalName, buffer) {
  const lower = originalName.toLowerCase();
  if (lower.endsWith(".zip") || lower.endsWith(".scorm")) {
    return extractScormPackage(originalName, buffer);
  }
  if (lower.endsWith(".pdf")) {
    const uint8 = new Uint8Array(buffer);
    const result = await extractText(uint8, { mergePages: false });
    const rawPages = result.text;
    const pages = Array.isArray(rawPages) ? rawPages.map((p) => String(p).trim()) : [String(rawPages || "").trim()];
    const sections = pages.map((text, idx) => ({
      title: `\u0635\u0641\u062D\u0629 ${idx + 1}`,
      text
    })).filter((s) => s.text.length > 0);
    const joined = sections.map((s) => s.text).join("\n\n").trim();
    return {
      fileName: originalName,
      fileType: "pdf",
      extractedText: joined,
      sections,
      warning: joined.length === 0 ? "\u0645\u0644\u0641 PDF \u0644\u0627 \u064A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0637\u0628\u0642\u0629 \u0646\u0635\u064A\u0629 \u0642\u0627\u0628\u0644\u0629 \u0644\u0644\u0627\u0633\u062A\u062E\u0631\u0627\u062C (\u0642\u062F \u064A\u0643\u0648\u0646 \u0645\u0635\u0648\u0651\u0631\u064B\u0627/\u0645\u0645\u0633\u0648\u062D\u064B\u0627 \u0636\u0648\u0626\u064A\u064B\u0627). \u064A\u0645\u0643\u0646\u0643 \u0641\u062A\u062D\u0647 \u0641\u064A \xAB\u0627\u0633\u062A\u0648\u062F\u064A\u0648 PDF \u0648\u0627\u0644\u0645\u0630\u0643\u0631\u0627\u062A\xBB \u0648\u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0633\u062A\u062E\u0631\u0627\u062C \u0627\u0644\u0646\u0635\u0648\u0635 OCR." : void 0
    };
  }
  if (lower.endsWith(".docx")) {
    const result = await mammoth.extractRawText({ buffer });
    const text = (result.value || "").trim();
    const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    const sections = paragraphs.map((p, idx) => ({
      title: `\u0641\u0642\u0631\u0629 ${idx + 1}`,
      text: p
    }));
    return {
      fileName: originalName,
      fileType: "docx",
      extractedText: text,
      sections,
      warning: text.length === 0 ? "\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0646\u0635 \u062F\u0627\u062E\u0644 \u0645\u0633\u062A\u0646\u062F Word." : void 0
    };
  }
  if (lower.endsWith(".pptx")) {
    const zip = await JSZip2.loadAsync(buffer);
    const slidePaths = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name)).sort((a, b) => extractPptxSlideNumber(a) - extractPptxSlideNumber(b));
    const sections = [];
    for (let i = 0; i < slidePaths.length; i += 1) {
      const xml = await zip.files[slidePaths[i]].async("string");
      const matches = [...xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)];
      const slideText = matches.map((m) => decodeXmlEntities(m[1]).trim()).filter(Boolean).join(" ").trim();
      if (slideText) {
        sections.push({
          title: `\u0634\u0631\u064A\u062D\u0629 ${i + 1}`,
          text: slideText
        });
      }
    }
    const joined = sections.map((s) => `${s.title}: ${s.text}`).join("\n\n");
    return {
      fileName: originalName,
      fileType: "pptx",
      extractedText: joined,
      sections,
      warning: sections.length === 0 ? "\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0646\u0635\u0648\u0635 \u062F\u0627\u062E\u0644 \u0634\u0631\u0627\u0626\u062D PowerPoint." : void 0
    };
  }
  if (lower.endsWith(".xlsx")) {
    const zip = await JSZip2.loadAsync(buffer);
    const sharedStrings = [];
    const ssFile = zip.file("xl/sharedStrings.xml");
    if (ssFile) {
      const ssXml = await ssFile.async("string");
      const siMatches = [...ssXml.matchAll(/<si[^>]*>([\s\S]*?)<\/si>/g)];
      for (const si of siMatches) {
        const textParts = [...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(
          (t) => decodeXmlEntities(t[1])
        );
        sharedStrings.push(textParts.join(""));
      }
    }
    const sheetNames = [];
    const wbFile = zip.file("xl/workbook.xml");
    if (wbFile) {
      const wbXml = await wbFile.async("string");
      const sheetTags = [...wbXml.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*\/>/g)];
      for (const sTag of sheetTags) {
        sheetNames.push(decodeXmlEntities(sTag[1]));
      }
    }
    const sheetPaths = Object.keys(zip.files).filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name)).sort((a, b) => {
      const na = Number(a.match(/sheet(\d+)\.xml$/i)?.[1] ?? 0);
      const nb = Number(b.match(/sheet(\d+)\.xml$/i)?.[1] ?? 0);
      return na - nb;
    });
    const sections = [];
    const tables = [];
    const colLettersToIndex = (colRef) => {
      let col = 0;
      for (let i = 0; i < colRef.length; i += 1) {
        col = col * 26 + (colRef.charCodeAt(i) - 64);
      }
      return Math.max(0, col - 1);
    };
    for (let sIdx = 0; sIdx < sheetPaths.length; sIdx += 1) {
      const sheetXml = await zip.files[sheetPaths[sIdx]].async("string");
      const title = sheetNames[sIdx] || `\u0648\u0631\u0642\u0629 ${sIdx + 1}`;
      const rowMatches = [...sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)];
      const parsedRows = [];
      for (const rMatch of rowMatches) {
        const cells = [...rMatch[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)];
        const rowArr = [];
        for (const cMatch of cells) {
          const attrs = cMatch[1];
          const body = cMatch[2];
          const refMatch = attrs.match(/r="([A-Z]+)\d+"/i);
          const typeMatch = attrs.match(/t="([^"]+)"/i);
          const colIdx = refMatch ? colLettersToIndex(refMatch[1].toUpperCase()) : rowArr.length;
          let value = "";
          if (typeMatch?.[1] === "s") {
            const vMatch = body.match(/<v[^>]*>([\s\S]*?)<\/v>/);
            const idx = Number(vMatch?.[1] ?? -1);
            value = Number.isInteger(idx) && sharedStrings[idx] !== void 0 ? sharedStrings[idx] : "";
          } else if (typeMatch?.[1] === "inlineStr") {
            value = [...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decodeXmlEntities(m[1])).join("");
          } else {
            const vMatch = body.match(/<v[^>]*>([\s\S]*?)<\/v>/);
            value = vMatch ? decodeXmlEntities(vMatch[1]) : "";
          }
          while (rowArr.length <= colIdx) rowArr.push("");
          rowArr[colIdx] = value.trim();
        }
        if (rowArr.some((c) => c.length > 0)) {
          parsedRows.push(rowArr);
        }
      }
      if (parsedRows.length > 0) {
        const maxCols = Math.max(...parsedRows.map((r) => r.length));
        const normalizedRows = parsedRows.map((r) => {
          const padded = [...r];
          while (padded.length < maxCols) padded.push("");
          return padded;
        });
        const headers2 = normalizedRows[0];
        const dataRows = normalizedRows.slice(1);
        tables.push({ title, headers: headers2, rows: dataRows });
        const textBlock = normalizedRows.map((r) => r.join(" | ")).join("\n");
        sections.push({ title, text: textBlock });
      }
    }
    const joined = sections.map((s) => `## ${s.title}
${s.text}`).join("\n\n").trim();
    return {
      fileName: originalName,
      fileType: "xlsx",
      extractedText: joined,
      sections,
      tables,
      warning: sections.length === 0 ? "\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u062E\u0644\u0627\u064A\u0627 \u0628\u064A\u0627\u0646\u0627\u062A \u0641\u064A \u0645\u0644\u0641 Excel." : void 0
    };
  }
  if (lower.endsWith(".txt") || lower.endsWith(".srt") || lower.endsWith(".vtt")) {
    const fileType = lower.endsWith(".srt") ? "srt" : lower.endsWith(".vtt") ? "vtt" : "txt";
    const text = buffer.toString("utf8").trim();
    return {
      fileName: originalName,
      fileType,
      extractedText: text,
      sections: text ? [{ title: originalName, text }] : []
    };
  }
  throw new Error(
    "\u0635\u064A\u063A\u0629 \u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0645\u062F\u0639\u0648\u0645\u0629 \u0644\u0644\u0627\u0633\u062A\u062E\u0631\u0627\u062C \u0627\u0644\u0646\u0635\u064A. \u0627\u0644\u0635\u064A\u063A \u0627\u0644\u0645\u062F\u0639\u0648\u0645\u0629: PDF, DOCX, PPTX, XLSX, SRT, VTT, TXT."
  );
}

// server/providers/routes.ts
import crypto2 from "node:crypto";
var MAX_VIDEO_BYTES = 200 * 1024 * 1024;
function sendError(res, err) {
  if (err instanceof ProviderError) {
    return res.status(err.status >= 400 && err.status < 600 ? err.status : 502).json({
      error: err.message,
      code: err.code,
      provider: err.provider
    });
  }
  const msg = err instanceof Error ? err.message : "\u062E\u0637\u0623 \u063A\u064A\u0631 \u0645\u062A\u0648\u0642\u0639";
  return res.status(500).json({ error: msg, code: "INTERNAL" });
}
function tokensEqual(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto2.timingSafeEqual(x, y);
}
function parseKeyPayload(body) {
  const out = {};
  const keys = body?.keys;
  if (!keys || typeof keys !== "object") return out;
  for (const id of PROVIDER_IDS) {
    const k = keys[id];
    if (k && typeof k.apiKey === "string" && k.apiKey.length > 0 && k.apiKey.length < 600) {
      out[id] = {
        apiKey: k.apiKey,
        secretKey: typeof k.secretKey === "string" && k.secretKey.length < 600 ? k.secretKey : void 0
      };
    }
  }
  return out;
}
function registerProviderRoutes(app, deps) {
  initProviderSettings(deps.dataDir);
  app.post("/internal/provider-keys", (req, res) => {
    const expected = process.env.EDUMOTION_INTERNAL_TOKEN || "";
    const given = String(req.headers["x-edumotion-internal-token"] || "");
    if (!expected || !tokensEqual(expected, given)) return res.status(403).json({ error: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D." });
    replaceRuntimeKeys(parseKeyPayload(req.body));
    return res.json({ ok: true });
  });
  app.get("/api/providers", (_req, res) => res.json(publicStatus()));
  app.put("/api/providers/settings", (req, res) => {
    try {
      updateSettings(req.body);
      return res.json(publicStatus());
    } catch (e) {
      return sendError(res, e);
    }
  });
  app.post("/api/providers/:id/test", async (req, res) => {
    try {
      if (!isProviderId(req.params.id)) throw new ProviderError("BAD_REQUEST", "\u0645\u0632\u0648\u062F \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641.", 400);
      return res.json({ result: await testProvider(req.params.id), status: publicStatus() });
    } catch (e) {
      return sendError(res, e);
    }
  });
  app.get("/api/providers/:id/models", async (req, res) => {
    try {
      if (!isProviderId(req.params.id)) throw new ProviderError("BAD_REQUEST", "\u0645\u0632\u0648\u062F \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641.", 400);
      return res.json({ models: await listProviderModels(req.params.id) });
    } catch (e) {
      return sendError(res, e);
    }
  });
  app.post("/api/providers/image", async (req, res) => {
    try {
      const projectId = deps.assertId(String(req.body?.projectId ?? ""), "projectId");
      const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim().slice(0, 4e3) : "";
      if (!prompt) throw new ProviderError("BAD_REQUEST", "\u0627\u0643\u062A\u0628 \u0648\u0635\u0641 \u0627\u0644\u0635\u0648\u0631\u0629 \u0623\u0648\u0644\u064B\u0627.", 400);
      const img = await runImage({ prompt, size: typeof req.body?.size === "string" ? req.body.size : void 0 });
      const mime = /^image\/(png|jpeg|webp)$/.test(img.mimeType) ? img.mimeType : "image/png";
      const saved = deps.saveMedia(projectId, "image", `ai-${img.provider}.${mime === "image/jpeg" ? "jpg" : mime.slice(6)}`, mime, Buffer.from(img.base64, "base64"));
      return res.json({ saved, provider: img.provider, model: img.model });
    } catch (e) {
      return sendError(res, e);
    }
  });
  app.post("/api/providers/video/start", async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim().slice(0, 2e3) : "";
      if (!prompt) throw new ProviderError("BAD_REQUEST", "\u0627\u0643\u062A\u0628 \u0648\u0635\u0641 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0623\u0648\u0644\u064B\u0627.", 400);
      const ratio = ["16:9", "9:16", "1:1"].includes(req.body?.aspectRatio) ? req.body.aspectRatio : "16:9";
      const imageBase64 = typeof req.body?.imageBase64 === "string" ? req.body.imageBase64.replace(/^data:[^;]+;base64,/, "") : void 0;
      if (imageBase64 && imageBase64.length > 1e7) throw new ProviderError("BAD_REQUEST", "\u0627\u0644\u0635\u0648\u0631\u0629 \u0643\u0628\u064A\u0631\u0629 \u062C\u062F\u064B\u0627.", 400);
      const mime = /^image\/(png|jpeg|webp)$/.test(req.body?.imageMimeType) ? req.body.imageMimeType : "image/png";
      const job = await startVideoJob({
        prompt,
        imageBase64,
        imageMimeType: mime,
        durationSec: Number(req.body?.durationSec) || 5,
        aspectRatio: ratio
      });
      return res.json(job);
    } catch (e) {
      return sendError(res, e);
    }
  });
  app.get("/api/providers/video/:jobId", async (req, res) => {
    try {
      const s = await getVideoJob(req.params.jobId);
      return res.json({ state: s.state, progress: s.progress, error: s.error, provider: s.provider, ready: Boolean(s.videoUrl) });
    } catch (e) {
      return sendError(res, e);
    }
  });
  app.post("/api/providers/video/:jobId/save", async (req, res) => {
    try {
      const projectId = deps.assertId(String(req.body?.projectId ?? ""), "projectId");
      const s = await getVideoJob(req.params.jobId);
      if (s.state !== "succeeded" || !s.videoUrl) throw new ProviderError("BAD_REQUEST", "\u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0644\u0645 \u064A\u0643\u062A\u0645\u0644 \u0628\u0639\u062F.", 409, s.provider);
      const file = await fetchProvider(s.videoUrl, { provider: s.provider, raw: true, timeoutMs: 3e5, retries: 1 });
      if (!file.buffer || file.buffer.length === 0 || file.buffer.length > MAX_VIDEO_BYTES) {
        throw new ProviderError("UPSTREAM", "\u0645\u0644\u0641 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u0646\u0627\u062A\u062C \u0641\u0627\u0631\u063A \u0623\u0648 \u0643\u0628\u064A\u0631 \u062C\u062F\u064B\u0627.", 502, s.provider);
      }
      const saved = deps.saveMedia(projectId, "video", `ai-${s.provider}.mp4`, "video/mp4", file.buffer);
      return res.json({ saved, provider: s.provider });
    } catch (e) {
      return sendError(res, e);
    }
  });
}

// server/providers/duration.ts
import { spawn } from "node:child_process";
function wavDurationSec(buf) {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") return null;
  let byteRate = 0;
  let pos = 12;
  while (pos + 8 <= buf.length) {
    const id = buf.toString("ascii", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === "fmt " && pos + 20 <= buf.length) byteRate = buf.readUInt32LE(pos + 16);
    if (id === "data") {
      const dataBytes = Math.min(size, buf.length - pos - 8);
      return byteRate > 0 ? dataBytes / byteRate : null;
    }
    pos += 8 + size + size % 2;
  }
  return null;
}
function parseFfmpegTime(stderr) {
  const all = [...stderr.matchAll(/time=(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/g)];
  if (all.length === 0) return null;
  const m = all[all.length - 1];
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}
function ffmpegDuration(buf, ffmpegPath) {
  return new Promise((resolve) => {
    let err = "";
    let done = false;
    const finish = (v) => {
      if (!done) {
        done = true;
        resolve(v);
      }
    };
    try {
      const p = spawn(ffmpegPath, ["-hide_banner", "-i", "pipe:0", "-f", "null", "-"], { stdio: ["pipe", "ignore", "pipe"] });
      const timer = setTimeout(() => {
        p.kill();
        finish(null);
      }, 15e3);
      p.stderr.on("data", (d) => err += d.toString());
      p.on("error", () => finish(null));
      p.on("close", () => {
        clearTimeout(timer);
        finish(parseFfmpegTime(err));
      });
      p.stdin.on("error", () => void 0);
      p.stdin.end(buf);
    } catch {
      finish(null);
    }
  });
}
async function audioDurationSec(buf, mimeType, ffmpegPath) {
  const wav = /wav/i.test(mimeType) ? wavDurationSec(buf) : null;
  if (wav && wav > 0) return Math.round(wav * 10) / 10;
  const probed = await ffmpegDuration(buf, ffmpegPath);
  if (probed && probed > 0) return Math.round(probed * 10) / 10;
  return Math.max(1, Math.round(buf.length / 16e3 * 10) / 10);
}

// server/ffmpegExport.ts
import { spawn as spawn2 } from "node:child_process";
import fs5 from "node:fs";
import os2 from "node:os";
import path5 from "node:path";
import ffmpegStatic from "ffmpeg-static";
var activeJobs = /* @__PURE__ */ new Map();
function probeAudioStream(filePath) {
  const ffmpegBin = resolveFfmpegExecutable();
  return new Promise((resolve) => {
    const proc = spawn2(ffmpegBin, ["-hide_banner", "-i", filePath, "-map", "0:a:0", "-t", "0.05", "-f", "null", "-"], { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    let settled = false;
    let timeout;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      resolve(value);
    };
    proc.stderr.on("data", (chunk) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-12e3);
    });
    proc.on("error", () => finish(false));
    proc.on("close", () => finish(/Audio:\s/.test(stderr)));
    timeout = setTimeout(() => {
      try {
        proc.kill("SIGKILL");
      } catch {
      }
      finish(/Audio:\s/.test(stderr));
    }, 8e3);
  });
}
function resolveFfmpegExecutable() {
  const candidates = [
    process.env.FFMPEG_PATH,
    "/usr/bin/ffmpeg",
    typeof ffmpegStatic === "string" ? ffmpegStatic : void 0,
    "ffmpeg"
  ].filter((v) => Boolean(v && v.trim().length > 0));
  for (const candidate of candidates) {
    if (candidate === "ffmpeg" || fs5.existsSync(candidate)) {
      return candidate;
    }
  }
  return "ffmpeg";
}
function createExportJob(params) {
  const jobId = `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const jobDir = fs5.mkdtempSync(path5.join(os2.tmpdir(), `edumotion-${jobId}-`));
  const framesDir = path5.join(jobDir, "frames");
  fs5.mkdirSync(framesDir, { recursive: true });
  const job = {
    jobId,
    jobDir,
    framesDir,
    outputFile: path5.join(jobDir, "output.mp4"),
    width: params.width,
    height: params.height,
    fps: params.fps,
    totalFrames: Math.max(1, params.totalFrames),
    receivedFrames: 0,
    audioTracks: params.audioTracks.filter((t) => fs5.existsSync(t.filePath)),
    status: "uploading",
    encodeProgressPct: 0
  };
  activeJobs.set(jobId, job);
  return job;
}
function getExportJob(jobId) {
  return activeJobs.get(jobId);
}
function writeJobFrame(jobId, frameIndex, imageBuffer) {
  const job = activeJobs.get(jobId);
  if (!job) {
    throw new Error("Export job not found");
  }
  if (!Number.isInteger(frameIndex) || frameIndex < 0 || frameIndex > 2e5) {
    throw new Error("Invalid frame index");
  }
  const padded = String(frameIndex).padStart(6, "0");
  const framePath = path5.join(job.framesDir, `frame_${padded}.jpg`);
  fs5.writeFileSync(framePath, imageBuffer);
  job.receivedFrames = Math.max(job.receivedFrames, frameIndex + 1);
  return job;
}
function runFfmpegEncode(jobId) {
  const job = activeJobs.get(jobId);
  if (!job) {
    return Promise.reject(new Error("Export job not found"));
  }
  job.status = "encoding";
  job.encodeProgressPct = 5;
  const ffmpegBin = resolveFfmpegExecutable();
  const inputPattern = path5.join(job.framesDir, "frame_%06d.jpg");
  const videoDurationSec = Math.max(1, job.totalFrames / job.fps);
  const args = [
    "-y",
    "-framerate",
    String(job.fps),
    "-start_number",
    "0",
    "-i",
    inputPattern
  ];
  for (const track of job.audioTracks) {
    if (track.loop) {
      args.push("-stream_loop", "-1");
    }
    args.push("-i", track.filePath);
  }
  if (job.audioTracks.length > 0) {
    const filterParts = [];
    const mixLabels = [];
    job.audioTracks.forEach((track, idx) => {
      const inputIdx = idx + 1;
      const delayMs = Math.max(0, Math.round(track.startSec * 1e3));
      const vol = Math.max(0, Math.min(2, track.volume));
      const label = `a${idx}`;
      const chain = [];
      if (track.loop) {
        const limitDur = Math.max(0.5, track.totalDurationSec ?? videoDurationSec);
        chain.push(`atrim=0:${limitDur.toFixed(2)}`);
      } else if (track.sourceStartSec || track.durationSec || track.playbackRate && track.playbackRate !== 1) {
        const rate = Math.max(0.25, Math.min(3, track.playbackRate ?? 1));
        const sourceStart = Math.max(0, track.sourceStartSec ?? 0);
        const srcDur = track.durationSec && track.durationSec > 0 ? track.durationSec * rate : 0;
        const duration = srcDur > 0 ? `:duration=${srcDur.toFixed(3)}` : "";
        chain.push(`atrim=start=${sourceStart.toFixed(3)}${duration}`, "asetpts=PTS-STARTPTS");
        if (Math.abs(rate - 1) > 0.01) {
          let r = rate;
          while (r > 2) {
            chain.push("atempo=2.0");
            r /= 2;
          }
          while (r < 0.5) {
            chain.push("atempo=0.5");
            r /= 0.5;
          }
          if (Math.abs(r - 1) > 0.01) {
            chain.push(`atempo=${r.toFixed(3)}`);
          }
        }
      }
      if (track.fadeInSec && track.fadeInSec > 0.05) {
        chain.push(`afade=t=in:st=0:d=${track.fadeInSec.toFixed(2)}`);
      }
      if (track.fadeOutSec && track.fadeOutSec > 0.05) {
        const refDur = track.loop ? track.totalDurationSec ?? videoDurationSec : track.durationSec ?? 5;
        const st = Math.max(0, refDur - track.fadeOutSec);
        chain.push(`afade=t=out:st=${st.toFixed(2)}:d=${track.fadeOutSec.toFixed(2)}`);
      }
      chain.push(`adelay=${delayMs}|${delayMs}`, `volume=${vol}`);
      filterParts.push(`[${inputIdx}:a]${chain.join(",")}[${label}]`);
      mixLabels.push(`[${label}]`);
    });
    if (mixLabels.length === 1) {
      filterParts.push(`${mixLabels[0]}apad[aout]`);
    } else {
      filterParts.push(
        `${mixLabels.join("")}amix=inputs=${mixLabels.length}:duration=longest:dropout_transition=0,apad[aout]`
      );
    }
    args.push(
      "-filter_complex",
      filterParts.join(";"),
      "-map",
      "0:v",
      "-map",
      "[aout]",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-t",
      videoDurationSec.toFixed(2)
    );
  } else {
    args.push("-map", "0:v");
  }
  args.push(
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    "medium",
    "-crf",
    "20",
    "-movflags",
    "+faststart",
    "-vf",
    `scale=${job.width}:${job.height}:flags=lanczos`,
    "-progress",
    "pipe:1",
    job.outputFile
  );
  const expectedDurationMs = videoDurationSec * 1e3;
  return new Promise((resolve, reject) => {
    const proc = spawn2(ffmpegBin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderrTail = "";
    proc.stdout.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      const match = text.match(/out_time_ms=(\d+)/);
      if (match && expectedDurationMs > 0) {
        const outMs = Number(match[1]) / 1e3;
        const pct = Math.min(98, Math.max(8, Math.round(outMs / expectedDurationMs * 100)));
        job.encodeProgressPct = pct;
      }
    });
    proc.stderr.on("data", (chunk) => {
      stderrTail = (stderrTail + chunk.toString("utf8")).slice(-2500);
    });
    proc.on("error", (err) => {
      job.status = "failed";
      job.error = `\u0641\u0634\u0644 \u062A\u0634\u063A\u064A\u0644 FFmpeg (${ffmpegBin}): ${err.message}`;
      reject(new Error(job.error));
    });
    proc.on("close", (code) => {
      if (code === 0 && fs5.existsSync(job.outputFile)) {
        job.status = "completed";
        job.encodeProgressPct = 100;
        resolve(job);
      } else {
        job.status = "failed";
        job.error = `\u0641\u0634\u0644 \u062A\u0631\u0645\u064A\u0632 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0639\u0628\u0631 FFmpeg (\u0631\u0645\u0632 ${code}): ${stderrTail.slice(-400)}`;
        reject(new Error(job.error));
      }
    });
  });
}
function cleanupExportJob(jobId) {
  const job = activeJobs.get(jobId);
  if (!job) return;
  activeJobs.delete(jobId);
  try {
    fs5.rmSync(job.jobDir, { recursive: true, force: true });
  } catch {
  }
}

// server/exportValidation.ts
var DEFAULT_EXPORT_SETTINGS = {
  width: 1280,
  height: 720,
  fps: 24,
  totalFrames: 24
};
var MAX_DIMENSION = 3840;
var MAX_PIXEL_AREA = 3840 * 2160;
var MAX_TOTAL_FRAMES = 2e5;
function positiveInteger(value, fallback, field) {
  if (value === void 0 || value === null || value === "") return fallback;
  if (typeof value !== "number" && typeof value !== "string") {
    throw new Error(`Invalid ${field}: must be a positive integer`);
  }
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${field}: must be a positive integer`);
  }
  return parsed;
}
function validateExportSettings(input) {
  const raw = input && typeof input === "object" ? input : {};
  const width = positiveInteger(raw.width, DEFAULT_EXPORT_SETTINGS.width, "width");
  const height = positiveInteger(raw.height, DEFAULT_EXPORT_SETTINGS.height, "height");
  const fps = positiveInteger(raw.fps, DEFAULT_EXPORT_SETTINGS.fps, "fps");
  const totalFrames = positiveInteger(raw.totalFrames, DEFAULT_EXPORT_SETTINGS.totalFrames, "totalFrames");
  if (width < 320 || height < 320 || width > MAX_DIMENSION || height > MAX_DIMENSION) {
    throw new Error(`Invalid export dimensions: values must be between 320 and ${MAX_DIMENSION} pixels`);
  }
  if (width * height > MAX_PIXEL_AREA) {
    throw new Error("Invalid export resolution: maximum supported pixel area is 3840\xD72160");
  }
  if (fps < 12 || fps > 60) {
    throw new Error("Invalid export frame rate: must be between 12 and 60 FPS");
  }
  if (totalFrames > MAX_TOTAL_FRAMES) {
    throw new Error(`Invalid export duration: maximum is ${MAX_TOTAL_FRAMES} frames`);
  }
  return { width, height, fps, totalFrames };
}

// server/sourceArchive.ts
import fs6 from "node:fs";
import path6 from "node:path";
import JSZip3 from "jszip";
var EXCLUDED_DIRS = /* @__PURE__ */ new Set([
  "node_modules",
  "dist",
  "dist-electron",
  "release",
  ".git",
  ".playwright-cli",
  ".aistudio",
  ".vite",
  "data",
  "build-logs",
  "backups",
  "exports",
  "tmp"
]);
var EXCLUDED_FILES = /* @__PURE__ */ new Set([
  ".env",
  ".env.local",
  ".env.production",
  ".env.development",
  ".DS_Store",
  "Thumbs.db"
]);
var EXCLUDED_EXTS = /* @__PURE__ */ new Set([".log", ".tmp"]);
function collectProjectArchiveEntries(rootDir) {
  const entries = [];
  const normalizedRoot = path6.resolve(rootDir);
  function walk(currentDir) {
    const dirents = fs6.readdirSync(currentDir, { withFileTypes: true });
    dirents.sort((a, b) => a.name.localeCompare(b.name));
    for (const dirent of dirents) {
      const absPath = path6.join(currentDir, dirent.name);
      const relPath = path6.relative(normalizedRoot, absPath).split(path6.sep).join("/");
      if (dirent.isDirectory()) {
        if (EXCLUDED_DIRS.has(dirent.name)) continue;
        walk(absPath);
      } else if (dirent.isFile()) {
        if (EXCLUDED_FILES.has(dirent.name)) continue;
        if (dirent.name.startsWith(".env.") && dirent.name !== ".env.example") continue;
        const ext = path6.extname(dirent.name).toLowerCase();
        if (EXCLUDED_EXTS.has(ext)) continue;
        if (relPath.endsWith(".zip") && !relPath.includes("/")) continue;
        entries.push({ relativePath: relPath, absolutePath: absPath });
      }
    }
  }
  walk(normalizedRoot);
  return entries;
}
async function buildSourceArchiveZipBuffer(rootDir) {
  const zip = new JSZip3();
  const entries = collectProjectArchiveEntries(rootDir);
  const folderPrefix = `EduMotion-Studio-${STUDIO_VERSION}`;
  for (const item of entries) {
    const content = fs6.readFileSync(item.absolutePath);
    zip.file(`${folderPrefix}/${item.relativePath}`, content);
  }
  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });
  return {
    buffer,
    fileCount: entries.length,
    entries: entries.map((e) => e.relativePath)
  };
}

// server.ts
var PORT = Number(process.env.PORT) || 3e3;
var HOST = process.env.HOST || "127.0.0.1";
var DATA_DIR = process.env.EDUMOTION_DATA_DIR ? path7.resolve(process.env.EDUMOTION_DATA_DIR) : path7.resolve(process.cwd(), "data");
var storagePaths = createStoragePaths(DATA_DIR);
function handleStorageError(res, error) {
  if (error instanceof StorageCorruptionError) {
    return res.status(422).json(error.details);
  }
  if (error instanceof AiServiceError) {
    return res.status(error.statusCode).json({ error: error.message, errorCode: error.code });
  }
  const message = error instanceof Error ? error.message : "Unexpected server error";
  if (message === "Project not found" || message === "Scene not found" || message === "Snapshot not found") {
    return res.status(404).json({ error: message });
  }
  if (message.startsWith("Invalid ") || message === "Path traversal rejected") {
    return res.status(400).json({ error: message });
  }
  return res.status(500).json({ error: message });
}
function sanitizeIncomingScene(raw, index) {
  const base2 = createDefaultScene(index);
  return {
    id: typeof raw.id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(raw.id) ? raw.id : base2.id,
    title: typeof raw.title === "string" ? raw.title.slice(0, 160) : base2.title,
    narrationText: typeof raw.narrationText === "string" ? raw.narrationText.slice(0, 6e3) : "",
    durationSec: sanitizeDuration(Number(raw.durationSec ?? base2.durationSec)),
    backgroundColor: sanitizeHexColor(
      typeof raw.backgroundColor === "string" ? raw.backgroundColor : base2.backgroundColor
    ),
    notes: typeof raw.notes === "string" ? raw.notes.slice(0, 4e3) : "",
    audio: raw.audio ?? null,
    audioVolume: typeof raw.audioVolume === "number" && Number.isFinite(raw.audioVolume) ? Math.max(0, Math.min(1, raw.audioVolume)) : 1,
    audioStartOffsetSec: typeof raw.audioStartOffsetSec === "number" && Number.isFinite(raw.audioStartOffsetSec) ? Math.max(0, raw.audioStartOffsetSec) : 0,
    audioFadeInSec: typeof raw.audioFadeInSec === "number" && Number.isFinite(raw.audioFadeInSec) ? Math.max(0, Math.min(5, raw.audioFadeInSec)) : 0,
    audioFadeOutSec: typeof raw.audioFadeOutSec === "number" && Number.isFinite(raw.audioFadeOutSec) ? Math.max(0, Math.min(5, raw.audioFadeOutSec)) : 0,
    sfxClips: Array.isArray(raw.sfxClips) ? raw.sfxClips : [],
    transition: raw.transition ?? "fade",
    transitionDurationSec: typeof raw.transitionDurationSec === "number" && Number.isFinite(raw.transitionDurationSec) ? Math.max(0.1, Math.min(2, raw.transitionDurationSec)) : 0.5,
    elements: Array.isArray(raw.elements) ? raw.elements : [],
    scene3d: raw.scene3d ?? createDefaultScene3D("atom"),
    subtitles: Array.isArray(raw.subtitles) ? raw.subtitles : [],
    visualSuggestion: typeof raw.visualSuggestion === "string" ? raw.visualSuggestion.slice(0, 500) : void 0,
    environment: raw.environment ?? createDefaultEnvironment(),
    camera: raw.camera ?? createDefaultCamera(),
    particles: raw.particles ?? { type: "none", intensity: 0.5 },
    characters: Array.isArray(raw.characters) ? raw.characters : [],
    chalkboards: Array.isArray(raw.chalkboards) ? raw.chalkboards : [],
    charts: Array.isArray(raw.charts) ? raw.charts : [],
    maps: Array.isArray(raw.maps) ? raw.maps : [],
    simulations: Array.isArray(raw.simulations) ? raw.simulations : [],
    processSteps: Array.isArray(raw.processSteps) ? raw.processSteps : [],
    quizCardId: typeof raw.quizCardId === "string" ? raw.quizCardId : void 0
  };
}
async function startServer() {
  const app = express();
  app.post(
    "/api/projects/:projectId/scenes/:sceneId/audio",
    express.raw({ type: ["audio/*", "application/octet-stream"], limit: "25mb" }),
    (req, res) => {
      try {
        const projectId = assertSafeIdentifier(req.params.projectId, "projectId");
        const sceneId = assertSafeIdentifier(req.params.sceneId, "sceneId");
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          return res.status(400).json({ error: "\u0645\u0644\u0641 \u0627\u0644\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u0635\u0648\u062A\u064A \u0641\u0627\u0631\u063A." });
        }
        const mimeType = typeof req.headers["content-type"] === "string" ? req.headers["content-type"] : "audio/webm";
        const durationHeader = Number(req.headers["x-audio-duration"]);
        const durationSec = Number.isFinite(durationHeader) && durationHeader > 0 ? durationHeader : 1;
        const sourceHeader = req.headers["x-audio-source"];
        const source = sourceHeader === "imported" || sourceHeader === "tts" || sourceHeader === "procedural" ? sourceHeader : "microphone";
        const result = saveSceneAudioFile(
          storagePaths,
          projectId,
          sceneId,
          mimeType,
          durationSec,
          body,
          source
        );
        return res.json(result);
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );
  app.post(
    "/api/projects/:projectId/media",
    express.raw({
      type: ["image/*", "audio/*", "video/*", "application/pdf", "application/zip", "application/x-zip-compressed", "application/octet-stream"],
      limit: "50mb"
    }),
    (req, res) => {
      try {
        const projectId = assertSafeIdentifier(req.params.projectId, "projectId");
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          return res.status(400).json({ error: "\u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0645\u0631\u0641\u0648\u0639 \u0641\u0627\u0631\u063A." });
        }
        const mimeType = typeof req.headers["content-type"] === "string" ? req.headers["content-type"] : "application/octet-stream";
        const rawName = decodeURIComponent(String(req.headers["x-file-name"] || "asset.png"));
        const kindHeader = String(req.headers["x-media-kind"] || "image");
        const kind = kindHeader === "audio" || kindHeader === "video" || kindHeader === "document" ? kindHeader : "image";
        const result = saveProjectMediaFile(
          storagePaths,
          projectId,
          kind,
          rawName,
          mimeType,
          body
        );
        return res.json(result);
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );
  app.post(
    "/api/import/document",
    express.raw({ type: "*/*", limit: "25mb" }),
    async (req, res) => {
      try {
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          return res.status(400).json({ error: "\u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0645\u0631\u0641\u0648\u0639 \u0641\u0627\u0631\u063A." });
        }
        const fileName = decodeURIComponent(String(req.headers["x-file-name"] || "document.txt"));
        const parsed = await extractDocumentContent(fileName, body);
        return res.json(parsed);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "\u062A\u0639\u0630\u0651\u0631 \u0627\u0633\u062A\u062E\u0631\u0627\u062C \u0627\u0644\u0646\u0635 \u0645\u0646 \u0627\u0644\u0645\u0633\u062A\u0646\u062F.";
        return res.status(400).json({ error: msg });
      }
    }
  );
  app.post(
    "/api/channel-logo",
    express.raw({
      type: ["image/*", "application/octet-stream"],
      limit: "10mb"
    }),
    (req, res) => {
      try {
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          return res.status(400).json({ error: "\u0645\u0644\u0641 \u0627\u0644\u0644\u0648\u062C\u0648 \u0627\u0644\u0645\u0631\u0641\u0648\u0639 \u0641\u0627\u0631\u063A." });
        }
        const mimeType = typeof req.headers["content-type"] === "string" ? req.headers["content-type"] : "image/png";
        const rawName = decodeURIComponent(String(req.headers["x-file-name"] || "channel-logo.png"));
        const saved = saveChannelLogoFile(storagePaths, rawName, mimeType, body);
        return res.status(201).json(saved);
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );
  app.post(
    "/api/export/mp4/:jobId/frame/:frameIndex",
    express.raw({ type: ["image/jpeg", "image/png", "application/octet-stream"], limit: "15mb" }),
    (req, res) => {
      try {
        const jobId = assertSafeIdentifier(req.params.jobId, "jobId");
        const frameIndex = Number(req.params.frameIndex);
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: "Empty frame buffer" });
        }
        const job = writeJobFrame(jobId, frameIndex, req.body);
        return res.json({ receivedFrames: job.receivedFrames });
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );
  app.use(express.json({ limit: "12mb" }));
  registerProviderRoutes(app, {
    dataDir: DATA_DIR,
    assertId: assertSafeIdentifier,
    saveMedia: (projectId, kind, name, mime, buf) => saveProjectMediaFile(storagePaths, projectId, kind, name, mime, buf)
  });
  try {
    ensureInitializedAndReadStrict(storagePaths);
  } catch (err) {
    if (err instanceof StorageCorruptionError) {
      console.error("[EduMotion Storage] Corrupted projects.json detected on boot:", err.details.reason);
    } else {
      console.error("[EduMotion Storage] Boot initialization error:", err);
    }
  }
  app.get("/api/projects", (_req, res) => {
    try {
      const store = readProjectsStrict(storagePaths);
      const status = getStorageStatus(storagePaths);
      return res.json({ projects: store.projects, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/projects", (req, res) => {
    try {
      const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
      const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
      const language = req.body?.language === "en" ? "en" : "ar";
      if (!title) {
        return res.status(400).json({ error: "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0645\u0634\u0631\u0648\u0639 \u0645\u0637\u0644\u0648\u0628." });
      }
      const store = readProjectsStrict(storagePaths);
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const incomingScenes = Array.isArray(req.body?.scenes) ? req.body.scenes.map((s, i) => sanitizeIncomingScene(s, i)) : [
        {
          ...createDefaultScene(0),
          title: language === "en" ? "Opening Scene" : "\u0627\u0644\u0645\u0634\u0647\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u064A"
        }
      ];
      const aspectRatio = req.body?.aspectRatio === "9:16" || req.body?.aspectRatio === "1:1" ? req.body.aspectRatio : "16:9";
      const newProject = {
        id: generateId("proj"),
        title: title.slice(0, 140),
        description: description.slice(0, 600),
        language,
        aspectRatio,
        gradeLevel: typeof req.body?.gradeLevel === "string" ? req.body.gradeLevel.slice(0, 100) : void 0,
        subject: typeof req.body?.subject === "string" ? req.body.subject.slice(0, 100) : void 0,
        term: typeof req.body?.term === "string" ? req.body.term.slice(0, 100) : void 0,
        learningObjectives: Array.isArray(req.body?.learningObjectives) ? req.body.learningObjectives : [],
        lessonSummary: typeof req.body?.lessonSummary === "string" ? req.body.lessonSummary : void 0,
        quizzes: Array.isArray(req.body?.quizzes) ? req.body.quizzes : [],
        questionBank: Array.isArray(req.body?.questionBank) ? req.body.questionBank : [],
        workbooks: Array.isArray(req.body?.workbooks) ? req.body.workbooks : [],
        backgroundMusic: req.body?.backgroundMusic ?? null,
        channelLogo: req.body?.channelLogo !== void 0 ? normalizeChannelLogo(req.body.channelLogo) : null,
        editorMode: req.body?.editorMode === "beginner" ? "beginner" : "pro",
        createdAt: now,
        updatedAt: now,
        mediaAssets: [],
        scenes: incomingScenes
      };
      const updatedStore = writeProjectsAtomic(storagePaths, {
        ...store,
        projects: [newProject, ...store.projects]
      });
      const status = getStorageStatus(storagePaths);
      return res.status(201).json({ project: newProject, projects: updatedStore.projects, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/projects/:projectId/duplicate", (req, res) => {
    try {
      const result = duplicateProjectInStore(storagePaths, req.params.projectId);
      return res.status(201).json(result);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.put("/api/projects/:projectId", (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, "projectId");
      const store = readProjectsStrict(storagePaths);
      const idx = store.projects.findIndex((p) => p.id === projectId);
      if (idx === -1) {
        return res.status(404).json({ error: "\u0627\u0644\u0645\u0634\u0631\u0648\u0639 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      }
      const existing = store.projects[idx];
      const incomingTitle = typeof req.body?.title === "string" ? req.body.title.trim() : existing.title;
      if (!incomingTitle) {
        return res.status(400).json({ error: "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0645\u0634\u0631\u0648\u0639 \u0644\u0627 \u064A\u0645\u0643\u0646 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0641\u0627\u0631\u063A\u064B\u0627." });
      }
      const incomingDescription = typeof req.body?.description === "string" ? req.body.description.trim() : existing.description;
      const incomingScenes = Array.isArray(req.body?.scenes) ? req.body.scenes.map((s, i) => sanitizeIncomingScene(s, i)) : existing.scenes;
      const updatedProject = {
        ...existing,
        title: incomingTitle.slice(0, 140),
        description: incomingDescription.slice(0, 600),
        language: req.body?.language === "en" ? "en" : req.body?.language === "ar" ? "ar" : existing.language,
        aspectRatio: req.body?.aspectRatio === "16:9" || req.body?.aspectRatio === "9:16" || req.body?.aspectRatio === "1:1" ? req.body.aspectRatio : existing.aspectRatio,
        gradeLevel: typeof req.body?.gradeLevel === "string" ? req.body.gradeLevel.slice(0, 100) : existing.gradeLevel,
        subject: typeof req.body?.subject === "string" ? req.body.subject.slice(0, 100) : existing.subject,
        term: typeof req.body?.term === "string" ? req.body.term.slice(0, 100) : existing.term,
        learningObjectives: Array.isArray(req.body?.learningObjectives) ? req.body.learningObjectives : existing.learningObjectives,
        lessonSummary: typeof req.body?.lessonSummary === "string" ? req.body.lessonSummary : existing.lessonSummary,
        quizzes: Array.isArray(req.body?.quizzes) ? req.body.quizzes : existing.quizzes,
        questionBank: Array.isArray(req.body?.questionBank) ? req.body.questionBank : existing.questionBank ?? [],
        workbooks: Array.isArray(req.body?.workbooks) ? req.body.workbooks : existing.workbooks ?? [],
        backgroundMusic: req.body?.backgroundMusic !== void 0 ? req.body.backgroundMusic : existing.backgroundMusic,
        channelLogo: req.body?.channelLogo !== void 0 ? req.body.channelLogo === null ? null : normalizeChannelLogo(req.body.channelLogo) : existing.channelLogo ?? null,
        editorMode: req.body?.editorMode === "beginner" || req.body?.editorMode === "pro" ? req.body.editorMode : existing.editorMode,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
        scenes: incomingScenes
      };
      const nextProjects = [...store.projects];
      nextProjects[idx] = updatedProject;
      writeProjectsAtomic(storagePaths, { ...store, projects: nextProjects });
      const status = getStorageStatus(storagePaths);
      return res.json({ project: updatedProject, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.delete("/api/projects/:projectId", (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, "projectId");
      const store = readProjectsStrict(storagePaths);
      const exists = store.projects.some((p) => p.id === projectId);
      if (!exists) {
        return res.status(404).json({ error: "\u0627\u0644\u0645\u0634\u0631\u0648\u0639 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      }
      const nextProjects = store.projects.filter((p) => p.id !== projectId);
      writeProjectsAtomic(storagePaths, { ...store, projects: nextProjects });
      removeProjectDataFolder(storagePaths, projectId);
      const status = getStorageStatus(storagePaths);
      return res.json({ deletedId: projectId, projects: nextProjects, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/projects/:projectId/export", (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, "projectId");
      const store = readProjectsStrict(storagePaths);
      const project = store.projects.find((p) => p.id === projectId);
      if (!project) {
        return res.status(404).json({ error: "\u0627\u0644\u0645\u0634\u0631\u0648\u0639 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      }
      const payload = buildProjectExportPayload(project);
      const filename = encodeURIComponent(makeSafeExportFilename(project.title, "json"));
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${filename}`);
      return res.send(JSON.stringify(payload, null, 2));
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.delete("/api/projects/:projectId/scenes/:sceneId/audio", (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, "projectId");
      const sceneId = assertSafeIdentifier(req.params.sceneId, "sceneId");
      const updatedProject = deleteSceneAudioFile(storagePaths, projectId, sceneId);
      return res.json({ project: updatedProject });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/projects/:projectId/recordings/:fileName", (req, res) => {
    try {
      const targetPath = resolveRecordingPath(
        storagePaths,
        req.params.projectId,
        req.params.fileName
      );
      if (!fs7.existsSync(targetPath)) {
        return res.status(404).json({ error: "\u0645\u0644\u0641 \u0627\u0644\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u0635\u0648\u062A\u064A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      }
      return res.sendFile(targetPath);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/projects/:projectId/media/:fileName", (req, res) => {
    try {
      const targetPath = resolveMediaPath(
        storagePaths,
        req.params.projectId,
        req.params.fileName
      );
      if (!fs7.existsSync(targetPath)) {
        return res.status(404).json({ error: "\u0645\u0644\u0641 \u0627\u0644\u0648\u0633\u0627\u0626\u0637 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      }
      return res.sendFile(targetPath);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/channel-logo/file/:fileName", (req, res) => {
    try {
      const targetPath = resolveChannelLogoPath(storagePaths, req.params.fileName);
      if (!fs7.existsSync(targetPath)) {
        return res.status(404).json({ error: "\u0645\u0644\u0641 \u0644\u0648\u062C\u0648 \u0627\u0644\u0642\u0646\u0627\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      }
      return res.sendFile(targetPath);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.delete("/api/channel-logo/:fileName", (req, res) => {
    try {
      const deleted = deleteChannelLogoFile(storagePaths, req.params.fileName);
      const settings2 = readStudioSettings(storagePaths);
      if (settings2.savedChannelLogo?.fileName === req.params.fileName) {
        writeStudioSettings(storagePaths, { savedChannelLogo: null });
      }
      return res.json({ deleted });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/projects/:projectId/procedural-audio", (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, "projectId");
      const audioId = String(req.body?.audioId || "pad_calm");
      const { wavBytes, durationSec } = synthesizeBuiltInWav(audioId);
      const saved = saveProjectMediaFile(
        storagePaths,
        projectId,
        "audio",
        `${audioId}.wav`,
        "audio/wav",
        Buffer.from(wavBytes)
      );
      return res.json({ ...saved, durationSec });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/projects/:projectId/snapshots", (req, res) => {
    try {
      const snapshots = listProjectSnapshots(storagePaths, req.params.projectId);
      return res.json({ snapshots });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/projects/:projectId/snapshots", (req, res) => {
    try {
      const label = typeof req.body?.label === "string" ? req.body.label : "Manual Snapshot";
      const snapshots = createProjectSnapshot(storagePaths, req.params.projectId, label);
      return res.status(201).json({ snapshots });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/projects/:projectId/snapshots/:snapshotId/restore", (req, res) => {
    try {
      const project = restoreProjectSnapshot(
        storagePaths,
        req.params.projectId,
        req.params.snapshotId
      );
      return res.json({ project });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/library/assets", (_req, res) => {
    try {
      return res.json({ assets: readReusableLibraryAssets(storagePaths) });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post(
    "/api/library/assets",
    express.raw({ type: ["image/*", "audio/*", "video/*", "application/octet-stream"], limit: "25mb" }),
    (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: "\u0645\u0644\u0641 \u0627\u0644\u0623\u0635\u0644 \u0641\u0627\u0631\u063A." });
        }
        const kind = String(req.headers["x-asset-kind"] || "");
        const originalName = decodeURIComponent(String(req.headers["x-file-name"] || "asset"));
        const mimeType = typeof req.headers["content-type"] === "string" ? req.headers["content-type"] : "application/octet-stream";
        const result = saveReusableLibraryAsset(storagePaths, kind, originalName, mimeType, req.body);
        return res.status(201).json(result);
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );
  app.get("/api/library/assets/:assetId/file", (req, res) => {
    try {
      const assetId = assertSafeIdentifier(req.params.assetId, "assetId");
      const asset = readReusableLibraryAssets(storagePaths).find((item) => item.id === assetId);
      if (!asset) return res.status(404).json({ error: "Reusable asset not found" });
      const filePath = resolveReusableLibraryAssetPath(storagePaths, assetId);
      if (!fs7.existsSync(filePath)) return res.status(404).json({ error: "Reusable asset file not found" });
      res.setHeader("Content-Type", asset.mimeType);
      res.setHeader("Content-Length", String(asset.sizeBytes));
      res.setHeader("Content-Disposition", `inline; filename="${asset.fileName}"`);
      return res.send(fs7.readFileSync(filePath));
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.delete("/api/library/assets/:assetId", (req, res) => {
    try {
      return res.json({ assets: deleteReusableLibraryAsset(storagePaths, req.params.assetId) });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.patch("/api/library/assets/:assetId", (req, res) => {
    try {
      const assets = updateReusableLibraryAssetMetadata(storagePaths, req.params.assetId, req.body ?? {});
      return res.json({ assets });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/library/export", async (_req, res) => {
    try {
      const zipBuf = await exportReusableLibraryBundle(storagePaths);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", 'attachment; filename="edumotion-assets-library.zip"');
      return res.send(zipBuf);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post(
    "/api/library/import",
    express.raw({ type: ["application/zip", "application/x-zip-compressed", "application/octet-stream"], limit: "100mb" }),
    async (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: "\u0645\u0644\u0641 \u062D\u0632\u0645\u0629 \u0627\u0644\u0645\u0643\u062A\u0628\u0629 \u0641\u0627\u0631\u063A." });
        }
        const result = await importReusableLibraryBundle(storagePaths, req.body);
        return res.status(201).json(result);
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );
  app.get("/api/projects/:projectId/share-bundle", async (req, res) => {
    try {
      const zipBuf = await exportProjectShareBundle(storagePaths, req.params.projectId);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="edumotion-project-${req.params.projectId}.zip"`);
      return res.send(zipBuf);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post(
    "/api/projects/import-bundle",
    express.raw({ type: ["application/zip", "application/x-zip-compressed", "application/octet-stream"], limit: "150mb" }),
    async (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: "\u062D\u0632\u0645\u0629 \u0627\u0644\u0645\u0634\u0631\u0648\u0639 \u0641\u0627\u0631\u063A\u0629." });
        }
        const project = await importProjectShareBundle(storagePaths, req.body);
        return res.status(201).json({ project });
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );
  app.post(
    "/api/projects/:projectId/scorm/import",
    express.raw({ type: ["application/zip", "application/x-zip-compressed", "application/octet-stream"], limit: "26mb" }),
    async (req, res) => {
      try {
        const projectId = assertSafeIdentifier(req.params.projectId, "projectId");
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          return res.status(400).json({ error: "\u0645\u0644\u0641 SCORM \u0641\u0627\u0631\u063A." });
        }
        const rawName = decodeURIComponent(String(req.headers["x-file-name"] || "course.zip"));
        const packageId = `scorm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        const targetDir = resolveConfinedPath(storagePaths.projectsDataDir, projectId, "scorm", packageId);
        const { imported } = await extractScormPackageToDir(rawName, req.body, targetDir);
        const store = readProjectsStrict(storagePaths);
        const idx = store.projects.findIndex((p) => p.id === projectId);
        if (idx === -1) return res.status(404).json({ error: "\u0627\u0644\u0645\u0634\u0631\u0648\u0639 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
        const pkgRecord = {
          id: packageId,
          fileName: imported.fileName,
          title: imported.title || imported.scormManifest?.title || rawName,
          importedAt: (/* @__PURE__ */ new Date()).toISOString(),
          manifest: imported.scormManifest,
          progress: {}
        };
        const project = store.projects[idx];
        const updatedProject = {
          ...project,
          scormPackages: [pkgRecord, ...project.scormPackages ?? []],
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        const nextProjects = [...store.projects];
        nextProjects[idx] = updatedProject;
        writeProjectsAtomic(storagePaths, { ...store, projects: nextProjects });
        return res.status(201).json({ project: updatedProject, scormPackage: pkgRecord, imported });
      } catch (error) {
        return handleStorageError(res, error);
      }
    }
  );
  app.get("/api/projects/:projectId/scorm/:packageId/content/*relPath", (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, "projectId");
      const packageId = assertSafeIdentifier(req.params.packageId, "packageId");
      const rawRel = Array.isArray(req.params.relPath) ? req.params.relPath.join("/") : String(req.params.relPath || "");
      const cleanRel = rawRel.replace(/\\/g, "/").replace(/^\/+/, "");
      if (!cleanRel || cleanRel.includes("..") || cleanRel.includes("\0")) {
        return res.status(400).send("Invalid SCORM resource path");
      }
      const pkgRoot = resolveConfinedPath(storagePaths.projectsDataDir, projectId, "scorm", packageId);
      const targetFile = resolveConfinedPath(pkgRoot, ...cleanRel.split("/").filter(Boolean));
      if (!fs7.existsSync(targetFile) || !fs7.statSync(targetFile).isFile()) {
        return res.status(404).send("SCORM resource not found");
      }
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; form-action 'none'; frame-ancestors 'self';"
      );
      if (/\.(?:html?|xhtml)$/i.test(targetFile)) {
        const html = fs7.readFileSync(targetFile, "utf8");
        const bridgeScript = `<script>(function(){
  var cmi = {'cmi.core.lesson_status':'incomplete','cmi.core.score.raw':'','cmi.core.score.min':'0','cmi.core.score.max':'100','cmi.core.lesson_location':'','cmi.suspend_data':'','cmi.core.session_time':'00:00:00','cmi.completion_status':'incomplete','cmi.success_status':'unknown','cmi.score.raw':''};
  function post(method, key, value){ try{ window.parent.postMessage({source:'edumotion-scorm-bridge',method:method,key:key,value:value,cmi:cmi},'*'); }catch(e){} }
  window.API = {
    LMSInitialize: function(){ post('LMSInitialize'); return 'true'; },
    LMSGetValue: function(k){ return cmi[k] !== undefined ? String(cmi[k]) : ''; },
    LMSSetValue: function(k,v){ cmi[k]=String(v); post('LMSSetValue',k,v); return 'true'; },
    LMSCommit: function(){ post('LMSCommit'); return 'true'; },
    LMSFinish: function(){ post('LMSFinish'); return 'true'; },
    LMSGetLastError: function(){ return '0'; },
    LMSGetErrorString: function(){ return 'No error'; },
    LMSGetDiagnostic: function(){ return ''; }
  };
  window.API_1484_11 = {
    Initialize: function(){ post('Initialize'); return 'true'; },
    GetValue: function(k){ return cmi[k] !== undefined ? String(cmi[k]) : ''; },
    SetValue: function(k,v){ cmi[k]=String(v); if(k==='cmi.completion_status')cmi['cmi.core.lesson_status']=String(v); if(k==='cmi.score.raw')cmi['cmi.core.score.raw']=String(v); post('SetValue',k,v); return 'true'; },
    Commit: function(){ post('Commit'); return 'true'; },
    Terminate: function(){ post('Terminate'); return 'true'; },
    GetLastError: function(){ return '0'; },
    GetErrorString: function(){ return 'No error'; },
    GetDiagnostic: function(){ return ''; }
  };
})();</script>`;
        const injected = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + bridgeScript) : bridgeScript + html;
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.send(injected);
      }
      return res.sendFile(targetFile);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/projects/:projectId/scorm/:packageId/progress", (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.params.projectId, "projectId");
      const packageId = assertSafeIdentifier(req.params.packageId, "packageId");
      const itemKey = String(req.body?.itemKey || "default").slice(0, 120);
      const store = readProjectsStrict(storagePaths);
      const idx = store.projects.findIndex((p) => p.id === projectId);
      if (idx === -1) return res.status(404).json({ error: "\u0627\u0644\u0645\u0634\u0631\u0648\u0639 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      const project = store.projects[idx];
      const nextPackages = (project.scormPackages ?? []).map((pkg) => {
        if (pkg.id !== packageId) return pkg;
        return {
          ...pkg,
          progress: {
            ...pkg.progress,
            [itemKey]: {
              lessonStatus: req.body?.lessonStatus || "incomplete",
              scoreRaw: typeof req.body?.scoreRaw === "string" ? req.body.scoreRaw : void 0,
              scoreMin: typeof req.body?.scoreMin === "string" ? req.body.scoreMin : void 0,
              scoreMax: typeof req.body?.scoreMax === "string" ? req.body.scoreMax : void 0,
              lessonLocation: typeof req.body?.lessonLocation === "string" ? req.body.lessonLocation : void 0,
              suspendData: typeof req.body?.suspendData === "string" ? req.body.suspendData.slice(0, 4096) : void 0,
              sessionTime: typeof req.body?.sessionTime === "string" ? req.body.sessionTime : void 0,
              updatedAt: (/* @__PURE__ */ new Date()).toISOString()
            }
          }
        };
      });
      const updatedProject = { ...project, scormPackages: nextPackages, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
      const nextProjects = [...store.projects];
      nextProjects[idx] = updatedProject;
      writeProjectsAtomic(storagePaths, { ...store, projects: nextProjects });
      return res.json({ project: updatedProject });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/characters", (_req, res) => {
    return res.json({ characters: readCustomCharacters(storagePaths) });
  });
  app.post("/api/characters", (req, res) => {
    try {
      const tpl = req.body;
      if (!tpl || !tpl.appearance) {
        return res.status(400).json({ error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u062E\u0635\u064A\u0629 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629." });
      }
      const normalized = {
        ...tpl,
        id: typeof tpl.id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(tpl.id) ? tpl.id : generateId("char")
      };
      const characters = saveCustomCharacter(storagePaths, normalized);
      return res.status(201).json({ character: normalized, characters });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.delete("/api/characters/:charId", (req, res) => {
    const characters = deleteCustomCharacter(storagePaths, req.params.charId);
    return res.json({ characters });
  });
  app.get("/api/templates", (_req, res) => {
    return res.json({ templates: readCustomTemplates(storagePaths) });
  });
  app.post("/api/templates", (req, res) => {
    try {
      const tpl = req.body;
      if (!tpl || !tpl.project) {
        return res.status(400).json({ error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0642\u0627\u0644\u0628 \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629." });
      }
      const normalized = {
        ...tpl,
        id: typeof tpl.id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(tpl.id) ? tpl.id : generateId("tpl")
      };
      const templates = saveCustomTemplate(storagePaths, normalized);
      return res.status(201).json({ template: normalized, templates });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.delete("/api/templates/:templateId", (req, res) => {
    const templates = deleteCustomTemplate(storagePaths, req.params.templateId);
    return res.json({ templates });
  });
  app.get("/api/settings", (_req, res) => {
    return res.json({ settings: readStudioSettings(storagePaths) });
  });
  app.put("/api/settings", (req, res) => {
    const settings2 = writeStudioSettings(storagePaths, req.body ?? {});
    return res.json({ settings: settings2 });
  });
  app.get("/api/diagnostics", (_req, res) => {
    const ffmpegAvailable = Boolean(resolveFfmpegExecutable());
    return res.json(collectDiagnostics(storagePaths, ffmpegAvailable));
  });
  app.get("/api/diagnostics/report", (req, res) => {
    const ffmpegAvailable = Boolean(resolveFfmpegExecutable());
    const diag = collectDiagnostics(storagePaths, ffmpegAvailable);
    const format = req.query.format === "md" ? "md" : "json";
    if (format === "md") {
      const lines = [
        `# EduMotion Studio Diagnostics Report`,
        `- Version: ${diag.studioVersion} (Schema v${diag.schemaVersion})`,
        `- Platform: ${diag.platform} (${diag.arch}), Node ${diag.nodeVersion}`,
        `- Memory: Heap ${diag.heapUsedMb} MB / RSS ${diag.memoryRssMb} MB`,
        `- FFmpeg: ${diag.ffmpegAvailable ? "Available" : "Missing"}`,
        `- Reusable Assets: ${diag.reusableAssetCount} (${Math.round(diag.reusableAssetBytes / 1024)} KB)`,
        `- Missing Media: ${diag.missingMediaCount}`,
        ``,
        `## Detected Issues (${diag.issues.length})`,
        ...diag.issues.length === 0 ? ["- No issues detected."] : diag.issues.map(
          (issue) => `### [${issue.severity.toUpperCase()}] ${issue.titleEn} / ${issue.titleAr}
- Cause: ${issue.causeEn}
- Fix: ${issue.suggestedFixEn}${issue.details ? `
- Details: ${issue.details}` : ""}`
        )
      ];
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="edumotion-diagnostics.md"');
      return res.send(lines.join("\n"));
    }
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="edumotion-diagnostics.json"');
    return res.send(JSON.stringify(diag, null, 2));
  });
  app.get("/api/storage/migrations", (_req, res) => {
    return res.json({
      schemaVersion: SCHEMA_VERSION,
      appVersion: STUDIO_VERSION,
      dataDir: storagePaths.baseDir,
      history: readMigrationHistory(storagePaths.baseDir)
    });
  });
  app.get("/api/updates/status", (_req, res) => {
    return res.json({
      supported: false,
      status: "idle",
      currentVersion: STUDIO_VERSION,
      schemaVersion: SCHEMA_VERSION,
      availableVersion: null,
      releaseDate: null,
      releaseNotes: null,
      downloadPercent: 0,
      transferredBytes: 0,
      totalBytes: 0,
      feedUrl: "",
      lastCheckedAt: null,
      errorMessage: null,
      lastBackupId: null
    });
  });
  app.get("/api/ai/status", (_req, res) => {
    return res.json({ configured: isAiConfigured() });
  });
  app.post("/api/ai/generate-lesson", async (req, res) => {
    try {
      const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
      if (!topic) {
        return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0645\u0648\u0636\u0648\u0639 \u0627\u0644\u062F\u0631\u0633." });
      }
      const draft = await generateEducationalStoryboard({
        topic,
        language: req.body?.language === "en" ? "en" : "ar",
        sceneCount: Number(req.body?.sceneCount || 4),
        gradeLevel: typeof req.body?.gradeLevel === "string" ? req.body.gradeLevel.trim() : void 0,
        sourceText: typeof req.body?.sourceText === "string" ? req.body.sourceText : void 0
      });
      return res.json(draft);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/ai/director-plan", async (req, res) => {
    try {
      const idea = typeof req.body?.idea === "string" ? req.body.idea.trim() : "";
      if (!idea) {
        return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0641\u0643\u0631\u0629 \u0627\u0644\u062F\u0631\u0633 \u0623\u0648 \u0627\u0644\u0641\u064A\u062F\u064A\u0648." });
      }
      const plan = await generateDirectorProductionPlan({
        idea,
        language: req.body?.language === "en" ? "en" : "ar",
        gradeLevel: typeof req.body?.gradeLevel === "string" ? req.body.gradeLevel : void 0,
        subject: typeof req.body?.subject === "string" ? req.body.subject : void 0,
        aspectRatio: req.body?.aspectRatio,
        sceneCount: Number(req.body?.sceneCount || 4)
      });
      return res.json(plan);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/ai/script-to-animation", async (req, res) => {
    try {
      const script = typeof req.body?.script === "string" ? req.body.script.trim() : "";
      if (!script) {
        return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0644\u0633\u064A\u0646\u0627\u0631\u064A\u0648 \u0623\u0648 \u0648\u0635\u0641 \u0627\u0644\u0645\u0634\u0627\u0647\u062F." });
      }
      const plan = await convertScriptToAnimation({
        script,
        language: req.body?.language === "en" ? "en" : "ar"
      });
      return res.json(plan);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/ai/generate-character", async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
      if (!prompt) {
        return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0648\u0635\u0641 \u0627\u0644\u0634\u062E\u0635\u064A\u0629 \u0627\u0644\u0645\u0637\u0644\u0648\u0628\u0629." });
      }
      const blueprint = await generateCharacterBlueprint({
        prompt,
        language: req.body?.language === "en" ? "en" : "ar"
      });
      return res.json(blueprint);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/ai/generate-quiz", async (req, res) => {
    try {
      const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
      const lessonText = typeof req.body?.lessonText === "string" ? req.body.lessonText : "";
      if (!topic && !lessonText.trim()) {
        return res.status(400).json({ error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0645\u0648\u0636\u0648\u0639 \u0623\u0648 \u0646\u0635 \u0627\u0644\u062F\u0631\u0633 \u0644\u062A\u0648\u0644\u064A\u062F \u0627\u0644\u0623\u0633\u0626\u0644\u0629." });
      }
      const items = await generateEducationalQuiz({
        topic: topic || "\u0627\u0644\u062F\u0631\u0633 \u0627\u0644\u062A\u0639\u0644\u064A\u0645\u064A",
        lessonText,
        questionCount: Number(req.body?.questionCount || 4),
        language: req.body?.language === "en" ? "en" : "ar"
      });
      return res.json({ items });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/ai/regenerate-scene", async (req, res) => {
    try {
      const result = await regenerateSingleScene({
        projectTitle: String(req.body?.projectTitle || ""),
        sceneTitle: String(req.body?.sceneTitle || ""),
        narrationText: String(req.body?.narrationText || ""),
        instruction: String(req.body?.instruction || ""),
        language: req.body?.language === "en" ? "en" : "ar"
      });
      return res.json(result);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/ai/review-quality", async (req, res) => {
    try {
      const projectTitle = String(req.body?.projectTitle || "");
      const scenesSummary = Array.isArray(req.body?.scenesSummary) ? req.body.scenesSummary : [];
      const review = await reviewLessonQualityAi({
        projectTitle,
        scenesSummary,
        language: req.body?.language === "en" ? "en" : "ar"
      });
      return res.json(review);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/ai/enhance-scene", async (req, res) => {
    try {
      const sceneTitle = typeof req.body?.sceneTitle === "string" ? req.body.sceneTitle : "";
      const narrationText = typeof req.body?.narrationText === "string" ? req.body.narrationText : "";
      const result = await enhanceSceneContent({
        sceneTitle,
        narrationText,
        language: req.body?.language === "en" ? "en" : "ar"
      });
      return res.json(result);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/ai/tts", async (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.body?.projectId, "projectId");
      const sceneId = assertSafeIdentifier(req.body?.sceneId, "sceneId");
      const text = typeof req.body?.text === "string" ? req.body.text : "";
      const language = req.body?.language === "en" ? "en" : "ar";
      const voiceName = typeof req.body?.voiceName === "string" ? req.body.voiceName : "Kore";
      const speech = await generateSpeechVoiceover({ text, language, voiceName });
      const durationSec = await audioDurationSec(speech.buffer, speech.mimeType, resolveFfmpegExecutable());
      const saved = saveSceneAudioFile(
        storagePaths,
        projectId,
        sceneId,
        speech.mimeType,
        durationSec,
        speech.buffer,
        "tts"
      );
      return res.json(saved);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/ocr/local", async (req, res) => {
    try {
      const imageBase64 = typeof req.body?.imageBase64 === "string" ? req.body.imageBase64 : "";
      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "").trim();
      if (!cleanBase64) return res.status(400).json({ error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0637\u0644\u0648\u0628\u0629 \u0644\u0644\u0640 OCR \u0627\u0644\u0645\u062D\u0644\u064A." });
      const lang = req.body?.language === "en" ? "eng" : "ara+eng";
      const { execFileSync } = await import("node:child_process");
      const tmpDir = fs7.mkdtempSync(path7.join(os3.tmpdir(), "edumotion-ocr-"));
      const imgPath = path7.join(tmpDir, "page.png");
      try {
        fs7.writeFileSync(imgPath, Buffer.from(cleanBase64, "base64"));
        const text = execFileSync("tesseract", [imgPath, "stdout", "-l", lang], {
          encoding: "utf8",
          timeout: 3e4,
          maxBuffer: 4 * 1024 * 1024
        }).trim();
        return res.json({
          extractedText: text,
          equations: [],
          tables: [],
          confidenceLevel: text.length > 20 ? "medium" : "low",
          uncertainSpans: [],
          reviewedByUser: false,
          source: "local-tesseract"
        });
      } catch (err) {
        return res.status(503).json({
          error: "\u0645\u062D\u0631\u0643 Tesseract OCR \u0627\u0644\u0645\u062D\u0644\u064A \u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u062C\u0647\u0627\u0632 \u0623\u0648 \u062A\u0639\u0630\u0631 \u062A\u0634\u063A\u064A\u0644\u0647. \u064A\u0645\u0643\u0646\u0643 \u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0645\u0632\u0648\u062F \u0627\u0644\u0631\u0624\u064A\u0629 \u0627\u0644\u0633\u062D\u0627\u0628\u064A \u0623\u0648 \u0627\u0644\u062A\u062D\u0631\u064A\u0631 \u0627\u0644\u064A\u062F\u0648\u064A.",
          detail: err instanceof Error ? err.message : String(err)
        });
      } finally {
        fs7.rmSync(tmpDir, { recursive: true, force: true });
      }
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/ocr/extract", async (req, res) => {
    try {
      const imageBase64 = typeof req.body?.imageBase64 === "string" ? req.body.imageBase64 : "";
      const mimeType = typeof req.body?.mimeType === "string" ? req.body.mimeType : "image/png";
      const language = req.body?.language === "en" ? "en" : "ar";
      const result = await extractOcrFromImage({ imageBase64, mimeType, language });
      return res.json(result);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/ai/workbook-tutor", async (req, res) => {
    try {
      const rawAction = String(req.body?.action || "explain");
      const action = rawAction === "summarize" || rawAction === "solve_steps" || rawAction === "generate_questions" || rawAction === "compare_attempt" ? rawAction : "explain";
      const result = await runWorkbookStudyTutor({
        action,
        pageNumber: Math.max(1, Math.round(Number(req.body?.pageNumber || 1))),
        sourceExcerpt: typeof req.body?.sourceExcerpt === "string" ? req.body.sourceExcerpt : "",
        userAttempt: typeof req.body?.userAttempt === "string" ? req.body.userAttempt : void 0,
        language: req.body?.language === "en" ? "en" : "ar"
      });
      return res.json(result);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/export/capabilities", (_req, res) => {
    const ffmpegBin = resolveFfmpegExecutable();
    return res.json({ ffmpegAvailable: Boolean(ffmpegBin), ffmpegPath: ffmpegBin });
  });
  app.post("/api/export/mp4/start", async (req, res) => {
    try {
      const projectId = assertSafeIdentifier(req.body?.projectId, "projectId");
      const { width, height, fps, totalFrames } = validateExportSettings(req.body);
      const store = readProjectsStrict(storagePaths);
      const project = store.projects.find((p) => p.id === projectId);
      if (!project) {
        return res.status(404).json({ error: "\u0627\u0644\u0645\u0634\u0631\u0648\u0639 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      }
      const audioTracks = [];
      let cursorSec = 0;
      let hasVoiceover = false;
      for (const scene of project.scenes) {
        const scDur = sanitizeDuration(scene.durationSec);
        if (scene.audio) {
          hasVoiceover = true;
          const audioPath = resolveRecordingPath(storagePaths, project.id, scene.audio.fileName);
          audioTracks.push({
            filePath: audioPath,
            startSec: cursorSec + Math.max(0, scene.audioStartOffsetSec ?? 0),
            volume: scene.audioVolume ?? 1,
            fadeInSec: scene.audioFadeInSec ?? 0,
            fadeOutSec: scene.audioFadeOutSec ?? 0,
            durationSec: scene.audio.durationSec
          });
        }
        for (const element of scene.elements ?? []) {
          if (element.type !== "video" || !element.assetFileName || (element.videoVolume ?? 1) <= 0) continue;
          try {
            const videoPath = resolveMediaPath(storagePaths, project.id, element.assetFileName);
            if (await probeAudioStream(videoPath)) {
              audioTracks.push({
                filePath: videoPath,
                startSec: cursorSec + Math.max(0, element.startTimeSec ?? 0),
                sourceStartSec: Math.max(0, element.videoSourceStartSec ?? 0),
                playbackRate: Math.max(0.25, Math.min(3, element.videoPlaybackRate ?? 1)),
                durationSec: Math.max(0.05, Math.min(element.durationSec ?? scDur, Math.max(0.05, scDur - Math.max(0, element.startTimeSec ?? 0)))),
                volume: Math.max(0, Math.min(2, element.videoVolume ?? 1))
              });
            }
          } catch {
          }
        }
        for (const sfx of scene.sfxClips ?? []) {
          try {
            const sfxPath = resolveMediaPath(storagePaths, project.id, sfx.fileName);
            audioTracks.push({
              filePath: sfxPath,
              startSec: cursorSec + Math.max(0, sfx.startSec),
              volume: sfx.volume ?? 0.7
            });
          } catch {
          }
        }
        cursorSec += scDur;
      }
      if (project.backgroundMusic?.fileName) {
        try {
          const musicPath = resolveMediaPath(
            storagePaths,
            project.id,
            project.backgroundMusic.fileName
          );
          const baseVol = project.backgroundMusic.volume ?? 0.35;
          const effectiveVol = hasVoiceover && project.backgroundMusic.duckingDuringVoice ? baseVol * 0.45 : baseVol;
          audioTracks.push({
            filePath: musicPath,
            startSec: 0,
            volume: effectiveVol,
            fadeInSec: project.backgroundMusic.fadeInSec ?? 0.8,
            fadeOutSec: project.backgroundMusic.fadeOutSec ?? 1.2,
            loop: true,
            totalDurationSec: Math.max(1, cursorSec)
          });
        } catch {
        }
      }
      const job = createExportJob({ width, height, fps, totalFrames, audioTracks });
      return res.json({ jobId: job.jobId });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/export/mp4/:jobId/finish", async (req, res) => {
    try {
      const jobId = assertSafeIdentifier(req.params.jobId, "jobId");
      const job = await runFfmpegEncode(jobId);
      return res.json({
        status: job.status,
        encodeProgressPct: job.encodeProgressPct,
        downloadUrl: `/api/export/mp4/${encodeURIComponent(jobId)}/download`
      });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/export/mp4/:jobId/status", (req, res) => {
    try {
      const jobId = assertSafeIdentifier(req.params.jobId, "jobId");
      const job = getExportJob(jobId);
      if (!job) return res.status(404).json({ error: "Job not found" });
      return res.json({
        status: job.status,
        encodeProgressPct: job.encodeProgressPct,
        receivedFrames: job.receivedFrames,
        error: job.error
      });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/export/mp4/:jobId/download", (req, res) => {
    try {
      const jobId = assertSafeIdentifier(req.params.jobId, "jobId");
      const job = getExportJob(jobId);
      if (!job || !fs7.existsSync(job.outputFile)) {
        return res.status(404).json({ error: "\u0645\u0644\u0641 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u063A\u064A\u0631 \u0645\u062A\u0627\u062D." });
      }
      const titleParam = typeof req.query.title === "string" ? req.query.title : "edumotion-video";
      const filename = encodeURIComponent(makeSafeExportFilename(titleParam, "mp4"));
      res.setHeader("Content-Type", "video/mp4");
      res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${filename}`);
      return res.sendFile(job.outputFile, () => {
        setTimeout(() => cleanupExportJob(jobId), 3e4);
      });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.delete("/api/export/mp4/:jobId", (req, res) => {
    try {
      const jobId = assertSafeIdentifier(req.params.jobId, "jobId");
      cleanupExportJob(jobId);
      return res.json({ cleaned: true });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/storage/status", (_req, res) => {
    try {
      const status = getStorageStatus(storagePaths);
      return res.json(status);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/storage/restore-backup", (_req, res) => {
    try {
      const restored = restoreFromBackup(storagePaths);
      const status = getStorageStatus(storagePaths);
      return res.json({ projects: restored.projects, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.post("/api/storage/reset-clean", (_req, res) => {
    try {
      const clean = resetCleanStorage(storagePaths);
      const status = getStorageStatus(storagePaths);
      return res.json({ projects: clean.projects, status });
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/storage/corrupted-download", (_req, res) => {
    try {
      if (!fs7.existsSync(storagePaths.projectsFile)) {
        return res.status(404).json({ error: "\u0644\u0627 \u064A\u0648\u062C\u062F \u0645\u0644\u0641 \u0628\u064A\u0627\u0646\u0627\u062A \u062D\u0627\u0644\u064A." });
      }
      const raw = fs7.readFileSync(storagePaths.projectsFile, "utf8");
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="projects-corrupted.json"');
      return res.send(raw);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  app.get("/api/studio/download-source-zip", async (_req, res) => {
    try {
      const rootDir = process.env.EDUMOTION_PROJECT_ROOT ? path7.resolve(process.env.EDUMOTION_PROJECT_ROOT) : process.cwd();
      const { buffer } = await buildSourceArchiveZipBuffer(rootDir);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="EduMotion-Studio-${STUDIO_VERSION}-Complete.zip"`
      );
      res.setHeader("Content-Length", String(buffer.length));
      return res.send(buffer);
    } catch (error) {
      return handleStorageError(res, error);
    }
  });
  if (process.env.NODE_ENV === "production") {
    const distDir = process.env.EDUMOTION_DIST_DIR ? path7.resolve(process.env.EDUMOTION_DIST_DIR) : path7.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path7.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  }
  app.listen(PORT, HOST, () => {
    console.log(`EduMotion Studio server running on http://localhost:${PORT}`);
  });
}
startServer();
