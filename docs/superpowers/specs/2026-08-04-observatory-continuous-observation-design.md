# Observatory 継続的外界観測基盤 設計書

作成日: 2026-08-04  
対象: `ludi-uni/observatory` 既存モノレポ  
schemaVersion: `1.1`

## 1. 目的と非目的

Observatoryを単発検索・要約サービスから、取得日時と公開日時を分離し、証拠・診断・差分・新規性を含む継続的な外界観測基盤へ拡張する。既存のHTTP API、MCP tool、旧レスポンスフィールドは維持する。

Observatoryは取得、検証、構造化、履歴検索までを担当する。DOLL/Fioの人格制御、最終的な興味判断、感情/Growth/Relationship更新、投稿文生成、X/ELYTH/Discord投稿、会話管理、DOLL長期記憶への直接書き込み、cron/systemd管理、汎用RAG DB化は担当しない。

## 2. 現状構成

- `packages/types`: Service/MCP共有型。現在は `topic` だけのObserveRequestと、`summary`、`confidence`、`sources`、旧`evidence`等のレスポンス型を提供する。
- `packages/service`: Hono HTTP API、`ObservationEngine`、SearXNG Search Provider、HTTP/Playwright Fetch Provider、Readability Extractor、ルールベースSummarizer、Memory/PostgreSQL Storage、SSRF/rate/concurrency制御。
- `packages/mcp-server`: MCP SDK 1.12系、stdioおよびStreamable HTTP、旧3 tool、Service HTTP Client、Zod入力検証。
- DB: `PostgresStorage.init()`内の起動時DDLと`deploy/init.sql`が併存し、observations、observation_sources、fetched_pages、search_queriesを保持する。既存JSONB evidenceは残す。
- テスト: Service中心のVitest。既存互換、MCP transport、DB migration、job lifecycleの統合カバレッジは追加対象。
- Compose: ローカルComposeとOCI overlayがあり、OCIは外部`doll_runtime` networkを利用する。公開ポートは増やさず、既存Bearer認証を維持する。

## 3. 変更後の責務境界

HTTP handlerは入力検証、認証、rate/concurrency、Service呼び出し、公開エラー変換だけを担当する。観測ロジックはService層に置き、DBアクセスはStorage境界に置く。MCPは同じService APIを呼び、観測ロジックを持たない。

主要なService境界は以下とする。

- `ProfileRegistry`: YAML/JSON profileの起動時検証、名前解決、profile値とリクエスト値のマージ。
- `ObservationPlanner`: intent/depth/budget/sourcePolicy/freshnessから観測計画を作る。
- `SearchProvider`: 検索候補を返す。除外ドメインはService側でも再確認する。
- `FetchProvider`: HTTPとPlaywrightを別実装にする。計画が選択し、fallbackは設定可能とする。
- `MetadataExtractor`: canonical URL、公開日、更新日、source type推定根拠を抽出する。
- `ClaimExtractor`/`EvidenceLinker`/`ConsensusAnalyzer`: deterministic rule-based実装を初期値とし、将来Provider差し替え可能にする。
- `SummarizerProvider`: 既存ルールベースをdefaultとし、fake providerでテスト可能にする。
- `ObservationStore`: 観測、source、claim、evidence、context、cluster、diffを一貫して保存する。
- `ObservationSearchProvider`: PostgreSQL全文/条件検索を初期実装とし、将来embedding検索を追加できる境界にする。
- `ObservationJobQueue`: PostgreSQLベースのqueued/running/completed/failed/cancelled lifecycle。将来NATS等へ差し替え可能にする。

## 4. 共有型と互換契約

既存入力`{topic}`を有効な最小入力として残す。既存レスポンスの以下のフィールドは削除・改名しない。

`summary`, `confidence`, `sources`, `evidence`, `observed_at`, `content`, `history`, `cache_hit`, `source_count`。

新しい観測レスポンスは旧フィールドに加え、次を追加する。

- `schemaVersion: "1.1"`
- `observationId?`
- `claims: ObservationClaim[]`
- `structuredSources: ObservationSource[]`
- `structuredEvidence: ObservationEvidence[]`
- `freshness: FreshnessResult`
- `execution: ObservationExecution`
- `novelty?: NoveltyResult`
- `consensus?: ConsensusResult`
- `eventClusterId?: string`
- `context?: ObservationContext`

旧`evidence: [{source, claim}]`はstructured evidenceから生成する互換表示とする。Evidence断片は設定値`maxEvidenceChars`で切り詰め、本文全量を保存しない。

`DollObservationEnvelope<T>`は`schemaVersion`、任意の`observationId`、`result`、context、freshness、novelty、executionを持つが、DOLL人格型は含めない。correlationIdは受信して保存・ログ・レスポンスへ往復する。

## 5. 観測計画、profile、depth、budget

