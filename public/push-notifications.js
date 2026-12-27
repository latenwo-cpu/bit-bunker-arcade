/* Android app only: registers the device for push messages and counts taps.
   Messages are sent from admin.html > Notifications. */
(function () {
  'use strict';
  var cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
  var Push = cap.Plugins && cap.Plugins.PushNotifications;
  if (!Push) return;
  var db;
  try { db = fbDB; } catch (e) {}

  // Tell the server about this phone so it receives messages sent to everyone.
  function register(token) {
    if (!db) return;
    db.collection('pushDevices').doc(token).set({ at: Date.now() }).catch(function () {});
    db.collection('config').doc('push').get().then(function (d) {
      var url = d.data() && d.data().workerUrl;
      if (!url) return;
      return fetch(url + '/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token })
      });
    }).catch(function (e) { console.warn('Push register failed', e); });
  }

  function tapped(action) {
    var data = (action.notification && action.notification.data) || {};
    var counted = db && data.nid
      ? db.collection('notifications').doc(data.nid)
          .update({ clicks: firebase.firestore.FieldValue.increment(1) }).catch(function () {})
      : Promise.resolve();
    if (data.link && /^(\/(?!\/)|https:\/\/)/.test(data.link)) {
      Promise.race([counted, new Promise(function (r) { setTimeout(r, 1500); })])
        .then(function () { location.href = data.link; });
    }
  }

  // Listeners first, so a tap that opened the app is not missed.
  Push.addListener('pushNotificationActionPerformed', tapped);
  Push.addListener('registration', function (t) { register(t.value); });
  Push.addListener('registrationError', function (e) { console.warn('Push registration failed', e); });

  async function start() {
    try {
      await Push.createChannel({ id: 'pa_updates', name: 'News & updates', importance: 4 });
      var perm = await Push.checkPermissions();
      if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
        perm = await Push.requestPermissions();
      }
      if (perm.receive !== 'granted') return;
      await Push.register();
    } catch (e) { console.warn('Push setup failed', e); }
  }

  // Ask after the ad-consent form, so two dialogs never appear together.
  var ready = window.PaConsent ? window.PaConsent.ensure() : Promise.resolve();
  ready.then(start, start);
})();
