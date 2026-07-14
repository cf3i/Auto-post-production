# Output contract guidance

The command supplies the authoritative JSON Schema. Follow it exactly.

## Batch

- Return the requested number of unique `masterPresetIds` in ranked order for this image.
- Return exactly the requested number of Codex `variants`.
- Write `sceneAnalysis` and all human-readable strings in Simplified Chinese.
- Keep ids in lowercase English kebab-case.

## Image specificity

Make each `intent` name at least one visible feature or region from the attached photograph. Make each plan `summary` state what the adjustment protects, corrects, or emphasizes in this image. Avoid generic text that could describe any photograph.

## Local adjustments

An empty `localAdjustments` array means the variant is intentionally global. Otherwise, every spot needs a clear Chinese name and reason, valid normalized geometry, and a restrained adjustment. Vary local work by actual need, not random coordinates.

## Diversity audit

Treat two plans as insufficiently different if they share the same base preset and nearly the same white balance, contrast, saturation, and local-mask intent. Replace the weaker one.
