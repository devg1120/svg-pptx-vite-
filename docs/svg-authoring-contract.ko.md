# SVG 생성기와 LLM에 전달할 작성 계약

이 문서는 `svg-pptx-kit@0.2.0`의 엄격한 입력 범위에서 인포그래픽과 schematic을 만들기 위한 생성 규칙입니다. 생성기의 프롬프트나 저장소 지침에 아래 블록을 복사하고 프로젝트 값 세 곳을 채우세요. 최종 검증은 SDK `lint`가 수행합니다. SVG 생성과 변환 모두 일반 코드로 실행할 수 있으며 LLM은 필수 의존성이 아닙니다.

## 복사할 지침

```text
목표: svg-pptx-kit@0.2.0으로 변환했을 때 글자와 도형을 각각 편집할 수 있는 SVG를 생성한다.

프로젝트 값:
- 캔버스: [예: 960 × 540 CSS px]
- 사용 가능한 폰트 face: [예: family=NanumGothic, weight=400, style=normal]
- 화면에 표현할 내용: [프로젝트의 실제 도표 내용]

필수 출력 규칙:
1. 단일 SVG 파일을 출력한다. 루트에 xmlns="http://www.w3.org/2000/svg",
   숫자 width/height와 viewBox="0 0 WIDTH HEIGHT"를 명시한다.
2. 기본 요소는 rect, circle, ellipse, line, polyline, polygon, path,
   g, text를 사용한다. 화살표 정의에 defs/marker를 사용할 수 있다.
   각 시각 요소와 참조 정의에는 고유한 id를 부여한다.
3. 모든 좌표, 크기, 글자 크기를 숫자로 확정한다. 단위 없음 또는 px를
   사용하고 %, em, rem, CSS calc()를 사용하지 않는다.
   ellipse에는 rx와 ry를 모두 명시한다.
4. 단색 hex 색상을 사용한다. 각 도형의 fill과 필요한 stroke를 명시한다.
   채우기나 선이 없으면 "none"을 명시한다. color="none"은 쓰지 않는다.
5. 스타일은 지원되는 presentation attribute로 표현한다.
   style 요소, CSS 선택자/class, 외부 스타일시트, CSS 변수는 사용하지 않는다.
6. 한 text 요소에는 한 줄만 넣는다. 여러 줄은 x/y를 명시한 별도 text로
   나누고, 내부 tspan, textPath, 자동 줄바꿈을 사용하지 않는다.
   소스 정렬을 위한 개행도 text의 시작 태그와 종료 태그 사이에 넣지 않는다.
7. font-family에는 위에 등록된 하나의 실제 family 이름을 사용한다.
   폰트 fallback 목록이나 sans-serif 같은 generic family를 사용하지 않는다.
   font-size와 font-weight/font-style을 명시하며, 등록되지 않은 face를 쓰지 않는다.
   SDK는 400 또는 700, normal 또는 italic만 허용한다. 일반체 파일만
   등록되어 있으면 700이나 italic을 사용하지 않는다.
8. text의 x/y는 alphabetic baseline 기준이다. 중앙 정렬은 text-anchor="middle",
   오른쪽 정렬은 text-anchor="end"로 표현한다. dominant-baseline="middle"
   등으로 수직 정렬하지 않는다. 수직 위치는 y를 직접 계산한다.
9. 텍스트에 회전·기울임·반사·비균일 배율을 적용하지 않는다.
   글자를 경로로 변환하지 않는다. 문자 그대로의 개별 편집성을 유지한다.
10. 선이 있는 도형에 비균일 배율이나 shear를 적용하지 않는다.
    가능하면 transform을 사용하지 않고 최종 좌표로 생성한다.
11. 화살표는 선 또는 path와 별도 polygon/path 화살촉으로 생성하거나,
    line/polyline/열린 path에 marker-start/marker-end="url(#ID)"를 쓴다.
    marker는 같은 SVG의 defs에 정의하고 orient="auto-start-reverse",
    markerUnits, markerWidth/Height, refX/refY, viewBox를 명시한다.
    화살촉은 단색 path/polygon으로 만들고 overflow="visible"을 명시한다.
    marker-mid, 중첩 marker, marker 내부 text/clip/filter는 사용하지 않는다.
12. 그라데이션, pattern, filter, mask, clipPath, 그룹 opacity,
    vector-effect, evenodd fill-rule은 사용하지 않는다.
13. image, use, 외부 URL/참조, foreignObject, script, DOCTYPE,
    entity 선언은 사용하지 않는다. 이미지나 HTML로 도표를 대체하지 않는다.
14. 텍스트 장식·문자 간격·문자별 위치 조정·텍스트 stroke·세로쓰기·RTL
    레이아웃을 사용하지 않는다. 긴 문구는 줄을 나눠 각 줄을 따로 배치한다.
15. 모든 도형과 텍스트를 캔버스 안에 배치한다. 긴 라벨, 선 끝,
    화살촉 주변에는 여유를 두고 글자가 도형 경계에 걸치지 않게 한다.
16. 필요하지 않은 편집기 전용 속성이나 namespace, data/aria 속성을
    덧붙이지 않는다. SVG 표준 속성이어도 SDK의 지원 목록 밖이면 쓸 수 없다.

검증 규칙:
- SDK lint 결과를 받아 오류가 있으면 SVG 생성 쪽에서 수정한다.
- 지원되지 않는 기능을 숨기거나 raster/image fallback으로 우회하지 않는다.
- lint/변환 성공을 PowerPoint 화면 동일성 검증이라고 표현하지 않는다.
  실제 PowerPoint 렌더와 원본 SVG 렌더를 비교해야 한다.
```

