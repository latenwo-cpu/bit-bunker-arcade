/* Play counts and star ratings. Data: Firestore gameStats/{game} and gameStats/{game}/votes/{uid}. */
(function () {
  var KEY = 'arcade_game_stats';
  var stats = {};
  try { stats = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}

  function db() { try { return fbDB; } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(stats)); } catch (e) {} }
  function short(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace('.0', '') + 'k';
    return String(n);
  }
  function label(id) {
    var s = stats[id] || {};
    var t = '▶ ' + short(s.plays || 0) + (s.plays === 1 ? ' play' : ' plays');
    return t + (s.count ? '  ★ ' + (s.sum / s.count).toFixed(1) + ' (' + short(s.count) + ')' : '  ★ New');
  }
  function cardId(card) {
    var on = card.getAttribute('onclick') || '';
    var m = on.match(/openGame\('([^']+)'\)/) || on.match(/\/games\/([^/]+)\//);
    return m && m[1];
  }
  function paint() {
    document.querySelectorAll('#cabinet-grid .cabinet').forEach(function (card) {
      var id = cardId(card);
      if (!id) return;
      var el = card.querySelector('.cab-stats');
      if (!el) {
        el = document.createElement('span');
        el.className = 'cab-stats';
        card.appendChild(el);
      }
      el.textContent = label(id);
    });
  }
  function load() {
    if (!db()) return;
    db().collection('gameStats').get().then(function (snap) {
      snap.forEach(function (d) { stats[d.id] = d.data(); });
      save(); paint();
    }).catch(function () {});
  }

  // One play per game per browser session, so refreshes and restarts don't inflate counts.
  function recordPlay(id) {
    var flag = 'played_' + id;
    try { if (sessionStorage.getItem(flag)) return Promise.resolve(); sessionStorage.setItem(flag, '1'); } catch (e) {}
    if (!db()) return Promise.resolve();
    var s = stats[id] || (stats[id] = {});
    s.plays = (s.plays || 0) + 1; save(); paint();
    return db().collection('gameStats').doc(id)
      .set({ plays: firebase.firestore.FieldValue.increment(1) }, { merge: true })
      .catch(function () {});
  }

  function user() {
    return new Promise(function (resolve, reject) {
      var auth = firebase.auth();
      var stop = auth.onAuthStateChanged(function (u) {
        setTimeout(function () { stop(); }, 0);
        if (u) return resolve(u);
        auth.signInAnonymously().then(function (r) { resolve(r.user); }, reject);
      });
    });
  }
  function rate(id, stars) {
    return user().then(function (u) {
      var game = db().collection('gameStats').doc(id);
      var vote = game.collection('votes').doc(u.uid);
      return db().runTransaction(function (tx) {
        return Promise.all([tx.get(game), tx.get(vote)]).then(function (r) {
          var g = r[0].data() || {};
          var had = r[1].exists;
          var next = {
            plays: g.plays || 0,
            sum: (g.sum || 0) + stars - (had ? r[1].data().stars : 0),
            count: (g.count || 0) + (had ? 0 : 1)
          };
          tx.set(vote, { stars: stars });
          tx.set(game, next);
          return next;
        });
      });
    }).then(function (next) { stats[id] = next; save(); paint(); });
  }

  function ratingBar(id) {
    var old = document.getElementById('rate-bar');
    if (old) old.remove();
    var screen = document.getElementById('game-' + id);
    if (!screen || !db() || !firebase.auth) return;
    var bar = document.createElement('div');
    bar.id = 'rate-bar';
    var text = document.createElement('span');
    text.textContent = 'Rate this game';
    bar.appendChild(text);
    var mine = 0;
    try { mine = +localStorage.getItem('rated_' + id) || 0; } catch (e) {}
    var buttons = [];
    function fill(n) { buttons.forEach(function (b, i) { b.textContent = i < n ? '★' : '☆'; }); }
    [1, 2, 3, 4, 5].forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', n + (n === 1 ? ' star' : ' stars'));
      b.onclick = function () {
        fill(n); text.textContent = 'Saving…';
        rate(id, n).then(function () {
          mine = n; text.textContent = 'Thanks for rating';
          try { localStorage.setItem('rated_' + id, n); } catch (e) {}
        }).catch(function () { fill(mine); text.textContent = 'Rating not saved, try again'; });
      };
      buttons.push(b); bar.appendChild(b);
    });
    fill(mine);
    screen.appendChild(bar);
  }

  var style = document.createElement('style');
  style.textContent =
    '.cab-stats{display:block;margin-top:6px;font:500 11px/1.4 "JetBrains Mono",monospace;white-space:pre-wrap;opacity:.85}' +
    '#rate-bar{display:flex;flex-wrap:wrap;gap:4px;align-items:center;justify-content:center;width:100%;margin:16px auto;font:500 13px "JetBrains Mono",monospace;color:#0c2b46}' +
    '#rate-bar span{margin-right:6px}' +
    '#rate-bar button{background:none;border:0;cursor:pointer;font-size:26px;line-height:1;padding:4px;color:#b36b00}';
  document.head.appendChild(style);

  var open = window.openGame;
  if (typeof open === 'function') {
    window.openGame = function (id) {
      var out = open.apply(this, arguments);
      Promise.resolve(out).then(function () { recordPlay(id); ratingBar(id); });
      return out;
    };
  }
  // Spectrophobia is a separate page: save the play before leaving.
  document.querySelectorAll('#cabinet-grid .cabinet[onclick*="/games/"]').forEach(function (card) {
    var id = cardId(card), url = (card.getAttribute('onclick').match(/href='([^']+)'/) || [])[1];
    if (!id || !url) return;
    card.onclick = function () {
      Promise.race([recordPlay(id), new Promise(function (r) { setTimeout(r, 700); })])
        .then(function () { location.href = url; });
    };
  });

  paint();
  load();
  // Deep links (?play=snake) open before this file runs.
  var linked = new URLSearchParams(location.search).get('play');
  if (linked) window.addEventListener('load', function () {
    if (document.getElementById('game-' + linked)) { recordPlay(linked); ratingBar(linked); }
  });
})();
