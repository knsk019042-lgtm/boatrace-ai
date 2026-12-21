# 全国締切前記録・常時稼働試験（未配備）

端末を閉じている間も、常時稼働ホスト上の Chromium が既存アプリの全場90秒ポーリングを実行する試験。通常4点・警報連動穴最大4点の既存締切前記録を利用し、サーバー側が締切前に観測できた記録だけを専用のクラウドファイルに保存する。舟券購入機能なし。既存端末記録・研究ファイルとは分離。

## 運用前の条件
- Node.js 20以上、Playwright Chromium、永続ディスク付きの稼働ホスト。Vercelの短時間関数にはこのプロセスを配置しない。
- 既存の非公開Supabaseバケットの専用アーカイブアカウント。環境変数 SOL_APP_URL（対象のHTTPSデプロイURL）、SOL_APP_RELEASE（固定したモデル版）、SOL_WORKER_PROFILE（永続プロファイルパス）、SUPABASE_URL、SUPABASE_PUBLISHABLE_KEY、SOL_ARCHIVE_EMAIL、SOL_ARCHIVE_PASSWORD をホストの秘密管理に設定。チャットやリポジトリにパスワードを書かない。単一ワーカーのみ稼働。
- 最初は SOL_PILOT_MINUTES=30 を設定して `node scripts/server-compact-pilot.cjs` を試験実行。Playwrightは別途インストール。 `node --test tests/server-compact-pilot.test.cjs` で記録条件を検証。
- 取得対象・締切前記録率・実際の保存内容・クラウド権限・利用料金を確認。全場の完全記録や公開APIの更新時刻は保証できない。サーバー観測時刻が締切後の記録は欠損として扱う。端末側の公式補完・手動調整とは異なる。
- 保存形式は server-compact-pilot-v1-日付-時刻-SHA256.json.gz。既存ファイルの上書きはしない。記録の読み出し・期間別集計画面は別工程。デプロイ、常時稼働設定、自動起動、料金契約は未実施。

## Render 配備（任意・料金承認が必要）
`render.yaml` と専用 Dockerfile を追加。既存 Vercel は変更しない。Render の Blueprint でこのリポジトリを選び、料金・ディスク・環境変数を確認してから承認する。SOL_APP_URL は更新されない固定デプロイの HTTPS URL、SOL_APP_RELEASE は対応するコミット SHA を入力。秘密値は Render の環境変数画面のみで設定。最初は SOL_PILOT_MINUTES=30 で試験し、ログとクラウドの保存を確認して停止・設定解除後に常時稼働へ移行する。単一インスタンスを維持し、同じ日付でモデル版を切り替えない。再起動時にも永続ディスクを維持する。本番稼働とイメージビルドは未確認。