共有型に`ObservationIntent`（answer/discover/verify/monitor）、`ObservationDepth`（metadata/shallow/standard/deep）、`ObservationBudget`を追加する。`ObserveRequest`のprofile、intent、depth、budget、sourcePolicy、freshness、context、seenは任意とする。

profileは初期には設定ファイルから読み込む。default profileを必須とし、未定義profileは明示的な`PROFILE_NOT_FOUND`で拒否する。設定不備は起動時に検出する。リクエスト値はprofile値をフィールド単位で上書きする。Registryが将来DB管理の交換点になる。

depthの初期方針:

- metadata: SearXNG候補と最小メタデータ。本文取得なし、低confidence、検索結果由来であることを明示。
- shallow: HTTP取得とReadabilityを優先、少数source、Playwrightは設定時のみfallback。
- standard: 現行相当のHTTP/Playwrightと複数source統合。
- deep: Playwright、一次情報探索、複数source、詳細Claim/Evidence、consensus、不一致検出を許可。

予算超過は例外ではなく、取得済み結果と`budgetExceeded=true`を返す。maxSources、maxFetches、maxDurationMs、maxContentCharsを検索・fetch・extract・summarize全体で測定する。同一観測内で正規化URLを一度だけ取得する。

## 6. Source PolicyとFreshness

URL/ドメインから`SourceType`を推定し、推定種別と理由を内部診断またはstructured source metadataへ保持する。`preferDomains`、`excludeDomains`、`preferSourceTypes`、allowSocial、minimumIndependentSources、requirePrimarySourceを検索前と取得前の両方で適用する。同一registrable domain/運営元は独立source数で一つにまとめる。未達は`diagnostics`またはconsensusの`insufficient`として記録し、結果自体は返す。

`retrievedAt`と`publishedAt`/`updatedAt`を分離する。HTML meta、JSON-LD、Open Graph、article time等を優先し、検索候補の日付は推定値としてのみ保持する。日付不明はunknownのまま返し、future dateは異常としてunknown扱いにする。Freshnessはfresh/stale/mixed/unknown/historicalを返し、cache hitでもcheckedAtと日付判定を再評価する。

## 7. Claim、Evidence、Consensus

ClaimはID、表示文、正規化文、confidence、support/contradiction数、evidence IDsを持つ。EvidenceはClaim ID、source ID、supports/contradicts/mentions、短い断片、見出し、段落位置、selector、confidenceを持つ。参照source IDの存在を保存前に検証する。

初期Claim抽出はルールベースで、各sourceの先頭文/段落を候補化し、正規化とfingerprintを一箇所で行う。`SummarizerProvider`が失敗しても候補Claimとdiagnosticを使って部分結果へfallbackする。confidenceはsource数、独立運営元、取得成功率、関係の一致等から計算し、LLM自己申告だけに依存しない。

Consensusはsupported/mixed/disputed/insufficientを返す。情報不足をcontradictionにしない。数値、日付、versionを正規化比較し、公式sourceを自動的な真実とは扱わない。不一致をsummaryから消さず、agreements/disagreementsを構造化して返す。

## 8. 部分失敗と実行診断

検索失敗は観測失敗とするが、個別fetch/extract/summarize/store/compare/cluster失敗は可能な範囲で部分結果へ記録する。`ObservationExecution`はstatus、開始/終了、duration、search/fetch counters、diagnostics、budgetExceededを持つ。diagnosticにはstage、機械判定可能なcode、人間向けmessage、任意URL、retryableを持たせ、秘密・stack trace・API keyを公開しない。

DB保存失敗は`STORE_FAILED` diagnosticとして返し、取得結果を返せる場合はstatus=partialとする。観測IDが未確定の場合はレスポンスのobservationIdを省略する。ログにはobservation_id、job_id、correlation_id、intent、depth、profile、status、duration_ms、source_count、cache_hitを含め、本文やEvidence全文は記録しない。

## 9. 差分、novelty、event clustering

`observe_changes`は明示baselineObservationId、または同一正規化topicのlatestをbaselineにする。baseline不存在は`BASELINE_NOT_FOUND`。現在観測を先に保存し、diff生成失敗で現在結果を失わない。

Claim比較はfingerprint完全一致、token/Jaccard類似度、数値/version/dateの差分検出を順に行う。added、removed、modified、unchangedを返す。現在がpartialの場合、未取得source由来claimをremovedと断定せず、diagnosticと信頼度低下で表現する。

Noveltyは既知情報との差分量であり、興味判断ではない。canonical URL、正規化URL、content hash、title similarity、claim/topic fingerprint、cluster、時間窓、SeenContextを組み合わせ、scoreと理由を返す。同一イベント別報道はrelated、同一内容の転載はduplicateとして区別する。

Event clusterはURL/title token/固有名詞/date/claim fingerprint/時間窓を使う軽量方式とする。記事単位の重複と継続イベントを別概念にし、merge理由を保持する。cluster IDを観測、discover、noveltyで共有し、再クラスタリング可能な純粋関数境界を設ける。

