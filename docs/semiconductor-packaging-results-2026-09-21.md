# Semiconductor packaging SVG→PPTX Evaluation Results — 2026-09-21

## Conclusion

Semiconductor Packaging Test Set 8All species editable PPTXConverted to . Original SVGof Chromium Rendering and Conversion PPTXof LibreOffice Auxiliary renderer 960×540Comparison results with, 8All types of fixed tolerances `0.5%` It was within the limit.

- Pass: 8/8
- Mean difference: 0.342%
- MIN–MAX: 0.214%–0.441%
- Editable objects: Shapes 299bill(s) + Text Box 71bill(s) = 370Units
- Package integrity: 8bill(s) PPTX Both ZIP CRC Passed inspection
- Crystallinity: Independence buildWa visual runfrom 8bill(s) PPTXof SHA-256All of these match
- Conversion error: 0bill(s)

## Results by case

| PRACTICE | Edit shape | Text | Pixel difference | Judgment  |
| --- | ---: | ---: | ---: | --- |
| `wire-bond-bga` | 36 | 7 | 0.291% | Passed |
| `flip-chip-bga` | 37 | 7 | 0.214% | Passed |
| `fan-out-wlp` | 34 | 8 | 0.328% | Passed |
| `interposer-hbm` | 49 | 10 | 0.341% | Passed |
| `embedded-bridge` | 41 | 9 | 0.441% | Passed |
| `hybrid-bonded-3d` | 32 | 9 | 0.433% | Passed |
| `chiplet-sip-top` | 34 | 14 | 0.282% | Passed |
| `package-on-package` | 36 | 7 | 0.407% | Passed |

## Verification Conditions

- Reference render: 원본 SVGIsolated ChromiumRender from
- Comparison Render: Editable PPTXThe LibreOfficeRO PDF After conversion PNG Render
- Output Size: 960×540, device scale factor 1
- Comparison settings: `threshold=0.1`, `maxDiffRatio=0.005`, `includeAA=false`
- Font Manager: Pinned to Repository NanumGothic RegularWa LibreOffice Calibration Profile
- Visual inspection: Final 8bill(s) PNGCut from, label–Wiring overlap, low contrast, incorrect z-orderCheck individually whether there are any

`ARC_APPROXIMATION` Warning 146Items: KRW·Editable rounded corners cubic Bézier This is a diagnostic message indicating that an explicit type conversion was performed for the path. This is not an error, and all cases, including this configuration, have passed the visual criteria..

## Deliverables

- Test design and formal technical rationale: [`semiconductor-packaging-test-set.ko.md`](semiconductor-packaging-test-set.ko.md)
- PRACTICE manifest: [`../examples/semiconductor-packaging-cases.json`](../examples/semiconductor-packaging-cases.json)
- SVG 원본 8Species: [`../examples/semiconductor-packaging/`](../examples/semiconductor-packaging/)
- Editable PPTXWa build Report: [`../artifacts/packaging-build-20260921-final-v2/`](../artifacts/packaging-build-20260921-final-v2/)
- PNG, diff, Render manifestWa visual Report: [`../artifacts/packaging-visual-20260921-final-v2/`](../artifacts/packaging-visual-20260921-final-v2/)

## Reproduction

```sh
npm run eval:packaging:build -- --out artifacts/packaging-build-001
npm run eval:packaging:visual -- --out artifacts/packaging-visual-001 \
  --chromium /absolute/path/to/chromium \
  --soffice /absolute/path/to/soffice \
  --pdftoppm /absolute/path/to/pdftoppm
```

Of these results, `powerPointRendered` The value is `false`C. In other words,, LibreOfficeis a proxy renderer for quick regression testing and is actually Microsoft PowerPointdoes not guarantee screen matching and manual editing experiences. Before making a release decision, Windows PowerPoint adapterSame as PNG You need to add a comparison..
