# SVG Generator and LLMDraft contract to be sent to

This document is `svg-pptx-kit@0.2.0`Infographics and, within the strict input range of, schematicThis is a generation rule for creating . Copy the block below into the generator's prompt or repository instructions and fill in the three project values. The final validation is SDK `lint`performs. SVG Both creation and conversion can be performed using general code, and LLMis not a required dependency.

## Instructions to copy

```text
objectives: svg-pptx-kit@0.2.0When converted, you can edit text and shapes separately. SVGCreate .

Project Value:
- Canvas: [Yes: 960 × 540 CSS px]
- Available fonts face: [Yes: family=NanumGothic, weight=400, style=normal]
- Content to be displayed on the screen: [Actual chart content of the project]

Mandatory output rules:
1. SINGLE SVG Export the file to the root directory. xmlns="http://www.w3.org/2000/svg",
   Number width/heightWa viewBox="0 0 WIDTH HEIGHT"shall be specified..
2. The basic elements are rect, circle, ellipse, line, polyline, polygon, path,
   g, textUse . In the arrow definition, defs/markercan be used.
   Each visual element and reference definition has a unique idGrant.
3. All coordinates, sizes, and font sizes are specified as numbers. No units or pxUse
   Use %, em, rem, CSS calc()Do not use.
   ellipseOn rxWa rySpecify all of the following:.
4. Monochrome hex Use colours. For each shape, filland necessary strokeis specified.
   If there is no fill or line, "none"shall be specified.. color="none"I don't use it..
5. The style is supported. presentation attributeis expressed as.
   style Component, CSS < selector >/class, External stylesheet, CSS Variables are not used..
6. One text Only one line should be included in the element. Multiple lines x/ySeparate document specifying textby
   and divide the internal tspan, textPath, Do not use automatic line wrapping.
   Line breaks for source alignment textDo not place it between the opening tag and the closing tag of.
7. font-familyThere is one actual  registered above. family Use the name.
   Font fallback List or sans-serif Same generic familyDo not use.
   font-sizeWa font-weight/font-styleand specify that it is not registered faceDo not use.
   SDK is  400 or 700, normal or italicare allowed. If only plain text files
   If only plain text files are registered, 700이나 italicDo not use.
8. textof x/y is  alphabetic baseline It is the standard. Centre alignment text-anchor="middle",
   Right alignment is text-anchor="end"is expressed as. dominant-baseline="middle"
   Do not align vertically with your back. The vertical position is yCalculate it yourself.
9. Rotate to text·Oblique·Reflex·Do not apply non-uniform scaling.
   Do not convert text to paths. Preserve the individual editability of the text as it is..
10. Non-uniform scaling for shapes with lines, or shearis not applied.
    If possible, transformGenerate as the final coordinates without using.
11. Arrows are lines or pathand separate polygon/path Create with an arrowhead, or,
    line/polyline/Open pathon marker-start/marker-end="url(#ID)"Use.
    markeris the same as SVGof defsDefine in orient="auto-start-reverse",
    markerUnits, markerWidth/Height, refX/refY, viewBoxmust be specified.
    The arrowhead is monochrome. path/polygonand make it overflow="visible"shall be specified..
    marker-mid, 1010-4 marker, marker Internal text/clip/filteris not used.
12. Gradient, pattern, filter, mask, clipPath, Groups opacity,
    vector-effect, evenodd fill-ruleis not used.
13. image, use, External URL/References, foreignObject, script, DOCTYPE,
    entity Do not use declarations. Images or HTMLDo not replace the chart with.
14. Text Decoration·Character spacing·Adjust position by character·Text stroke·Vertical layout presentation form of·RTL
    Do not use a layout. For long sentences, break them into lines and place each line separately..
15. Place all shapes and text within the canvas. Leave space around long labels, line ends,
    Leave some space around the arrowhead and ensure that the text does not overlap with the edges of the shape..
16. Unnecessary editor-only properties or namespace, data/aria Do not
    Do not add. SVG Even if it's a standard attribute SDKIt cannot be used if it is not on the list of supported items.

Validation rules:
- SDK lint If there are errors when you receive the results SVG Modify on the creation side.
- Hide unsupported features or raster/image fallbackDoes not divert to.
- lint/Conversion successful PowerPoint It is not referred to as screen identity verification.
  Actual PowerPoint Render and Original SVG You need to compare the renders..
```

