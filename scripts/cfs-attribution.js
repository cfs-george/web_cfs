/* Consent-first campaign attribution for CFS enquiry and checkout records. */
(function () {
  const storageKey = 'cfsAttribution';
  const maxAgeMs = 90 * 24 * 60 * 60 * 1000;
  const maxValueLength = 500;
  const approvedKeys = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_term',
    'utm_content',
    'gclid',
    'gbraid',
    'wbraid'
  ];

  function currentUrlAttribution() {
    const values = {};
    const search = new URLSearchParams(window.location.search);
    approvedKeys.forEach((key) => {
      const value = search.get(key)?.trim();
      if (value) values[key] = value.slice(0, maxValueLength);
    });
    return values;
  }

  function hasAdvertisingConsent() {
    try {
      return window.localStorage.getItem('silktideCookieChoice_advertising_cfs') === 'true';
    } catch {
      return false;
    }
  }

  function clearStoredAttribution() {
    try { window.localStorage.removeItem(storageKey); } catch {}
  }

  function readStoredAttribution() {
    if (!hasAdvertisingConsent()) {
      clearStoredAttribution();
      return null;
    }
    try {
      const stored = JSON.parse(window.localStorage.getItem(storageKey));
      if (!stored || typeof stored !== 'object' || typeof stored.timestamp !== 'number' || Date.now() - stored.timestamp > maxAgeMs) {
        window.localStorage.removeItem(storageKey);
        return null;
      }
      return { timestamp: stored.timestamp, values: cleanAttribution(stored.values) };
    } catch {
      return null;
    }
  }

  function cleanAttribution(values) {
    const clean = {};
    if (!values || typeof values !== 'object') return clean;
    approvedKeys.forEach((key) => {
      const value = typeof values[key] === 'string' ? values[key].trim() : '';
      if (value) clean[key] = value.slice(0, maxValueLength);
    });
    return clean;
  }

  function persistFirstAttribution() {
    const storedRecord = readStoredAttribution();
    const stored = storedRecord?.values || {};
    const current = currentUrlAttribution();
    const values = { ...current, ...stored };

    if (hasAdvertisingConsent() && Object.keys(values).length) {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify({ timestamp: storedRecord?.timestamp || Date.now(), values }));
      } catch {
        // Attribution can still be used from the current URL in this browser session.
      }
    }

    return values;
  }

  let attribution = persistFirstAttribution();

  function syncConsent() {
    if (!hasAdvertisingConsent()) {
      clearStoredAttribution();
      attribution = {};
      return;
    }
    const current = currentUrlAttribution();
    const stored = readStoredAttribution()?.values || {};
    attribution = { ...current, ...stored, ...attribution };
    if (Object.keys(attribution).length) {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify({ timestamp: Date.now(), values: cleanAttribution(attribution) }));
      } catch {}
    }
  }

  window.addEventListener('cfs:advertising-consent', (event) => {
    if (event.detail?.granted) syncConsent();
    else {
      clearStoredAttribution();
      attribution = {};
    }
  });

  window.cfsAttribution = {
    get: function () {
      const current = currentUrlAttribution();
      if (!hasAdvertisingConsent()) {
        // Keep incoming parameters in memory for this page only; no browser
        // storage is written before consent.
        return cleanAttribution(current);
      }
      attribution = { ...current, ...(readStoredAttribution()?.values || {}), ...attribution };
      if (Object.keys(attribution).length) {
        try {
          window.localStorage.setItem(storageKey, JSON.stringify({ timestamp: Date.now(), values: cleanAttribution(attribution) }));
        } catch {}
      }
      return cleanAttribution(attribution);
    }
  };
})();
