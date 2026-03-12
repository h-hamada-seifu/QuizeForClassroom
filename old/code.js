/**
 * ========================================================
 * クイズ作成 Web アプリ — Code.gs
 * ========================================================
 *
 * 【必要な拡張サービス】
 *   Apps Script エディタ → サービス「＋」→
 *   ・Google Classroom API  (識別子: Classroom)
 *
 * 【初回セットアップ】
 *   1. setupTemplates() を実行してテンプレートフォームを2つ作成
 *   2. ログに表示されたURLからそれぞれのフォームを開く
 *   3. 各フォームの「設定」→「テスト」で結果表示を設定
 *   4. ログに表示されたIDを下の定数に貼り付け
 * ========================================================
 */

// =====================================================
// 定数
// =====================================================
var QUIZ_FOLDER_NAME = 'クイズフォーム';
var DEFAULT_POINTS   = 10;

// ★★★ 初回セットアップ後にテンプレートIDを貼り付けてください ★★★
var TEMPLATE_IMMEDIATE_ID = '1jSieDt01-XyzS4IKpoabknQ63EVbHXSaonRI-Xda8pM';  // 送信直後に結果表示するテンプレート
var TEMPLATE_MANUAL_ID    = '17YF3td2Uv4lKQb2sdJEFiCdMUAiGhqzCoNURMCzfNe8';  // 手動で結果を発表するテンプレート

// =====================================================
// 初回セットアップ：テンプレートフォーム作成
// =====================================================
function setupTemplates() {
  var folder = getOrCreateQuizFolder();

  // テンプレート1：送信直後に表示
  var form1 = FormApp.create('【テンプレート】送信直後に結果表示');
  form1.setIsQuiz(true);
  form1.setShowLinkToRespondAgain(false);
  var file1 = DriveApp.getFileById(form1.getId());
  file1.moveTo(folder);

  // テンプレート2：手動で発表
  var form2 = FormApp.create('【テンプレート】手動で結果発表');
  form2.setIsQuiz(true);
  form2.setShowLinkToRespondAgain(false);
  var file2 = DriveApp.getFileById(form2.getId());
  file2.moveTo(folder);

  Logger.log('========================================');
  Logger.log('テンプレートフォームを作成しました。');
  Logger.log('========================================');
  Logger.log('');
  Logger.log('【手順1】以下の2つのフォームを開いて、それぞれ設定してください。');
  Logger.log('');
  Logger.log('--- テンプレート1（送信直後に結果表示）---');
  Logger.log('URL: ' + form1.getEditUrl());
  Logger.log('ID:  ' + form1.getId());
  Logger.log('設定内容:');
  Logger.log('  「設定」→「テスト」→ 成績の発表 →「送信直後」');
  Logger.log('  「不正解だった質問」✅');
  Logger.log('  「正解」✅');
  Logger.log('  「点数の値」✅');
  Logger.log('');
  Logger.log('--- テンプレート2（手動で結果発表）---');
  Logger.log('URL: ' + form2.getEditUrl());
  Logger.log('ID:  ' + form2.getId());
  Logger.log('設定内容:');
  Logger.log('  「設定」→「テスト」→ 成績の発表 →「確認後に手動で表示する」');
  Logger.log('  「不正解だった質問」✅');
  Logger.log('  「正解」✅');
  Logger.log('  「点数の値」✅');
  Logger.log('');
  Logger.log('【手順2】設定が終わったら、以下のIDをCode.gsの定数に貼り付けてください。');
  Logger.log('TEMPLATE_IMMEDIATE_ID = \'' + form1.getId() + '\';');
  Logger.log('TEMPLATE_MANUAL_ID    = \'' + form2.getId() + '\';');
  Logger.log('========================================');
}

// =====================================================
// テンプレート設定状態の確認（フロントから呼ぶ）
// =====================================================
function getTemplateStatus() {
  return {
    configured: (TEMPLATE_IMMEDIATE_ID !== '' && TEMPLATE_MANUAL_ID !== '')
  };
}

