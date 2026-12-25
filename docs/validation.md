# 변환 결과 검증

검증은 입력 계약, 파일 구조와 편집성, 화면 일치의 세 단계로 나눕니다. 테스트 통과나 PPTX 파일 생성만으로 실제 PowerPoint의 화면 일치를 선언하지 않습니다.

## 입력과 산출물

`lintSvg` 또는 CLI `lint`로 미지원 요소, 모호한 크기, 폰트 매핑 문제를 확인합니다. 오류가 있는 입력은 내보내지 않고, 경고는 이유를 검토합니다.

변환 시 원본 `source.svg`와 정규화 미리보기 `normalized.svg`를 구분하여 보관합니다. 정규화 미리보기는 변환기가 해석한 장면을 확인하는 용도입니다. 원본과 해석 결과가 함께 잘못 바뀌는 회귀를 잡으려면 **원본 SVG를 독립적인 SVG 렌더러로 그린 이미지**가 기준이어야 합니다. `scene.json`과 `report.json`은 해석한 노드 및 사용한 설정·폰트 해시를 확인하는 자료입니다.

회귀 사례마다 다음을 남기는 구성을 권장합니다.

```text
case-name/
  input.svg
  config.json
  reference.png
  powerpoint.png
  renderer.json
```

`renderer.json`에는 대상 운영체제, PowerPoint 버전, 내보내기 방법, 이미지 크기를 기록합니다. 설치한 폰트 해시는 변환의 `report.json`과 함께 별도로 보관합니다. 위 구조는 권장 규칙입니다. 코어 SDK와 별도로 제공하는 아래 Windows adapter를 사용하면 PowerPoint 내보내기와 렌더러 기록을 자동화할 수 있습니다.

## 파일 구조와 편집성

SDK 자체 테스트는 지원 입력의 변환과 오류 처리, DrawingML 구조, 결정적인 출력 등 구현 계약을 검증하는 데 사용합니다. 프로젝트의 회귀 테스트에는 실제 프로젝트 입력도 추가하세요.

실제 PowerPoint에서 대표 파일을 열어 다음을 확인합니다.

1. 복구 경고 없이 열리는지 확인합니다.
2. 개별 도형을 선택하여 이동하고 색과 선을 수정합니다.
3. 텍스트 상자를 선택하여 한글·영문 내용을 수정합니다.
4. 저장 후 다시 열어 편집 결과가 유지되는지 확인합니다.

PPTX에 `p:sp`가 존재한다는 확인만으로 PowerPoint에서의 편집 경험 검증을 대체하지 않습니다.

## 화면 비교

1. 원본 SVG를 고정한 렌더러에서 기준 PNG로 렌더링합니다.
2. 대상 PowerPoint에서 동일한 픽셀 크기로 슬라이드를 PNG로 내보냅니다.
3. 두 이미지의 배경색·종횡비·여백을 맞춥니다. 원본에 투명한 영역이 있으면 PowerPoint 배경과 같은 색으로 합성하는 절차를 고정합니다.
4. 비교 CLI를 실행하고 차이 이미지를 검토합니다.

```sh
npx svg-pptx compare ./reference.png ./powerpoint.png \
  --out ./artifacts/comparison --max-diff-ratio 0.005
```

CLI는 `comparison.json`과 `diff.png`를 저장합니다. 프로그래밍 방식으로는 `comparePng(referenceBuffer, actualBuffer, { threshold, maxDiffRatio })`를 사용합니다. 반환값에는 `passed`, `width`, `height`, `diffPixels`, `diffRatio`, `diffPng`, `regions`가 포함됩니다.

입력은 같은 크기의 PNG여야 합니다. `threshold`는 픽셀 색 차이에 대한 민감도, `maxDiffRatio`는 허용하는 전체 불일치 픽셀 비율입니다. 둘은 서로 다른 값이며 허용 기준을 기록할 때 모두 남기세요. 기본값은 `threshold: 0.1`, `maxDiffRatio: 0.005`, `includeAA: false`이며 기본 설정은 pixelmatch가 안티앨리어싱으로 판정한 차이를 집계에서 제외합니다.

`maxDiffRatio: 0.005`는 예시일 뿐 일반 품질 기준이 아닙니다. 서로 다른 텍스트 렌더러의 안티앨리어싱 때문에 작은 차이가 생길 수 있습니다. 허용값을 올리기 전에 글자 기준선 이동, 대체 폰트, 잘림, 화살촉 방향이나 선 두께 차이인지 먼저 확인합니다.

