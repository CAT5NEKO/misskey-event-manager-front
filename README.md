## Misskeyイベント管理ツールフロント

MisskeyのMiAuth認証を利用したスケジュール調整ツールのフロントエンドです

### インストール

依存パッケージをインストールして起動します。

```bash
npm install
npm run dev
```

### 環境変数

`VITE_API_URL` でバックエンドAPIのURLを指定します。末尾のスラッシュは不要です。開発時は未設定の場合 `http://localhost:8080` が使用されます。

| ファイル               | 用途                                    |
|------------------------|-----------------------------------------|
| `.env.development`     | 開発時（`npm run dev`）に読み込まれる    |
| `.env.production`      | 本番ビルド時（`npm run build`）に読み込まれる |

本リポジトリはNetlifyでのデプロイを前提としています（`netlify.toml` にビルド設定あり）。Netlifyの本番ビルドでは、サイトの環境変数 `VITE_API_URL` にバックエンドのオリジンを設定してください（末尾のスラッシュは不要）。Netlify上で `VITE_API_URL` が未設定の場合、ビルドはエラーになります。ローカル開発時は未設定でも `http://localhost:8080` にフォールバックします。

