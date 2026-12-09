# 深淵の迷宮 Ver.2.13 クラウドセーブ設定
現在は未設定状態で公開する。端末内セーブは従来どおり利用可能。
1. https://console.firebase.google.com/ でプロジェクトを作成（Spark、Analytics不要）。
2. プロジェクト設定からウェブアプリを追加。SDK設定オブジェクトを firebase-config.js に記載（秘密鍵は禁止）。
3. Authentication > Sign-in method > Google を有効化。承認済みドメイン aquaria1192-spec.github.io を追加。
4. Firestore Database を作成（本番モード）。Rules に firestore.rules の内容を貼り付け公開。テストモードの全公開ルールは禁止。
5. GitHub main に設定を反映し Pages を再読み込み。PCでGoogleログインし端末データを採用、同期済みを確認。スマホで同一アカウントにログインしクラウドを読み込む。
6. 同一アカウントの別端末競合、別アカウントの読取拒否、オフライン、復帰、検証モード除外、JSON復元を実機テスト。
同期は通常セーブのみ。端末内保存成功後2.5秒で送信を試みる。Firestoreトランザクションによるrevision照合、前回クラウド保存、同期前端末バックアップ。初回や競合は明示的な選択が必要。ブラウザを閉じる前に同期済み確認。Firebase実設定・実機試験は未実施。
公式資料：https://firebase.google.com/docs/web/setup https://firebase.google.com/docs/auth/web/google-signin https://firebase.google.com/docs/firestore/manage-data/transactions
