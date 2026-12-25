@AGENTS.md

# FORME
Interactive 3D fashion studio. Resume from `PROJECT_STATUS.md`, `TASKS.md`, `IMPLEMENTATION_PLAN.md`; team rules and file ownership in `docs/TEAM.md`; types in `src/contracts/index.ts`; 3D rules in `docs/ASSET_CONTRACT.md`.
- The PC has 16 GB RAM: run Blender and browsers with `node scripts/heavy.mjs gpu -- ...`, and tsc, eslint, vitest and builds with `node scripts/heavy.mjs cpu -- ...`.
- Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build`.
- Never fake progress, prices, listings, engagement or AI results. Never weaken a test to pass.
- Reference images and MakeHuman sources are not shipped (see .gitignore).
