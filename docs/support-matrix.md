# SVG 입력 지원표 — 0.2.0

이 표는 이 SDK의 계약입니다. SVG 규격 전체나 PowerPoint의 SVG 가져오기 기능을 설명하는 표가 아닙니다. 지원하지 않는 시각적 요소와 속성은 진단 오류로 보고하고 PPTX 변환을 중단합니다. 이미지 fallback은 없습니다.

| 기능 | 상태 | 조건과 결과 |
| --- | --- | --- |
| `rect`, 모서리가 둥근 `rect` | 지원 | 개별 자유형 경로로 출력 |
| `circle`, `ellipse` | 지원 | 편집 가능한 경로로 출력; 곡선 근사 경고 발생; ellipse는 `rx`와 `ry` 모두 명시해야 함 |
| `line`, `polyline`, `polygon`, `path` | 지원 | 절대 좌표 경로로 정규화; 호는 곡선으로 근사하고 경고 |
| `<g>`와 그리기 순서 | 지원 | 속성과 변환을 각 노드에 적용; PPT 그룹 구조 보존은 보장하지 않음 |
| `viewBox`, `preserveAspectRatio` | 지원 | 출력 캔버스 좌표로 정규화 |
| `width`와 `height` | 지원 | 둘 다 명시 권장; 둘 다 없고 유효한 `viewBox`가 있으면 크기를 유도하고 경고 |
| 절대 길이 단위 | 지원 | 단위 없음, `px`, `pt`, `pc`, `mm`, `cm`, `in`; SVG의 CSS 픽셀 기준으로 환산 |
| `%`, `em`, `rem` 등 상대 길이 | 미지원 | 뷰포트나 폰트에 맞춰 추측하지 않음 |
| 도형의 affine transform | 제한 지원 | 경로 좌표에 적용; 선이 있는 도형의 비균일 배율은 거부 |
| 단색 채우기와 선 | 지원 | hex, `rgb()`/`rgba()`, `currentColor`, 제한된 이름 색상; hex 권장 |
| `none` 색상 | 제한 지원 | `fill="none"`, `stroke="none"`은 허용; `color="none"`은 거부 |
| `fill-opacity`, `stroke-opacity` | 지원 | 개별 채우기·선의 투명도 |
| 요소 `opacity` | 제한 지원 | 채우기와 선 중 하나만 그리는 요소에 허용; 둘을 함께 그리면서 1 미만이면 거부 |
| 선 끝/결합 | 지원 | `stroke-linecap`, `stroke-linejoin`, `stroke-miterlimit` |
| `stroke-dasharray` | 제한 지원 | 양수 배열; 홀수 길이는 반복; 일부 성분만 0이면 거부하고 전부 0이면 실선 |
| `stroke-dashoffset` | 제한 지원 | 0만 허용 |
| 인라인 presentation attribute와 style | 제한 지원 | 지원 목록에 있는 속성만 허용 |
| CSS 스타일시트·선택자·class | 미지원 | 외부 스타일과 cascade를 추측하지 않음 |
| 한 줄 `<text>` | 제한 지원 | 명시적 폰트 매핑, 한 개의 폰트 패밀리, alphabetic baseline |
| 폰트 파일 | 제한 지원 | 정적 TTF/OTF face; 가변 폰트와 폰트 컬렉션은 미지원 |
| 텍스트 굵기/스타일 | 제한 지원 | normal/400, bold/700; normal 또는 italic; 해당 폰트 파일 필요 |
| `text-anchor` | 지원 | `start`, `middle`, `end` |
| 텍스트 transform | 제한 지원 | 평행 이동과 양수의 균일 배율; 회전·기울이기·반사는 미지원 |
| 여러 줄·`tspan`·`textPath` | 미지원 | 한 줄마다 별도 `<text>` 생성; 원본 text 내용 안의 개행 문자도 거부 |
| 텍스트 공백 | 제한 지원 | 탭은 공백으로 변환; 기본은 연속 공백 축약·양끝 제거, `xml:space="preserve"`는 유지 |
| 커닝·합자·언어별 shaping | 제한 | fontkit으로 측정; PowerPoint의 실제 텍스트 배치와 같다고 보장하지 않음 |
| 렌더러별 텍스트 보정 | 선택 지원 | 폰트 해시·프로필 ID가 필요한 기준선/advance grid/수동 자간 설정; 기본 비활성화, 원본 SVG에는 적용하지 않음 |
| RTL·양방향 텍스트 | 미지원 | 아랍어·히브리어 등의 우측 진행 레이아웃과 bidi 제어 문자 거부 |
| 없는 글리프·미등록 폰트 | 거부 | 운영체제의 대체 폰트나 합성 굵기·기울임을 사용하지 않음 |
| `marker-start`, `marker-end` | 제한 지원 | `line`, `polyline`, 열린 `path`에 같은 SVG의 `url(#id)` 참조; 각 화살촉을 별도 편집 경로로 출력 |
| marker 좌표·크기·방향 | 제한 지원 | `markerUnits="strokeWidth"`/`"userSpaceOnUse"`, 숫자 `refX/refY`, `markerWidth/Height`, `viewBox`, `preserveAspectRatio`, `orient="auto"`/`"auto-start-reverse"`/각도 |
| marker 내부 콘텐츠 | 제한 지원 | 기본 도형·경로·그룹과 단색; `context-fill`/`context-stroke`로 참조 도형의 색상 사용 가능; 텍스트·중첩 marker는 거부 |
| marker 클리핑 | 제한 지원 | 기본 hidden overflow에서는 채움·선 전체가 viewport 안에 있음을 증명할 수 있어야 함; 아니면 거부. `overflow="visible"`은 허용 |
| `marker-mid`, 닫힌 경로 marker | 미지원 | 중간·닫힌 꼭짓점의 방향 처리는 별도 구현 필요; 명시적 도형 사용 |
| `vector-effect` | 미지원 | `non-scaling-stroke` 등 거부 |
| 그라데이션·패턴 | 미지원 | 단색 또는 생성 단계에서 분할한 도형 사용 |
| 필터·마스크·`clipPath` | 미지원 | 지원하지 않는 합성 효과 거부 |
| 그룹 투명도 | 미지원 | 개별 도형의 투명도로 치환하지 않음 |
| `fill-rule="evenodd"` | 미지원 | nonzero winding으로 표현 가능한 경로를 생성 |
| `<image>`, `<use>`, 외부 참조 | 미지원 | 이미지를 넣거나 참조를 임의로 해석하지 않음 |
| script, `foreignObject`, DOCTYPE/entity | 거부 | 실행 또는 외부 자원 로드 없음 |
| 제목·설명·일부 비시각 메타데이터 | 허용 | 슬라이드 시각 요소로 출력하지 않음 |

