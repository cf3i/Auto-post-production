# Authored style presets

These profiles are original RawTherapee configurations based on broadly
documented visual characteristics. They do not reproduce an artist's complete
process, copy a commercial preset, or claim endorsement by the named artist or
estate. Lighting, production design, film stock, printing, lenses, and subject
matter remain essential parts of the referenced work and cannot be recreated by
a global color profile alone.

## `doyle-neon`

Dreamy neon color with cyan-green shadows, warm orange-red highlights, dense
blacks, and strong color separation. The BFI describes Christopher Doyle and
Wong Kar-wai's *Chungking Express* collaboration as a signature
"dreamy neon-drenched style". Criterion's discussion of *In the Mood for Love*
also emphasizes recurring saturated red and green.

- https://www.bfi.org.uk/interviews/christopher-doyle-shooting-chungking-express
- https://www.criterion.com/current/posts/7976-notes-on-in-the-mood-for-love

## `eggleston-dye`

High chroma, forceful reds and yellows, luminous highlights, and rich blacks.
The intent comes from William Eggleston's use of dye-transfer printing, a process
museum sources describe as saturated, vivid, and closely associated with his
transformation of everyday color.

- https://www.philamuseum.org/collection/object/137288
- https://www.moma.org/collection/works/51482

## `leiter-rain`

Muted painterly color, soft contrast, lifted blacks, cool haze, and restrained
warm accents. The Saul Leiter Foundation explicitly describes his masterful use
of a muted palette and a quieter, more mysterious New York.

- https://www.saulleiterfoundation.org/biography
- https://courier.unesco.org/en/articles/saul-leiter-master-colour

## `crewdson-twilight`

Cool twilight ambience against warmer practical light, controlled saturation,
and a cinematic tonal curve. Gagosian describes Gregory Crewdson's *Twilight*
photographs as elaborately staged color work with highly orchestrated cinematic
lighting and effects.

- https://gagosian.com/exhibitions/2002/gregory-crewdson-twilight/

## `fanho-noir`

Graphic monochrome with deep shadows, bright geometric highlights, and a
red/orange-weighted channel mix that keeps skin and warm architecture luminous.
The SFO Museum's *Hong Kong Yesterday* gallery documents Fan Ho's layered
black-and-white Hong Kong photography.

- https://www.sfomuseum.org/exhibitions/fan-ho-hong-kong-yesterday-1950s-1960s/gallery

## `moriyama-grit`

Rough, forceful monochrome with crushed blacks and aggressive tonal contrast.
MoMA describes the grainy, high-contrast character of Moriyama's work and its
association with *are-bure-boke*: rough, blurry, and out of focus.

- https://www.moma.org/momaorg/shared/pdfs/docs/support/mg_fall_2019.pdf
- https://www.moma.org/artists/4099

## `webb-sun`

Intense layered color with deep shadows, warm sunlight, and strong separation
between reds, yellows, and blues. Magnum describes Alex Webb's photographs as
complex and vibrant, with bold color, golden light, and deep crossing shadows.

- https://www.magnumphotos.com/event/photographers/alex-webb/
- https://store.magnumphotos.com/pages/emotions-of-the-sun-collection

## `ghirri-pastel`

Subdued pastel color, gentle contrast, lifted blacks, and quiet daylight.
Museum Folkwang describes Luigi Ghirri's small matt prints as characterized by
subdued colors and an exceptional sense of color, space, and light.

- https://www.museum-folkwang.de/en/exhibition/luigi-ghirri
- https://fondazioneluigighirri.it/en/artist/biography

## Hybrid behavior

The style PP3 owns the creative tone and RGB curves. Codex receives the image
and the locked preset name, then returns bounded corrective settings for
exposure, brightness, contrast, saturation, highlight/shadow compression, black
level, and white balance. RawTherapee applies the style first and the correction
second, so the authored RGB curves and monochrome channel mix remain intact.
