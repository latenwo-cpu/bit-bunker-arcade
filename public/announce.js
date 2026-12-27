/* In-app message set in admin.html > Notifications. Counts one view and one tap per device. */
(function () {
  var db;
  try { db = fbDB; } catch (e) {}
  if (!db) return;

  function once(key) {
    try { if (localStorage.getItem(key)) return false; localStorage.setItem(key, '1'); } catch (e) {}
    return true;
  }
  function count(id, field) {
    var change = {};
    change[field] = firebase.firestore.FieldValue.increment(1);
    return db.collection('notifications').doc(id).update(change).catch(function () {});
  }

  db.collection('config').doc('announcement').get().then(function (d) {
    var m = d.data();
    if (!m || !m.active || !m.id) return;
    try { if (localStorage.getItem('ann_closed_' + m.id)) return; } catch (e) {}

    var box = document.createElement('div');
    box.setAttribute('role', 'status');
    box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;max-width:420px;margin:auto;z-index:9999;background:#141a30;color:#e8ecff;border:2px solid #2de2c8;border-radius:10px;padding:14px;font:14px/1.5 system-ui,sans-serif';
    var title = document.createElement('strong');
    title.textContent = m.title;
    var body = document.createElement('p');
    body.textContent = m.message;
    body.style.margin = '6px 0 10px';
    box.appendChild(title);
    box.appendChild(body);

    function button(label, fn) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'margin-right:8px;padding:8px 14px;border:1px solid #2de2c8;border-radius:6px;background:transparent;color:inherit;cursor:pointer';
      b.onclick = fn;
      box.appendChild(b);
    }
    function close() {
      try { localStorage.setItem('ann_closed_' + m.id, '1'); } catch (e) {}
      box.remove();
    }
    if (m.link && /^(\/(?!\/)|https:\/\/)/.test(m.link)) {
      button('Open', function () {
        var counted = once('ann_click_' + m.id) ? count(m.id, 'clicks') : Promise.resolve();
        close();
        Promise.race([counted, new Promise(function (r) { setTimeout(r, 700); })])
          .then(function () { location.href = m.link; });
      });
    }
    button('Close', close);
    document.body.appendChild(box);
    if (once('ann_view_' + m.id)) count(m.id, 'views');
  }).catch(function () {});
})();
