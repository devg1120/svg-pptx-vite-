# 複数のプロジェクト向けSDKの概要

目標は、プロジェクトごとに新しいコンバーターを組み立てる必要性を減らすことです。変換コードだけでなく、SVGの作成ルール、フォント、バージョン、検証基準も1つの契約で管理します。..

## 1. プロジェクトのインプット契約の決定

[応募フォーム](support-matrix.md)SVGをジェネレーターの出力ルールとして使用します。LLMこのプロジェクトまたは別のプロジェクトのジェネレーターに直接渡されるテキストは次のとおりです。 [コピー可能なSVG契約書の作成](svg-authoring-contract.ja.md)これはにあります。登録されているフォントのリストとプロジェクトに応じたキャンバスサイズを入力し、プロンプトとSDK Manageのバージョンをまとめて入力するだけです。

- キャンバスサイズと `ビューボックス`座標を数値で指定し、確認してください。
- クラスと外部スタイルシートのプレゼンテーション属性の代わりにCSSがサポートされているか、インラインスタイルが使用されています。
- フォントファミリー·サイズ·フォントの太さ·スタイルを指定します。各行について `<text>`は個別に作成され、改行位置はジェネレーターによって決定されます。
- 矢印の先端を別々に作成する `パス`/`多角形` または、サポートの範囲 `マーカー開始`/`マーカー終了`Create as. markeris converted into a separate freeform shape, so the connection semantics or endpoint tracking are stored in the generator's data model.
- Unsupported features such as filters, masks, clipping, and gradients will not be generated. If this feature is absolutely necessary, use the common SDKImplement it in , add regression cases, and then introduce it.

Converting text to outlines to reduce visual errors removes the text's editability. If there is a requirement to keep the text as text, it should be addressed by managing the font and layout..

## 2. ディストリビューションユニットの修正

SDKのみのバージョンで、責任のあるリポジトリでのテストに合格したもの `npm pack`としてパッケージ化します。消費プロジェクトには、ファイル依存関係としてtarballInstall  が含まれ、, `package-lock.json`ã³ããã.

```テキスト
consumer-project/
  ベンダー/svg-pptx-kit-0.3.0.tgz
  assets/フォント/...
  ダイアグラム/...
  svg-pptx.config.json
  package.json
  package-lock.json
  忠実度/
    Remove@@/
    参考資料/
    PowerPoint/
```

内部npmレジストリが存在する場合、検証済みパッケージをバージョン別に配布する方法を変更できます。このリポジトリでは、レジストリのデプロイは実行されません。同じバージョンのtarballを他のコンテンツで上書きしないでください。

プロジェクトのCIについて、開発環境で以下を一緒に.

| 商品名 | 固定方法 |
| --- | --- |
| SDKと推移的依存関係 | SDKバージョン、tarball、コンシューマプロジェクトのロックファイル, `npm ci` |
| Node.js | CI イメージまたはランタイム設定で正確なバージョンを指定する |
| フォント | ファイル自体とSHA-256, 家族/重量/スタイルのマッピング |
| スライド | 幅、元の縦横比、タイトル設定 |
| レンダラー | PowerPointのバージョン·オペレーティング システム ·エクスポート先·PNGレコードサイズ |
| 比較する | 基準画像、許容誤差、重要部品の識別基準 |

SDKで以下における推移的依存関係を修正する `npm-shrinkwrap.json`これも: 消費プロジェクト全体のインストールを再現するには, **コンシューマープロジェクトの `package-lock.json`一緒に管理する**および `npm ci`使用する必要があるもの.

## 3. フォントパッケージを管理

SDK転送先 `フォント`は明示的なファイルマッピングです。静的TTF/OTFフォントが使用されており、可変フォントとフォントコレクションはサポートされていません。標準フォントと太字フォントの両方を使用する場合は、各ファイルを登録してください。ファイルの実際の太さ·スタイルと登録値を一致させ、恣意的な合成ウェイトや代替フォントを想定しないこと..

