# 0.3.0 Co-editing verification

2026-09-23, Node.js v22.22.3 / macOS x64Confirmed from.

- `npm run check`: **120Pass, Fail 0**. Of the existing transducer PPTX golden Hash retention, editing model·native Export·Save to server/Restart·Collision·Includes input validation.
- Browser: Codex Of the built-in browser 1280×720 Change text on screen, undo/redo, I personally verified the arrow key movement, mouse drag movement, uniform resizing, and refresh restoration.
- The same on both browser screens revisionAfter opening , I first made edits on one screen. Older edits on other screens are not applied, and only the latest edits are applied. revisionA collision warning has been displayed.
- The size of the shape is displayed as width after adjusting the handles./Seoro-ga 32→39.93has been changed to . Move for testing·The expansion has been reverted, and the example editing session includes the changed phrases and 1Unit position adjustment remains.
- Text·Font Size·Recalculate measurements and correction values when changing the font, JSON Save/Restore and edit SVG Same after re-entering native PPTX Creation, transparent objects ID Tested for preservation.
- HTTP The server is the same for each edit. revisionof SVG/PPTX/project/reportSave . After restarting the server, the document and undo History restoration has been checked. Set another session./The font cannot be used to restore the same output folder.

The final test log is located in the source workspace. `artifacts/check-v0.3.0-final.log`The files of the examples manipulated in the browser are located in . `artifacts/editor-session/HEAD.json`This indicates revision It is located in the folder. Separate installation verification for the package consumption project `artifacts/release-verification-v0.3.0.json`Record it in .

This verification is based on actual Microsoft PowerPointThis is not an editing screen or a visual accuracy check from. 0.2.0of 0.5% The value will not be reused as the accuracy upper limit of the new edit result. Provided UI is  SVG It is a screen, and PPTXGenerated from the same model native It is an object. Any external PPTX Reverse import, real-time cursor/Reply/Permissions do not include co-editing services that operate multiple servers..
