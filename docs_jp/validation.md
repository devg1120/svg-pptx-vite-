# Verification of conversion results

Verification is divided into three stages: input contract, file structure and editability, and screen consistency. If the test is passed or PPTX It only becomes real when the file is created. PowerPointDoes not declare a screen match for.

## Inputs and Outputs

`lintSvg` or CLI `lint`Check for unsupported elements, ambiguous sizes, and font mapping issues. Inputs with errors will not be exported, and warnings will be reviewed for their reasons.

Original during conversion `source.svg`Preview with normalisation `normalized.svg`are stored separately. The normalisation preview is used to check the scenes interpreted by the converter. To detect regressions where both the original and the parsed results are incorrectly changed, **원본 SVGIndependent SVG Image drawn with a renderer**It should be the standard.. `scene.json`Lesson 1 `report.json`Interpreted nodes and settings used by·This is a resource for checking font hashes.

We recommend a configuration that leaves the following for each regression case..

```text
case-name/
  input.svg
  config.json
  reference.png
  powerpoint.png
  renderer.json
```

`renderer.json`Target operating systems for, PowerPoint Record the version, export method, and image size. The hash of the installed font is used for conversion. `report.json`It is stored separately with . The above structure is a recommended guideline. Core SDKBelow, provided separately from Windows adapterIf you use PowerPoint You can automate export and renderer logs..

## File structure and editability

SDK Self-test for the conversion of supported inputs and error handling, DrawingML It is used to verify implementation contracts, such as structure and deterministic output. For regression testing of the project, also add real project inputs.

Actual PowerPointOpen the representative file from  and check the following:.

1. Check if it opens without a recovery warning.
2. Select individual shapes to move them and modify their colours and lines..
3. Select the text box to enter Korean text.·Edit the English text.
4. After saving, reopen the file to check if the edits are retained..

PPTXon `p:sp`Just by confirming its existence PowerPointIt does not replace the verification of editing experience in.

## Screen comparison

1. 원본 SVGReference from the renderer that has fixed PNGRender as.
2. Destination PowerPointResize slides to the same pixel size as PNGExport to.
3. Background colour of the two images·Aspect Ratio·Adjust the margins. If there are transparent areas in the original, PowerPoint Fix the procedure for blending with the same colour as the background..
4. Compare CLIRun  and review the difference image.

```sh
npx svg-pptx compare ./reference.png ./powerpoint.png \
  --out ./artifacts/comparison --max-diff-ratio 0.005
```

CLI is  `comparison.json`Lesson 1 `diff.png`Save . Programmatically, `comparePng(referenceBuffer, actualBuffer, { threshold, maxDiffRatio })`is used. The return value includes `passed`, `width`, `height`, `diffPixels`, `diffRatio`, `diffPng`, `regions`is included.

The input is of the same size as PNGIt must be done.. `threshold`Sensitivity to pixel colour differences, `maxDiffRatio`is the total mismatch pixel ratio allowed. These are two different values, and both should be included when recording the acceptance criteria. The default value is `threshold: 0.1`, `maxDiffRatio: 0.005`, `includeAA: false`And the default setting is pixelmatchexcludes differences determined by anti-aliasing from the count..

`maxDiffRatio: 0.005`is just an example and not a general quality standard. Small differences may occur due to anti-aliasing in different text renderers. Before increasing the tolerance value, first check whether it is due to a shift in the text baseline, a substitute font, truncation, the direction of an arrowhead, or a difference in line thickness.

The overall pixel ratio may miss errors that occupy a small portion of the screen.. APIof `regions`You can specify separate tolerances for key areas such as text labels, arrowheads, and borders. For example, `regions: [{ name: 'arrowhead', x: 100, y: 80, width: 40, height: 40, maxDiffRatio: 0.01 }]`Like PNG Passes the integer coordinate rectangle inside. All areas must pass the inspection. `passed`It will become. SDKis a meaning-based comparison or OCRAs the accuracy of characters is not determined by , a human review process is also necessary..

## CI Operation

All PRIn `npm ci`, SDK/Project testing, input lintPerform the original rendering fixed with. PowerPoint If you have a separate environment where you can run the renderer, compare the results as well. If you don't have such an environment, PowerPoint Manually perform verification as a release condition and obtain the results PNGThe CIProvide to.

