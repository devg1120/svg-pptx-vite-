# Infographic·Schematic Evaluation Results — 2026-09-21

## Scope

[`examples/evaluation-cases.json`](../examples/evaluation-cases.json)Defined in 10bill(s) SVGEach one-page editable PPTXIt was converted to . All cases are 960×540, NanumGothic Regular Fixed file, LibreOffice A development correction profile was used. Original SVG is  Chromium 149, PPTX is  LibreOffice As an auxiliary renderer 960×540 PNGCreate and find pixel differences 0.5% The comparison was made based on this.

This execution is based on actual Microsoft PowerPoint Does not include rendering or manual editing verification.

## Result

| PRACTICE | Edit shape | Text Box | Pixel difference | Judgment  |
| --- | ---: | ---: | ---: | --- |
| `shape-catalog` | 18 | 17 | 0.346% | Passed |
| `process-flow` | 25 | 23 | 0.421% | Passed |
| `timeline` | 17 | 22 | 0.376% | Passed |
| `cycle-loop` | 15 | 12 | 0.250% | Passed |
| `architecture` | 21 | 17 | 0.307% | Passed |
| `decision-flowchart` | 19 | 14 | 0.376% | Passed |
| `network-topology` | 22 | 16 | 0.280% | Passed |
| `funnel-stages` | 7 | 14 | 0.331% | Passed |
| `layered-stack` | 16 | 12 | 0.273% | Passed |
| `data-flow-ribbons` | 15 | 13 | 0.268% | Passed |
| Total/Average | 175 | 160 | Average 0.323% | 10/10 Passed |

The biggest difference is `process-flow`of 0.421%, The minimum difference is `cycle-loop`of 0.250%It was as if all the outcomes were predetermined. 0.5% It falls within the secondary criteria. Input of structure conversion results and visual harness results SVG SHA-256 and PPTX SHA-256Degree 10All the dogs matched..

## Issues found during visual inspection and corrections

Even in the draft that passed the automatic pixel criteria, the following layout issues were observed..

- `process-flow`: marker The endpoint is inside the next box, and the arrowhead is covered. The endpoint has been moved to the space between the boxes..
- `timeline`: milestone stemIt penetrated this label area.. stemI reduced it to draw only up to just before the label..
- `decision-flowchart`: The exception path `PPTX Create` It went across the text. It was routed below the box..
- `shape-catalog`: The translucent circle and the explanatory caption overlapped. The position and size of the lower circle have been adjusted.

After revision 4Total, including dog cases 10I rendered the dog again, and they all passed. This result is for the entire diff It shows that if the quality of a diagram is judged solely based on ratios, local overlaps between lines and labels may be overlooked..

## Interpretation

Within the currently supported scope, basic shapes and polygons, quadratic/cubic/arc Route, dashed stroke, opacity, marker, Uniform transform, Korean·Representative diagram combining text with a mix of English characters 10The types were converted stably, especially the orthogonal architecture, branching flowcharts, and loops. marker, All translucent ribbon construction·The sub-screen has passed the criteria.

The following items still require separate verification..

- Windows or macOS PowerPointActual rendering and whether there is a recovery warning in
- PowerPointMove shape from·Change colour, edit text, save and reopen
- Other static fonts, bold/italic face, Longer text and multiple languages
- Hundreds·Performance with thousands of nodes and memory usage near input limits
- Not supported gradient, clip/mask/filter, image/use, `tspan`, RTLPractical application of SVGDiagnosis of rejection UX

## Reconstructed Materials

- Structural transformation: `artifacts/evaluation-build-20260921-final/`
- Visual comparison: `artifacts/evaluation-visual-20260921-final/`
- Overall view report: `artifacts/evaluation-visual-20260921-final/visual-report.json`
- Design and Assessment Criteria: [`evaluation-test-set.ko.md`](evaluation-test-set.ko.md)
