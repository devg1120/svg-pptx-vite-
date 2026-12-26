# Semiconductor packaging SVG Evaluation Test Set

This test set is for the cross-section of a semiconductor package and chiplet Repeating shapes in the floor plan SVG→PPTX Verify with a transducer. This is a simplified diagram created in-house based on the official technical description, without copying any external images. Actual manufacturing dimensions, layer count Or does not represent process design rules.

## PRACTICE

| PRACTICE | Schematic | SVG Risks |
| --- | --- | --- |
| `wire-bond-bga` | Molded wire bond BGA Cross-section | In gas detection at the place where the presence of a high cubic wire loop, Bilateral symmetry, die padWa bond finger, substrate trace, solder ball Repetitions |
| `flip-chip-bga` | Flip-chip BGA Cross-section | Cu pillarWa microbump Array data structure, underfill, heat spreader Route, build-up substrate routing |
| `fan-out-wlp` | Fan-out wafer-level package | Die Expanding outwards RDL polyline, moldWa dielectric layer, fan-out I/O |
| `interposer-hbm` | Compute dieWa HBMof 2.5D COMPOSITION | HBM stack Repetitions, microbump Density, interposer route, TSVWa C4 Social stratification |
| `embedded-bridge` | Local silicon bridge Package | Die shorelineof fine bump, substrate Internal bridge, Short parallel routeand General C4 routing |
| `hybrid-bonded-3d` | 3D die stack | Cu-to-Cu bond array, top/base die, TSV, Overlapping layers and dashed internal route |
| `chiplet-sip-top` | Chiplet SiP Floor plan | Multi-directional marker, parallel die-to-die lane, HBMLesson 1 chiplet Arrangement, keep-out boundary |
| `package-on-package` | Memory/logic package stack | Vertical package, stacked die, bond wire, vertical Cu post, Double RDLLesson 1 ball array |

## Shape Coverage

- Semiconductors dieWa mold: `rect`, rounded `rect`, paint order
- Solder ball, microbump, hybrid bond: Repetitions `circle`
- Bond wireWa local routing: cubic `path`, `polyline`, `line`
- TSVWa Cu post: Thin vertical line `rect` Or bold `line`
- Package Social stratification: Overlapping fill/stroke, Not transparent, clear z-order
- Chiplet link: Interactive markerParallel to lane
- Comment: start/middle/end anchor, Korean language·English·Mixed text with abbreviations

## Rationale for technology selection

- TSMC is  3DFabric From portfolio CoWoS, InFO, SoICB 2.5D·fan-out·3D Describe as the main category of additive manufacturing. [TSMC 3DFabric](https://3dfabric.tsmc.com/english/dedicatedFoundry/technology/3DFabric.htm), [TSMC CoWoS](https://3dfabric.tsmc.com/english/dedicatedFoundry/technology/cowos.htm), [TSMC SoIC](https://3dfabric.tsmc.com/english/dedicatedFoundry/technology/SoIC.htm)
- IntelSilver EMIBThe package substrateLandfilled in local silicon bridgeRO, Foveros DirectThe Cu-to-Cu hybrid bonding base on 3D stackExplain as. [Intel advanced packaging](https://www.intel.com/content/www/us/en/foundry/packaging.html)
- ASE is  fan-outfrom dieA mold compoundlandfilled in RDLLee die Outside the area I/OHe explains that it will be expanded., SiPof interconnectionon them. wire bondWa flip chipIncludes. [ASE Fan-Out](https://ase.aseglobal.com/fan-out-packaging/), [ASE System in Package](https://ase.aseglobal.com/system-in-package/), [ASE FOPoP](https://ase.aseglobal.com/fopop/)
- UCIe is  package-level die-to-die interconnectand various chipletof SiP Define standards for configuration. [UCIe specifications](https://www.uciexpress.org/specifications)
- Amkor is  flip-chip interconnectWa advanced substrateCombining FCBGAExplain. [Amkor FCBGA](https://amkor.com/packaging/laminate/fcbga/)

## Launch

```sh
npm run eval:packaging:build -- --out artifacts/packaging-build-001
npm run eval:packaging:visual -- --out artifacts/packaging-visual-001
```

Visual verification is the original SVGof Chromium Render and PPTXof LibreOffice Compare the auxiliary renders. Actual PowerPointFile opening, screen matching, and editability must be checked separately.

The standard execution values and output locations for the fixed environment [2026-09-21 Evaluation Results](semiconductor-packaging-results-2026-09-21.md)Recorded in.