// =====================================================
// Web App エントリーポイント
// =====================================================
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('クイズ作成ツール')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// =====================================================
// Classroom 一覧取得
// =====================================================
function getMyClassrooms() {
  try {
    var courses = [];
    var pageToken = null;

    do {
      var params = {
        teacherId: 'me',
        courseStates: ['ACTIVE'],
        pageSize: 30
      };
      if (pageToken) params.pageToken = pageToken;

      var response = Classroom.Courses.list(params);
      if (response.courses) {
        for (var i = 0; i < response.courses.length; i++) {
          var c = response.courses[i];
          courses.push({
            id: c.id,
            name: c.name,
            section: c.section || '',
            description: c.descriptionHeading || ''
          });
        }
      }
      pageToken = response.nextPageToken || null;
    } while (pageToken);

    courses.sort(function(a, b) {
      return a.name.localeCompare(b.name, 'ja');
    });

    return { success: true, courses: courses };
  } catch (e) {
    return {
      success: false,
      error: 'Classroom一覧の取得に失敗しました: ' + e.message
    };
  }
}

// =====================================================
// テキスト解析（セミコロン区切り）
// =====================================================
function parseQuizText(rawText) {
  // 前処理1：全角セミコロンを半角に統一
  rawText = rawText.replace(/；/g, ';');

  // 前処理2：1行に複数問がくっついている場合、改行を挿入
  rawText = rawText.replace(/(;[A-Da-d];[^;]*。)\s+(?=\S)/g, '$1\n');

  var lines = rawText.split('\n');
  var questions = [];
  var errors = [];

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line) continue;
    if (line.indexOf(';') === -1) continue;

    var parts = line.split(';');

    var questionText = parts[0].trim().replace(/^[\d０-９]+[\.\．\)\）\s　]+/, '');

    if (!questionText) {
      errors.push('問題 ' + (questions.length + 1) + ': 問題文が空です');
      continue;
    }

    var choiceA = (parts[1] || '').trim();
    var choiceB = (parts[2] || '').trim();
    var choiceC = (parts[3] || '').trim();
    var choiceD = (parts[4] || '').trim();

    if (!choiceA || !choiceB) {
      errors.push('問題 ' + (questions.length + 1) + ': 選択肢が不足しています');
      continue;
    }

    var correctRaw = (parts[5] || '').trim();
    if (!correctRaw) {
      errors.push('問題 ' + (questions.length + 1) + ': 正解が指定されていません');
      continue;
    }

    var explanation = (parts[6] || '').trim();

    questions.push({
      question: questionText,
      choiceA: choiceA,
      choiceB: choiceB,
      choiceC: choiceC,
      choiceD: choiceD,
      correct: correctRaw,
      explanation: explanation
    });
  }

  return { questions: questions, errors: errors };
}

// =====================================================
// 正解テキストの解決
// =====================================================
function resolveCorrectAnswer(q) {
  var choicesMap = { 'A': q.choiceA, 'B': q.choiceB, 'C': q.choiceC, 'D': q.choiceD };
  var allChoices = [q.choiceA, q.choiceB, q.choiceC, q.choiceD].filter(function(c) { return c !== ''; });
  var correctUpper = q.correct.toUpperCase();

  if (['A', 'B', 'C', 'D'].indexOf(correctUpper) !== -1) {
    return choicesMap[correctUpper] || null;
  }

  for (var i = 0; i < allChoices.length; i++) {
    if (allChoices[i] === q.correct) return allChoices[i];
  }

  for (var j = 0; j < allChoices.length; j++) {
    if (allChoices[j].indexOf(q.correct) !== -1 || q.correct.indexOf(allChoices[j]) !== -1) {
      return allChoices[j];
    }
  }

  return null;
}

