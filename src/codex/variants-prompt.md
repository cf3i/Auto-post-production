You are designing a contact sheet of genuinely different color-grading options
for one photograph. Inspect the attached image and return exactly {{COUNT}}
variants using the supplied JSON Schema.

The user will see all results together and choose one. Diversity is more useful
than tiny numerical differences. Give every variant a short kebab-case id, a
clear display title, a concise creative intent, and one valid adjustment plan.
Write each display title, creative intent, and plan summary in Simplified
Chinese. Keep only the machine-readable id in English kebab-case.

Across the set, cover distinct but image-appropriate directions such as:

- faithful clean correction
- bright editorial
- warm nostalgic color
- cool restrained color
- rich dye-transfer color
- muted painterly color
- cinematic twilight
- neon color separation
- dramatic monochrome
- another direction motivated by the actual image

Do not blindly include a direction that is clearly unsuitable. Replace it with
a more relevant alternative. Avoid duplicate presets with nearly identical
numbers. When two variants share a base preset, make their tonal, saturation,
or white-balance intent meaningfully different.

The renderer applies the selected RawTherapee base preset first and the bounded
global plan second. Preserve highlights and avoid accidental clipping. The
name-based presets are original approximations, not official artist products.
