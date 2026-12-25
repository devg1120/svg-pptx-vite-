# For multiple projects SDK Introduction

The goal is to reduce the need to assemble a new converter for each project. Not only the conversion code, but also SVG Manage creation rules, fonts and versions, and validation criteria in a single contract..

## 1. Determining the input contract for the project

[Application Form](support-matrix.md)The SVG Use as the generator's output rule. LLMThe text to be passed directly to the generator of this or another project is [Copyable SVG Drafting a contract](svg-authoring-contract.ko.md)It is located in . Simply fill in the list of registered fonts and the canvas size according to the project, and enter the prompt and SDK Manage versions together.

- Canvas size and `viewBox`Specify  and confirm the coordinates with numbers..
- CSS Supported instead of classes and external stylesheets presentation attribute Or inline styleis used.
- Font family·size·Font weight·Specify the style. For each line `<text>`is created separately, and the line break position is determined by the generator.
- Create the arrowhead separately `path`/`polygon` Or, the scope of support `marker-start`/`marker-end`Create as. markeris converted into a separate freeform shape, so the connection semantics or endpoint tracking are stored in the generator's data model.
- Unsupported features such as filters, masks, clipping, and gradients will not be generated. If this feature is absolutely necessary, use the common SDKImplement it in , add regression cases, and then introduce it.

Converting text to outlines to reduce visual errors removes the text's editability. If there is a requirement to keep the text as text, it should be addressed by managing the font and layout..

## 2. Fixing the distribution unit

SDK Only versions that have passed testing in the responsible repository `npm pack`Package as . The consumption project includes tarballInstall  as a file dependency and, `package-lock.json`Commit.

```text
consumer-project/
  vendor/svg-pptx-kit-0.3.0.tgz
  assets/fonts/...
  diagrams/...
  svg-pptx.config.json
  package.json
  package-lock.json
  fidelity/
    inputs/
    references/
    powerpoint/
```

Internal npm registryIf there is one, you can change the method to distributing verified packages by version. In this repository, registry Deployment will not be performed. The same version of tarballDo not overwrite it with other content.

Of the project CIPin the following together in the development environment with.

| Item | Fixing method |
| --- | --- |
| SDK and transitive dependencies | SDK Version, tarball, Consumption Project lockfile, `npm ci` |
| Node.js | CI Specify the exact version in the image or runtime settings |
| Font | The file itself and SHA-256, family/weight/style Mapping |
| Slide | Width, original aspect ratio, title settings |
| renderer | PowerPoint Version·Operating system·Export To·PNG Record size |
| Compare | Reference image, tolerance, criteria for identifying critical parts |

SDKFor fixing transitive dependencies in `npm-shrinkwrap.json`This includes: To recreate the installation of the entire consumption project, **of consumer projects `package-lock.json`Manage together**and `npm ci`You must use.

## 3. Manage font packages

SDKForward to `fonts`is an explicit file mapping. Static TTF/OTF faceis used, and variable fonts and font collections are not supported. If you use both a regular font and a bold font, register each file. The actual weight of the file·Match the style and registered values, and do not assume arbitrary synthetic weight or substitute fonts..

```json
{
  "fonts": [
    {
      "family": "Noto Sans KR",
      "path": "./assets/fonts/NotoSansKR-Regular.ttf",
      "weight": 400,
      "style": "normal"
    },
    {
      "family": "Noto Sans KR",
      "path": "./assets/fonts/NotoSansKR-Bold.ttf",
      "weight": 700,
      "style": "normal"
    }
  ],
  "slideWidthInches": 13.3333333333
}
```

The file path and font name are examples. `family`, `weight`, `style`must match the actual font file. CLIThe relative font path is based on the configuration file directory., JavaScript APIis based on the current working directory. In the common call module, pass the absolute path to reduce differences based on the execution location.

Select a font that includes the required characters and store it in accordance with the redistribution permissions. SHA-256to each item `sha256`Adding it to  allows you to detect incorrect file replacements. `report.json`The hash of the font used is also recorded.

The font file is used to calculate the font size, and PPTX Not automatically included in. PowerPoint Install the same font on both the verification machine and the final editing machine. Even if the font files are the same, fontkitLesson 1 PowerPointof shaping·Letter-spacing·Differences in hinting may remain..

### Share the verified text baseline correction

Specific PowerPoint Optional field in the font item if the vertical position of characters repeatedly misaligns in the environment `baselineShiftEm`on them. PPTX You can adjust the text box. The default value is `0`and is not automatically estimated. The range is `-1`to `1`and positive numbers are below·Negative numbers move upwards. The amount of movement is determined by the `fontSize × baselineShiftEm`This is the original and normalised version. SVGThe text coordinates of  will remain unchanged..

