---
name: lumen-read-photo
description: Analyze one attached still photograph into a factual, image-specific grading brief. Use when LUMEN or Codex must inspect a JPEG, PNG, TIFF, or RAW preview before choosing color, tone, white balance, presets, or local adjustments.
---

# Read a photograph for grading

Inspect the attached image itself. Build the grading brief before proposing a look.

## Workflow

1. Read [references/scene-brief.md](references/scene-brief.md).
2. Identify only visible facts: subject placement, lighting, tonal distribution, dominant and accent colors, likely skin, and distracting regions.
3. Separate technical needs from creative opportunities.
4. Record spatial observations using normalized image coordinates: left/top is `0,0`; right/bottom is `1,1`.
5. Keep uncertain observations explicitly uncertain. Never invent camera, lens, film stock, location, identity, or shooting intent.
6. Pass the brief to the grading step. Do not output prose outside the requested schema.

## Guardrails

- Describe a correction in relation to a visible region, not as a generic preference.
- Protect meaningful mixed lighting instead of automatically neutralizing every color cast.
- Treat skin as skin only when a person and visible skin are reasonably clear.
- Do not recommend cropping, object removal, retouching, denoising, sharpening, or content changes.
