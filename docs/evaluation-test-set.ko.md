# SVG Infographic·Schematic Evaluation Test Set

This test set is regression data to bridge the gap between samples that list supported features one by one and actual schematic patterns. All valid cases are 960×540 Canvas, fixed NanumGothic Use files, monochrome shapes, and editable single-line text. The conversion result is one page per case. PPTXC.

## Case Composition

| PRACTICE | Representative pattern | Mainly checked features and risks |
| --- | --- | --- |
| `shape-catalog` | Shape Catalogue | `rect`, Rounded rectangle, circle, ellipse, polygon, multi-vertex, arc, quadratic/cubic, Line Ends, dash, Transparency, drawing order |
| `process-flow` | Horizontal-stage process | Repeat box, reuse marker, Horizontal connecting line, centre alignment, multiple lines separated textMethod of placing |
| `timeline` | Timeline | Solid line and dotted line, vertical stem, Round shape milestone, Top and bottom labels, start/middle/end anchor |
| `cycle-loop` | Cycle diagram | cubic Tangent and marker Direction, rotation·Uniform scale group, central symmetry, curve bounds |
| `architecture` | Hierarchical system diagram | Orthogonality polyline/path, Quarterly bus, Layered boxes, external dependencies, cylindrical repository path |
| `decision-flowchart` | Decision-making flow chart | Oval, diamond, yes/No branch, elbow connector, retry path, dashWa marker |
| `network-topology` | Hub network | Radial lines, curved bypass links, nodes placed on lines, circles·Ellipse blending, stacking order |
| `funnel-stages` | Conversion funnel | Trapezoid polygon, Width change by step, opacity, Centre alignment, left and right baselines |
| `layered-stack` | Layer stack | Asymmetrical polygon, Translucent shadow, miter/round Boundaries, z-order, brace in the form of  cubic Route |
| `data-flow-ribbons` | Dataflow | closed cubic Ribbon, large curve bounds, Translucent flow overlap, foreground box and background path order |

Lee 10Evaluating normal conversion in dogs end-to-end It's data. Whether it silently converts unsupported input or not. `test/normalize.test.js`, `test/markers.test.js`, `test/fonts.test.js`is to be verified separately. The main rejection items are gradient/pattern, clip/mask/filter, image/use, CSS selector, `tspan`, Relative length, text rotation, non-uniformity stroke transform, `marker-mid`, RTLand unregistered glyphs.

## Execute

To perform only the structure conversion, specify a new output directory..

```sh
npm run eval:build -- --out artifacts/evaluation-build-001
```

원본 SVGThe ChromiumRender as PPTXThe LibreOffice To compare with the auxiliary renderer, do the following:.

```sh
npm run eval:visual -- --out artifacts/evaluation-visual-001
```

The overall image criteria for the visual harness are the same as for the existing regression test in terms of pixel difference. 0.5% Less than. LibreOffice The results are merely an early indication of recovery, and the actual PowerPoint It's not a ruling..

## Assessment Criteria

1. Input Contract: 10All dog cases lintmust pass through. `ARC_APPROXIMATION`Allow approximate warnings intended as "like", but on a case-by-case basis reportLeave it in.
2. Construction: PPTXopens without a recovery warning raster mediaIt shouldn't be there.. sceneof pathWa text forget PPTXEditable shapes of·Must match the number of text boxes.
3. Display: View small areas separately along with the overall pixel difference. The priority area is the text baseline., marker Endpoint, rounded corners·arc, dashed stroke, It's a translucent overlay..
4. Paranoid: PowerPointMove shape from·Perform colour changes, text modifications, and reopen after saving on representative cases. The minimum number of representative cases is `process-flow`, `architecture`, `data-flow-ribbons`C.
5. Stability: Same input·Font·Created in Settings PPTX The hash must be maintained between repeated executions. Comparisons with changed environments record differences between screen results and diagnostics rather than byte identity..

## Evaluation method

Required gate is  lint Success, rescue export Success. File opened successfully. Time diffRecord both the figures and the causes. Total diffExamples and explanations of whether the issue is solely with the text or with the path or line style, even if it exceeds the standard, diff Classify using images. Real PowerPointActions not confirmed in `PowerPoint Verified!`Not indicated as.