전체 픽셀 비율은 화면에서 작은 비중을 차지하는 오류를 놓칠 수 있습니다. API의 `regions`로 텍스트 라벨, 화살촉, 경계선 등의 주요 영역에 별도 허용값을 지정할 수 있습니다. 예를 들어 `regions: [{ name: 'arrowhead', x: 100, y: 80, width: 40, height: 40, maxDiffRatio: 0.01 }]`처럼 PNG 안의 정수 좌표 사각형을 전달합니다. 전체 및 모든 영역 검사가 통과해야 `passed`가 됩니다. SDK는 의미 기반 비교나 OCR로 글자 정확성을 판정하지 않으므로 사람이 확대 확인하는 절차도 필요합니다.

## CI 운영

모든 PR에서는 `npm ci`, SDK/프로젝트 테스트, 입력 lint와 고정한 원본 렌더링을 실행합니다. PowerPoint 렌더를 실행할 수 있는 별도 환경이 있다면 그 결과까지 비교합니다. 환경이 없으면 PowerPoint 검증을 릴리스 조건으로 수동 수행하고 결과 PNG를 CI에 제공합니다.

LibreOffice는 파일 손상과 큰 배치 회귀를 빠르게 찾아내는 보조 렌더러로 사용할 수 있습니다. 결과는 PowerPoint와 다를 수 있으므로 LibreOffice 비교 통과를 PowerPoint 검증 통과로 표시하지 마세요.

각 회귀 사례는 서로 다른 원인을 분리할 수 있을 만큼 작게 유지합니다. 다음 유형부터 추가하는 것이 유용합니다.

- 한글·영문·숫자와 punctuation, 일반체·굵은체·기울임체
- `start`/`middle`/`end` 정렬, 긴 라벨과 좁은 여백
- 중첩 transform과 viewBox 종횡비 처리
- 곡선·호·둥근 사각형과 작은 화살촉
- 얇은 선, 선 끝·결합, 겹친 도형과 개별 투명도
- 반드시 거부해야 하는 marker-mid, 잘리는 marker, clip, filter, 미등록 폰트 등의 입력

SDK 업그레이드 때 차이가 생기면 원본 SVG → 정규화 미리보기 → PowerPoint 출력 순서로 비교하여 어느 단계가 바뀌었는지 찾습니다. 기준 이미지를 일괄 덮어써 테스트를 통과시키지 말고, 승인한 의도적 변경만 갱신합니다.

고정 환경의 바이트 회귀 기준은 `test/fixtures/golden.json`의 해시로 관리합니다. 실패하면 입력, 폰트, SDK, 의존성 또는 런타임 중 무엇이 달라졌는지 먼저 확인하세요. 의도한 변경임을 검토한 뒤 해당 기준만 갱신하며, golden 해시가 맞는다는 이유로 실제 PowerPoint 화면 검증을 생략하지 않습니다.

CLI는 성공 시 `0`, SVG/폰트 사전 검사 실패 또는 비교 허용값 초과 시 `1`, 잘못된 인수·입력/설정 파일 읽기 실패·기타 실행 오류 시 `2`를 반환합니다. 등록한 폰트 파일의 누락도 사전 검사 실패 `1`에 포함합니다. CI는 종료 코드를 확인하고 실패한 실행의 출력 디렉터리에 남은 이전 결과를 재사용하지 않아야 합니다.

## 원본 SVG의 Chromium reference 생성

### 여러 사례를 0.5% 기준으로 한 번에 검사하기

0.2.0의 [`scripts/verify-visual.mjs`](../scripts/verify-visual.mjs)는 원본 SVG 렌더, SDK 변환, LibreOffice PDF 내보내기, PNG 비교와 재현 정보 수집을 한 번에 실행합니다. **LibreOffice 보조 검사**이며, 실제 PowerPoint 검증은 아래 Windows adapter로 별도 수행합니다.

```sh
npm run test:visual -- --out artifacts/visual-run-001 \
  --chromium /absolute/path/to/chromium \
  --soffice /absolute/path/to/soffice \
  --pdftoppm /absolute/path/to/pdftoppm
```