LibreOfficecan be used as an auxiliary renderer to quickly detect file corruption and large batch regressions. The results are PowerPointas it may differ from LibreOffice Pass comparison PowerPoint Do not mark it as having passed verification.

Keep each regression case small enough to isolate different causes. It is useful to start by adding the following types.

- Korean·English·Numbers and punctuation, Plain form·Boldface·Italic
- `start`/`middle`/`end` Alignment, long labels and narrow margins
- Overlap transformLesson 1 viewBox Aspect Ratio Processing
- Curve·.·Rounded rectangle and small arrowhead
- Thin line, line end·Combined, overlapping shapes and individual transparency
- Must be rejected marker-mid, Being laid off marker, clip, filter, Entering unregistered fonts, etc.

SDK Original if there is a difference during the upgrade SVG → Normalisation preview → PowerPoint Compare in the order of output to find which step has changed. Do not overwrite the baseline image in bulk to pass the test; only update approved intentional changes.

The byte regression criteria for a fixed environment are `test/fixtures/golden.json`Manage with the hash of . If it fails, enter, font, SDK, First, check what has changed in the dependencies or runtime. After reviewing that the change was intentional, only update the relevant criteria., golden It's real because the hash is correct. PowerPoint Screen verification is not skipped.

CLIWhen  is successful `0`, SVG/If the font pre-check fails or the comparison exceeds the allowable value `1`, Invalid argument·ENTER/Failed to read configuration file·In case of other execution errors `2`returns . Pre-check failed due to missing registered font file. `1`Include in. CIshould check the exit code and not reuse previous results left in the output directory of a failed run..

## 원본 SVGof Chromium reference Create

### Various cases 0.5% Inspect all at once based on criteria

0.2.0of [`scripts/verify-visual.mjs`](../scripts/verify-visual.mjs)is the original SVG Renderer, SDK Conversion, LibreOffice PDF Export, PNG Perform comparison and collection of reproducibility information at once. **LibreOffice Auxiliary inspection**And, in reality, PowerPoint Verification is below Windows adapterPerformed separately as.

```sh
npm run test:visual -- --out artifacts/visual-run-001 \
  --chromium /absolute/path/to/chromium \
  --soffice /absolute/path/to/soffice \
  --pdftoppm /absolute/path/to/pdftoppm
```

The three rendering programs required to run it, and PlaywrightPrepare  and call it in an environment with program execution permissions.. `--out`must be a new directory. [`examples/visual-cases.json`](../examples/visual-cases.json)Diagrams, various font sizes·Order By, marker The case has been registered. The consumption project is manifestCopy `svg`·`config`Replace it with your own input path. After installation, `node ./node_modules/svg-pptx-kit/scripts/verify-visual.mjs --cases ./visual-cases.json --out ./artifacts/visual-run-001`It can be executed as .

The acceptance criteria are `threshold: 0.1`, `includeAA: false`, `maxDiffRatio: 0.005`Set it to . This is **Out of total pixels pixelmatchPercentage of pixels determined to have a difference of**And differences determined to be due to anti-aliasing are excluded. Semantic accuracy 99.5%Me and everyone SVG·PowerPoint This does not refer to the upper limit of environmental error. Move the original image.·Zoom In·The score is not adjusted due to blurring.

Original·SETTINGS·After freezing the correct font file, separate it from the temporary font cache. LibreOffice Run with profile. `visual-report.json`You can check the case-by-case difference ratio, hash, and actual renderer version in . Even if just one 0.5%Exit code if exceeded `1`, Execution errors `2`This is the structure of the deliverables and manifest 계약 is [Execution Tool Guide](../scripts/verify-visual-notes.md)More information can be found at..

### Generate a single master image

[`scripts/render-reference.mjs`](../scripts/render-reference.mjs) is  **원본 SVG XML**B ChromiumOptional rendering from helperYes. With the normalisation preview or scene graphDo not redraw the reference image as. SDK Include development dependencies from the repository `npm ci`When you run , it is fixed. `playwright@1.62.1`This will be installed, and the browser will be installed separately..

```sh
npm ci
npx playwright install chromium
node scripts/render-reference.mjs examples/schematic.svg \
  --config examples/svg-pptx.config.json \
  --out artifacts/reference --width 1600
```

