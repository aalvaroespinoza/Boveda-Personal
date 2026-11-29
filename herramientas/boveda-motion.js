/* Animaciones del panel con anime.js v4.
   Todo degrada sin animación si la librería no carga o si el sistema pide menos movimiento. */
(function () {
  const wordmark = document.getElementById('brandWordmark');
  const letters = wordmark ? Array.from(wordmark.querySelectorAll('path')) : [];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const motion = () => Boolean(window.anime) && !reduceMotion.matches;
  const anim = () => window.anime;

  // ---------------------------------------------------------------------
  // 1. Logotipo "Bóveda Personal": se dibuja trazo por trazo y luego se rellena
  // ---------------------------------------------------------------------
  let brandAnimations = [];
  let lastBrandDraw = 0;

  function settleBrand() {
    letters.forEach((path) => {
      path.style.fill = '#F4F4F6';
      path.style.stroke = 'transparent';
    });
    if (wordmark) wordmark.classList.add('is-ready', 'is-drawn');
  }

  function drawBrand(force) {
    if (!wordmark) return;
    const now = Date.now();
    if (!force && now - lastBrandDraw < 2500) return;
    lastBrandDraw = now;
    wordmark.classList.add('is-ready');

    if (!motion() || !anim().svg || typeof anim().svg.createDrawable !== 'function') {
      settleBrand();
      return;
    }

    brandAnimations.forEach((animation) => animation.pause());
    brandAnimations = [];
    letters.forEach((path) => {
      path.style.fill = 'transparent';
      path.style.stroke = '#F4F4F6';
    });
    wordmark.classList.remove('is-drawn');

    const stagger = anim().stagger(34);
    brandAnimations.push(anim().animate(anim().svg.createDrawable(letters), {
      draw: ['0 0', '0 1'],
      duration: 640,
      delay: stagger,
      ease: 'inOutSine',
    }));
    brandAnimations.push(anim().animate(letters, {
      fill: ['rgba(244,244,246,0)', 'rgba(244,244,246,1)'],
      stroke: ['rgba(244,244,246,1)', 'rgba(244,244,246,0)'],
      duration: 360,
      delay: anim().stagger(34, { start: 560 }),
      ease: 'outQuad',
      onComplete: () => wordmark.classList.add('is-drawn'),
    }));
  }

  window.drawBrand = () => drawBrand(true);
  if (wordmark) {
    drawBrand(true);
    // Al abrir el menú en el teléfono se vuelve a dibujar el logotipo.
    const openSidebar = window.openMobileSidebar;
    if (typeof openSidebar === 'function') {
      window.openMobileSidebar = function () {
        const result = openSidebar.apply(this, arguments);
        drawBrand(false);
        return result;
      };
    }
  }

  // ---------------------------------------------------------------------
  // 2. Cambio de vista: entrada suave del contenido
  // ---------------------------------------------------------------------
  const navigate = window.navigateTo;
  if (typeof navigate === 'function') {
    window.navigateTo = function () {
      const before = typeof STATE !== 'undefined' ? STATE.activeView : null;
      const result = navigate.apply(this, arguments);
      const after = typeof STATE !== 'undefined' ? STATE.activeView : null;
      if (before === after || !motion()) return result;

      const section = document.getElementById('view-' + after);
      if (section) {
        anim().animate(section, {
          opacity: [0, 1],
          translateY: [10, 0],
          duration: 340,
          ease: 'outQuad',
          onComplete: () => {
            section.style.opacity = '';
            section.style.transform = '';
          },
        });
      }
      if (after === 'inicio') {
        animateHomeMetrics();
        animateHomeCards();
      }
      return result;
    };
  }

  // ---------------------------------------------------------------------
  // 3. KPIs de Inicio: los enteros cuentan hacia su valor
  // ---------------------------------------------------------------------
  function animateHomeMetrics() {
    if (!motion()) return;
    ['kpi-inicio-tareas-hoy', 'kpi-inicio-sin-hora', 'kpi-inicio-hallazgos'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const final = Number(el.textContent.trim());
      if (!Number.isFinite(final) || final <= 0) return;
      const counter = { value: 0 };
      anim().animate(counter, {
        value: final,
        duration: 620,
        ease: 'outExpo',
        onUpdate: () => { el.textContent = Math.round(counter.value); },
        onComplete: () => { el.textContent = final; },
      });
    });

    const balance = document.getElementById('kpi-inicio-balance');
    if (balance && balance.textContent.trim() !== '—') {
      anim().animate(balance, { scale: [0.9, 1], opacity: [0.35, 1], duration: 420, ease: 'outBack' });
    }
  }

  // 4. Tarjetas de Inicio: secuencia breve al entrar y salida antes de navegar.
  function homeCards() {
    return Array.from(document.querySelectorAll('#view-inicio .home-card'));
  }

  function animateHomeCards() {
    if (!motion()) return;
    homeCards().forEach((card, index) => {
      card.style.setProperty('--home-card-index', index);
      card.classList.remove('home-card-leaving');
      card.classList.add('home-card-entering');
      window.setTimeout(() => card.classList.remove('home-card-entering'), 460 + index * 35);
    });
  }

  window.runHomeCardsExit = function () {
    if (!motion()) return Promise.resolve();
    const cards = homeCards();
    cards.forEach((card) => card.classList.add('home-card-leaving'));
    return new Promise((resolve) => window.setTimeout(() => {
      cards.forEach((card) => card.classList.remove('home-card-leaving'));
      resolve();
    }, 165));
  };

  // ---------------------------------------------------------------------
  // 5. Avisos: entran deslizándose
  // ---------------------------------------------------------------------
  const toast = window.showToast;
  if (typeof toast === 'function') {
    window.showToast = function () {
      const container = document.getElementById('toastContainer');
      const previous = container ? container.lastElementChild : null;
      const result = toast.apply(this, arguments);
      const toastEl = container ? container.lastElementChild : null;
      if (toastEl && toastEl !== previous && motion()) {
        anim().animate(toastEl, {
          opacity: [0, 1],
          translateX: [14, 0],
          duration: 260,
          ease: 'outQuad',
          onComplete: () => { toastEl.style.transform = ''; },
        });
      }
      return result;
    };
  }

  // ---------------------------------------------------------------------
  // 5. Editor de eventos: se abre con un leve acercamiento
  // ---------------------------------------------------------------------
  const dialog = document.getElementById('workspace-event-editor');
  if (dialog && typeof dialog.showModal === 'function') {
    const showModal = dialog.showModal.bind(dialog);
    dialog.showModal = function () {
      showModal();
      if (!motion()) return;
      anim().animate(dialog, {
        opacity: [0, 1],
        scale: [0.96, 1],
        duration: 240,
        ease: 'outQuad',
        onComplete: () => { dialog.style.transform = ''; },
      });
    };
  }
})();