실행에 필요한 세 렌더 프로그램과 Playwright를 준비하고, 프로그램 실행 권한이 있는 환경에서 호출합니다. `--out`은 새 디렉터리여야 합니다. [`examples/visual-cases.json`](../examples/visual-cases.json)에 도식, 다양한 글자 크기·정렬, marker 사례를 등록했습니다. 소비 프로젝트는 이 manifest를 복사하고 `svg`·`config`를 자신의 입력 경로로 바꿉니다. 설치 후에는 `node ./node_modules/svg-pptx-kit/scripts/verify-visual.mjs --cases ./visual-cases.json --out ./artifacts/visual-run-001`로 실행할 수 있습니다.

허용 기준은 `threshold: 0.1`, `includeAA: false`, `maxDiffRatio: 0.005`로 고정합니다. 이는 **전체 픽셀 중 pixelmatch가 차이로 판정한 픽셀의 비율**이며, 안티앨리어싱으로 판정된 차이는 제외합니다. 의미 정확도 99.5%나 모든 SVG·PowerPoint 환경의 오차 상한을 뜻하지 않습니다. 원본 이미지를 이동·확대·블러 처리해서 점수를 조정하지 않습니다.

원본·설정·정확한 폰트 파일을 동결한 뒤 임시 폰트 캐시와 별도 LibreOffice 프로필로 실행합니다. `visual-report.json`에서 사례별 차이 비율과 해시, 실제 렌더러 버전을 확인할 수 있습니다. 하나라도 0.5%를 넘으면 종료 코드 `1`, 실행 오류는 `2`입니다. 산출물 구조와 manifest 계약은 [실행 도구 안내](../scripts/verify-visual-notes.md)에 있습니다.

### 단일 원본 기준 이미지 생성

[`scripts/render-reference.mjs`](../scripts/render-reference.mjs)는 **원본 SVG XML**을 Chromium에서 렌더링하는 선택적 helper입니다. 정규화 미리보기나 scene graph로 기준 이미지를 다시 그리지 않습니다. SDK 저장소에서 개발 의존성을 포함해 `npm ci`를 실행하면 고정된 `playwright@1.62.1`이 설치되며, 브라우저 설치는 별도로 수행합니다.

```sh
npm ci
npx playwright install chromium
node scripts/render-reference.mjs examples/schematic.svg \
  --config examples/svg-pptx.config.json \
  --out artifacts/reference --width 1600
```

SDK를 설치한 소비 프로젝트에는 SDK의 개발 의존성이 설치되지 않으므로 다음처럼 준비합니다. 의존성 변경은 소비 프로젝트의 lockfile에 함께 기록합니다.

```sh
npm install --save-dev --save-exact playwright@1.62.1
npx playwright install chromium
node node_modules/svg-pptx-kit/scripts/render-reference.mjs ./diagram.svg \
  --config ./svg-pptx.config.json \
  --out ./artifacts/reference --width 1600
```

helper는 Playwright 버전이 `1.62.1`과 다르면 실행을 거부합니다. Playwright가 선택하는 Chromium과 운영체제를 고정하고, 각 실행의 `renderer.json`에 기록된 실제 버전도 비교하세요. `--executable "/absolute/path/to/chrome"`으로 다른 Chromium 실행 파일을 지정할 수도 있지만, 해당 바이너리의 버전과 SHA-256을 별도 관리해야 하며 기존 기준과 동일한 렌더러라고 간주하지 않습니다.

원본 SVG에는 `xmlns="http://www.w3.org/2000/svg"`, 명시적인 `width`와 `height`가 필요합니다. 코어 SDK가 `viewBox`에서 크기를 유도할 수 있는 입력이어도 이 helper는 거부합니다. 사전 lint도 통과해야 합니다. `--config`의 폰트 상대 경로는 설정 파일 디렉터리 기준이며, 해시를 확인한 폰트 bytes를 브라우저의 `@font-face`에 직접 로드합니다. 원본 SVG는 변경하지 않습니다.

출력은 다음 세 파일입니다.

| 파일 | 용도 |
| --- | --- |
| `source.svg` | 입력 bytes 그대로 보존한 원본 |
| `reference.png` | 원본 SVG를 Chromium으로 렌더링한 기준 PNG |
| `renderer.json` | Playwright·Chromium·Node·OS/architecture, source/config/font 해시, PNG 해시와 렌더 설정 |

새 브라우저 프로필에서 흰색 배경, sRGB, device scale 1로 렌더링합니다. 기존 브라우저 로그인이나 프로필을 사용하지 않으며 외부 요청은 차단합니다. `--width` 기본값은 1600px이고 높이는 원본 종횡비로 반올림합니다. 각 축 16384px, 전체 1억 픽셀을 초과하는 요청은 거부합니다. 비교할 PowerPoint PNG도 같은 크기로 내보내세요.

