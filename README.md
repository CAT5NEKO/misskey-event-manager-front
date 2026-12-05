## Misskeyイベント管理ツールフロント

MisskeyのMiAuth認証を利用したスケジュール調整ツールのフロントエンドです。

### インストール

```bash
npm install
npm run dev
```

### 環境変数

`VITE_API_URL`でバックエンドAPIのオリジンを指定します。末尾のスラッシュは不要です。

- 開発時は未設定なら`http://localhost:8080`
- 本番ビルド時は未設定なら同一オリジンの`/api`
- Netlifyの本番ビルドでは`VITE_API_URL`が必須

`.env.development`は開発時、`.env.production`は本番ビルド時に読み込まれます。`VITE_API_URL`を設定済みの既存デプロイには影響しません。未設定の本番ビルドのみ、以前の`http://localhost:8080`から`/api`に変わります（旧挙動が必要なら`VITE_API_URL=http://localhost:8080`を明示）。