```json
{
  "フォント": [
    {
      "家族": "Noto Sans KR",
      "パス": "./アセット/フォント/NotoSansKR-Regular.ttf」、
      "太さ": 400,
      "スタイル": "正常"
    },
    {
      "家族": "Noto Sans KR",
      "パス": "./アセット/フォント/NotoSansKR-Bold.ttf",
      "太さ": 700,
      "スタイル": "正常"
    }
  ],
  "slideWidthInches": 13.3333333333
}
```

ファイルパスとフォント名は例です. `家族`, `重量`, `スタイル`実際のフォントファイルと一致する必要があります。CLI相対フォントパスは、構成ファイルディレクトリに基づいています。、JavaScript APIは現在の作業ディレクトリに基づいています。共通コールモジュールでは、実行場所による差異を減らすために絶対パスを渡します。

必要な文字を含むフォントを選択し、再配布権限に従って保存します。SHA-256各アイテムに `SHA256`に追加すると、誤ったファイルの置き換えを検出できます. `report.json`使用されているフォントのハッシュも記録されます。

フォントファイルはフォントサイズの計算に使用され、PPTXには自動的に含まれません。PowerPointでは、検証マシンと最終編集マシンの両方に同じフォントをインストールします。フォントファイルが同じであっても、fontkitLesson 1 シェイピングのPowerPoint·文字間隔·ヒントの付け方に違いが残る可能性があります..

### 検証済みのテキストベースライン補正を共有する

特定のPowerPoint環境で文字の垂直位置が繰り返しずれる場合、フォントアイテムのオプションフィールド `baselineShiftEm`テキストボックスを調整できます。デフォルト値は `0`自動的に推定されるものではありません。範囲は `-1`to `1`正の数値は以下です。·負の数値は上方向に移動します。移動量は、次によって決まります。 `fontSize × ベースラインシフトEm`これはオリジナルで正規化されたバージョンです。SVGのテキスト座標は変更されません..

`0`別の値を使用するには、同じフォントフィールドに正確な値を入力します。. `SHA256`および補正プロファイル識別子 `calibrationId`を指定する必要があります。ターゲットPowerPoint·OS·フォント·バージョンが修正された、さまざまなフォントサイズの韓国語テキスト·英語·数値を検証した後、承認された値と識別子を共通設定に保存します。使用される補正値とプロファイルは次のとおりです。 `report.json`of `フォント`記録される.

0.2.0of `baselineShiftPt`これは、ここで追加される固定小数点ユニットシフトです。デフォルト値は `0`, 範囲は `[-100, 100]`<g id="1">,</g> およびSVG。ズームレベルやフォントサイズで乗算されません。この値は、有効になっている場合も正しいハッシュです.·著者： IDが必要です。実際の移動は `fontSize × ベースラインシフトEm`スライドポイントに変換された値へ `baselineShiftPt`これはの合計です。画像エクスポートの整数ピクセル境界のため、わずかな座標のずれが1ピクセルのずれとして現れる環境を修正することが可能です。

