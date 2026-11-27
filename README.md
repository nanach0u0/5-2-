# calendar-to-line

Googleカレンダーのその日の予定を、毎日12:00にLINEへ一覧で届けるGoogle Apps Script(GAS)です。

小さなお店の店主が「今日の予定をLINEで確認したい」という困りごとをきっかけに作りました。通知専用のLINE公式アカウント(bot)から、受け取る人の個人LINEへ1日1通送ります。

## 届くメッセージの例

```
📅 予定のお知らせ

■ 今日 11/20(金)
・終日　仕入れ先への発注締切り
・15:00〜15:30　お客様 商品受け取り
　📍店舗
```

## 仕組み

```
Googleカレンダー → GAS(毎日12:00に起動) → LINE Messaging API → 通知bot → 受け取る人のLINE
```

- **言語**:JavaScript(Google Apps Script)
- **費用**:0円(LINE公式アカウントの無料プランは月200通まで送信でき、1日1通なら月約31通で収まります)
- **サーバー**:不要(GoogleとLINEのサービスだけで動きます)

## ファイル

| ファイル | 内容 |
| --- | --- |
| `Code.gs` | 予定を集めてLINEに送る本体 |
| `appsscript.json` | タイムゾーン(日本時間)などの設定 |

トークンやユーザーIDはコードに書かず、GASの「スクリプト プロパティ」に保存します。このリポジトリには含まれていません。

## 使い方

### 1. LINE側の準備

1. 通知用のLINE公式アカウントを作る(店舗などの既存アカウントとは別にするのがおすすめ)。
2. [LINE Official Account Manager](https://manager.line.biz/) で、そのアカウントの「設定」→「Messaging API」→「Messaging APIを利用する」。
3. 受け取る人の個人LINEで [LINE Developers](https://developers.line.biz/console/) にログインし、通知用チャネルの「チャネル基本設定」タブにある **あなたのユーザーID**(Uで始まる値)を控える。
4. 同じチャネルの「Messaging API設定」タブで **チャネルアクセストークン(長期)** を発行して控える。
5. 「Messaging API設定」タブのQRコードから、受け取る人が通知用アカウントを友だち追加する。

### 2. Google側の準備

予定が入っているGoogleアカウントで作業します。

1. [script.google.com](https://script.google.com/) で「新しいプロジェクト」を作る。
2. `Code.gs` の中身を貼り付ける。
3. 「プロジェクトの設定」で「「appsscript.json」マニフェスト ファイルをエディタで表示する」にチェックを入れ、`appsscript.json` の中身を置き換える。
4. 「プロジェクトの設定」→「スクリプト プロパティを追加」で次の2つを登録する。

| プロパティ | 値 |
| --- | --- |
| `LINE_TOKEN` | 1-4 で控えたチャネルアクセストークン |
| `LINE_USER_ID` | 1-3 で控えたユーザーID |

### 3. テストと自動化

1. 関数 `testSend` を実行する(初回は権限の承認が必要)。LINEに届けば成功。
2. 関数 `setupTriggers` を実行する。以降、毎日12:00に自動で届きます。

## カスタマイズ

`Code.gs` 冒頭の `CONFIG` を書き換えます。送信時刻を変えたときは、保存後に `setupTriggers` をもう一度実行してください。

| 設定 | 初期値 | 内容 |
| --- | --- | --- |
| `SEND_HOUR` / `SEND_MINUTE` | 12 / 0 | 送信時刻(`SEND_HOUR` は1〜23) |
| `DAYS` | 1 | 2にすると今日+明日の予定を送る |
| `SEND_WHEN_EMPTY` | true | falseにすると予定0件の日は送らない |
| `CALENDAR_IDS` | `['primary']` | 読むカレンダー。カレンダーIDを足すと複数まとめて送る |

## 補足

- GASの「毎日◯時」の時間指定は1時間の幅のどこかで動くため、毎日11時台に「12:00ちょうど」の1回限りの予約を入れる2段構えにしています。それでも数分遅れることがあります。
- LINEへの送信に失敗すると、GASを作ったGoogleアカウントにエラーのメールが届きます。
- `doPost` は予備の機能です。通知botに「ID登録」と送った人のユーザーIDを自動保存します(Webアプリとしてデプロイし、Webhook URLに設定した場合のみ動作)。受け取る人がLINE Developersにログインできない場合に使います。

## 参考

- [Google Apps Script 公式ドキュメント](https://developers.google.com/apps-script/?hl=ja)
- [LINE Messaging APIを始めよう](https://developers.line.biz/ja/docs/messaging-api/getting-started/)
- [ユーザーIDを取得する(LINE Developers)](https://developers.line.biz/ja/docs/messaging-api/getting-user-ids/)
