# 0.2.0 Local verification record

2026-09-21This is the result of checking on. **Your four regression cases are the same. 0.5% You have met the criteria.** Pinned below LibreOffice It is a measurement of the auxiliary rendering environment and is actual. Microsoft PowerPoint This does not mean that verification is complete. [0.1.0 Record](validation-v0.1.0.md)will be stored separately..

## Automatic inspection

`npm run check`of **84Dog test passed**I did.. markerDirection of·size·inheritance (economics)·context paint·Clipping boundaries, stopping excessive expansion, font hashing·Glyphs, units of text correction, and rounding boundaries, native Editing structure, ZIP Crystallinity, CLIWe have confirmed the failure handling of the validation tool. In the existing uncorrected example, PPTX golden I also kept the hash..

## Check Render

- Node.js v22.22.3, macOS, x64
- 원본 SVG: Playwright 1.62.1 + Chromium 153.0.8010.48, sRGB, Independent Temporary Profile
- Secondary PPTX Renderer: LibreOfficeDev 26.8.0.0.alpha0, commit `2c87e51eeaa2b413ff4ae097b2705eea1995d8e5`, PDF Light oil PNG
- PDF → PNG: Poppler `pdftoppm` 26.05.0
- ENTER: Each of the four cases below 960×540px
- Font: Enclosed NanumGothic Regular, SHA-256 `76f45ef4a6bcff344c837c95a7dcc26e017e38b5846d5ae0cdcb5b86be2e2d31`
- All PPTX is  native It consists of shapes and text boxes, and there are no images.

Original SVGThe ChromiumRendered directly from. PPTX is  LibreOfficeOpen with PDFAfter exporting to , the same size PNGConverted to . Contains only the correct font files. Fontconfigused with an independent renderer profile. Original·Standard PNGModify or result PNGMove to·Blur·It was not passed after readjustment..

| ENTER | Edit shape | Text Box | Mismatched pixels | Proportion to the total | 0.5% Standard |
| --- | ---: | ---: | ---: | ---: | --- |
| `schematic.svg` | 12 | 9 | 1,849 | 0.3567% | Passed |
| `text-layout.svg` | 5 | 9 | 2,375 | 0.4581% | Passed |
| `markers.svg` | 14 | 10 | 1,999 | 0.3856% | Passed |
| `text-independent.svg` | 6 | 9 | 2,437 | 0.4701% | Passed |

Comparison settings are pixelmatch 7.2.0of `threshold: 0.1`, `includeAA: false`, `maxDiffRatio: 0.005`The ratio is the proportion of pixels determined to be different out of the total number of pixels, excluding differences determined to be due to anti-aliasing. Character meaning accuracy or all SVGIt is not a score that indicates the upper limit of error in . An improvement in the overall ratio does not necessarily mean an improvement in all individual labels.

In the original diagram, 0.1.0 The default layout is 2.0123%, After the baseline correction at that time, 0.5494%It was. This time, with the same source text and comparison conditions, 0.3567%recorded.

## Common profile

[`examples/libreoffice-dev.config.json`](../examples/libreoffice-dev.config.json)The final correction fields for  are as follows: Actual font The items include family·File path·Exact SHA-256is also needed..

```json
{
  "baselineShiftEm": -0.156,
  "baselineShiftPt": 0.0625,
  "advanceQuantumPt": 0.1,
  "advanceCorrection": "expand-only",
  "calibrationId": "libreofficedev-26.8-alpha0-2c87e51-macos-nanumgothic-v02"
}
```

I applied the same settings to your four examples and used specific phrases.·ID·There is no font size variation. The proportional error of the baseline and PDF → PNGWe have jointly corrected the integer pixel boundary issue of the glyph. advanceBy averaging the rounding errors of native Apply to character spacing, but do not use negative kerning to further reduce text that is already narrow.

This is to ensure accurate LibreOffice This is a verified approximate profile, not the result of restoring the internal algorithm. In the fourth case, the input was fixed by creating it separately, and the initial profile 0.6975%This revealed the issue of failing due to . Subsequently, we supplemented the common rules and re-examined all four cases. This case was also used to improve the profile, so please do not interpret it as the result of an external validation set that did not see the final model..

PowerPointThis is not a setting for , and do not apply it as is to other renderers. Default SDKWa `svg-pptx.config.json`does not automatically apply this correction.

## Reenact

[`examples/visual-cases.json`](../examples/visual-cases.json)B [`scripts/verify-visual.mjs`](../scripts/verify-visual.mjs)Pass it to  to batch-check all four cases. Prepare the renderer and specify a new output directory for each run..

```sh
npm run test:visual -- --out artifacts/visual-run-001 \
  --chromium /absolute/path/to/chromium \
  --soffice /absolute/path/to/soffice \
  --pdftoppm /absolute/path/to/pdftoppm
```

The final local execution materials are `artifacts/visual-v0.2.0-final/`Store in. `visual-report.json`Original·SETTINGS·Font·PPTX·PNG·There are the hash of the renderer executable, the actual version, and the results for each case. `conversion/`, `render/`, `compare/`You can view the files and difference images in . Previous failures and diagnostic data have been left in a separate directory..

## Unverified scope

Actual Microsoft PowerPointOpen in·Individual editing·Save·Reheater·PNG Exporting could not be performed in this environment.. Windows COM adapterIt must also be verified separately on the target machine. Different fonts·languages·Font Size·Fractional coordinates·Slide size·Output Resolution·Revalidation is required in the renderer version. Filter·Gradient·marker-mid·Unsupported features, such as complex text, [Application Form](support-matrix.md), if needed.

PPTX You can continue editing the text, but even if you change the wording, SDKThe width correction calculation of PowerPoint It will not be automatically rerun within. If the same conversion accuracy is required after modification, update the original and convert again.·Verify.
