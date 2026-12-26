# SVG Input Support Table — 0.2.0

This table shows SDKThis is a contract for. SVG The entire standard or PowerPointof SVG This is not a table describing the import function. Unsupported visual elements and properties should be reported as diagnostic errors, and PPTX Stop conversion. Image fallbackThere are none..

| Features | Status | Conditions and Results |
| --- | --- | --- |
| `rect`, Rounded corners `rect` | Support | Print using individual freeform paths |
| `circle`, `ellipse` | Support | Export to an editable path; Curve approximation warning triggered; ellipse is  `rx`Wa `ry` All must be specified |
| `line`, `polyline`, `polygon`, `path` | Support | Normalise to absolute coordinate path; Arcs are approximated by curves, and a warning is issued. |
| `<g>`and drawing order | Support | Apply properties and transformations to each node; PPT Preservation of group structure is not guaranteed |
| `viewBox`, `preserveAspectRatio` | Support | Normalise to output canvas coordinates |
| `width`Wa `height` | Support | Both are explicitly recommended; Neither and valid `viewBox`If present, determine the size and issue a warning |
| Absolute length unit | Support | No unit, `px`, `pt`, `pc`, `mm`, `cm`, `in`; SVGof CSS Convert to pixels |
| `%`, `em`, `rem` Back relative length | Not supported | Do not make assumptions based on the viewport or font |
| Geometric affine transform | Limited support | Apply to route coordinates; Non-uniform scaling of shapes with lines is not allowed. |
| Solid fill and line | Support | hex, `rgb()`/`rgba()`, `currentColor`, Limited name colours; hex Recommended |
| `none` Color | Limited support | `fill="none"`, `stroke="none"`is allowed; `color="none"`Reject |
| `fill-opacity`, `stroke-opacity` | Support | Fill individually·Line transparency |
| Component `opacity` | Limited support | Allowed for elements that draw only one of either a fill or a line; Drawing the two together 1 Reject if less than |
| Line Ends/Combination | Support | `stroke-linecap`, `stroke-linejoin`, `stroke-miterlimit` |
| `stroke-dasharray` | Limited support | Positive number array; Repeat odd lengths; Only some ingredients 0If so, reject it, and all of it. 0Solid line on the back |
| `stroke-dashoffset` | Limited support | 0Allow only |
| Inline Display presentation attributeWa style | Limited support | Only properties in the supported list are allowed |
| CSS Stylesheet·< selector >·class | Not supported | External style and cascadeDo not guess |
| Single-line `<text>` | Limited support | Explicit font mapping, one font family, alphabetic baseline |
| Font file | Limited support | Silence TTF/OTF face; Variable fonts and font collections are not supported |
| Text weight/Display Settings | Limited support | normal/400, bold/700; normal or italic; The corresponding font file is required. |
| `text-anchor` | Support | `start`, `middle`, `end` |
| Text transform | Limited support | Translation and uniform scaling by a positive number; Rotate·Skew·Reflection is not supported |
| Multiline·`tspan`·`textPath` | Not supported | Separate for each line `<text>` Create; 원본 text Line breaks within the content are also rejected |
| Text spacing | Limited support | Convert tabs to spaces; The default is to collapse consecutive spaces.·Remove both ends, `xml:space="preserve"`Maintain |
| Kerning·Limited partnership·By language shaping | Submission Restriction | fontkitMeasured in; PowerPointNo guarantee that it is the same as the actual text layout of |
| Text correction by renderer | Selection support | Font hash·Author： IDBaseline required/advance grid/Manual letter spacing; Default disabled, original SVGNot applicable to |
| RTL·complex script | Not supported | ARABIC ·With right-to-left layouts such as Hebrew, bidi Reject control characters |
| Missing glyph·Unregistered font | repulsed | Alternative fonts or synthetic weights of the operating system·Do not use italics |
| `marker-start`, `marker-end` | Limited support | `line`, `polyline`, Open `path`Same as in SVGof `url(#id)` References; Output each arrowhead as a separate edit path |
| marker Coordinate system·size·Direction | Limited support | `markerUnits="strokeWidth"`/`"userSpaceOnUse"`, Number `refX/refY`, `markerWidth/Height`, `viewBox`, `preserveAspectRatio`, `orient="auto"`/`"auto-start-reverse"`/Angles |
| marker Internal content | Limited support | Basic Shapes·Route·Groups and Monochrome; `context-fill`/`context-stroke`Can use the colour of the reference shape; Text·1010-4 markerReject |
| marker Clipping | Limited support | Basic hidden overflowFilled in·The entire line viewport You must be able to prove that you are inside.; Or decline. `overflow="visible"`is allowed |
| `marker-mid`, Closed path marker | Not supported | Medium·Separate implementation is required for the direction processing of closed vertices.; Use explicit shapes |
| `vector-effect` | Not supported | `non-scaling-stroke` Rejection of registration |
| Gradient·Pattern | Not supported | Use monochrome or shapes divided during the creation process |
| filter·Mask·`clipPath` | Not supported | Reject unsupported composite effects |
| Group Transparency | Not supported | Do not replace with the transparency of individual shapes |
| `fill-rule="evenodd"` | Not supported | nonzero windingCreate a route that can be expressed as |
| `<image>`, `<use>`, External reference | Not supported | Do not insert images or interpret references arbitrarily |
| script, `foreignObject`, DOCTYPE/entity | repulsed | No execution or external resource loading |
| Subject·COMMENT·Some non-visual metadata | Allow | Do not output as slide visual elements |

Examples of precise boundaries are lint First, check the results. Even if the name is a supported element, the conversion may be rejected if unsupported attributes are used together. SVGFont mapping is not required, but if there is text, it applies. family/weight/style You need to provide a file.

movetoSingle-point or single-path polylineof marker Automatic orientation is rejected due to differences in renderers. Use an explicit numerical direction or an actual line segment. The extension result is up to 20,000Nodes, 200,000Dog path command, 1,000,000Limit the number of path points to  coordinates. If exceeded, `INPUT_LIMIT`Stop with.

House number, Apartment number·Oval, rounded corners cubic curveBecause it's similar to `ARC_APPROXIMATION` A warning may occur. Conversion is possible, but the corresponding boundary must be checked in the screen comparison..

## PowerPoint Editability of results

Each shape DrawingML Freeform path, each line of text is PowerPoint This is a text box. Shape position and size·Fill·You can edit the lines and text. Do not convert text to path. markerThe component shapes are also expanded into separate paths for each reference, and the lines and arrowheads can be edited individually. When the line is moved, a connection relationship in which the arrowhead automatically follows is not created.

Editable freeform paths PowerPointOriginal rectangle of·won·Connection Lines·It is not the same as a chart object. Dedicated corner control handles for rectangles, dedicated behaviours for circles, tracking of connector endpoints, editing of chart data, and schematic semantic structures are not guaranteed.. SVG DOMThe group structure of  is also not copied as is.

Text boxes SVG Positioned according to the baseline and the measured width, with internal margins·Optimal wrap·Explicitly control auto-fit. Editing with long text may cause it to overlap with existing shapes, and auto layout will not be performed.

The height of the slide is determined by the original aspect ratio. If the width or height is PowerPoint Person subject to restrictions 56Settings exceeding one inch are invalid. The final font size is 1–4000pt It is the scope, and 0.01pt Record in units. The font is PPTXNot included in.
