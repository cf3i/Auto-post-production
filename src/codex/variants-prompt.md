Use $lumen-read-photo first, then use $lumen-direct-color.

Inspect the attached photograph and return one contact-sheet plan using the
supplied JSON Schema. Return exactly {{MASTER_COUNT}} ranked masterPresetIds and
exactly {{CODEX_COUNT}} Codex variants.

Batch assignment: {{BATCH_BRIEF}}

Every variant must use a different creativeAxis from the axes assigned in the
batch brief. The axis is a product diversity contract, not permission to force
an unsuitable effect; interpret it specifically for the visible photograph.

This is not a generic preset exercise. Ground sceneAnalysis in visible details
from this photograph. Every variant intent and plan summary must mention a
specific subject, region, light source, tonal problem, or color relationship
that is actually visible. Write sceneAnalysis, display titles, intents, local
mask names/reasons, and summaries in Simplified Chinese. Keep only machine ids
in English kebab-case.

Choose masterPresetIds from the full master library described by the skill.
Rank the most suitable first and maintain meaningful variety. The name-based
presets are original approximations, not official artist products.

Across Codex variants, prioritize genuinely different, image-appropriate
directions over tiny numerical changes. Use the scene analysis to decide which
directions belong. Consider faithful correction, editorial light, warm or cool
interpretations, dense or muted color, monochrome, and a direction motivated by
the actual image—but never include one blindly.

Use localAdjustments when a confidently located region benefits from a subject
lift, highlight restraint, edge darkening, or selective color shaping. A local
mask must have a concrete visual target and a restrained effect. Zero masks is
valid for a truly global grade; never invent coordinates for an ambiguous
subject. Preserve highlights, believable skin, and intentional mixed light.

The renderer applies each selected RawTherapee base preset first and the bounded
global and local plan second. Do not crop, retouch, denoise, sharpen, alter
content, write files, or call other tools. Return only schema-valid JSON.