이 블록은 SDK가 허용하는 모든 기능을 최대한 활용하려는 규칙이 아닙니다. 다양한 생성기가 반복해서 지킬 수 있도록 더 좁은 범위와 명시적인 표현을 사용합니다. 프로젝트에서 기능을 늘릴 때는 [지원표](support-matrix.md)와 실제 lint 결과를 확인하고 회귀 자료를 추가하세요.

## 화살표와 여러 줄 텍스트 예시

아래 SVG는 [동봉 예제 설정](../examples/svg-pptx.config.json)의 `NanumGothic` 일반체로 검증할 수 있습니다. 선과 화살촉, 각 텍스트 줄은 서로 다른 편집 요소입니다.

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
        font-style="normal" fill="#0F172A">입력 분석</text>
  <text id="source-detail" x="220" y="298" text-anchor="middle"
        font-family="NanumGothic" font-size="16" font-weight="400"
        font-style="normal" fill="#475569">지원 범위와 폰트 확인</text>
  <text id="target-title" x="740" y="278" text-anchor="middle"
        font-family="NanumGothic" font-size="24" font-weight="400"
        font-style="normal" fill="#0F172A">편집 가능한 PPTX</text>
</svg>
```

`diagram.svg`로 저장했다면 SDK 저장소에서:

```sh
node src/cli.js lint ./diagram.svg --config ./examples/svg-pptx.config.json
node src/cli.js convert ./diagram.svg --config ./examples/svg-pptx.config.json --out ./artifacts/diagram
```

위 예제는 동봉한 설정으로 lint를 통과합니다. 둥근 사각형의 모서리는 곡선으로 근사하므로 `ARC_APPROXIMATION` 경고 두 개가 발생합니다.

## 재사용 가능한 marker 예시

0.2.0부터 같은 SVG 안의 marker 정의를 여러 선에서 사용할 수 있습니다. 아래 정의는 시작 방향을 뒤집고 끝 방향은 접선에 맞추며, 각각의 선 색을 화살촉에 적용합니다.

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

위 조각은 루트 SVG 안에 배치합니다. 전체 실행 예제는 [`examples/markers.svg`](../examples/markers.svg)에 있습니다. marker 내부에 여러 도형을 넣으면 각 도형이 별도 편집 요소로 출력됩니다. `marker-mid`, 닫힌 경로의 marker, 실제로 잘라야 하는 marker 콘텐츠는 지원하지 않습니다.

입력 SVG, 생성 코드 또는 프롬프트, 폰트 설정과 SDK 버전을 함께 보관하세요. 이 규칙을 모든 소비 프로젝트에 공유하면 생성 단계의 변동을 줄일 수 있으며, 지원 기능 추가와 버전 업그레이드를 공통 저장소에서 관리하기 쉬워집니다.