helper는 출력 폴더의 위 세 파일을 다시 쓸 수 있으므로 검증 사례마다 전용 디렉터리를 사용합니다. 종료 코드는 성공 `0`, 사전 검사·명시 viewport 요구 위반 `1`, 인수·입력/설정 파일·브라우저 등 실행 오류 `2`입니다. SDK가 성공했더라도 namespace 등의 브라우저 파싱 조건이나 폰트 로딩에서 추가로 실패할 수 있습니다. PNG 생성 성공은 PowerPoint와의 시각적 일치를 뜻하지 않습니다.

렌더러 설치와 동작의 세부 사항은 [reference helper 안내](../scripts/render-reference-notes.md)를 참고하세요.

## Windows PowerPoint 내보내기 adapter

[`scripts/export-powerpoint.ps1`](../scripts/export-powerpoint.ps1)는 설치된 Windows 데스크톱 PowerPoint를 COM으로 실행하여 슬라이드를 PNG로 내보내는 보조 스크립트입니다. Windows PowerShell 5.1 이상과 로그인된 데스크톱 세션이 필요합니다. **현재 개발 환경에서는 Windows·PowerPoint 실행 및 PowerShell 문법 parser 검증을 수행하지 못했습니다.** 첫 도입 시 대상 머신에서 아래 명령을 실행하고 산출물과 편집성을 확인하세요.

먼저 PowerPoint 창을 모두 닫고 변환에 사용한 폰트를 설치합니다. 스크립트는 기존 PowerPoint 프로세스가 있으면 시작을 거부합니다. 다음은 SDK 저장소에서 실행하는 예시입니다.

```powershell
powershell.exe -NoProfile -STA -File .\scripts\export-powerpoint.ps1 `
  -InputPptx .\artifacts\diagram\editable.pptx `
  -OutputDirectory .\artifacts\powerpoint `
  -Width 1600
```

설치한 npm 패키지에서는 `-File .\node_modules\svg-pptx-kit\scripts\export-powerpoint.ps1`로 경로를 바꿉니다. 로컬 실행 정책으로 차단되면 조직에서 정한 스크립트 실행·서명 절차를 따르세요.

가로 크기의 기본값은 1600px이며 높이는 `PageSetup.SlideWidth`와 `SlideHeight`의 비율로 반올림하여 계산합니다. 두 축은 adapter에서 1–10000px로 제한합니다. 읽기 전용으로 연 파일의 각 슬라이드에 `Slide.Export`를 호출하고, PNG 헤더에서 실제 크기를 확인합니다. [Microsoft의 열기 API](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.presentations.open), [슬라이드 크기 API](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.pagesetup.slidewidth), [PNG 내보내기 API](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.slide.export)를 사용합니다.

출력은 `slide-0001.png`, `slide-0002.png`와 `renderer.json`입니다. manifest에는 PowerPoint version/build, OS, 픽셀 크기, 입력 PPTX 해시, 출력 파일명과 SHA-256을 기록합니다. COM 종료와 참조 해제는 `finally`에서 시도하며 사용자의 기존 프로세스를 강제 종료하지 않습니다.

기본적으로 비어 있거나 새로 만드는 출력 디렉터리만 허용합니다. 이전 내보내기를 교체하려면 `-Overwrite`를 추가합니다. 이 경우에도 이 adapter의 `renderer.json`과 거기에 나열된 PNG만 있는 디렉터리여야 하며, 다른 파일이나 하위 폴더가 있으면 거부합니다. 모든 슬라이드가 성공적으로 렌더링된 뒤에만 이전 산출물을 교체합니다.

기준 SVG도 같은 크기로 렌더링한 뒤 비교합니다.

```sh
npx svg-pptx compare ./reference.png ./artifacts/powerpoint/slide-0001.png \
  --out ./artifacts/comparison --max-diff-ratio 0.005