SDKFor consumption projects with  installed: SDKSince the development dependency of  is not installed, prepare as follows. Dependency changes are made in the consumer project's lockfileRecord together on.

```sh
npm install --save-dev --save-exact playwright@1.62.1
npx playwright install chromium
node node_modules/svg-pptx-kit/scripts/render-reference.mjs ./diagram.svg \
  --config ./svg-pptx.config.json \
  --out ./artifacts/reference --width 1600
```

helper is  Playwright Version `1.62.1`If it differs from , execution will be denied.. PlaywrightChosen by Chromiumand fix the operating system, and for each execution, `renderer.json`Also compare the actual version recorded in. `--executable "/absolute/path/to/chrome"`Different from Chromium You can also specify an executable file, but the version of the binary and SHA-256must be managed separately and is not considered the same renderer as the existing standard.

Original SVGOn `xmlns="http://www.w3.org/2000/svg"`, Explicit `width`Wa `height`is required. Core SDKA `viewBox`Even if it is an input from which the size can be derived, helperis rejected. Dictionary lintYou also need to pass through.. `--config`The relative path of the font is based on the configuration file directory, and the font for which the hash has been verified bytesIn the browser `@font-face`Load directly into . Original SVGwill not be changed.

The output consists of the following three files:.

| File | Use |
| --- | --- |
| `source.svg` | ENTER bytes Original preserved as is |
| `reference.png` | 원본 SVGThe ChromiumCriteria rendered as PNG |
| `renderer.json` | Playwright·Chromium·Node·OS/architecture, source/config/font Hash, PNG Hash and Render Settings |

White background in a new browser profile, sRGB, device scale 1Render as . It does not use your existing browser login or profile, and external requests are blocked.. `--width` The default value is 1600pxand the height is rounded up to the original aspect ratio. Each axis 16384px, All 1Requests exceeding 100 million pixels will be rejected. Compare PowerPoint PNGExport at the same size.

helpercan overwrite the above three files in the output folder, so use a dedicated directory for each validation case. The exit code indicates success. `0`, Pre-inspection·Specification viewport Violation of requirements `1`, Acquisition·ENTER/Settings File·Execution errors, such as browser errors `2`venky. SDKEven if it was successful namespace Additional failures may occur due to browser parsing conditions, font loading, etc.. PNG Successful creation PowerPointdoes not imply visual consistency with .

Details of renderer installation and operation are [reference helper Notice](../scripts/render-reference-notes.md)Please refer to.

## Windows PowerPoint Export adapter

[`scripts/export-powerpoint.ps1`](../scripts/export-powerpoint.ps1)is installed Windows Desktop PowerPointThe COMRun as to move the slide PNGThis is an auxiliary script for exporting to. Windows PowerShell 5.1 You need  or more logged-in desktop sessions.. **In the current development environment, Windows·PowerPoint Execution and PowerShell Grammar parser Verification could not be performed.** When introducing the tool for the first time, run the command below on the target machine and check the output and editability.

First, PowerPoint Close all windows and install the fonts used for the conversion. The script is based on the existing PowerPoint If there is a process, it refuses to start. Next, SDK This is an example of running from a repository..

```powershell
powershell.exe -NoProfile -STA -File .\scripts\export-powerpoint.ps1 `
  -InputPptx .\artifacts\diagram\editable.pptx `
  -OutputDirectory .\artifacts\powerpoint `
  -Width 1600
```

Installed npm In the package, `-File .\node_modules\svg-pptx-kit\scripts\export-powerpoint.ps1`Change the path to . If blocked by the local execution policy, execute the script as determined by the organisation.·Follow the signature procedure.

The default value for the width is 1600pxAnd the height is `PageSetup.SlideWidth`Wa `SlideHeight`It is calculated by rounding up to the nearest . The two axes are adapterfrom 1–10000pxLimit to . On each slide of a file opened as read-only `Slide.Export`Call, PNG Check the actual size in the header. [MicrosoftOpen API](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.presentations.open), [Slide size API](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.pagesetup.slidewidth), [PNG Export API](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.slide.export)Use .

The output is `slide-0001.png`, `slide-0002.png`Wa `renderer.json`venky. manifestOn PowerPoint version/build, OS, Pixel size, input PPTX Hash, output file name, and SHA-256Record. COM Termination and unreferencing are `finally`It attempts to do so from  and does not force-terminate the user's existing process.

By default, only empty or newly created output directories are allowed. To replace a previous export, `-Overwrite`Add . In this case as well, this adapterof `renderer.json`and listed there PNGIt must be a directory containing only , and if there are any other files or subfolders, it will be rejected. The previous output will only be replaced after all slides have been successfully rendered.

Criteria SVGRender them at the same size and then compare them..

```sh
npx svg-pptx compare ./reference.png ./artifacts/powerpoint/slide-0001.png \
  --out ./artifacts/comparison --max-diff-ratio 0.005
