# Local RT-spot masks

LUMEN renders simple RawTherapee RT-spots. Each spot is an ellipse or rectangle whose center samples the local hue, chroma, and luminance; RawTherapee then limits the effect by spatial falloff and color similarity.

## Use a mask when

- the primary subject needs a small exposure or lightness lift without lifting the frame;
- a sky, window, lamp, or reflective patch needs localized highlight control;
- a foreground or edge needs restrained darkening to restore hierarchy;
- a colored light or material benefits from local chroma shaping.

## Do not use a mask when

- the target cannot be placed confidently;
- the desired change is genuinely global;
- a geometric spot would cut across the subject with an obvious halo;
- the effect would require hair-, object-, or horizon-accurate segmentation.

## Placement

- Use normalized coordinates in `[0, 1]`.
- Place the center well inside the intended target because it supplies RawTherapee's color/luminance reference.
- Use `ellipse` for a face, person, pool of light, or isolated object.
- Use `rectangle` for broad sky, wall, foreground, or edge regions.
- Prefer width/height slightly larger than the target and feather from `0.45` to `0.85`.
- Use scope `15`–`35` for color-selective action, `36`–`65` for normal work, and higher values only for broad spatial action.

## Strength

- Keep local exposure within about `±0.45 EV` for ordinary work.
- Keep local lightness, contrast, and chroma subtle enough to avoid a visible halo.
- Use no more than three spots per variant. Zero is valid.
- Across a normal batch, include masked variants when the image offers clear local opportunities; do not add empty gestures merely to satisfy a quota.

RawTherapee documentation: https://rawpedia.rawtherapee.com/Local_Lab_Controls
