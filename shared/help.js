/* BALSONS v2027: the Manual & Help/FAQ screen of every portal, in English and Hindi. Texts: common-help.js and the help file of the seat. Pictures: help/pictures.js.
 * The texts are part of the page files. The pictures of the seat are fetched once and then kept on the device, so that the help also opens without internet. */
(function (root) {
  'use strict';
  const B = root.BALSONS, D = root.BALSONS_DICTIONARY, W = B.work, U = B.ui, esc = B.paper.esc, $ = U.$, cfg = root.BALSONS_CONFIG;
  const WORDS = {
    en: { find: 'Search the help', steps: 'Step by step', faq: 'Questions and answers', none: 'Nothing in the help matches. Try another word, or ask Admin.', later: 'This picture is loaded when the internet is back.', pic: 'The numbers in the picture are the numbers of the steps.', show: 'Show the picture larger',
      books: 'Manual and quick-cards', manual: 'Open the full manual', pdf: 'Manual as PDF, English', pdfHi: 'Manual as PDF, Hindi', card: 'Quick-card to print', keep: 'Keep the manual on this device', made: 'It describes version ', now: 'This page is version ', kept: 'The full manual is kept on this device.', pics: ['Pictures on this device: ', ' of ', '. The help works without internet.', '. The rest follows with internet.'], fail: 'The manual could not be loaded. It needs the internet once.' },
    hi: { find: 'सहायता में खोजें', steps: 'एक-एक कदम', faq: 'सवाल और जवाब', none: 'सहायता में कुछ नहीं मिला। दूसरा शब्द लिखें, या Admin से पूछें।', later: 'इंटरनेट लौटने पर यह तस्वीर आ जाएगी।', pic: 'तस्वीर के अंक ऊपर लिखे कदमों के अंक हैं।', show: 'तस्वीर बड़ी देखें',
      books: 'पुस्तिका और क्विक-कार्ड', manual: 'पूरी पुस्तिका खोलें', pdf: 'पुस्तिका PDF में, अंग्रेज़ी', pdfHi: 'पुस्तिका PDF में, हिन्दी', card: 'छापने के लिए क्विक-कार्ड', keep: 'पुस्तिका इस डिवाइस पर रखें', made: 'यह इस संस्करण के लिए है: ', now: 'इस पेज का संस्करण: ', kept: 'पूरी पुस्तिका इस डिवाइस पर रखी है।', pics: ['इस डिवाइस पर तस्वीरें: ', ' / ', '। सहायता बिना इंटरनेट भी चलती है।', '। बाकी इंटरनेट के साथ आएँगी।'], fail: 'पुस्तिका नहीं आ सकी। इसके लिए एक बार इंटरनेट चाहिए।' }
  };
  const LANG = 'balsons-help-lang', MANUAL = 'help/BALSONS_v2027_User_Manual.html';
  let lang = 'en'; try { if (root.localStorage.getItem(LANG) === 'hi') lang = 'hi'; } catch (e) { /* the choice is only a comfort */ }

  /** Asks the offline helper to keep these files. Answers how many of them are on the device. */
  async function keep(files) {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration().catch(() => null) : null;
    if (!reg || !reg.active || !files.length) return 0;
    return new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = e => ok(e.data); setTimeout(() => ok(0), 180000); reg.active.postMessage({ keep: files }, [c.port2]); });
  }
  const pictures = seat => { const P = root.BALSONS_PICTURES || { files: {} }; return ['common', seat].flatMap(s => Object.values(P.files[s] || {}).flat()).map(p => 'help/pictures/' + p.file); };

  /** The two functions of a screen: open(el, topic) and draw(). */
  function view(seat) {
    const H = root.BALSONS_HELP, own = H[seat], common = H.common, P = root.BALSONS_PICTURES || { files: {}, version: '' }, card = { hr: 'HR', gate: 'Main_Gate', store: 'Store', purchase: 'Purchase', expense: 'Expense' };
    let find = '', have = 0, want = pictures(seat), manual = false;
    const picture = (s, k, title) => ((P.files[s] || {})[k] || []).map((p, i, all) => '<figure class="bp-pic' + (p.w < 460 ? ' phone' : '') + '" style="max-width:' + Math.min(p.w, 900) + 'px"><a href="help/pictures/' + p.file + '" target="_blank" title="' + esc(WORDS[lang].show) + '"><img loading="lazy" src="help/pictures/' + p.file + '" width="' + p.w + '" height="' + p.h + '" alt="' + esc(title) + '"></a>' + (i === all.length - 1 ? '<figcaption>' + esc(WORDS[lang].pic) + '</figcaption>' : '') + '</figure>').join('');
    const topics = (s, set, open) => {
      const h = lang === 'hi', list = Object.entries(set.topics).filter(([, x]) => W.matches(find, x[0], x[1].join(' '), x[2], x[3].join(' ')));
      return list.length ? '<h3>' + esc(set.title[h ? 1 : 0].replace(/ (help|सहायता)$/, '')) + ': ' + WORDS[lang].steps + '</h3>' + list.map(([k, x]) => '<details data-t="' + k + '" data-s="' + s + '"' + (k === open && s === seat || k === open && !own.topics[k] || find && list.length < 4 ? ' open' : '') + '><summary>' + esc(x[h ? 2 : 0]) + '</summary><ol>' + x[h ? 3 : 1].map(t => '<li>' + esc(t) + '</li>').join('') + '</ol>' + picture(s, k, x[h ? 2 : 0]) + '</details>').join('') : '';
    };
    const answers = () => {
      const h = lang === 'hi', out = [own, common].flatMap(set => Object.entries(set.groups).map(([g, name]) => { const l = set.faq.filter(x => x[4] === g && W.matches(find, ...x.slice(0, 4))); return l.length ? '<h4>' + esc(name[h ? 1 : 0]) + '</h4>' + l.map(x => '<details' + (find ? ' open' : '') + '><summary>' + esc(x[h ? 2 : 0]) + '</summary><p>' + esc(x[h ? 3 : 1]) + '</p></details>').join('') : ''; })).join('');
      return out ? '<h3>' + WORDS[lang].faq + '</h3>' + out : '';
    };
    const state = () => {
      const t = WORDS[lang], el = $('hp-state'); if (!el) return;
      el.textContent = (want.length && have ? t.pics[0] + have + t.pics[1] + want.length + (have >= want.length ? t.pics[2] : t.pics[3]) + ' ' : '') + (manual ? t.kept : ''); $('hp-keep').hidden = manual;
    };
    const show = open => {
      const t = WORDS[lang], h = lang === 'hi', a = topics(seat, own, open) + topics('common', common, open) + answers();
      $('hp').lang = lang; $('hp-books').lang = lang;
      $('hp').innerHTML = '<div class="bp-note">' + esc(own.note[h ? 1 : 0]) + '</div>' + (a || '<p class="bp-empty">' + t.none + '</p>');
      $('hp').querySelectorAll('img').forEach(i => { i.onerror = () => { const f = i.closest('figure'); f.className = 'bp-pic late'; f.textContent = t.later; }; });
      $('hp-lab').textContent = t.find;
      $('hp-books').innerHTML = '<h3>' + t.books + '</h3><div class="bp-row"><a class="bp-btn" target="_blank" href="' + MANUAL + '#' + lang + '-' + seat + '">' + t.manual + '</a><a class="bp-btn soft" target="_blank" href="help/BALSONS_v2027_User_Manual_EN.pdf">' + t.pdf + '</a><a class="bp-btn soft" target="_blank" href="help/BALSONS_v2027_User_Manual_HI.pdf">' + t.pdfHi + '</a>' + (card[seat] ? [seat] : Object.keys(card)).map(s => '<a class="bp-btn soft" target="_blank" href="help/BALSONS_v2027_Quick_Card_' + card[s] + '.pdf">' + t.card + (card[seat] ? '' : ': ' + esc(D.LABEL[s])) + '</a>').join('') + '<button type="button" class="bp-btn soft" id="hp-keep">' + t.keep + '</button></div><p class="bp-muted"><span>' + esc(t.made + (P.version || D.VERSION) + '. ' + t.now + D.VERSION + '.') + '</span> <span id="hp-state" role="status"></span></p>';
      $('hp-keep').onclick = async () => { const b = $('hp-keep'); b.disabled = true; manual = await keep([MANUAL]) === 1; if (!manual) U.toast(WORDS[lang].fail); if ($('hp-keep')) { $('hp-keep').disabled = false; state(); } };
      document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang))); state();
    };
    return {
      open: (el, topic) => {
        find = '';
        el.innerHTML = '<section class="bp-card bp-help"><h2>' + esc(own.title[0]) + '</h2><div class="ad-filter"><div class="bp-field"><label for="hp-find" id="hp-lab"></label><input type="search" id="hp-find" autocomplete="off"></div><div class="bp-row" style="margin-bottom:14px" role="group" aria-label="Language"><button type="button" class="bp-btn soft" data-lang="en">English</button><button type="button" class="bp-btn soft" data-lang="hi" lang="hi">हिन्दी</button></div></div><div id="hp"></div><div id="hp-books"></div></section>';
        $('hp-find').oninput = () => { find = $('hp-find').value; show(); };
        el.querySelectorAll('[data-lang]').forEach(b => { b.onclick = () => { lang = b.dataset.lang; try { root.localStorage.setItem(LANG, lang); } catch (e) { /* the choice is only a comfort */ } show(topic); }; });
        show(topic); const t = topic && el.querySelector('details[open]'); if (t) setTimeout(() => { t.scrollIntoView({ block: 'start' }); t.querySelector('summary').focus({ preventScroll: true }); });
        keep(want).then(n => { have = n; state(); });
        if ('caches' in root) root.caches.match(MANUAL, { ignoreSearch: true }).then(hit => { manual = !!hit; state(); }, () => {});
      },
      draw: () => {}
    };
  }
  /** Called once after the sign-in: fetches the pictures of this seat quietly, a while after the records. `more`: other pictures that the portal needs. */
  const prepare = (seat, more) => setTimeout(() => { if (navigator.onLine !== false) keep((more || []).concat(pictures(seat))); }, 20000);
  B.help = { view: view, prepare: prepare };
})(self);
