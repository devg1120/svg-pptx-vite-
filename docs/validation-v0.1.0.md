# 0.1.0 로컬 검증 기록

2026-09-21에 실행한 범위를 기록합니다. 이 문서는 PowerPoint 시각 검증 완료를 의미하지 않습니다.

## 자동 검사

`npm run check`의 48개 테스트가 통과했습니다. SVG 지원/거부 규칙, XML·DrawingML 구조, 한글 폰트·해시, 편집형 도형/텍스트, ZIP 결정성, CLI 상대 경로, 시간대 독립성, 이미지 비교 영역, 렌더러 기준선 보정을 검사합니다. 한글 예제의 입력·폰트·정규화 SVG·PPTX 해시는 `test/fixtures/golden.json`에 고정했습니다.

## 렌더 확인

- Node.js v22.22.3, macOS, x64
- 원본 SVG: Playwright 1.62.1 + Chromium 153.0.8010.48, sRGB, 독립 임시 프로필
- 보조 PPTX 렌더: LibreOfficeDev 26.8.0.0.alpha0, commit `2c87e51eeaa2b413ff4ae097b2705eea1995d8e5`, PDF 경유 PNG
- 입력: `examples/schematic.svg`, 960×540px
- 폰트: 동봉한 NanumGothic Regular, SHA-256 `76f45ef4a6bcff344c837c95a7dcc26e017e38b5846d5ae0cdcb5b86be2e2d31`
- PPTX 내용: 자유형 도형 12개, 텍스트 상자 9개, 이미지 0개

원본 SVG를 Chromium에서 직접 렌더링했습니다. PPTX는 LibreOffice로 열어 PDF로 내보낸 뒤 같은 크기의 PNG로 변환하고 육안 확인했습니다. 렌더러에 폰트를 지정하지 않은 첫 출력에서는 한글이 누락되었습니다. 동일 폰트 파일을 Fontconfig로 지정한 뒤 한글 표시를 확인했습니다.

| 설정 | 불일치 픽셀 | 전체 픽셀 대비 비율 | 예시 기준 0.5% |
| --- | ---: | ---: | --- |
| 기본 텍스트 배치 | 10,432 | 2.0123% | 실패 |
| 해당 환경의 기준선 보정 적용 | 2,848 | 0.5494% | 실패 |

비교 설정은 `threshold: 0.1`, `includeAA: false`, `maxDiffRatio: 0.005`입니다. 기준선 보정은 이 사례의 차이를 줄였지만 설정한 화면 비교 기준을 통과하지는 못했습니다. 남은 글자·선 렌더 차이를 허용할지는 대상 프로젝트가 정해야 하며, 이 결과를 보편적인 정확도 점수로 해석하면 안 됩니다.

`examples/libreoffice-dev.config.json`은 위 환경에서 시험한 **실험용 보정 설정**입니다. `baselineShiftEm: -0.125`를 같은 폰트 해시 및 calibrationId에 연결했습니다. PowerPoint용 설정이 아니며 다른 렌더러에 적용하지 마세요. 여러 폰트 크기와 별도 입력 집합에서 충분히 검증한 범용 프로필도 아닙니다. 기본 예제와 SDK는 보정을 자동 적용하지 않습니다.

원본·정규화 SVG와 `report.json`은 변환 산출물에 남습니다. reference helper의 `renderer.json`, 비교 CLI의 `comparison.json`과 `diff.png`를 함께 보관하여 프로젝트별 기준을 만드세요.

## 미검증 범위

실제 Microsoft PowerPoint에서의 열기·개별 편집·저장·재열기·PNG 내보내기는 이 환경에서 수행하지 못했습니다. Windows COM adapter도 Windows/PowerPoint 환경에서 별도 검증이 필요합니다. 임의 SVG, 미지원 필터·그라데이션·marker·복잡한 텍스트가 재현된다는 주장은 하지 않습니다.
