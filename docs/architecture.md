# Architecture decision: delegate rendering to RawTherapee

## Decision

RawTherapee is the first rendering engine. Codex is a planner, not a pixel
processor. It returns an engine-neutral JSON document, which the RawTherapee
adapter validates and converts to a partial PP3 profile.

```text
image -> repo Skills + Codex -> AdjustmentPlan -> PP3 adapter -> rawtherapee-cli -> image
```

The primary product path is a selection gallery rather than a single automatic
answer:

```text
one image
  -> four instant classic previews render in parallel with Codex planning
  -> Codex returns scene analysis, a ranked master selection, and 5-10 distinct plans
  -> the selected classic set and image-specific plans stream into a partial manifest
  -> manifest.json + 10-20 cards
  -> user selects one card
  -> optional deterministic four-way refinement around that direction
  -> full-resolution render of the exact selected recipe
```

Fixed preset mode skips Codex and sends a checked-in PP3 directly to the same
renderer. Hybrid mode locks one checked-in style profile, asks Codex only for
image-specific corrective values, and layers that partial PP3 after the style.

```text
fixed:  image -> authored PP3 -> RawTherapee -> image
auto:   image -> Codex chooses style + correction -> style PP3 + correction PP3 -> image
hybrid: image + locked style -> Codex correction -> style PP3 + correction PP3 -> image
```

## Boundaries

- Codex cannot return shell commands, code, arbitrary PP3 fields, or paths.
- The JSON Schema and runtime validator are both authoritative.
- Repository-scoped Skills live in `.agents/skills/` and are invoked explicitly.
- Only the engine adapter knows RawTherapee parameter names.
- Every automatic plan is persisted next to the rendered output.
- Hybrid plans must return the exact preset locked by the caller.
- Rendering happens in a child process with an argument array, never a shell.
- Codex and RawTherapee child processes receive cancellation signals.
- UI jobs persist atomically on disk and are restored when the local service starts.

## Why not a custom color engine

RawTherapee already supplies RAW development, exposure, white balance, curves,
highlight recovery, color management, local adjustments, and high-bit-depth
output. Reimplementing those operations would add substantial color-science
and compatibility work without differentiating the product.

## Local masking

An adjustment plan may contain up to three validated ellipse or rectangle
regions in normalized image coordinates. The adapter converts them to
RawTherapee Locallab RT-spots. RawTherapee combines spatial falloff with the
reference hue, chroma, and luminance sampled at each center, then applies local
exposure, lightness, contrast, and chroma.

These spots are intentionally restrained and replayable. They are not semantic
segmentation masks and should not be described as pixel-accurate person, hair,
or sky selections. A future segmentation engine can add a new plan version
without exposing arbitrary PP3 fields.

## Licensing boundary

RawTherapee is an external executable and is not copied into this repository.
Packaging or distributing RawTherapee with a product requires a separate GPL
compliance review. The application supports an explicit `RAWTHERAPEE_CLI` path
so deployments may manage the executable independently.
