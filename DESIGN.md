# ScanFuzz website

The site is a visual introduction to a developer tool. The first screen invites visitors to turn an illustration in 3D, the second shows how a reference swap works, and the third provides the local test command. Only the command runs ScanFuzz.

## Visual language

- Use DM Sans for actions and factual text. Reserve Instrument Serif italic for the second phrase of a display headline.
- Set dark ink (#0b1529) and cobalt (#174bd3) on a pale, daylight-blue field. Invert the field in the demo. Pair every change of status color with text.
- Keep the desktop intro and object side by side. Center and stack them on mobile, preserving touch controls. The model must never intercept taps on navigation or actions.
- Motion belongs to the model and the relationship between the masks and their source images. Use GSAP to animate the physical separation of the layers, the material transition to points, and the connection paths. Support keyboard rotation and reduced motion.

## Implementation

Serve docs as a static root. No build step is needed. The model uses an orthographic camera, a custom view-space material and packed geometry. It renders on demand. The static glass illustration is the fallback if WebGL isn't available. It is generated artwork and is separate from the 3D geometry and the four DICOM test files.

## Credits

The 3D mesh derives from [Brain AS.stl](https://commons.wikimedia.org/wiki/File:Brain_AS.stl) by AgnieszkaStarostecka under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It was voxelized, smoothed, simplified, divided into four capped layers and packed with occlusion and normals for display. It is illustrative only.

The [Orbit Hero](https://21st.dev/@floodesign/components/orbit-cards-hero) and [Liquid Glass Tab Bar](https://21st.dev/@floodesign/components/liquid-glass-tab-bar) on 21st.dev informed the type and controls. Both were implemented independently for this static site.

The vendor directory contains a browser bundle of Three.js 0.188.0 and GSAP 3.15.1. The Three.js MIT notice is included alongside the bundle. GSAP keeps its [standard license](https://gsap.com/standard-license/) notice. Both font licenses ship alongside their font files.