その他のレンダラー·フォント ファイル·新しいバージョンに移行する際、同じ値は再利用されず、再検証されます。LibreOfficePowerPointから取得した値は調整のために承認できません。詳細な手順については、, [検証ガイドにおけるベースラインの調整](validation.md#テキスト-ベースライン-補正-検証)問題を解決するには.

### 文字幅の累積誤差の補正

0.2.0はオプションのフィールドです `advanceQuantumPt`is provided. The measured values for each glyph advanceConvert  to points on the actual slide, and calculate the average of the errors that occur when rounding to the specified interval. PowerPointApply to the character spacing of . advanceis excluded from the calculation because it does not change the position of the following characters. The same formula is used for all text, and there are no branches for phrases or specific font sizes. Source SVGThe letter spacing and reference image of  remain unchanged.

This value does not declare the exact internal implementation of the renderer. **特定のフォント·レンダラーによって検証された近似補正プロファイル**これはデフォルト値です. `0`が無効になっており、許容範囲は `0–1pt`これは、無効になっていない値の正確なフォントです. `SHA256`レッスン 1 `calibrationId`が必要です. `advanceCorrection`デフォルト値 `符号あり`は正の数です·すべての負の数値の修正を適用する. `展開のみ`計算された負の文字間隔 `0`また、不確実な見積もりによる下方調整を回避するプロファイルで選択できます。このフィールドが指定されている場合, `advanceQuantumPt`これも有効にする必要があります..

[`libreoffice-dev.config.json`](../実施例/libreoffice-dev.config.json)最終的な組み合わせは、 `ベースラインシフトEm: -0.156`, `baselineShiftPt: 0.0625`, `advanceQuantumPt: 0.1`, `advanceCorrection: "展開のみ"`はい。4つの回帰ケースすべてに同じ設定を適用しました。添付のNanumGothicと指定のLibreOfficeは環境の一例であり、PowerPointの設定としてコピーしないでください。実際の文字ベースラインとエクスポートされたピクセルの位置が異なる場合があります。PDFの座標確認とPNGの確認を併せて実施しました。

手動プロファイルには以下が含まれます。 `characterSpacingEm`も使用できます。この値はフォントサイズに乗算され、特定の文字間隔比率が適用されます。範囲は `[-1, 1]`, 標準値は 0 です。 `0`私の名前はvenkyです. `advanceQuantumPt`と同時に有効にすることはできません。均一な文字間隔は、特定のサイズではエラーを増やす可能性があるため、添付の最終プロファイルでは使用されていません。

使用されている値は `report.json`が残ります。一部の文字や領域が劣化する可能性があるため、全体の比率と重要なラベルをまとめて確認してください。PowerPointのテキスト編集機能は保持されますが、編集されたテキストの補正値はPowerPointで再計算されません。変更後も同じ変換精度が必要な場合は、SVGを更新SDKとして再生成します。.

## 4. パイロットから展開

1. 既存のプロジェクトから代表的なチャートを選択してください。韓国語·英語のテキスト、矢印、細い線、長いラベル、変換された図形を含む例が役立ちます..
2. `糸くず`を実行します。エラーはSVGです。作成段階で修正を行い、警告を許可する理由を確認します。..
3. 変換後の出力と元の画像を保持します。正規化プレビューのみを基準として使用せず、実際のオリジナルも基準として使用してください。SVG レンダリングをリファレンス画像として残す.
4. PowerPointの宛先PowerPointから個々の図形を開いて編集する·テキスト編集を確認してください。PNGExport  を行い、オリジナルと比較して承認基準を決定します。..
5. 該当するケースを回帰データとして登録し、その後他のプロジェクトに展開します。

最初から存在するすべてのSVGが、入力契約と整合させることが難しい場合は、チャートタイプごとに順次導入します。変換のために拒否された機能を非表示にしたり、ローカルパッチで回避したりすると、再現性の問題が再び発生します。..

## 5. Upgrade procedure

SDK Changes are implemented once in the common repository, and the minimum to reproduce the issue SVGAdd  to the regression data. New tarballAfter creating , re-convert existing cases from one consumption project PowerPoint Review the comparison. Only approved versions are propagated to other projects.

Input SVG, Font hash, SDK Attaching version, settings, and renderer logs to error reports makes it easier to reproduce issues across projects. When updating the reference image, check the differences and record the reason for the change..

## 拡張の方向

SVGやPPTXの長期的なシーングラフでは一般的です。以下の各要素を出力するジェネレータ構造を推奨します。: 改行、接続関係、矢印の形状、座標をすべて一度に計算して共有できます。現在、シーングラフは内部的な規約であり、安定した公開APIではありません。そのため、コンシューマープロジェクトで内部モジュールを直接インポートして使用しないでください。直接作成します。APIと有意義な接続·チャート出力は拡張機能であり、個別の設計とバージョン管理が必要です..
