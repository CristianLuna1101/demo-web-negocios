/*!
 * runtime.js — SDK compartido de los prototipos.
 * Vanilla JS, sin dependencias, sin cookies y sin almacenamiento local.
 * - Chatbot de preguntas frecuentes etiquetado según el Art. 50 del AI Act.
 * - Formularios [data-booking-form] → WhatsApp del negocio.
 */
(function () {
  'use strict';

  var CHAT_TITLE = 'Asistente Virtual Automatizado (IA) · Art. 50 AI Act';

  function readBizData() {
    var node = document.getElementById('biz-data');
    if (!node) return null;
    try {
      return JSON.parse(node.textContent || '{}');
    } catch (e) {
      return null;
    }
  }

  var biz = readBizData() || {};
  var faqs = Array.isArray(biz.faqs) ? biz.faqs.filter(function (f) { return f && f.q && f.a; }) : [];
  var phoneDigits = String(biz.phone || '').replace(/\D/g, '');

  function whatsappUrl(text) {
    if (!phoneDigits) return null;
    return 'https://wa.me/' + phoneDigits + (text ? '?text=' + encodeURIComponent(text) : '');
  }

  function openWhatsapp(text) {
    var url = whatsappUrl(text);
    if (!url) return false;
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === 'text') node.textContent = attrs[key];
      else if (key === 'className') node.className = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) { node.appendChild(child); });
    return node;
  }

  // ---------- Estilos (prefijo bdr- para no chocar con Tailwind) ----------
  function injectStyles() {
    var css =
      ':root{--bdr-primary:var(--biz-primary,#111827);--bdr-on-primary:var(--biz-on-primary,#fff);--bdr-surface:var(--biz-surface,#fff);--bdr-text:var(--biz-text,#111827)}' +
      '.bdr-fab{position:fixed;right:20px;bottom:20px;z-index:9998;width:60px;height:60px;border-radius:9999px;border:0;cursor:pointer;background:var(--bdr-primary);color:var(--bdr-on-primary);box-shadow:0 10px 30px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;transition:transform .2s}' +
      '.bdr-fab:hover{transform:scale(1.06)}.bdr-fab svg{width:28px;height:28px}' +
      '.bdr-panel{position:fixed;right:20px;bottom:92px;z-index:9999;width:min(380px,calc(100vw - 40px));max-height:min(560px,calc(100vh - 120px));display:none;flex-direction:column;overflow:hidden;border-radius:18px;background:var(--bdr-surface);color:var(--bdr-text);box-shadow:0 20px 50px rgba(0,0,0,.3);font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}' +
      '.bdr-panel.bdr-open{display:flex}' +
      '.bdr-head{padding:14px 16px;background:var(--bdr-primary);color:var(--bdr-on-primary);display:flex;align-items:flex-start;justify-content:space-between;gap:8px}' +
      '.bdr-head strong{display:block;font-size:13px;letter-spacing:.01em}.bdr-head small{display:block;opacity:.85;font-size:11px;margin-top:2px}' +
      '.bdr-close{background:transparent;border:0;color:inherit;font-size:22px;line-height:1;cursor:pointer;padding:0 4px}' +
      '.bdr-body{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px}' +
      '.bdr-msg{max-width:85%;padding:9px 12px;border-radius:14px;white-space:pre-line;word-wrap:break-word}' +
      '.bdr-bot{align-self:flex-start;background:rgba(127,127,127,.14)}' +
      '.bdr-user{align-self:flex-end;background:var(--bdr-primary);color:var(--bdr-on-primary)}' +
      '.bdr-faqs{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px}' +
      '.bdr-chip{border:1px solid rgba(127,127,127,.35);background:transparent;color:inherit;border-radius:9999px;padding:6px 10px;font:inherit;font-size:12px;cursor:pointer;text-align:left}' +
      '.bdr-chip:hover{border-color:var(--bdr-primary)}' +
      '.bdr-foot{display:flex;gap:6px;padding:10px 14px;border-top:1px solid rgba(127,127,127,.2)}' +
      '.bdr-input{flex:1;min-width:0;border:1px solid rgba(127,127,127,.35);border-radius:10px;padding:8px 10px;font:inherit;background:transparent;color:inherit}' +
      '.bdr-send,.bdr-wa{border:0;border-radius:10px;padding:8px 12px;font:inherit;font-weight:600;cursor:pointer}' +
      '.bdr-send{background:var(--bdr-primary);color:var(--bdr-on-primary)}' +
      '.bdr-wa{display:block;margin:0 14px 12px;background:#25D366;color:#073b1d;text-align:center;text-decoration:none}' +
      '.bdr-note{font-size:12px;margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(127,127,127,.14)}';
    document.head.appendChild(el('style', { text: css }));
  }

  // ---------- Chatbot ----------
  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9ñ ]/g, ' ');
  }

  var STOP = { que: 1, como: 1, cual: 1, cuando: 1, donde: 1, para: 1, por: 1, con: 1, los: 1, las: 1, una: 1, uno: 1, del: 1, hay: 1, the: 1, tienen: 1, teneis: 1, puedo: 1 };

  function tokens(text) {
    return normalize(text).split(/\s+/).filter(function (w) { return w.length > 2 && !STOP[w]; });
  }

  // Coincidencia por palabras en común entre la pregunta y cada FAQ (pregunta + respuesta).
  function bestAnswer(question) {
    var q = tokens(question);
    if (!q.length) return null;
    var best = null;
    var bestScore = 0;
    faqs.forEach(function (faq) {
      var target = tokens(faq.q + ' ' + faq.a);
      var score = 0;
      q.forEach(function (w) {
        if (target.some(function (t) { return t === w || (w.length > 4 && (t.indexOf(w) === 0 || w.indexOf(t) === 0)); })) score += 1;
      });
      if (score > bestScore) { bestScore = score; best = faq; }
    });
    return bestScore > 0 ? best.a : null;
  }

  function buildChat() {
    var body = el('div', { className: 'bdr-body', 'aria-live': 'polite' });

    function say(text, who) {
      body.appendChild(el('div', { className: 'bdr-msg ' + (who === 'user' ? 'bdr-user' : 'bdr-bot'), text: text }));
      body.scrollTop = body.scrollHeight;
    }

    function ask(question) {
      say(question, 'user');
      var answer = bestAnswer(question);
      say(
        answer ||
          (phoneDigits
            ? 'No tengo esa respuesta automatizada. Puedes escribirnos directamente por WhatsApp con el botón de abajo.'
            : 'No tengo esa respuesta automatizada. Puedes contactar directamente con el negocio.'),
        'bot'
      );
    }

    var faqBox = el('div', { className: 'bdr-faqs' });
    faqs.forEach(function (faq) {
      var chip = el('button', { type: 'button', className: 'bdr-chip', text: faq.q });
      chip.addEventListener('click', function () { ask(faq.q); });
      faqBox.appendChild(chip);
    });

    var input = el('input', { className: 'bdr-input', type: 'text', placeholder: 'Escribe tu pregunta…', 'aria-label': 'Escribe tu pregunta', maxlength: '300' });
    var send = el('button', { type: 'submit', className: 'bdr-send', text: 'Enviar' });
    var form = el('form', { className: 'bdr-foot' }, [input, send]);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var value = input.value.trim();
      if (!value) return;
      input.value = '';
      ask(value);
    });

    var close = el('button', { type: 'button', className: 'bdr-close', 'aria-label': 'Cerrar asistente', text: '×' });
    var head = el('div', { className: 'bdr-head' }, [
      el('div', {}, [
        el('strong', { text: CHAT_TITLE }),
        el('small', { text: 'Estás hablando con un sistema automatizado, no con una persona. Las respuestas pueden contener errores.' }),
      ]),
      close,
    ]);

    var panelChildren = [head, body, faqBox];
    var waUrl = whatsappUrl(biz.whatsappMessage || 'Hola, tengo una consulta.');
    if (waUrl) {
      panelChildren.push(el('a', { className: 'bdr-wa', href: waUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Hablar por WhatsApp' }));
    }
    panelChildren.push(form);

    var panel = el('section', { className: 'bdr-panel', role: 'dialog', 'aria-label': CHAT_TITLE }, panelChildren);
    var fab = el('button', { type: 'button', className: 'bdr-fab', 'aria-label': 'Abrir ' + CHAT_TITLE, 'aria-expanded': 'false' });
    fab.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

    var greeted = false;
    function toggle(open) {
      panel.classList.toggle('bdr-open', open);
      fab.setAttribute('aria-expanded', String(open));
      if (open && !greeted) {
        greeted = true;
        say('¡Hola! Soy un asistente automatizado (IA). Elige una pregunta frecuente o escribe la tuya.', 'bot');
      }
      if (open) input.focus();
    }

    fab.addEventListener('click', function () { toggle(!panel.classList.contains('bdr-open')); });
    close.addEventListener('click', function () { toggle(false); fab.focus(); });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && panel.classList.contains('bdr-open')) { toggle(false); fab.focus(); }
    });

    document.body.appendChild(panel);
    document.body.appendChild(fab);
  }

  // ---------- Formularios de cita / presupuesto → WhatsApp ----------
  function fieldLabel(field, form) {
    if (field.id) {
      var label = form.querySelector('label[for="' + field.id.replace(/"/g, '\\"') + '"]');
      if (label && label.textContent.trim()) return label.textContent.trim();
    }
    var parent = field.closest('label');
    if (parent) {
      var text = parent.textContent.replace(field.value || '', '').trim();
      if (text) return text;
    }
    return field.getAttribute('aria-label') || field.placeholder || field.name || 'Dato';
  }

  function showNote(form, text) {
    var note = form.querySelector('.bdr-note');
    if (!note) {
      note = el('p', { className: 'bdr-note', role: 'status' });
      form.appendChild(note);
    }
    note.textContent = text;
  }

  function wireForms() {
    var forms = document.querySelectorAll('form[data-booking-form]');
    Array.prototype.forEach.call(forms, function (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (typeof form.reportValidity === 'function' && !form.reportValidity()) return;

        var lines = [];
        Array.prototype.forEach.call(form.elements, function (field) {
          if (!field.name && !field.id) return;
          if (/^(submit|button|reset|file|password|hidden)$/i.test(field.type) || field.disabled) return;
          if ((field.type === 'checkbox' || field.type === 'radio') && !field.checked) return;
          var value = String(field.value || '').trim();
          if (!value) return;
          lines.push('• ' + fieldLabel(field, form).replace(/[:*]+$/, '') + ': ' + value);
        });

        var intro = biz.whatsappMessage || 'Hola, quiero solicitar una cita o presupuesto.';
        var text = intro + (lines.length ? '\n\n' + lines.join('\n') : '');
        if (!openWhatsapp(text)) {
          showNote(form, 'Prototipo de demostración: este negocio aún no tiene WhatsApp configurado.');
        }
      });
    });
  }

  function init() {
    injectStyles();
    buildChat();
    wireForms();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
