# GuruGuruScope 開発ガイド

[公開アプリ](https://guruguruscope.pages.dev/) · [GitHub](https://github.com/jun76/guruguruscope) · [AI向けガイド](https://guruguruscope.pages.dev/llms.txt) · [操作対象の一覧](https://guruguruscope.pages.dev/agent.json)

利用者向けの説明は [日本語](README.md)・[English](docs/README.en.md)・[简体中文](docs/README.zh.md)・[한국어](docs/README.ko.md) にあります。

## 起動とビルド

[.node-version](.node-version) に合わせて Node.js 24 と npm を使います。初めて取得するときは次のコマンドを実行します。

```sh
git clone https://github.com/jun76/guruguruscope.git
cd guruguruscope
```

以降のコマンドは `package.json` のあるフォルダーで実行します。

```sh
npm ci
npm run dev
```

ターミナルに出たURLを開きます。標準は [http://localhost:5173/](http://localhost:5173/) です。スマホでの確認に開発用ポートを使う場合は、同じ信頼できるネットワーク内でホストのLANアドレスを指定します。

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4729
```

ビルドは型チェックとViteによる静的ファイルの生成を行います。配信するファイルは `dist/` にまとまります。

## 動作確認

```sh
npm test
npx playwright install --with-deps chromium firefox webkit
npm run test:e2e
```

ブラウザテストでは [scripts/test-media.mjs](scripts/test-media.mjs) が短い動画と画像を作成します。FFmpeg で libx264、libvpx、drawtext を使える環境が必要です。[Playwright 設定](playwright.config.ts) には Chromium と Firefox のデスクトップ表示、タッチ操作を使う WebKit のスマホ表示があります。既存の検証サーバーを使う場合は `TEST_URL=http://127.0.0.1:8791 npm run test:e2e` のように指定します。

実機では画面の縦横を変え、音を有効にした場合と無音を選んだ場合の両方を確認します。紙での組み立ては、実寸印刷した用紙の右下の線が50 mmになることを確認してから試します。

### 初期状態とブラウザ操作

- 起動時の例は `/?lang=ja&mode=drum&frames=12&source=images` です。URLには画像や動画を含みません。素材を維持したまま形を変えるには画面上で切り替えます。
- 作例では `/?view=mirror` で円盤と鏡、`/?view=peek` ですき間越しの表示、`/?mode=drum&view=slow` でドラムのスロー表示から始められます。いずれも音の選択後に反映されます。
- [AI向け操作ガイド](public/llms.txt) と [操作対象の一覧](public/agent.json) は、公開先の `/llms.txt` と `/agent.json` にあります。言語に依存しないID、ファイル入力、読み込み状態、エラー表示を利用できます。最初に `#sound-off` を押すと無音で開始します。
- [ブラウザ操作の例](examples/agent.mjs) は12枚の連続画像を作り、読み込み、再生、コマ送りを確認します。立て鏡の画面と6種類の型紙は `release/agent-example/` に保存します。開発サーバーの起動中に別のターミナルで実行します。

```sh
npx playwright install chromium
npm run agent -- http://127.0.0.1:5173/
```

### 素材と表示

- [メディアの読み込み](src/core/media.ts) はブラウザ内で行います。静止画は長辺最大768 pxに変換します。取り込んだファイルのマークアップはそのまま型紙に渡さず、画像として描画した結果を使います。
- 動画と動くGIFは上限10,000,000バイトです。抽出する時刻は開始時刻を含み、終了時刻を含まない等間隔の列です。例えば1秒から3秒の8コマは1秒、1.25秒、…、2.75秒です。GIFは1周分の表示時間と透明部分を反映します。
- 静止画の選択欄が空のときに動くGIFを1つ選ぶと、動画の操作画面に移ります。複数のファイルを同時に選んだときや、追加・差し替えのときは、各GIFの先頭の絵を1枚として扱います。
- WebGL 2 で3Dモデルを表示します。3Dが使えない場合は同じ絵と寸法でCanvasに描画します。回転中の視点と停止中の絵の位置は [src/art/optics.ts](src/art/optics.ts) で確認できます。すき間越しの表示では明るさを補っているため、実物の明るさとは差があります。

## 型紙

共通の寸法は [src/core/dimensions.json](src/core/dimensions.json)、用紙設定は [src/core/sheet.ts](src/core/sheet.ts)、型紙の生成は [src/core/print.ts](src/core/print.ts) にあります。寸法を変えたら、3Dモデル、選択画面の画像、印刷物の対応を確認します。

- [src/core/kit.ts](src/core/kit.ts) で部品とページの順序を決めます。ZIPには各ページのSVGが入ります。[src/core/pdf.ts](src/core/pdf.ts) は同じ型紙に含まれる図形と画像をPDFの各ページに変換します。型紙に新しい種類の図形を追加するときはPDFの描画も確認します。
- 円盤はおもて、うらの順で2枚です。ドラムは帯、底、外のかざりの順で3枚です。用紙の向きは帯、外のかざり、交換用の帯が横、円盤と底が縦です。PDFでも各ページの縦横を維持します。
- 「えがらだけ」では交換用の帯を単独で出力します。ZIP・PDFも1枚（きょだいモードは4枚）です。帯の位置と底の形状は [src/core/drumPattern.ts](src/core/drumPattern.ts) で計算します。通常のA4では交換用の帯の高さは35 mm、Vの先端との間隔は1 mmです。3か所ののりしろはコマ数にかかわらず120度間隔で、外のかざりは分割片ごとに位置を左右反転します。
- きょだいモードは直径を2倍にし、部品ごとに4ページを出力します。円盤とドラムの底は2行2列で、重ね幅は用紙にかかわらず6 mmです。帯はコマの境目で分けるため、10コマでは3・2・3・2コマに分かれます。組み合わせる帯と外のかざりは同じ番号です。
- 円盤とドラムの直径はコマ数に比例します。A4の通常時は1コマあたり10.625 mmで、8・10・12・16コマの順に85・106.25・127.5・170 mmです。円盤のVの切れ込みは半径の54%です。
- 用紙の縦横にかかわらず、短辺と長辺をmmで測り、`min(短辺 / 210, 長辺 / 297)` をすべての部品に適用します。用紙を選ぶと自動的に反映され、メイン画面と印刷画面にはきょだいモードの設定を含めた完成時の直径を表示します。
- A2（420 × 594 mm）の通常時はA4の通常時の2倍です。12コマの直径はA4で127.5 mm、A2またはA4のきょだいモードで255 mmです。印刷倍率は100%のままで、確認用の線はどの用紙でも50 mmです。

### 文言とフォントを変更するとき

4言語の文言は [src/i18n.ts](src/i18n.ts) にあります。言語メニューの表示順は日本語・英語・中国語・韓国語です。翻訳データの列は日本語・中国語・英語・韓国語の順です。日本語の画面と型紙には漢字を使いません。AI向け依頼文はどの言語でも英語です。

- 画面の日本語を変更したら `npm run fonts` で丸ゴシックの文字セットを更新します。
- 型紙に新しい文言を加える場合は [src/core/printStrings.ts](src/core/printStrings.ts) の `printKeys` にキーを追加します。どの言語でも、型紙の文言を変えたら `npm run fonts:print` を実行します。
- [scripts/print-font.mjs](scripts/print-font.mjs) が4言語の型紙に必要な文字の輪郭と送り幅を読み、[src/core/print-glyphs.json](src/core/print-glyphs.json) を生成します。生成時は `/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc` を使います。別の場所にある場合は `npm run fonts:print -- /path/to/NotoSansCJK-Bold.ttc` で指定できます。通常のビルドには生成済みのデータだけで足ります。
- 依存ライブラリの表示は `npm run notices` で更新します。[ライセンス一覧](public/third-party-notices.txt) と [フォントのライセンス](public/fonts/) は配布物に含めます。

## 模型・挿絵・音

- [立て鏡](public/models/disc-mirror.glb) は脚、枠、鏡面を別々に動かせる3Dモデルです。鏡面の位置と傾きに合わせて反射像を計算し、枠の中に描きます。
- 3Dの編集元は [guruguruscope.blend](assets/blender/guruguruscope.blend) です。Blender 5 で `npm run models` を実行すると [造形スクリプト](scripts/make_models.py) が元データと各GLBを再生成します。手で編集したファイルは先に別名で保存してください。選択画面の模型写真は `npm run icons` で再描画できます。
- [挿絵の制作記録](assets/illustration/prompts.md) にロゴ、背景、歴史の挿絵の生成時の指示があります。挿絵は当時の様子を想像して描いたものです。`npm run artwork` でWeb用の画像を生成します。3作例と工作図は [src/art/](src/art/) のベクター描画コードで作ります。
- [public/audio/](public/audio/) に Sound で制作した48秒のオリジナルBGMと、回転・操作・完了の効果音があります。音をオンにしたときだけ読み込みます。
- README冒頭のサムネイルは [docs/guruguruscope-pv.jpg](docs/guruguruscope-pv.jpg) を各言語で共有します。PVの制作フォルダーと書き出し先はGitの対象外です。

## Cloudflare Pages での公開

[本番サイト](https://guruguruscope.pages.dev/) は Cloudflare Pages の `guruguruscope` プロジェクトで [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) を使っています。本番ブランチは `main` です。GitHub への push だけでは公開サイトは更新されません。

本番を更新するには、公開するコミットを `main` で確認し、プロジェクトに書き込めるアカウントで次を実行します。初回は `npx wrangler login` でログインします。

```sh
git status --short --branch
npm test
npm run build
npx wrangler pages deploy dist --project-name guruguruscope --branch main
```

配信するのは `dist/` の静的ファイルです。管理画面から更新する場合は、同じプロジェクトに `release/guruguruscope-pages.zip` をアップロードします。アプリの動作にAPIキーやFunctionsは不要です。

## 配布ファイルの作成

`LICENSE` に[コードの利用条件](LICENSE)、`ASSET-LICENSE.md` に[素材の利用条件と型紙の追加許可](ASSET-LICENSE.md)をまとめています。ビルド時にそれぞれ `dist/LICENSE.txt` と `dist/ASSET-LICENSE.md` にコピーします。ライセンスを更新するときはルートの原本を編集してください。

`npm run package` はビルド後に次の3つのZIPと照合用の `SHA256SUMS` を `release/` に作ります。公開処理は行いません。

| ファイル | 内容 |
| --- | --- |
| `guruguruscope-pages.zip` | Pagesへ渡すファイル一式。`index.html`、`_headers`、アセット、ライセンスを収録 |
| `guruguruscope-source.zip` | ソース、テスト、Blenderの元データ、挿絵、音源、制作スクリプト、ドキュメント、ライセンス |
| `guruguruscope-A4.zip` | おてほん3種類の円盤・帯・交換用の帯、共通の円盤のうら・底・外のかざり。日本語・A4通常サイズ・12コマ・直径12.75 cmの型紙12枚と `ASSET-LICENSE.md` |

## 歴史と工作の参考資料

- [サンディエゴ州立大学の映画史資料](https://markfreemanfilms.sdsu.edu/film_resources/history-of-motion-pictures/) と [ゲント大学のプラトー資料](https://sciencemuseum.ugent.be/engl-plat5.html) は、円盤の発明と踊り手の絵の参考資料です。
- [ビル・ダグラス映画博物館の解説](https://www.bdcmuseum.org.uk/news/in-a-spin-with-zoetropes-by-peter-domankiewicz/) は、ホーナーの提案とロンドンの大型ゾートロープの参考資料です。
- [ビクトリア州立博物館の資料](https://collections.museumsvictoria.com.au/items/1322215) ではすき間の役割を確認できます。工作については [George Eastman Museum の円盤の工作資料](https://www.eastman.org/sites/default/files/2020_ActivityKit_Phenakistoscope.pdf) と [National Museum of Australia のゾートロープの工作資料](https://www.nma.gov.au/learn/diy/zoetrope) を参照しています。