```

이 adapter는 폰트를 설치하거나 실제 설치 파일의 해시를 자동 수집하지 않습니다. 폰트는 `report.json`의 해시와 대조하고, PowerPoint에서 대체되지 않았는지 직접 확인합니다. 실행 시각은 provenance 정보이므로 `renderer.json`의 바이트 동일성을 검사하지 마세요.

## 텍스트 기준선 보정 검증

동일 폰트 파일을 써도 렌더러에 따라 텍스트의 수직 위치가 달라질 수 있습니다. 선택 필드 `fonts[].baselineShiftEm`은 **PPTX 텍스트 상자만** `fontSize × baselineShiftEm`만큼 이동합니다. 원본 SVG와 `normalized.svg`의 텍스트 좌표는 바꾸지 않습니다. 허용 범위는 `[-1, 1]`, 기본값은 `0`이며 양수는 아래·음수는 위로 이동합니다. SDK는 보정값을 자동 추정하지 않습니다.

1. `baselineShiftEm: 0`으로 원본 기준 PNG와 실제 대상 PowerPoint PNG를 만듭니다. 폰트 대체나 글리프 누락이 없는지 먼저 확인합니다.
2. 여러 글자 크기와 한글·영문·숫자를 포함한 사례에서 수직 차이를 확인합니다. 보정용 사례와 별도의 확인용 사례를 함께 준비합니다.
3. 대상 환경에서 값을 조정하고 전체 및 주요 텍스트 영역을 다시 비교합니다. 보정 사례뿐 아니라 확인용 사례에서도 개선되는지 검토합니다.
4. 승인한 값만 공통 font 설정에 저장합니다. `0`이 아닌 값에는 정확한 폰트 `sha256`과 `calibrationId`가 필수입니다. 식별자에 대응하는 검증 자료에는 PowerPoint·OS·폰트·렌더러 버전과 비교 결과를 남깁니다.

`baselineShiftPt`로 포인트 단위의 고정 이동을 함께 사용할 수 있습니다. 범위는 `[-100, 100]`, 기본값은 `0`이며 SVG 배율에 따라 변하지 않습니다. PDF 텍스트 기준선이 수치상 맞더라도 PNG 래스터화가 정수 픽셀 경계의 반대편에 놓이면 화면이 한 픽셀 어긋날 수 있으므로, 좌표값만으로 프로필을 승인하지 않습니다.

적용한 값과 프로필 식별자는 `report.json`의 `fonts`에서 확인합니다. 다른 렌더러·폰트 파일·버전에서는 재검증하며, LibreOffice에서 얻은 값을 PowerPoint용으로 그대로 사용하지 않습니다. 이 필드는 수직 위치 보정용이므로 글자 폭·커닝·줄바꿈·shaping 차이를 해결하지 않습니다. 고정 비율의 이동으로 해결되지 않는 차이는 별도로 분석해야 합니다.

0.2.0의 선택적인 폭 보정 모델과 수동 문자 간격 설정은 [도입 가이드의 글자 폭 보정](adoption-guide.ko.md#글자-폭의-누적-오차-보정)에 설명합니다. 모델을 선택한 뒤에는 새 문구·크기·정렬의 독립 사례도 추가하고 보정값을 고정한 상태로 검사합니다. 비교 허용값을 올리거나 원본 이미지를 이동·블러 처리해서 통과시키지 않습니다. 전체 불일치 비율이 낮아져도 모든 라벨이 개선되었다는 뜻은 아닙니다.

## 재현성의 범위와 남은 한계

- ZIP 항목 시간과 문서 속성처럼 결과를 불필요하게 바꾸는 값은 고정합니다. 같은 입력과 설정뿐 아니라 같은 실행 환경·폰트·의존성도 유지해야 합니다.
- 서로 다른 런타임, 압축 라이브러리, 운영체제에서 PPTX 바이트가 항상 같다는 보장은 없습니다. 고정 환경의 바이트 비교와 화면 비교는 서로 다른 검사입니다.
- 폰트 파일로 폭을 측정해도 PowerPoint의 shaping, 자간, glyph 배치가 fontkit과 완전히 같지는 않을 수 있습니다. 복잡한 문자 조합과 긴 텍스트는 실제 대상 환경 검증이 필요합니다.
- SVG 호의 곡선 변환, 좌표의 DrawingML 단위 반올림, 렌더러의 선 처리 때문에 작은 화면 차이가 남을 수 있습니다.
- 테스트된 입력 범위 밖의 SVG를 변환 가능하다고 추정하지 않습니다. 새 기능은 구현·회귀 입력·실제 PowerPoint 확인을 함께 추가합니다.
- 코어 SDK는 PowerPoint나 폰트 설치를 포함하지 않습니다. 보조 Windows adapter는 대상 머신에서 별도 실행 검증이 필요하며, 현재 저장소의 자동 테스트는 모든 PowerPoint 버전에서의 시각 검증을 뜻하지 않습니다.
