# Architecture decision: delegate rendering to RawTherapee

## Decision

RawTherapee is the first rendering engine. Codex is a planner, not a pixel
processor. It returns an engine-neutral JSON document, which the RawTherapee
adapter validates and converts to a partial PP3 profile.

```text
image -> Codex -> AdjustmentPlan -> PP3 adapter -> rawtherapee-cli -> image
```

The primary product path is a selection gallery rather than a single automatic
answer:

```text
one image
  -> five deterministic master-inspired previews
  -> one Codex call returning 2-12 distinct plans
  -> concurrent preview rendering
  -> manifest.json + 10-20 cards
  -> user selects one card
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
- Only the engine adapter knows RawTherapee parameter names.
- Every automatic plan is persisted next to the rendered output.
- Hybrid plans must return the exact preset locked by the caller.
- Rendering happens in a child process with an argument array, never a shell.

## Why not a custom color engine

RawTherapee already supplies RAW development, exposure, white balance, curves,
highlight recovery, color management, local adjustments, and high-bit-depth
output. Reimplementing those operations would add substantial color-science
and compatibility work without differentiating the product.

## Masking roadmap

The first milestone uses global RawTherapee adjustments. Semantic masks are a
separate engine capability, not an LLM output format. When subject, person, or
sky masks become part of the product, add a darktable adapter and pass external
PNG/PFM masks through darktable's external raster-mask module. Keep the
`AdjustmentPlan` independent of both PP3 and darktable XMP.

## Licensing boundary

RawTherapee is an external executable and is not copied into this repository.
Packaging or distributing RawTherapee with a product requires a separate GPL
compliance review. The application supports an explicit `RAWTHERAPEE_CLI` path
so deployments may manage the executable independently.
