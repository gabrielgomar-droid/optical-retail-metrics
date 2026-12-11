# Changelog

All notable public changes to this project should be documented here.

## [Unreleased]

### Added
- Store module (`tienda.html`): average ticket (sales ÷ transactions) and eye-exam conversion (exams with sale ÷ exams, same cohort, declared window), weighted totals, "not measured" kept apart from zero, 24 logic tests and CI step. Definitions in `docs/TIENDA.md`.
- OSS maintainer guidance in `AGENTS.md`.
- GitHub issue and pull-request templates.
- CI workflow for Node-compatible logic checks and Python syntax validation.
- GitHub Pages deployment workflow, pending repository Pages enablement.
- English-first README plus Spanish README.
- Explicit guidance for external testers and synthetic reproductions.

### Changed
- Sales accepts one local currency per file (any ISO 4217 code, e.g. MXN, COP, PEN) through the new `pais,moneda,importe` header, with no currency conversion. The previous `pais,moneda,importe_eur` header still works for EUR and keeps the SNS EUR TY measure label. Export column `importe_eur` is now `importe`.
- All four modules detect the column separator from the header: comma or semicolon (the default in Spanish-locale Excel). A header that mixes both is rejected, and schema errors now name the accepted separators. Exports stay comma-separated.
- Sales and quote periods accept any single year from 2000 to 2100 instead of only 2026; appointment coverage dates also accept later years. Appointment fiscal cuts stay fixed to 2026.
- Project positioning broadened from an optical-retail prototype to a privacy-first retail/CX metrics toolkit while retaining optical retail as the original use case.

## [0.1.0] - 2026-10-19

Initial public prototype baseline.

### Included
- NPS, appointments, sales and quote modules.
- Synthetic fixtures.
- Local static server.
- Logic and browser regression documentation.
- MIT license and privacy guidance.

> This changelog records repository changes only. Version 0.1.0 does not imply production adoption or external usage.
