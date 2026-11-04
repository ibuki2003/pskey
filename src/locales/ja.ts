const ja = {
  addServer: "サーバーを追加",
  addingServer: "新しいサーバーを追加する",
  areYouSure: "本当によろしいですか？",
  cancel: "キャンセル",
  close: "閉じる",
  pressBackAgainToExit: "もう一度戻るキーを押すと終了します",
  reload: "再読み込み",
  serverAddConfirmURL: "サーバーのURLを確認してください。",
  serverAddConfirmSupportedServer:
    "URLが正しいか、Misskeyサーバーであるか確認してください。",
  customCSS: "カスタムCSS",
  customScripts: "スクリプト (JavaScript)",
  delete: "削除",
  deleteThisServer: "このサーバーを削除する",
  deletingServer: "{{serverName}} を削除します",
  download: "ダウンロード",
  doYouWantToDownload:
    "ファイルをダウンロードしますか？\n(ブラウザで開かれることがあります)",
  enterServerURL: "サーバーのURLを入力してください",
  failedToFetchServer: "サーバー情報の取得に失敗しました。",
  invalidURL: "間違ったURLです。",
  saveAndClose: "保存して閉じる",
  serverConfig: "サーバーの設定",
  serverConfigFor: "{{serverName}} の設定",
  wrongServerURL: "間違ったサーバーURLです。",

  pushNotifications: "プッシュ通知",
  becauseOfVersion: "端末のバージョンが古いため、",
  pushNotificationsUnsupported: "プッシュ通知は設定できません。",
  pushNotificationsAbout:
    "Misskeyからプッシュ通知を受けとることができます。\n" +
    "通信内容は暗号化されますが、PSkeyのサーバーを経由して通信するため、注意してください。\n" +
    "また、通知を設定するためにMisskeyのログイン情報を用いた操作を行います。\n" +
    "下のボタンを押すと、「現在ログインしているユーザー」での通知設定が行われます。",
  pushNotificationsEnable: "プッシュ通知を設定する",
  pushNotificationsUnregisterAbout: "現在のユーザの通知設定を解除します。",
  pushNotificationsUnregister: "プッシュ通知を解除する",
  pushNotificationsDeleteAbout:
    "このサーバーからの通知設定をすべて削除します。\n" +
    "この操作はすべてのユーザーに影響します。\n" +
    "サーバーを削除する前にこの操作を行うことをおすすめします。\n" +
    "また、重複して通知が届く場合はこの操作を試してください。",
  pushNotificationsDelete: "通知設定を削除する",
  refreshEmojis: "絵文字を更新する",
  refreshEmojisAbout:
    "絵文字キャッシュを強制的に更新します。その後ページがリロードされます。",
  clearAllData: "すべてのデータを消去する",
  clearAllDataAbout:
    "ログイン情報、ユーザー設定など、このサーバーに対して保存されているすべてのデータ(localStorage)を消去します。",

  shareScreen: "共有",
  shareAttach: "添付する ({{count}}件)",
  shareAttaching: "添付ファイルを取得中…",
  shareAttachmentFailed:
    "添付ファイルを投稿フォームに渡せませんでした。投稿フォームを開いた状態で、もう一度お試しください。",
  closeShare: "共有を閉じる",
  shareNoServers:
    "共有できるサーバーがありません。アプリでサーバーを追加してください。",

  loginRequired: "ログインが必要です。",
  errorOccurred: "処理中にエラーが発生しました",
  registrationSuccessful: "設定が完了しました",
  unregistrationSuccessful: "設定を解除しました",

  aboutPSkey:
    "PSkeyはオープンソースソフトウェアです。サポート、ライセンス情報などはGitHubにて対応しています。",
  contactToDeveloper:
    "不具合の報告、要望のほか、CSAEに関するご連絡などは開発者へメッセージをお送りください。",

  notifications: {
    unknown: "不明な通知",
    reply: `{{userName}} からリプライされました`,
    renote: `{{userName}} にRenoteされました`,
    quote: `{{userName}} が引用しました`,
    mention: `{{userName}} からメンションされました`,
    follow: `{{userName}} にフォローされました`,
    followRequestAccepted: `{{userName}} にフォローリクエストが承認されました`,
    receiveFollowRequest: `{{userName}} からフォローリクエストが届きました`,
    pollEnded: "アンケートの結果が出ました",
    achievementEarned: "実績を解除しました",
    newNoteByUser: "{{userName}} がノートしました",
    scheduledNotePosted: "予約したノートが投稿されました",
    scheduledNoteError: "予約したノートの投稿に失敗しました",
  },

  settings: {
    customize: "カスタマイズ",
    experimental: "実験的設定",
    info: "アプリ情報",
  },
} as const;

export default ja;
