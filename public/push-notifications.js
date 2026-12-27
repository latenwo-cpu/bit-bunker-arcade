/* Android app only: registers the device so it can receive push messages
   sent from Firebase Console > Messaging. Does nothing on the website. */
(function () {
  'use strict';
  var cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
  var Push = cap.Plugins && cap.Plugins.PushNotifications;
  if (!Push) return;

  async function start() {
    try {
      await Push.createChannel({ id: 'pa_updates', name: 'News & updates', importance: 4 });
      var perm = await Push.checkPermissions();
      if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
        perm = await Push.requestPermissions();
      }
      if (perm.receive !== 'granted') return;
      Push.addListener('registrationError', function (e) { console.warn('Push registration failed', e); });
      await Push.register();
    } catch (e) { console.warn('Push setup failed', e); }
  }

  // Ask after the ad-consent form, so two dialogs never appear together.
  var ready = window.PaConsent ? window.PaConsent.ensure() : Promise.resolve();
  ready.then(start, start);
})();
