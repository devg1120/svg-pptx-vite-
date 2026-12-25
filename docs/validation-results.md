# 0.2.0 로컬 검증 기록

2026-09-21에 확인한 결과입니다. **네 회귀 사례가 같은 0.5% 기준을 통과했습니다.** 아래 고정된 LibreOffice 보조 렌더 환경의 측정이며 실제 Microsoft PowerPoint 검증 완료를 뜻하지 않습니다. [0.1.0 기록](validation-v0.1.0.md)은 별도로 보존합니다.

## 자동 검사

`npm run check`의 **84개 테스트가 통과**했습니다. marker의 방향·크기·상속·context paint·클리핑 경계, 과도한 확장 중단, 폰트 해시·글리프, 텍스트 보정의 단위와 반올림 경계, native 편집 구조, ZIP 결정성, CLI와 검증 도구의 실패 처리를 확인했습니다. 보정하지 않은 기존 예제의 PPTX golden 해시도 유지했습니다.

## 렌더 확인

- Node.js v22.22.3, macOS, x64
- 원본 SVG: Playwright 1.62.1 + Chromium 153.0.8010.48, sRGB, 독립 임시 프로필
- 보조 PPTX 렌더: LibreOfficeDev 26.8.0.0.alpha0, commit `2c87e51eeaa2b413ff4ae097b2705eea1995d8e5`, PDF 경유 PNG
- PDF → PNG: Poppler `pdftoppm` 26.05.0
- 입력: 아래 네 사례, 각각 960×540px
- 폰트: 동봉한 NanumGothic Regular, SHA-256 `76f45ef4a6bcff344c837c95a7dcc26e017e38b5846d5ae0cdcb5b86be2e2d31`
- 모든 PPTX는 native 도형과 텍스트 상자로 구성되며, 이미지가 없습니다.

원본 SVG를 Chromium에서 직접 렌더링했습니다. PPTX는 LibreOffice로 열어 PDF로 내보낸 뒤 같은 크기의 PNG로 변환했습니다. 정확한 폰트 파일만 포함한 Fontconfig와 독립 렌더러 프로필을 사용했습니다. 원본·기준 PNG를 수정하거나 결과 PNG를 이동·블러·재조정해 통과시키지 않았습니다.

| 입력 | 편집 도형 | 텍스트 상자 | 불일치 픽셀 | 전체 대비 비율 | 0.5% 기준 |
| --- | ---: | ---: | ---: | ---: | --- |
| `schematic.svg` | 12 | 9 | 1,849 | 0.3567% | 통과 |
| `text-layout.svg` | 5 | 9 | 2,375 | 0.4581% | 통과 |
| `markers.svg` | 14 | 10 | 1,999 | 0.3856% | 통과 |
| `text-independent.svg` | 6 | 9 | 2,437 | 0.4701% | 통과 |

비교 설정은 pixelmatch 7.2.0의 `threshold: 0.1`, `includeAA: false`, `maxDiffRatio: 0.005`입니다. 비율은 전체 픽셀 중 차이로 판정한 픽셀의 비율이며, 안티앨리어싱으로 판정된 차이는 제외합니다. 글자 의미 정확도나 모든 SVG에서의 오차 상한을 나타내는 점수가 아닙니다. 전체 비율 개선이 모든 개별 라벨의 개선을 의미하지도 않습니다.

원래 도식의 0.1.0 기본 배치는 2.0123%, 당시 기준선 보정 후에는 0.5494%였습니다. 같은 원본과 비교 조건으로 이번에는 0.3567%를 기록했습니다.

## 공통 프로필

[`examples/libreoffice-dev.config.json`](../examples/libreoffice-dev.config.json)의 최종 보정 필드는 다음과 같습니다. 실제 font 항목에는 family·파일 경로·정확한 SHA-256도 필요합니다.

```json
{
  "baselineShiftEm": -0.156,
  "baselineShiftPt": 0.0625,
  "advanceQuantumPt": 0.1,
  "advanceCorrection": "expand-only",
  "calibrationId": "libreofficedev-26.8-alpha0-2c87e51-macos-nanumgothic-v02"
}
```

네 사례에 동일한 설정을 적용했으며 특정 문구·ID·글자 크기 분기는 없습니다. 기준선의 비례 오차와 PDF → PNG의 정수 픽셀 경계 문제를 함께 보정했습니다. 글리프 advance의 반올림 오차를 평균내어 native 문자 간격에 적용하되, 이미 좁아진 텍스트를 더 줄이는 음수 보정은 사용하지 않습니다.

이는 정확한 LibreOffice 내부 알고리즘을 복원한 결과가 아니라 검증한 근사 프로필입니다. 네 번째 사례는 별도로 작성해 입력을 고정했고, 초기 프로필이 0.6975%로 실패하는 문제를 드러냈습니다. 이후 공통 규칙을 보완해 네 사례 모두를 다시 확인했습니다. 이 사례도 프로필 개선에 활용했으므로 최종 모델을 보지 않은 외부 검증 세트의 결과로 해석하지 마세요.

PowerPoint용 설정이 아니며 다른 렌더러에 그대로 적용하지 마세요. 기본 SDK와 `svg-pptx.config.json`은 이 보정을 자동 적용하지 않습니다.

## 재현하기

[`examples/visual-cases.json`](../examples/visual-cases.json)을 [`scripts/verify-visual.mjs`](../scripts/verify-visual.mjs)에 전달해 네 사례를 일괄 검사합니다. 렌더러를 준비하고 실행마다 새 출력 디렉터리를 지정하세요.

```sh
npm run test:visual -- --out artifacts/visual-run-001 \
  --chromium /absolute/path/to/chromium \
  --soffice /absolute/path/to/soffice \
  --pdftoppm /absolute/path/to/pdftoppm
```

최종 로컬 실행 자료는 `artifacts/visual-v0.2.0-final/`에 보관합니다. `visual-report.json`에 원본·설정·폰트·PPTX·PNG·렌더러 실행 파일의 해시, 실제 버전, 사례별 결과가 있습니다. 각 사례의 `conversion/`, `render/`, `compare/`에서 파일과 차이 이미지를 확인할 수 있습니다. 이전 실패와 진단 자료는 별도 디렉터리에 남겼습니다.

## 미검증 범위

실제 Microsoft PowerPoint에서의 열기·개별 편집·저장·재열기·PNG 내보내기는 이 환경에서 수행하지 못했습니다. Windows COM adapter도 대상 머신에서 별도 검증해야 합니다. 다른 폰트·언어·글자 크기·분수 좌표·슬라이드 크기·출력 해상도·렌더러 버전에서는 재검증이 필요합니다. 필터·그라데이션·marker-mid·복잡한 텍스트 등 미지원 범위는 [지원표](support-matrix.md)를 따릅니다.

PPTX 텍스트는 계속 편집할 수 있지만 문구를 바꿔도 SDK의 폭 보정 계산이 PowerPoint 안에서 자동으로 다시 실행되지는 않습니다. 수정 후 같은 변환 정확도가 필요하면 원본을 갱신하고 다시 변환·검증하세요.
