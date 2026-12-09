(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var textInput = $("textInput");
  var wordValue = $("wordValue");
  var wordLabel = $("wordLabel");
  var charNote = $("charNote");
  var sentenceNote = $("sentenceNote");
  var paraNote = $("paraNote");
  var readNote = $("readNote");
  var speakNote = $("speakNote");
  var copyBtn = $("copyBtn");
  var clearBtn = $("clearBtn");
  var topWordsList = $("topWordsList");
  var presetList = $("presetList");
  var historyList = $("historyList");
  var clearHistoryBtn = $("clearHistoryBtn");
  var statTexts = $("statTexts");
  var statWords = $("statWords");
  var statChars = $("statChars");
  var statMinutes = $("statMinutes");

  var STOPWORDS = {
    the: 1, and: 1, for: 1, are: 1, but: 1, not: 1, you: 1, all: 1,
    any: 1, can: 1, had: 1, her: 1, was: 1, one: 1, our: 1, out: 1,
    has: 1, have: 1, this: 1, that: 1, with: 1, from: 1, they: 1,
    "is": 1, "an": 1, "in": 1, "on": 1, "of": 1, "to": 1, "at": 1, "be": 1
  };

  var EXAMPLES = [
    {
      label: "Short paragraph",
      text: "The quick brown fox jumps over the lazy dog. The dog wakes up, barks once, and then goes back to sleep under the old oak tree."
    },
    {
      label: "A morning routine",
      text: "Every morning I wake up at six, drink a glass of water, and go for a short walk. Breakfast is usually bread and eggs, with a cup of black coffee. Then I sit down to work, and the day begins."
    },
    {
      label: "Đoạn văn tiếng Việt",
      text: "Hà Nội vào mùa thu thật đẹp. Gió heo may thổi nhẹ qua những con phố cổ, lá vàng rơi đầy vỉa hè. Người ta ra đường chậm rãi hơn, như muốn giữ lại chút nắng vàng cuối ngày."
    }
  ];

  var HISTORY_KEY = "wordCounterHistoryV1";
  var STATS_KEY = "wordCounterStatsV1";
  var history = loadJSON(HISTORY_KEY, []);
  var stats = loadJSON(STATS_KEY, { texts: 0, words: null, chars: null, minutes: null });
  var lastCounts = null;
  var saveTimer = null;

  function loadJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }
  function fmt(n) { return n.toLocaleString("en-US"); }
  function fmtMinutes(mins) {
    if (mins < 1) return "under 1 min";
    var m = Math.floor(mins);
    var s = Math.round((mins - m) * 60);
    if (s === 60) { m += 1; s = 0; }
    if (m === 0) return s + " sec";
    return s ? m + " min " + s + " sec" : m + " min";
  }

  function analyse(text) {
    var trimmed = text.trim();
    var words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
    var chars = text.length;
    var charsNoSpace = text.replace(/\s/g, "").length;
    var sentences = trimmed ? trimmed.split(/[.!?]+/).map(function (s) { return s.trim(); }).filter(Boolean).length : 0;
    var paragraphs = trimmed ? trimmed.split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean).length : 0;
    var lines = text ? text.split(/\n/).length : 0;
    var readMins = words.length / 200;
    var speakMins = words.length / 150;

    var freq = {};
    words.forEach(function (w) {
      var clean = w.toLowerCase().replace(/[^a-zà-ỹ]/g, "");
      if (clean.length < 3 || STOPWORDS[clean]) return;
      freq[clean] = (freq[clean] || 0) + 1;
    });
    var top = Object.keys(freq).map(function (w) { return { word: w, n: freq[w] }; })
      .sort(function (a, b) { return b.n - a.n || (a.word < b.word ? -1 : 1); })
      .slice(0, 5);

    return {
      words: words.length, chars: chars, charsNoSpace: charsNoSpace,
      sentences: sentences, paragraphs: paragraphs, lines: lines,
      readMins: readMins, speakMins: speakMins, top: top
    };
  }

  function render(c) {
    lastCounts = c;
    wordValue.textContent = fmt(c.words) + (c.words === 1 ? " word" : " words");
    wordLabel.textContent = c.words === 0
      ? "Start typing to see the counts"
      : fmt(c.chars) + " characters · " + fmt(c.sentences) + (c.sentences === 1 ? " sentence" : " sentences");
    charNote.textContent = c.words === 0 ? "" : "Characters: " + fmt(c.chars) + " with spaces, " + fmt(c.charsNoSpace) + " without spaces.";
    sentenceNote.textContent = c.words === 0 ? "" : "Sentences: " + c.sentences + " · Lines: " + c.lines + ".";
    paraNote.textContent = c.words === 0 ? "" : "Paragraphs: " + c.paragraphs + ".";
    readNote.textContent = c.words === 0 ? "" : "Reading time: about " + fmtMinutes(c.readMins) + " (at 200 words per minute).";
    speakNote.textContent = c.words === 0 ? "" : "Speaking time: about " + fmtMinutes(c.speakMins) + " (at 150 words per minute).";
    copyBtn.disabled = c.words === 0;

    topWordsList.innerHTML = "";
    if (c.top.length === 0) {
      var li = document.createElement("li");
      li.className = "muted";
      li.textContent = "Nothing to show yet — type at least a few words.";
      topWordsList.appendChild(li);
    } else {
      c.top.forEach(function (item, i) {
        var row = document.createElement("li");
        row.innerHTML = "<b>" + (i + 1) + ". " + escapeHtml(item.word) + "</b> — " + item.n + (item.n === 1 ? " time" : " times");
        topWordsList.appendChild(row);
      });
    }
  }

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderStats() {
    statTexts.textContent = String(stats.texts);
    statWords.textContent = stats.words === null ? "—" : fmt(stats.words);
    statChars.textContent = stats.chars === null ? "—" : fmt(stats.chars);
    statMinutes.textContent = stats.minutes === null ? "—" : fmtMinutes(stats.minutes);
  }

  function renderHistory() {
    historyList.innerHTML = "";
    if (history.length === 0) {
      var li = document.createElement("li");
      li.className = "muted";
      li.textContent = "Nothing analysed yet — your last 5 analyses will show up here.";
      historyList.appendChild(li);
      return;
    }
    history.forEach(function (item) {
      var row = document.createElement("li");
      row.textContent = item.words + " words · " + item.chars + " chars — “" + item.preview + "”";
      row.title = "Tap to reload this text";
      row.addEventListener("click", function () {
        textInput.value = item.full;
        update();
      });
      historyList.appendChild(row);
    });
  }

  function record(text, c) {
    if (c.words === 0) return;
    stats.texts += 1;
    stats.words = c.words;
    stats.chars = c.chars;
    stats.minutes = c.readMins;
    saveJSON(STATS_KEY, stats);
    renderStats();
    var preview = text.trim().replace(/\s+/g, " ").slice(0, 48);
    history.unshift({ words: c.words, chars: c.chars, preview: preview, full: text });
    history = history.slice(0, 5);
    saveJSON(HISTORY_KEY, history);
    renderHistory();
  }

  function update() {
    var c = analyse(textInput.value);
    render(c);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { record(textInput.value, c); }, 2500);
  }

  EXAMPLES.forEach(function (ex) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "preset";
    b.textContent = ex.label;
    b.addEventListener("click", function () {
      textInput.value = ex.text;
      update();
      record(ex.text, analyse(ex.text));
      textInput.focus();
    });
    presetList.appendChild(b);
  });

  copyBtn.addEventListener("click", function () {
    if (!lastCounts) return;
    var c = lastCounts;
    var summary = c.words + " words, " + c.chars + " characters (" + c.charsNoSpace + " without spaces), "
      + c.sentences + " sentences, " + c.paragraphs + " paragraphs. Reading time about " + fmtMinutes(c.readMins) + ".";
    var done = function () { copyBtn.textContent = "✓ Copied"; setTimeout(function () { copyBtn.textContent = "📋 Copy summary"; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(summary).then(done, function () { fallbackCopy(summary); done(); });
    } else { fallbackCopy(summary); done(); }
  });
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* copy unavailable */ }
    document.body.removeChild(ta);
  }

  clearBtn.addEventListener("click", function () {
    textInput.value = "";
    update();
    textInput.focus();
  });
  clearHistoryBtn.addEventListener("click", function () {
    history = [];
    saveJSON(HISTORY_KEY, history);
    renderHistory();
  });

  textInput.addEventListener("input", update);
  renderStats();
  renderHistory();
  update();
})();
