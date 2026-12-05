# EduMotion Studio 1.0.1

EduMotion Studio is a desktop-oriented educational authoring application built with React, TypeScript, a local Node.js/Express service, and Electron. It is designed to remain manual-first: core authoring workflows do not require an AI provider or an internet connection.

## Current release status

This source tree targets **v1.0.1**. Automated TypeScript checks, unit/integration tests, the desktop build, and the post-build smoke test are run by the release verification script. The local Windows installer was installed in an isolated temporary profile, and application startup plus project persistence across restarts were verified through the local API. An interactive GUI workflow and an upgrade from an older installed build have not yet been verified.

SCORM imports verify archive CRCs, reject traversal paths and symlinks, detect duplicate paths, enforce unpacked-size limits, and validate SCO launch resources without executing content during import.

See:
- `FEATURE_AUDIT_AND_ARCHITECTURE.md` — architecture and feature audit.
- `TEST-REPORT-0.8.0-AR.md` — verified checks and test limitations.
- `KNOWN-LIMITATIONS-AR.md` — known functional and environment limitations.
- `docs/README-AR.md` — Arabic project overview and quick start.
- `docs/INSTALLATION-GUIDE-AR.md` — Windows build and installation guide.

## Requirements

- Node.js `>=22.12.0`
- npm `10.9.x` (the package manager version is pinned in `package.json`)
- Windows 10/11 x64 for producing and validating the Windows installer

## Development

From the project root:

```powershell
npm install
npm run dev
```

## Validation and build

Install and run the complete release checks in order:

```powershell
npm install --no-audit --no-fund
npm run audit:release
npm run typecheck
npm run electron:typecheck
npm test
npm run build:desktop
node scripts/smoke-test-build.mjs
```

On Windows, `npm run release:win` runs those checks, builds the desktop app once, smoke-tests it, packages the NSIS installer, and writes/verifies `release/SHA256SUMS.txt`. It does not remove application user data. The installer output is `release/EduMotion Studio Setup.exe`.

## AI providers

AI is optional. Configure providers from the application's provider settings. Cloud providers require their own valid credentials and may charge for usage. Ollama can provide supported local text/vision tasks after Ollama and a suitable model have been installed. Provider pricing, free tiers, quotas, and model availability can change; verify them with each provider before use. Never commit API keys or `.env` files.

## Data safety

Project data is stored separately from the installation directory in the application's user-data location. Keep backups before upgrades and do not delete the user-data directory when uninstalling unless permanent data removal is intended.
