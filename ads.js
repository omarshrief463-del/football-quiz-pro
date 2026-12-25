(() => {
  'use strict';
  const cfg = window.FQP_ADS_CONFIG || {};
  const validPublisher = /^ca-pub-\d{16}$/.test(String(cfg.publisherId || ''));
  if (cfg.enabled !== true || cfg.provider !== 'adsense' || !validPublisher) return;

  const slots = cfg.slots && typeof cfg.slots === 'object' ? cfg.slots : {};
  const placements = [...document.querySelectorAll('.fqp-ad[data-ad-slot-key]')];
  const active = placements.filter(el => /^\d{6,20}$/.test(String(slots[el.dataset.adSlotKey] || '')));
  if (!active.length) return;

  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(cfg.publisherId)}`;
  script.onload = () => {
    active.forEach(el => {
      if (el.dataset.adInitialized === '1') return;
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.dataset.adClient = cfg.publisherId;
      ins.dataset.adSlot = String(slots[el.dataset.adSlotKey]);
      ins.dataset.adFormat = 'auto';
      ins.dataset.fullWidthResponsive = 'true';
      el.appendChild(ins);
      el.closest('.fqp-ad-wrap')?.classList.add('is-active');
      el.dataset.adInitialized = '1';
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); }
      catch (err) { console.warn('AdSense slot could not be initialized.', err); }
    });
  };
  script.onerror = () => console.warn('AdSense script did not load.');
  document.head.appendChild(script);
})();
