# Bundled example and test fonts

Unmodified static fonts downloaded from the Google Fonts repository. Their SIL Open Font Licenses are adjacent to each file. These licenses apply to the font files independently of the SDK's MIT license.

| File | Family | SHA-256 | Upstream |
| --- | --- | --- | --- |
| Abel-Regular.ttf | Abel | 8809dcad25318225052f88333e208c5aad4adcb7b2c934c135735ec19aa410b4 | https://github.com/google/fonts/tree/main/ofl/abel |
| NanumGothic-Regular.ttf | NanumGothic | 76f45ef4a6bcff344c837c95a7dcc26e017e38b5846d5ae0cdcb5b86be2e2d31 | https://github.com/google/fonts/tree/main/ofl/nanumgothic |

The checked-in bytes and SHA-256 values are authoritative for regression tests. Do not re-download latest fonts as part of CI. The SDK measures these files but does not install or embed them. Install the same face on machines used to render SVG or PowerPoint.
