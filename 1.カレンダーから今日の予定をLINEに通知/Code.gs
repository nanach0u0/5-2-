/**
 * Googleカレンダーの予定を毎日12時にLINEへ一覧で送る(LINE Messaging API版)
 *
 * 必要なスクリプトプロパティ(プロジェクトの設定 > スクリプト プロパティ)
 *   LINE_TOKEN    : Messaging APIのチャネルアクセストークン(長期)
 *   LINE_USER_ID  : 送り先(店主)のユーザーID。U から始まる文字列
 *                   → 手順5の「ID登録」で自動保存される。手入力でもOK
 *
 * 初回だけ実行する関数
 *   1. testSend()      … 今日の予定をすぐ送って動作確認
 *   2. setupTriggers() … 毎日12時の自動送信をセット
 */

// ===== 設定 =====
const CONFIG = {
  // 読むカレンダー。'primary' はスクリプトを動かすGoogleアカウント自身のメインカレンダー
  // 別のカレンダーも足したい場合はカレンダーIDを追加(例: 'xxxx@group.calendar.google.com')
  CALENDAR_IDS: ['primary'],

  // 何日分を送るか。1 = 今日だけ、2 = 今日+明日
  DAYS: 1,

  // 予定が0件の日も「予定なし」を送るか(false にすると送らない=通数の節約)
  SEND_WHEN_EMPTY: true,

  // 送信時刻(時・分)
  SEND_HOUR: 12,
  SEND_MINUTE: 0,

  // ユーザーID登録用の合言葉(この文字を公式アカウントに送った人のIDだけを保存する)
  REGISTER_WORD: 'ID登録',
};

const TZ = 'Asia/Tokyo';
const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

// ===== メイン:予定を集めてLINEに送る =====
function sendDailySchedule() {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('LINE_TOKEN');
  const userId = props.getProperty('LINE_USER_ID');
  if (!token || !userId) {
    throw new Error('LINE_TOKEN または LINE_USER_ID が未設定です');
  }

  const text = buildMessage_();
  if (text === null) return; // 予定0件かつ SEND_WHEN_EMPTY=false

  pushLine_(token, userId, text);
}

// 動作確認用(今すぐ送る)
function testSend() {
  sendDailySchedule();
}

// ===== メッセージ本文を作る =====
function buildMessage_() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const blocks = [];
  let total = 0;

  for (let d = 0; d < CONFIG.DAYS; d++) {
    const start = new Date(today.getTime() + d * 86400000);
    const end = new Date(start.getTime() + 86400000);

    const events = [];
    CONFIG.CALENDAR_IDS.forEach(function (id) {
      const cal = id === 'primary'
        ? CalendarApp.getDefaultCalendar()
        : CalendarApp.getCalendarById(id);
      if (!cal) {
        events.push({ sort: -1, line: '⚠ カレンダーが見つからない: ' + id });
        return;
      }
      cal.getEvents(start, end).forEach(function (ev) {
        events.push(formatEvent_(ev, start));
      });
    });

    events.sort(function (a, b) { return a.sort - b.sort; });
    total += events.filter(function (e) { return e.sort >= 0; }).length;

    const label = d === 0 ? '今日' : d === 1 ? '明日' : (d + '日後');
    const head = '■ ' + label + ' ' +
      Utilities.formatDate(start, TZ, 'M/d') + '(' + WEEK[start.getDay()] + ')';
    const body = events.length
      ? events.map(function (e) { return e.line; }).join('\n')
      : '予定なし';
    blocks.push(head + '\n' + body);
  }

  if (total === 0 && !CONFIG.SEND_WHEN_EMPTY) return null;

  let text = '📅 予定のお知らせ\n\n' + blocks.join('\n\n');
  // LINEのテキストメッセージは1通5000文字まで
  if (text.length > 4900) text = text.slice(0, 4900) + '\n…(多いため省略)';
  return text;
}

function formatEvent_(ev, dayStart) {
  const title = ev.getTitle() || '(タイトルなし)';
  const loc = ev.getLocation();
  const locText = loc ? '\n　📍' + loc : '';

  if (ev.isAllDayEvent()) {
    return { sort: 0, line: '・終日　' + title + locText };
  }
  const s = ev.getStartTime();
  const e = ev.getEndTime();
  // 前日から続いている予定は 0:00 からとして並べる
  const sortKey = Math.max(s.getTime(), dayStart.getTime());
  const time = Utilities.formatDate(s, TZ, 'H:mm') + '〜' +
    Utilities.formatDate(e, TZ, 'H:mm');
  return { sort: sortKey, line: '・' + time + '　' + title + locText };
}

// ===== LINE送信 =====
function pushLine_(token, userId, text) {
  const res = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify({ to: userId, messages: [{ type: 'text', text: text }] }),
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  if (code !== 200) {
    // 失敗したらスクリプトの持ち主にメールで知らせる(GASの失敗通知とは別に即時で)
    MailApp.sendEmail(
      Session.getEffectiveUser().getEmail(),
      '【要確認】予定のLINE通知が送れませんでした',
      'HTTP ' + code + '\n' + res.getContentText()
    );
    throw new Error('LINE送信失敗 HTTP ' + code + ' ' + res.getContentText());
  }
}

// ===== トリガー設定 =====
// GASの「毎日◯時」トリガーは1時間の幅のどこかで動くため、
// 毎日11時台に「当日12:00ちょうど」の1回限りトリガーを予約する方式にしている
function setupTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    const f = t.getHandlerFunction();
    if (f === 'scheduleToday_' || f === 'sendDailySchedule') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('scheduleToday_')
    .timeBased().atHour(CONFIG.SEND_HOUR - 1).everyDays(1).inTimezone(TZ).create();
  scheduleToday_(); // 今日の分もすぐ予約
}

function scheduleToday_() {
  // 前日に使った1回限りトリガーを掃除
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sendDailySchedule') ScriptApp.deleteTrigger(t);
  });
  const at = new Date();
  at.setHours(CONFIG.SEND_HOUR, CONFIG.SEND_MINUTE, 0, 0);
  if (at.getTime() <= Date.now()) return; // すでに過ぎていたら今日は予約しない
  ScriptApp.newTrigger('sendDailySchedule').timeBased().at(at).create();
}

// ===== 店主のユーザーID取得用(Webhook) =====
// 公式アカウントに合言葉(CONFIG.REGISTER_WORD)を送った人のIDを保存する。
// 合言葉以外のメッセージには何もしない。登録後はWebhookをOFFにしてOK。
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const props = PropertiesService.getScriptProperties();
    (body.events || []).forEach(function (ev) {
      if (ev.type !== 'message' || !ev.message || ev.message.type !== 'text') return;
      if (ev.message.text.trim() !== CONFIG.REGISTER_WORD) return;
      props.setProperty('LINE_USER_ID', ev.source.userId);
      replyLine_(props.getProperty('LINE_TOKEN'), ev.replyToken,
        'このLINEを予定通知の送り先に登録したよ');
    });
  } catch (err) {
    console.error(err);
  }
  return ContentService.createTextOutput('OK');
}

function replyLine_(token, replyToken, text) {
  UrlFetchApp.fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify({ replyToken: replyToken, messages: [{ type: 'text', text: text }] }),
    muteHttpExceptions: true,
  });
}
