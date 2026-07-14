# Product flow: one image, many choices

## User experience

1. The user supplies one image.
2. The interface keeps the original visible as the comparison reference.
3. Four versatile deterministic previews render immediately while Codex plans
   the image-specific set. Every completed preview is published to the UI.
4. The backend ultimately returns 10–20 color-graded previews, 16 by default.
5. Half the cards are selected from twelve deterministic master-inspired
   presets. The other half are image-specific Codex proposals with meaningfully
   different intentions and optional local RT-spot masks.
6. The user can shortlist candidates and compare the latest two side by side.
7. The user can derive four fast local refinements from a promising direction.
8. The backend replays the selected recipe against the original at full
   resolution and returns the final JPEG.

Candidate cards are previews, not final exports. This prevents a 40–60 MP input
from being rendered and stored twenty times at full resolution before the user
has chosen a direction.

## Gallery manifest

`npm run variants` writes `manifest.json` next to the previews. Important fields:

```json
{
  "source": { "name": "input.jpg", "image": "original.jpg" },
  "count": 16,
  "groups": { "masterPresetCount": 8, "codexCount": 8, "refinementCount": 0, "masterLibraryCount": 12 },
  "sceneAnalysis": {
    "scene": "...",
    "lighting": "...",
    "palette": "...",
    "tonalRisks": "...",
    "localOpportunities": ["..."]
  },
  "previewMaxDimension": 1600,
  "variants": [
    {
      "id": "master-doyle-neon",
      "kind": "master-preset",
      "title": "Doyle Neon",
      "intent": "...",
      "creativeAxis": null,
      "preset": "doyle-neon",
      "image": "01-master-doyle-neon.jpg",
      "plan": null,
      "maskCount": 0
    },
    {
      "id": "codex-amber-rain-memory",
      "kind": "codex",
      "title": "Amber Rain Memory",
      "intent": "...",
      "creativeAxis": "warm",
      "preset": "warm",
      "image": "08-codex-amber-rain-memory.jpg",
      "plan": "08-codex-amber-rain-memory.jpg.plan.json",
      "maskCount": 2
    }
  ]
}
```

The UI only needs `title`, `intent`, `image`, `kind`, and `id`. It should send
the chosen `id` back to the selection endpoint or `select` command. It should
not accept arbitrary PP3 paths or adjustment values from the browser.

## Performance behavior

- Codex sees the input once and returns all of its proposals in one structured
  response.
- Four classic directions render concurrently with Codex planning, so time to
  first choice is bounded by local rendering rather than LLM latency.
- The renderer processes three previews concurrently by default.
- Preview long edge defaults to 1600 pixels and never upscales a smaller input.
- Only the chosen recipe receives a full-resolution render.
- Every Codex plan remains bounded by the same JSON Schema and runtime validator
  as single-image automatic mode.
- Every Codex proposal owns a unique creative axis so the contact sheet cannot
  fill with parameter-level duplicates.
- Job state and partial manifests are persisted to `job.json`; recent work can
  recover after a page or service restart.

## Local masks

Each Codex plan may include up to three normalized ellipse or rectangle masks.
The manifest exposes only `maskCount`; exact geometry stays in the validated,
server-side plan file. Selection export replays that same plan at full
resolution. The current masks use RawTherapee RT-spots and are deliberately not
presented as semantic segmentation.
