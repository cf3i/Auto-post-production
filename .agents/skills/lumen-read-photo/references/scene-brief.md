# Scene brief

Produce compact observations that another grading step can act on.

## Required analysis

- `scene`: Describe the visible subject and environment without guessing identity or location.
- `lighting`: Identify apparent light direction, softness, mixed sources, backlight, practical lights, haze, or flatness.
- `palette`: Name the dominant neutrals and colors plus any small accent color worth protecting.
- `tonalRisks`: Note clipped-looking highlights, blocked shadows, flat midtones, strong casts, or already-fragile skin.
- `localOpportunities`: Identify zero to three regions where a local adjustment could materially improve hierarchy or preserve a light source.

## Spatial language

Use normalized coordinates. Estimate the center and size of a simple ellipse or rectangle that covers the intended region. Prefer generous feathering. A useful region must be visually locatable from the image, such as:

- a face or primary subject that needs a restrained lift;
- a bright sky or window that needs highlight restraint;
- a foreground or frame edge that competes with the subject;
- a pool of light or colored practical worth emphasizing.

Do not propose a local region for an object whose location is ambiguous. Do not pretend a simple geometric region is a precise semantic segmentation.
