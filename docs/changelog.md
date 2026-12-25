# Full Changelog

## 0.3.0

SVGWa PPTXWe have added editable documents that can be shared and our own web slide editor. Objects IDMove while maintaining·Proportional resizing·Text/Font/Color/Line modification·Front-to-back order·Deleted, undo/redois supported. If you change the text and font size, the width and baseline adjustments will be recalculated using the registered font. For the preview image, PPTXIt is not included in the .

In the modification request, baseRevisionWe have ensured that  does not overwrite changes made to other screens or systems. Saving revisionSTARS SVG·PPTX·Project JSON·After creating a conversion report HEADwill be replaced, and if you run it again with the same settings, it will be restored. Project importAlso new revisionYou can record and undo. Edit APIand server API, Installable `svg-pptx-editor` It provides execution commands.

The browser provides the common data's SVG On-screen and in real life PowerPoint Not a renderer. Random PPTX Re-import, Office Editor insertion, multi-user real-time cursors/Permission/Operational services are not included. Existing 0.2.0The visual verification figure for  was then fixed as the input.·SETTINGS·This is a record for the renderer and will not be reused for accuracy verification of new editing results. For detailed instructions on how to use it, [Collaborative Editing Guide](editor-guide.ko.md)More information can be found at..

## 0.2.0

Success Line·polyline·The beginning of an open path/End. SVG markerEditable separately PowerPoint Export to path. Arrowhead direction, reference point, viewBox, The size based on the line thickness, the colour inherited from the definition, and context paintProcesses . Inputs that require actual clipping or have uncertain automatic orientation are stopped with an error.

Linked to font hash and renderer profile `advanceQuantumPt` With the correction model `baselineShiftPt` Fixed baseline shift has been added. The rounding error of the measured glyph width is calculated in actual point units. native Apply to letter spacing, `advanceCorrection: "expand-only"`You can limit negative adjustments to . Original SVGKeep the reference image and text content. Optional manual settings `characterSpacingEm`is also provided, and the two character spacing models cannot be activated together. Of the existing output without correction golden The hash is retained.

Original renders of several cases·Conversion·LibreOffice Render·0.5% Performing a comparison `scripts/verify-visual.mjs`has been added. Enter·SETTINGS·Hash of the renderer binary and the fixed font file·Record the version, results, and causes of failure.. glyph advance Rounding boundary, marker Regression tests for expansion limit, editability, and error handling have been added.

The measurement results of this version and the actual PowerPoint The unverified scope is [Verification record](validation-results.md)More information can be found at.. SVG For full support or arbitrary environments 0.5% This is not a release that guarantees the maximum error limit..

## 0.1.0

Explicit SVG Input contract, static font mapping, editable DrawingML Shapes·Text, decisive ZIP, PNG Compare API/CLI, Project Implementation Guide and Optional Original/PowerPoint Render adapterThis is the first local package to offer. [Verification records at the time](validation-v0.1.0.md)Preserve.