This block SDKIt is not a rule intended to make the most of all the features that  allows. Use a narrower scope and more explicit language so that various generators can consistently adhere to it. When adding features to a project, [Application Form](support-matrix.md)and reality lint Check the results and add regression data.

## Example of an arrow and multi-line text

Below SVG is  [Enclosed Example Settings](../examples/svg-pptx.config.json)of `NanumGothic` You can verify it in plain language. Lines, arrowheads, and each line of text are different editing elements..

```xml
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540"
     viewBox="0 0 960 540">
  <rect id="background" width="960" height="540" fill="#FFFFFF"/>
  <rect id="source" x="80" y="200" width="280" height="140" rx="12"
        fill="#EFF6FF" stroke="#2563EB" stroke-width="2"/>
  <rect id="target" x="600" y="200" width="280" height="140" rx="12"
        fill="#F0FDF4" stroke="#16A34A" stroke-width="2"/>
  <path id="arrow-line" d="M380 270 H562" fill="none"
        stroke="#475569" stroke-width="3"/>
  <polygon id="arrow-head" points="562,261 580,270 562,279" fill="#475569"/>
  <text id="source-title" x="220" y="260" text-anchor="middle"
        font-family="NanumGothic" font-size="24" font-weight="400"
        font-style="normal" fill="#0F172A">Input analysis</text>
  <text id="source-detail" x="220" y="298" text-anchor="middle"
        font-family="NanumGothic" font-size="16" font-weight="400"
        font-style="normal" fill="#475569">Check supported features and fonts</text>
  <text id="target-title" x="740" y="278" text-anchor="middle"
        font-family="NanumGothic" font-size="24" font-weight="400"
        font-style="normal" fill="#0F172A">Editable PPTX</text>
</svg>
```

`diagram.svg`If you saved it as SDK From the repository:

```sh
node src/cli.js lint ./diagram.svg --config ./examples/svg-pptx.config.json
node src/cli.js convert ./diagram.svg --config ./examples/svg-pptx.config.json --out ./artifacts/diagram
```

The above example is with the enclosed settings. lintPass through . Since the corners of the rounded rectangle are approximated by curves, `ARC_APPROXIMATION` Two warnings will be issued..

## Reusable marker Examples

0.2.0Same as SVG Inside marker The definition can be used for multiple lines. The definition below reverses the start direction, aligns the end direction with the tangent, and applies the colour of each line to the arrowhead..

```xml
<defs>
  <marker id="arrow" markerWidth="8" markerHeight="8"
          markerUnits="strokeWidth" refX="7" refY="4"
          viewBox="0 0 8 8" orient="auto-start-reverse" overflow="visible">
    <path d="M1 1 L7 4 L1 7 Z" fill="context-stroke"/>
  </marker>
</defs>
<path id="connection" d="M100 220 C250 220 250 320 400 320"
      fill="none" stroke="#2563EB" stroke-width="3"
      marker-start="url(#arrow)" marker-end="url(#arrow)"/>
```

The piece above is a root. SVG Place it inside. The full execution example is [`examples/markers.svg`](../examples/markers.svg)More information can be found at.. marker If you place multiple shapes inside, each shape will be output as a separate editable element.. `marker-mid`, Of a closed path marker, What actually needs to be cut marker Content is not supported.

Input SVG, Generated code or prompts, font settings, and SDK Keep versions together. Sharing this rule across all consumer projects can reduce variability in the creation phase and make it easier to manage support feature additions and version upgrades from a common repository..
