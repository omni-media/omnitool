# Animation (kind 7)

Attach with an item’s `animationIds`. Visual items support `opacity` and `transform`; Audio and Clip support `gain`. Containers do not have `animationIds`.

```json
{
  "id": "00000000000000000000000000000030",
  "kind": 7,
  "anims": {
    "gain": {"terp": "linear", "track": [[0, 0], [500, 1], [2000, 1]]},
    "opacity": {"terp": "linear", "track": [[0, 0], [500, 1], [2000, 1]]},
    "transform": {
      "terp": "linear",
      "track": {
        "position": {"x": [[0, 0], [2000, 200]], "y": []},
        "scale": {"x": [], "y": []},
        "rotation": []
      }
    }
  }
}
```

Each keyframe is `[timeMs, value]` in the owning item's local clock, independent of its media `start`. Author ascending times with no duplicate times per channel. Opacity normally ranges from 0 to 1. Transform units match Spatial: pixels, scale multipliers, degrees. Include all five transform channel arrays; leave channels empty to preserve their existing values.

`terp` is one of `linear`, `ease`, `easeIn`, `easeOut`, `bounce`, `catmullRom`. All properties are optional within `anims`. Optional `enabled: false` bypasses the Animation.

All animation tracks clamp/hold their first and last keyframe values outside their keyframe range (so a single keyframe sets a constant value and ending below 1 stays there).

By default (`additive` omitted or `false`), transform and opacity keyframes are absolute and replace the underlying value. Among non-additive tracks, the last in `animationIds` wins per keyed channel; unkeyed transform channels retain their underlying values.

Set `additive: true` on a transform or opacity track to compose it onto the resolved base: position and rotation add, while scale and opacity multiply. Built-in presets set `additive: true`.

Gain animations always multiply the item’s base gain and each other, regardless of `additive`. Include return-to-`1` keyframes for temporary dips such as ducking.

When trimming or splitting animated content, preserve the intended mapping between original and new local time. Rebase keys and preserve values at edit boundaries as needed; copying `animationIds` blindly can restart animation, and changing shared keyframes changes other owners. This is separate from adjusting the source-media `start`.

Author effects such as fades or slides using these keyframes; there is no serialized preset field.
