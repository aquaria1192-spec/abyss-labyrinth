# 深淵の迷宮 Ver.2.20 クラウドセーブ設定
Ver.2.14でFirebase設定済み。利用者報告でPC・スマホ同期を確認。以下は再設定時の手順。端末内セーブは従来どおり利用可能。
1. https://console.firebase.google.com/ でプロジェクトを作成（Spark、Analytics不要）。
2. プロジェクト設定からウェブアプリを追加。SDK設定オブジェクトを firebase-config.js に記載（秘密鍵は禁止）。
3. Authentication > Sign-in method > Google を有効化。承認済みドメイン aquaria1192-spec.github.io を追加。
4. Firestore Database を作成（本番モード）。Rules に firestore.rules の内容を貼り付け公開。テストモードの全公開ルールは禁止。
5. GitHub main に設定を反映し Pages を再読み込み。PCでGoogleログインし端末データを採用、同期済みを確認。スマホで同一アカウントにログインしクラウドを読み込む。
6. 同一アカウントの別端末競合、別アカウントの読取拒否、オフライン、復帰、検証モード除外、JSON復元を実機テスト。
同期は通常セーブのみ。端末内保存成功後2.5秒で送信を試みる。Firestoreトランザクションによるrevision照合、前回クラウド保存、同期前端末バックアップ。初回や競合は明示的な選択が必要。ブラウザを閉じる前に同期済み確認。Ver.2.20では既存設定・ルールを維持。端末日別バックアップは最大7日分、クラウドは前回1世代。別アカウントへの誤送信を禁止するが、端末の物理的なアクセス制限とは異なる。異常系実機試験は未実施。
公式資料：https://firebase.google.com/docs/web/setup https://firebase.google.com/docs/auth/web/google-signin https://firebase.google.com/docs/firestore/manage-data/transactions
