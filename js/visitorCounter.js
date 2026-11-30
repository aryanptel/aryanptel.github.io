// © 2026 Aryan Patel. All rights reserved. No copying, reuse or adaptation without written permission. See LICENSE.
// Privacy-friendly visitor counter using GoatCounter (https://www.goatcounter.com): no cookies, no personal data.
// It is off until siteContent.analytics.goatcounterCode is set to the site code chosen at sign-up
// (for https://aryanptel.goatcounter.com the code is 'aryanptel').
// It counts page views automatically, plus one event each time a section opens in the flight world,
// and clicks on links marked with data-goatcounter-click (e.g. the simple-version buttons).
// GoatCounter ignores visits from localhost, so testing on your own computer is not counted.
const visitorCounter = {
  pending: [],

  code() {
    return (siteContent.analytics && siteContent.analytics.goatcounterCode) || '';
  },

  start() {
    if (!this.code()) return;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://gc.zgo.at/count.js';
    script.dataset.goatcounter = 'https://' + this.code() + '.goatcounter.com/count';
    script.onload = () => {
      const queued = this.pending;
      this.pending = [];
      queued.forEach((e) => this.countEvent(e.name, e.title));
    };
    document.head.appendChild(script);
  },

  // Counts a named event, e.g. 'section-research'. Events before the script has loaded wait in a queue.
  countEvent(name, title) {
    if (!this.code()) return;
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: name, title: title || name, event: true });
    else this.pending.push({ name: name, title: title });
  }
};

visitorCounter.start();