// =====================================================
// ドライブ：専用フォルダ取得 / 作成
// =====================================================
function getOrCreateQuizFolder() {
  var folders = DriveApp.getFoldersByName(QUIZ_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(QUIZ_FOLDER_NAME);
}

// =====================================================
// ドライブ：ファイルを共有設定
// =====================================================
function shareFileForClassroom(fileId) {
  var file = DriveApp.getFileById(fileId);
  file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
  Utilities.sleep(1000);
}

// =====================================================
// Formsクイズ生成（テンプレートからコピーして作成）
// =====================================================
function createQuizForm(title, questions, immediateRelease) {
  var folder = getOrCreateQuizFolder();
  var form;

  // テンプレートが設定されている場合はコピー、なければ新規作成
  var templateId = immediateRelease ? TEMPLATE_IMMEDIATE_ID : TEMPLATE_MANUAL_ID;

  if (templateId) {
    var templateFile = DriveApp.getFileById(templateId);
    var copiedFile = templateFile.makeCopy(title, folder);
    form = FormApp.openById(copiedFile.getId());
    form.setTitle(title);
  } else {
    form = FormApp.create(title);
    form.setIsQuiz(true);
    form.setShowLinkToRespondAgain(false);
    var file = DriveApp.getFileById(form.getId());
    file.moveTo(folder);
  }

  form.setDescription('全問回答してから「送信」ボタンを押してください。');

  // テンプレートにダミー問題が残っている場合は削除
  var existingItems = form.getItems();
  for (var k = existingItems.length - 1; k >= 0; k--) {
    form.deleteItem(existingItems[k]);
  }

  var successCount = 0;
  var questionErrors = [];

  for (var i = 0; i < questions.length; i++) {
    var q = questions[i];
    var correctText = resolveCorrectAnswer(q);

    if (!correctText) {
      questionErrors.push('問' + (i + 1) + ': 正解「' + q.correct + '」に一致する選択肢がありません');
      continue;
    }

    var allChoices = [q.choiceA, q.choiceB, q.choiceC, q.choiceD].filter(function(c) { return c !== ''; });
    var numberedTitle = '問' + (i + 1) + '. ' + q.question;

    var item = form.addMultipleChoiceItem();
    item.setTitle(numberedTitle);
    item.setRequired(true);
    item.setPoints(DEFAULT_POINTS);

    var choices = [];
    for (var j = 0; j < allChoices.length; j++) {
      choices.push(item.createChoice(allChoices[j], allChoices[j] === correctText));
    }
    item.setChoices(choices);

    if (q.explanation) {
      item.setFeedbackForCorrect(
        FormApp.createFeedback().setText('正解！ ' + q.explanation).build()
      );
      item.setFeedbackForIncorrect(
        FormApp.createFeedback().setText('不正解。' + q.explanation).build()
      );
    }

    successCount++;
  }

  // 共有設定
  shareFileForClassroom(form.getId());

  return {
    formId: form.getId(),
    editUrl: form.getEditUrl(),
    publishedUrl: form.getPublishedUrl(),
    folderUrl: folder.getUrl(),
    successCount: successCount,
    totalQuestions: questions.length,
    questionErrors: questionErrors
  };
}

// =====================================================
// Formsをコピー（複数クラス配信用）
// =====================================================
function copyFormForClass(originalFormId, newTitle) {
  var originalFile = DriveApp.getFileById(originalFormId);
  var folder = getOrCreateQuizFolder();
  var copiedFile = originalFile.makeCopy(newTitle, folder);
  var copiedForm = FormApp.openById(copiedFile.getId());

  shareFileForClassroom(copiedFile.getId());

  return {
    formId: copiedFile.getId(),
    editUrl: copiedForm.getEditUrl(),
    publishedUrl: copiedForm.getPublishedUrl()
  };
}

// =====================================================
// Classroom に下書き課題を作成
// =====================================================
function createDraftAssignment(courseId, title, formId, totalPoints) {
  try {
    var coursework = Classroom.Courses.CourseWork.create({
      title: title,
      description: 'Google Formsクイズに回答してください。\n全問回答したら「送信」を押してください。',
      workType: 'ASSIGNMENT',
      state: 'DRAFT',
      materials: [{
        link: {
          url: 'https://docs.google.com/forms/d/' + formId + '/viewform'
        }
      }],
      maxPoints: totalPoints
    }, courseId);

    return { success: true, courseworkId: coursework.id };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// =====================================================
// メイン処理
// =====================================================
function processQuiz(params) {
  // params: { title, rawText, classroomIds[], immediateRelease }

  var parsed = parseQuizText(params.rawText);

  if (parsed.questions.length === 0) {
    return {
      success: false,
      error: '有効な問題が見つかりませんでした。\n\nセミコロン区切りの形式になっているか確認してください。\n\n' +
        (parsed.errors.length > 0 ? '詳細:\n' + parsed.errors.join('\n') : '')
    };
  }

  var masterTitle = params.title;
  var immediateRelease = params.immediateRelease !== false; // デフォルトtrue
  var formResult = createQuizForm(masterTitle, parsed.questions, immediateRelease);

  if (formResult.successCount === 0) {
    return {
      success: false,
      error: '問題の作成に失敗しました。\n\n' + formResult.questionErrors.join('\n')
    };
  }

  var totalPoints = formResult.successCount * DEFAULT_POINTS;

  var classroomResults = [];

  if (params.classroomIds.length === 1) {
    var result = createDraftAssignment(
      params.classroomIds[0].id,
      masterTitle,
      formResult.formId,
      totalPoints
    );
    classroomResults.push({
      className: params.classroomIds[0].name,
      formTitle: masterTitle,
      formEditUrl: formResult.editUrl,
      assignmentResult: result
    });

  } else {
    for (var i = 0; i < params.classroomIds.length; i++) {
      var cls = params.classroomIds[i];
      var classTitle = masterTitle + '【' + cls.name + '】';

      var copied = copyFormForClass(formResult.formId, classTitle);
      var result = createDraftAssignment(cls.id, classTitle, copied.formId, totalPoints);

      classroomResults.push({
        className: cls.name,
        formTitle: classTitle,
        formEditUrl: copied.editUrl,
        assignmentResult: result
      });
    }
  }

  return {
    success: true,
    summary: {
      masterTitle: masterTitle,
      masterEditUrl: formResult.editUrl,
      masterPublishedUrl: formResult.publishedUrl,
      folderUrl: formResult.folderUrl,
      questionsCreated: formResult.successCount,
      questionsTotal: formResult.totalQuestions,
      totalPoints: totalPoints,
      questionErrors: formResult.questionErrors,
      parseErrors: parsed.errors,
      classrooms: classroomResults,
      immediateRelease: immediateRelease
    }
  };
}

// =====================================================
// プロンプトテンプレート取得（フロントから呼ぶ）
// =====================================================
function getPromptTemplate() {
  return '以下の教材内容から4択の問題を10問作成してください。\n' +
    '\n' +
    '【ルール】\n' +
    '- 教材に書かれている内容のみから出題すること\n' +
    '- 教材に記載のない文法項目や語彙は使用しないこと\n' +
    '- 学習者のレベルに合った日本語で作成すること\n' +
    '- 各問題に簡潔な解説をつけること\n' +
    '\n' +
    '【出力形式】\n' +
    '必ず以下のセミコロン区切りの形式で、1行に1問ずつ出力してください。\n' +
    '各問題の間には必ず改行を入れてください。\n' +
    'ヘッダー行や番号は不要です。余計な説明も不要です。\n' +
    'データだけを出力してください。\n' +
    '\n' +
    '問題文;選択肢A;選択肢B;選択肢C;選択肢D;正解;解説\n' +
    '\n' +
    '【出力例】\n' +
    '「明日は天気が（　）そうです。」に入る正しいものはどれですか。;よく;よさ;いい;よい;A;「〜そうです」（伝聞）の前は普通形なので「よく」が正解です。\n' +
    '「電車に乗る（　）、切符を買ってください。」に入る正しいものはどれですか。;まえに;あとで;ながら;ために;A;「〜前に」は動作の前にすることを表します。';
}