## 10. Discoveryと履歴検索

`discover`はseedごとにmetadataまたはshallow検索を行い、候補sourceをevent clusterへまとめる。candidateごとにtopic、summary、relevance、novelty、importance、source IDs、理由を返す。DOLLの人格や興味は推論しない。SeenContextで既読候補を抑制し、詳細観測は通常observeへ委譲する。

`search_observations`はquery、topic、日時、tags、purpose、consumer、agent、domain、cluster、confidence、status、limit、cursorを受ける。空条件でも上限付きで返し、安定ソート（observed_at desc, id desc）とcursorを使う。SQLはパラメータ化し、本文全量は返さない。recall_observationはtopic検索の互換wrapperとして維持する。

## 11. 非同期ジョブ

PostgreSQLの`observation_jobs`をキューとし、queued→running→completed/failed/cancelledを管理する。request payloadとresult payloadはJSONB、status/created_at/lease/retentionにindexを付ける。claim用の行ロックで重複実行を防ぐ。起動時にstale runningをtimeoutまたはretry policyでfailedへ回復する。cancelはbest effortで、処理中の外部fetch停止は保証しない。

同期APIは残し、`POST /v1/observation-jobs`、`GET /v1/observation-jobs/:id`、`:id/result`、DELETEを追加する。MCPはstart/get/cancelの3 toolに限定する。認証・rate/concurrency・retentionを同期APIと同じ境界で適用する。

## 12. 公開APIとMCP

既存:

- `POST /v1/observe`
- `POST /v1/observe-url`
- `GET /v1/observation`
- `GET /health`
- MCP `observe`、`observe_url`、`recall_observation`

追加:

- `POST /v1/observe-changes` / MCP `observe_changes`
- `POST /v1/discover` / MCP `discover`
- `POST /v1/observations/search` / MCP `search_observations`
- ジョブ4 API / MCP `start_observation_job`、`get_observation_job`、`cancel_observation_job`

MCPはZodで入力を検証し、現行SDKで安定するtext JSONを必ず維持する。`structuredContent`はSDKの型と接続テストで確認できた場合に同じpayloadを追加する。エラーは`isError`を適切に設定し、安全なcode/message/retryableだけを返す。stdioとStreamable HTTPを同じtool登録関数で検証する。

## 13. DBとmigration

既存テーブルを保持し、migrationは前進のみとする。最小追加テーブルは`observation_claims`、`observation_evidence`、`observation_contexts`、`event_clusters`、`event_cluster_members`、`observation_diffs`、`observation_jobs`。既存observations/observation_sourcesに互換列を追加し、旧JSONB evidenceは移行期間中も保持する。

全timestampは`TIMESTAMPTZ`へ統一する。URL正規化、canonical URL、content hash、topic/claim fingerprint、status、context検索、cluster、job pollingにindexを付ける。DB migration実行箇所を一箇所へ集約し、ローカルとOCIで同じSQLを使用する。JSONBはpg driverへオブジェクトを一度だけ渡し、二重serializeを避ける。

## 14. セキュリティ

既存のHTTP(S)限定、credential拒否、localhost/private/link-local/metadata拒否、redirect再検証、IPv4/IPv6検証、body上限、redirect上限、timeout、Playwright page closeを維持する。source policy除外ドメインは取得直前にも再確認する。contextは長さ・キー名・秘密らしき値を拒否し、APIキーやAuthorization値を保存しない。Bearer認証は本番/OCI必須、未設定は開発用途のみと文書化する。ジョブ結果は既存認証境界内でのみ取得可能にする。

## 15. ロールアウト

1. 共有型、profile、実行メタデータを追加し、旧APIで新フィールドを返す。
2. source policy、freshness、structured claim/evidence、partial diagnosticsを追加する。DB migrationは既存データを変更しない。
3. depth/budget、差分、novelty、cluster、consensus、discover、advanced searchをfeature flag/default profileで段階有効化する。
4. PostgreSQL job workerをdisabled defaultで導入し、ローカルで検証後にOCIで有効化する。
5. MCP追加toolとDOLL契約docsを公開し、旧toolの回帰テストを通す。
6. Compose/OCI、migration、restart recovery、認証、MCP stdio/HTTPのスモークを実行する。

各フェーズは独立してbuild/test/lint/typecheck可能にし、失敗時は直前コミットへ戻せる。破壊的API変更、人格ロジック、Memory Core直結、投稿系統合は実施しない。

## 16. DOLL推奨フロー

```text
discover(profile=doll_daily_interest)
  -> DOLL側で関心・安全性・既知記憶を評価
  -> observe または observe_changes
  -> DOLL側で意味づけ
  -> 必要な結果だけMemory Coreへ保存
  -> 投稿・会話・Dreamingへ利用
```

ObservatoryはDOLLへ安定したschemaVersion、execution.status、freshness.status、consensus.status、novelty、correlationIdを返すが、関心・感情・記憶更新は行わない。

