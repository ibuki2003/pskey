# PSkey

Pluggable Misskey client

Visit [Wiki](https://github.com/ibuki2003/pskey/wiki) for more information.

## How to build / run

Development

```sh
# start dev server
npx react-native start
# build app for development
npx react-native run-android --mode=debug
```

Release

```sh
# build app
npx react-native build-android --mode=release
# copy the file
mv android/app/build/outputs/bundle/release/app-release.aab a/artifacts/pskey-v1.8.5.aab
```

Standalone (no React Native dev server required)

```sh
cd android && ./gradlew :app:assembleStandalone
# APK: android/app/build/outputs/apk/standalone/app-standalone.apk
```

## LICENSE

This project is licensed under the MIT License.

- react-native-template
  Copyright (c) 2020 Gabriel Moncea

### Icon

<img src="https://raw.githubusercontent.com/ibuki2003/pskey/master/assets/icon.png" width="100px" height="100px" />

PSkey icon is in the public domain.
You are free to use it.

## テスト

依存パッケージの更新前後に、画面表示ではなく、保存データの互換性と通知処理の契約が維持されているかを確認します。

```sh
pnpm test --runInBand
```

### 構成

テストは`__tests__/`に対象モジュールごとに置き、Jestで実行します。現在は本体コードの分離・改造なしに検証できるロジックを対象としています。

Hookの非同期処理とWebViewのコールバックは、`helpers/render.ts`のテスト用レンダラーで検証します。サーバー設定の移行・選択、鍵の生成・保存、WebViewの要求応答も対象です。

Firebase、通信、ストレージ、ネイティブ機能、翻訳は必要な境界でモックします。登録・解除やWebViewへの注入スクリプトは隔離環境で実行しますが、実際のブラウザーやネイティブWebViewの動作までは保証しません。テストから外部サーバーへは接続しません。

### テストの方針

保証したいのは、入力や状態によって処理が分かれるロジックと、保存データ・外部との受け渡しに関する契約です。正常系だけでなく、境界値・情報の欠落・失敗時に意図しない処理を行わないことを重視します。既存データの互換性や保存の往復で情報を失わない性質を確認し、内部の実装方法ではなく、維持すべき振る舞いをテストします。

固定ラベルの表示、翻訳文の全文一致、画面全体のスナップショットなど、自明な出力や見た目を固定するテストは増やしません。外部ライブラリ自体の動作を繰り返し確認することや、網羅率の数値だけを目的にケースを増やすことも避けます。

### 保留している範囲

- サーバー読み込みや鍵生成・保存の失敗、WebView応答の欠落時の回復処理。現状は回復処理がなく、その方針を決める必要があるため保留しています。
- Kotlinの暗号処理、通知・Intent、JSとネイティブ間の実際の接続。
- 実際のFirebase・WebView・ストレージなど、依存パッケージとの結合動作。

単体テストの成功だけでは、更新した依存との互換性を保証できません。依存更新時はMetroのバンドル生成とAndroidのdebugビルドも行い、実機またはエミュレーターで起動・サーバー表示・通知受信とタップを確認してください。