`0`To use a different value, enter the exact value in the same font field. `sha256`and correction profile identifier `calibrationId`must be specified. Target PowerPoint·OS·Font·Korean text in various font sizes with the version fixed·English·After verifying the numbers, save the approved values and identifiers in the common settings. The correction values and profiles used are `report.json`of `fonts`Will be recorded in.

0.2.0of `baselineShiftPt`is a fixed-point unit shift that is added here. The default value is `0`, The scope is `[-100, 100]`<g id="1">,</g> and the SVG It is not multiplied by the zoom level or font size. This value is also the correct hash when enabled.·Author： IDis required. The actual movement is `fontSize × baselineShiftEm`To the value converted to slide points `baselineShiftPt`It is the sum of . Due to the integer pixel boundaries of the image export, it is possible to correct environments where slight coordinate differences appear as a one-pixel shift.

Other renderers·Font file·When migrating to a new version, the same values are not reused but are re-validated.. LibreOfficeThe value obtained from PowerPointCannot be approved for adjustment. For detailed procedures, [Baseline adjustment in the Verification Guide](validation.md#Text-Baseline-Correction-Verification)Please refer to.

### Correction of cumulative error in character width

0.2.0is an optional field `advanceQuantumPt`is provided. The measured values for each glyph advanceConvert  to points on the actual slide, and calculate the average of the errors that occur when rounding to the specified interval. PowerPointApply to the character spacing of . advanceis excluded from the calculation because it does not change the position of the following characters. The same formula is used for all text, and there are no branches for phrases or specific font sizes. Source SVGThe letter spacing and reference image of  remain unchanged.

This value does not declare the exact internal implementation of the renderer. **Specific font·Approximate correction profile validated by the renderer**This is the default value. `0`is disabled, and the acceptable range is `0–1pt`This is the exact font for values that are not disabled. `sha256`Lesson 1 `calibrationId`is required. `advanceCorrection`Default value of `signed`is a positive number·Apply all negative number corrections. `expand-only`The calculated negative letter spacing `0`and is an option for profiles that avoid downward adjustments due to uncertain estimates. If this field is specified, `advanceQuantumPt`This must also be enabled..

[`libreoffice-dev.config.json`](../examples/libreoffice-dev.config.json)The final combination of `baselineShiftEm: -0.156`, `baselineShiftPt: 0.0625`, `advanceQuantumPt: 0.1`, `advanceCorrection: "expand-only"`Yes. We applied the same settings to all four regression cases. The attached NanumGothicand specified LibreOffice It is an example of an environment, and PowerPoint Do not copy as a setting. The actual character baseline and the position of the exported pixels may differ. PDF Checking the coordinates and PNG We performed the examination together.

The manual profile includes `characterSpacingEm`can also be used. This value is multiplied by the font size to apply a certain character spacing ratio, and the range is `[-1, 1]`, The default value is `0`venky. `advanceQuantumPt`cannot be activated at the same time as . Uniform letter spacing can actually increase errors at certain sizes, so it is not used in the enclosed final profile.

The value used is `report.json`remains. Some characters or areas may deteriorate, so check the overall proportions and important labels together.. PowerPointThe function to edit text in  will be retained, but the correction value of the edited text PowerPointwill not recalculate. If the same conversion accuracy is required after modification, SVGRenew SDKRegenerate as.

## 4. Deploy from pilot

1. Select a representative chart from an existing project. Korean·Examples containing English text, arrows, thin lines, long labels, and converted shapes are useful..
2. `lint`Run . The error is SVG Make corrections during the creation stage, and review the reasons for allowing warnings..
3. Retain the converted output and the original. Do not use only the normalisation preview as a reference, but also the actual original. SVG Leave the render as the reference image.
4. Destination PowerPointOpen and edit individual shapes from·Check the text editing. PNGExport  and compare it with the original to determine the acceptance criteria..
5. Register the relevant case as regression data and then expand it to other projects.

All existing from the beginning SVGIf it is difficult to align with the input contract, introduce them sequentially by chart type. Hiding features that are rejected for conversion or bypassing them with local patches will cause reproducibility issues again..

## 5. Upgrade procedure

SDK Changes are implemented once in the common repository, and the minimum to reproduce the issue SVGAdd  to the regression data. New tarballAfter creating , re-convert existing cases from one consumption project PowerPoint Review the comparison. Only approved versions are propagated to other projects.

Input SVG, Font hash, SDK Attaching version, settings, and renderer logs to error reports makes it easier to reproduce issues across projects. When updating the reference image, check the differences and record the reason for the change..

## Direction of Expansion

Common in the long term scene graphfrom SVGWa PPTXWe recommend a generator structure that outputs each of the following: You can calculate and share line breaks, connection relationships, arrow shapes, and coordinates all at once. Currently, scene graphis an internal agreement and a stable public APIAs it is not , do not directly import and use the internal module in the consumer project. Create it directly. APIand meaningful connections·Chart output is an extended feature that requires separate design and version control..