정확한 경계 사례는 lint 결과를 우선 확인하세요. 이름이 지원되는 요소라도 미지원 속성을 함께 쓰면 변환이 거부될 수 있습니다. 글자가 없는 SVG는 폰트 매핑이 필요하지 않지만, 텍스트가 있으면 해당 family/weight/style 파일을 제공해야 합니다.

moveto만 있는 경로나 단일점 polyline의 marker 자동 방향은 렌더러 차이 때문에 거부합니다. 명시적인 숫자 방향 또는 실제 선분을 사용하세요. 확장 결과는 최대 20,000개 노드, 200,000개 경로 명령, 1,000,000개 경로 숫자 좌표로 제한하며, 초과하면 `INPUT_LIMIT`으로 중단합니다.

호, 원·타원, 둥근 모서리는 cubic curve로 근사하므로 `ARC_APPROXIMATION` 경고가 발생할 수 있습니다. 변환은 가능하지만 화면 비교에서 해당 경계를 확인해야 합니다.

## PowerPoint 결과의 편집성

각 도형은 DrawingML 자유형 경로, 각 텍스트 줄은 PowerPoint 텍스트 상자입니다. 도형 위치와 크기·채우기·선 및 글자 내용을 편집할 수 있습니다. 문자를 경로로 바꾸지 않습니다. marker의 구성 도형도 참조마다 별도 경로로 확장하며, 선과 화살촉을 각각 편집할 수 있습니다. 선을 옮겼을 때 화살촉이 자동 추적하는 연결 관계는 생성하지 않습니다.

편집 가능한 자유형 경로는 PowerPoint의 원래 사각형·원·연결선·차트 객체와 같지 않습니다. 사각형의 전용 모서리 조절 핸들, 원의 전용 동작, 연결선 끝점 추적, 차트 데이터 편집, 도식 의미 구조는 보장하지 않습니다. SVG DOM의 그룹 구조도 그대로 옮기지 않습니다.

텍스트 상자는 SVG 기준선과 측정한 폭으로 배치하고, 내부 여백·자동 줄바꿈·자동 맞춤을 명시적으로 제어합니다. 긴 텍스트로 수정하면 기존 도형과 겹칠 수 있으며 자동 레이아웃을 수행하지 않습니다.

슬라이드 높이는 원본 종횡비에 따라 결정됩니다. 가로나 세로가 PowerPoint 제한인 56인치를 넘는 설정은 오류입니다. 최종 글자 크기는 1–4000pt 범위이며 0.01pt 단위로 기록합니다. 폰트는 PPTX에 포함되지 않습니다.