```

Lee adapterdoes not install fonts or automatically collect the hashes of the actual installation files. Fonts are `report.json`Compare with the hash of, PowerPointCheck directly whether it has not been replaced in . The execution time is provenance Because it is information `renderer.json`Do not check the byte identity of.

## Text Baseline Correction Verification

Even if the same font file is used, the vertical position of the text may vary depending on the renderer. Optional field `fonts[].baselineShiftEm`Silver **PPTX Text boxes only** `fontSize × baselineShiftEm`Move by . Original SVGWa `normalized.svg`The text coordinates of  will not be changed. The acceptable range is `[-1, 1]`, The default value is `0`and the positive number is below·Negative numbers move up.. SDKdoes not automatically estimate the correction value.

1. `baselineShiftEm: 0`Based on the original PNGand actual target PowerPoint PNGCreate . First, check for font substitutions or missing glyphs..
2. Various font sizes and Hangul·English·Check for vertical differences in cases that include numbers. Prepare both a case for calibration and a separate case for verification..
3. Adjust the values in the target environment and compare the entire text and the main text areas again. Review whether there is improvement not only in correction cases but also in verification cases..
4. Only approved values are common font Save to settings. `0`For values other than this, use the exact font. `sha256`Lesson 1 `calibrationId`is required. The verification data corresponding to the identifier includes PowerPoint·OS·Font·Leave the renderer version and comparison results.

`baselineShiftPt`can be used together with fixed movement in point units. The range is `[-100, 100]`, The default value is `0`<g id="1">,</g> and the SVG It does not change according to the magnification.. PDF Even if the text baseline is numerically correct, PNG We do not approve profiles based solely on coordinate values, as the screen may be off by one pixel if the rasterisation is placed on the opposite side of the integer pixel boundary.

The applied values and profile identifiers are `report.json`of `fonts`Check in . Other renderers·Font file·Re-verification in this version, LibreOfficeThe value obtained from PowerPointIt is not used as is. This field is for vertical position correction, so the character width·Kerning·Change line·shaping The difference is not resolved. Differences that are not resolved by a fixed-rate transfer must be analysed separately..

0.2.0The selective width adjustment model and manual character spacing settings of [Adjusting the character width in the Introduction Guide](adoption-guide.ko.md#Character-width-cumulative-error-correction)Describe in . After selecting the model, a new prompt·size·Add an independent case for alignment and perform the inspection with the correction value fixed. Increase the comparison tolerance or move the original image·We do not pass it through by blurring it. Even if the overall mismatch rate decreases, it does not mean that all labels have been improved..

## Scope of reproducibility and remaining limitations

- ZIP Values that unnecessarily change the results, such as item time and document properties, are fixed. Not only the same inputs and settings, but also the same execution environment·Font·Dependencies must also be maintained.
- In different runtimes, compression libraries, and operating systems PPTX There is no guarantee that the bytes will always be the same. Byte comparison in a fixed environment and screen comparison are different checks.
- Even if the width is measured using a font file, PowerPointof shaping, Letter-spacing, glyph Assignment fontkitIt may not be exactly the same as the original. Complex character combinations and long text require verification in the actual target environment..
- SVG Conversion of conic curves, coordinates DrawingML Small screen differences may remain due to unit rounding and the renderer's line processing.
- Outside the tested input range SVGWe do not assume that it can be converted. New features are implemented.·Regression input·Actual PowerPoint Add a confirmation along with it.
- Core SDK is  PowerPointDoes not include font installation. Support Windows adapterrequires separate execution verification on the target machine, and the current automated tests in the repository cover all PowerPoint It does not mean visual verification in the version..
