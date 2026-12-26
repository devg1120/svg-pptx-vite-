# 0.1.0 Local verification record

2026-09-21Record the scope of the work performed on . This document PowerPoint This does not mean that visual verification has been completed..

## Automatic inspection

`npm run check`of 48The dog test has been passed.. SVG Support/Rejection rules, XML·DrawingML Structure, Hangul font·Hash, editable shape/Text, ZIP Crystallinity, CLI Check relative paths, time zone independence, image comparison areas, and renderer baseline correction. Input of Korean example·Font·Normalise SVG·PPTX A hash is `test/fixtures/golden.json`Pinned to.

## Check Render

- Node.js v22.22.3, macOS, x64
- 원본 SVG: Playwright 1.62.1 + Chromium 153.0.8010.48, sRGB, Independent Temporary Profile
- Secondary PPTX Renderer: LibreOfficeDev 26.8.0.0.alpha0, commit `2c87e51eeaa2b413ff4ae097b2705eea1995d8e5`, PDF Light oil PNG
- ENTER: `examples/schematic.svg`, 960×540px
- Font: Enclosed NanumGothic Regular, SHA-256 `76f45ef4a6bcff344c837c95a7dcc26e017e38b5846d5ae0cdcb5b86be2e2d31`
- PPTX Description: Freeform shape 12Dog, text box 9Dog, image 0Dog

Original SVGThe ChromiumRendered directly from. PPTX is  LibreOfficeOpen with PDFAfter exporting to , the same size PNGand visually inspected it. In the first output where no font was specified for the renderer, Korean characters were missing. FontconfigAfter setting it to , I checked the Korean display..

| SETTINGS | Mismatched pixels | Full pixel contrast ratio | Example criteria 0.5% |
| --- | ---: | ---: | --- |
| Default text placement | 10,432 | 2.0123% | Failed |
| Apply baseline correction for the relevant environment | 2,848 | 0.5494% | Failed |

Comparison settings are `threshold: 0.1`, `includeAA: false`, `maxDiffRatio: 0.005`Yes. Baseline correction reduced the difference in this case, but it did not meet the set screen comparison criteria. Characters remaining·It is up to the target project to decide whether to allow differences in line rendering, and this result should not be interpreted as a universal accuracy score..

`examples/libreoffice-dev.config.json`Tested under the above conditions **Experimental calibration settings**venky. `baselineShiftEm: -0.125`The same font hash and calibrationIdConnected to. PowerPointThis is not a setting for , and do not apply it to other renderers. It is also not a universal profile that has been sufficiently validated across multiple font sizes and separate input sets. Use the default examples and SDKdoes not automatically apply corrections.

Original·Normalise SVGWa `report.json`remains in the converted output. reference helperof `renderer.json`, Compare CLIof `comparison.json`Lesson 1 `diff.png`Keep  together to create project-specific criteria.

## Unverified scope

Actual Microsoft PowerPointOpen in·Individual editing·Save·Reheater·PNG Exporting could not be performed in this environment.. Windows COM adapterDegree Windows/PowerPoint Separate verification is required in the environment. Optional SVG, Unsupported filter·Gradient·marker·We do not claim that complex text is reproduced..
