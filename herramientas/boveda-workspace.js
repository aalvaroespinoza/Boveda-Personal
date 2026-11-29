
    function escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function refreshIcons() {
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function formatCurrency(num) {
      return '$' + Math.abs(Number(num) || 0).toLocaleString('es-AR');
    }

    const DAYS_LONG = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const DAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const MONTHS_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    function parseIsoDate(iso) {
      if (!iso) return null;
      const [y, m, d] = iso.split('-').map(Number);
      if (!y || !m || !d) return null;
      return new Date(y, m - 1, d);
    }

    function formatDateLongEs(iso) {
      const dt = parseIsoDate(iso);
      if (!dt) return 'Sin fecha';
      return `${DAYS_LONG[dt.getDay()]} ${dt.getDate()} de ${MONTHS_LONG[dt.getMonth()]} de ${dt.getFullYear()}`;
    }

    function formatDateShortEs(iso) {
      if (!iso) return 'Sin fecha';
      if (iso === TODAY_DATE) return 'Hoy';
      if (iso === TOMORROW_DATE) return 'Mañana';
      const dt = parseIsoDate(iso);
      if (!dt) return iso;
      return `${DAYS_SHORT[dt.getDay()]} ${dt.getDate()} ${MONTHS_SHORT[dt.getMonth()]}`;
    }

    function showToast(message, icon = 'check') {
      const container = document.getElementById('toastContainer');
      const el = document.createElement('div');
      el.className = 'pointer-events-auto bg-[#111114] border border-[#32323A] rounded-lg px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#F4F4F6] transition-opacity duration-200';
      el.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full bg-[#00E599] shrink-0"></span>
        <i data-lucide="${icon}" class="w-3.5 h-3.5 text-[#A1A1AA]"></i>
        <span class="truncate">${escapeHtml(message)}</span>
      `;
      container.appendChild(el);
      refreshIcons();
      setTimeout(() => {
        el.style.opacity = '0';
        setTimeout(() => el.remove(), 220);
      }, 2600);
    }

    // =========================================================================
    // NAVEGACIÓN & CONTADORES
    // =========================================================================
    const NAV_CONFIG = {
      tareas: { label: 'Tareas y eventos', icon: 'list-todo' },
      inicio: { label: 'Inicio', icon: 'layout-dashboard' },
      agenda: { label: 'Agenda', icon: 'calendar' },
      entrada: { label: 'Bandeja de Entrada', icon: 'inbox' },
      finanzas: { label: 'Finanzas', icon: 'wallet' },
      cuentas: { label: 'Cuentas y conciliación', icon: 'wallet-cards' },
      estudio: { label: 'Estudio .md', icon: 'file-text' },
      proyectos: { label: 'Proyectos', icon: 'folder-kanban' },
      ciberseguridad: { label: 'Ciberseguridad', icon: 'shield' },
      explorador: { label: 'Explorador', icon: 'folder-tree' },
      cerebro: { label: 'Segundo Cerebro', icon: 'brain-circuit' },
      maquina: { label: 'Máquina & Agentes', icon: 'cpu' },
      ia: { label: 'IA local', icon: 'bot-message-square' },
      actividad: { label: 'Actividad de fuentes', icon: 'activity' }
    };

    function navigateTo(viewId) {
      if (viewId === 'captura') viewId = 'entrada';
      if (viewId === 'investigacion') viewId = 'estudio';
      if (!Object.hasOwn(NAV_CONFIG, viewId)) viewId = 'inicio';
      if (STATE.activeView === 'inicio' && viewId !== 'inicio' && !window.__homeExitInProgress && !window.__homeExitBypass && typeof window.runHomeCardsExit === 'function') {
        window.__homeExitInProgress = true;
        window.runHomeCardsExit().finally(() => {
          window.__homeExitInProgress = false;
          window.__homeExitBypass = true;
          navigateTo(viewId);
          window.__homeExitBypass = false;
        });
        return;
      }
      if (STATE.activeView !== viewId) {
        closeTaskDetailDrawer();
        const eventEditor = document.getElementById('workspace-event-editor');
        if (eventEditor?.open) eventEditor.close();
      }
      STATE.activeView = viewId;
      if (typeof window.updateInicioSidebar === 'function') window.updateInicioSidebar(viewId);
      saveState();

      Object.keys(NAV_CONFIG).forEach(id => {
        const sec = document.getElementById(`view-${id}`);
        if (sec) sec.classList.toggle('hidden', id !== viewId);
      });

      document.querySelectorAll('.nav-item').forEach(btn => {
        const sidebarView = { cuentas: 'finanzas', actividad: 'maquina' }[viewId] || viewId;
        const active = btn.getAttribute('data-nav') === sidebarView;
        btn.className = active
          ? 'nav-item w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-medium bg-[#FFFFFF] text-[#0A0A0C] transition-colors'
          : 'nav-item w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-[#18181C] transition-colors';
      });

      // Sincroniza bottom nav bar (móvil táctil)
      const bottomNavAlias = { cuentas: 'finanzas', actividad: 'entrada', maquina: 'estudio', cerebro: 'estudio', explorador: 'estudio', ciberseguridad: 'estudio' };
      const bottomNavView = bottomNavAlias[viewId] || viewId;
      document.querySelectorAll('.nav-bottom-item').forEach(btn => {
        const active = btn.getAttribute('data-bottom-nav') === bottomNavView;
        btn.style.color = active ? '#F4F4F6' : '#636369';
      });

      updateTopBreadcrumb();
      if (location.hash !== '#' + viewId) history.replaceState(null, '', '#' + viewId);
      updateSidebarCounters();

      if (viewId === 'inicio') renderInicioView();
      if (viewId === 'agenda') renderAgendaView();
      if (viewId === 'tareas') renderTaskBoard();
      if (viewId === 'entrada') {
        renderEntradaView();
        renderAttachmentProjects();
      }
      if (viewId === 'finanzas') renderFinanzasView();
      if (viewId === 'cuentas') renderAccounts();
      if (viewId === 'estudio') renderEstudioView();
      if (viewId === 'proyectos') renderProyectosView();
      if (viewId === 'ciberseguridad') renderCiberseguridadView();
      if (viewId === 'explorador') renderExploradorView();
      if (viewId === 'cerebro') renderSecondBrainView();
      if (viewId === 'maquina') renderMaquinaView();
      if (viewId === 'ia') renderLocalAiView();
      if (viewId === 'actividad') renderSourcesActivity();

      closeMobileSidebar();
      refreshIcons();
      wireAgendaRows();
    }

    function updateTopBreadcrumb() {
      const cfg = NAV_CONFIG[STATE.activeView] || NAV_CONFIG.inicio;
      const iconEl = document.getElementById('breadcrumbIcon');
      const titleEl = document.getElementById('breadcrumbTitle');
      iconEl.setAttribute('data-lucide', cfg.icon);

      if (STATE.activeView === 'agenda') {
        titleEl.textContent = `Agenda · ${formatDateShortEs(STATE.agendaSelectedDate).replace('Hoy · ', 'Jue ')}`;
      } else {
        titleEl.textContent = cfg.label;
      }
    }

    function updateSidebarCounters() {
      const todayPending = STATE.tasks.filter(t => t.fecha === TODAY_DATE && !t.completed).length;
      const agendaDayTotal = STATE.tasks.filter(t => t.fecha === STATE.agendaSelectedDate).length
        + eventsFor(STATE.agendaSelectedDate).length;
      const noDetailCount = STATE.movements.filter(m => m.sinDetalle).length;

      document.getElementById('badge-inicio-tasks').textContent = todayPending;
      document.getElementById('badge-agenda-count').textContent = agendaDayTotal;
      document.getElementById('badge-entrada-count').textContent = STATE.inboxItems.length;
      document.getElementById('badge-proyectos-count').textContent = STATE.projects.length;
      document.getElementById('badge-hallazgos-count').textContent = STATE.findings.length;
      const brainBadge = document.getElementById('badge-second-brain-count');
      if (brainBadge) brainBadge.textContent = STATE.secondBrain?.proposals?.length || 0;

      const noDetailBadge = document.getElementById('badge-finanzas-nodetail');
      if (noDetailCount > 0) {
        noDetailBadge.textContent = noDetailCount;
        noDetailBadge.classList.remove('hidden');
      } else {
        noDetailBadge.classList.add('hidden');
      }
    }

    function isCompactNavigation() {
      return window.matchMedia('(max-width: 767px) and (pointer: coarse)').matches;
    }

    function setMobileNavigation(expanded) {
      const sidebar = document.getElementById('appSidebar');
      const backdrop = document.getElementById('mobileSidebarBackdrop');
      const trigger = document.getElementById('mobile-navigation-toggle');
      sidebar.classList.toggle('mobile-nav-expanded', expanded);
      backdrop.classList.toggle('hidden', !expanded);
      trigger?.setAttribute('aria-expanded', String(expanded));
      trigger?.setAttribute('aria-label', expanded ? 'Cerrar navegación' : 'Abrir navegación');
    }

    function toggleMobileNavigation(event) {
      if (!isCompactNavigation()) return navigateTo('inicio');
      event?.preventDefault();
      setMobileNavigation(!document.getElementById('appSidebar').classList.contains('mobile-nav-expanded'));
    }

    function openMobileSidebar() {
      if (isCompactNavigation()) setMobileNavigation(true);
    }

    function closeMobileSidebar() {
      if (isCompactNavigation()) setMobileNavigation(false);
    }

    // En Inicio, la barra se retrae para dar prioridad al tablero. En las
    // vistas operativas vuelve a mostrarse completa para navegación sostenida.
    (function initInicioSidebar() {
      const handle = document.getElementById('inicioSidebarHandle');
      const desktop = () => window.matchMedia('(min-width: 768px)').matches;
      let lastScrollY = window.scrollY;

      function setRetracted(retracted) {
        if (!desktop()) retracted = false;
        document.body.classList.toggle('home-sidebar-retracted', retracted);
        handle?.setAttribute('aria-expanded', String(!retracted));
        handle?.setAttribute('aria-label', retracted ? 'Mostrar navegación' : 'Ocultar navegación');
      }

      window.updateInicioSidebar = function (viewId) {
        setRetracted(viewId === 'inicio');
      };
      window.toggleInicioSidebar = function () {
        if (!desktop() || STATE.activeView !== 'inicio') return;
        setRetracted(!document.body.classList.contains('home-sidebar-retracted'));
      };

      window.addEventListener('scroll', () => {
        const currentY = window.scrollY;
        if (desktop() && STATE.activeView === 'inicio' && currentY > lastScrollY + 16 && currentY > 24) setRetracted(false);
        lastScrollY = currentY;
      }, { passive: true });
      document.addEventListener('pointermove', (event) => {
        if (desktop() && STATE.activeView === 'inicio' && event.clientX <= 20) setRetracted(false);
      }, { passive: true });
      document.addEventListener('keydown', (event) => {
        if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'b') {
          event.preventDefault();
          window.toggleInicioSidebar();
        }
        if (event.key === 'Escape' && STATE.activeView === 'inicio' && desktop()) setRetracted(true);
      });
      window.addEventListener('resize', () => window.updateInicioSidebar(STATE.activeView), { passive: true });
    })();

    // =========================================================================
    // RENDERIZADO DE TARJETA/FILA DE TAREA REUTILIZABLE (CHECKBOX VS DETALLE)
    // =========================================================================

    function refreshActiveViews() {
      updateSidebarCounters();
      if (STATE.activeView === 'inicio') renderInicioView();
      if (STATE.activeView === 'agenda') renderAgendaView();
      if (STATE.activeView === 'tareas') renderTaskBoard();
      if (STATE.activeView === 'proyectos') renderProyectosView();
      if (STATE.activeView === 'cerebro') renderSecondBrainView();
      refreshIcons();
      wireAgendaRows();
    }

    // =========================================================================
    // VISTA 1: INICIO
    // =========================================================================
    function renderInicioView() {
      const todayTasks = STATE.tasks.filter(t => t.fecha === TODAY_DATE);
      const todayPending = todayTasks.filter(t => !t.completed);
      const todayCompleted = todayTasks.filter(t => t.completed);
      const todayNoTime = todayPending.filter(t => !t.hora);
      renderHomeLinks();
      const todayScheduled = [...todayTasks, ...eventsFor(TODAY_DATE)]
        .filter(t => t.hora)
        .sort((a, b) => a.hora.localeCompare(b.hora));

      const ingresos = monthlyMovements().filter(m => m.tipo === 'ingreso').reduce((s, m) => s + Number(m.monto), 0);
      const gastos = monthlyMovements().filter(m => m.tipo === 'gasto').reduce((s, m) => s + Number(m.monto), 0);
      const balance = ingresos - gastos;

      document.getElementById('kpi-inicio-tareas-hoy').textContent = todayPending.length;
      document.getElementById('kpi-inicio-sin-hora').textContent = todayNoTime.length;
      const balEl = document.getElementById('kpi-inicio-balance');
      balEl.textContent = monthlyMovements().length ? formatCurrency(balance) : '—';
      balEl.className = `font-mono text-2xl font-semibold mt-2 ${balance >= 0 ? 'text-[#00E599]' : 'text-[#FF5500]'}`;
      document.getElementById('kpi-inicio-hallazgos').textContent = STATE.findings.length;

      // Bloque compacto: Agenda de hoy (próximos horarios)
      const agendaList = document.getElementById('inicioAgendaCompactList');
      if (todayScheduled.length === 0) {
        agendaList.innerHTML = `<div class="p-6 text-center font-mono text-xs text-[#63636E]">No hay bloques horarios agendados hoy.</div>`;
      } else {
        agendaList.innerHTML = todayScheduled.map(t => `
          <div
            onclick="openTaskDetailDrawer('${t.id}')"
            class="px-4 py-3 hover:bg-[#18181C] transition-colors cursor-pointer flex items-center justify-between gap-3"
          >
            <div class="flex items-center gap-3 min-w-0">
              <span class="font-mono text-xs font-medium text-[#F4F4F6] bg-[#0A0A0C] border border-[#222227] rounded px-2 py-1 shrink-0">
                ${escapeHtml(t.hora)}
              </span>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  ${t.prioridad === 'Alta' ? `<span class="w-1.5 h-1.5 rounded-full bg-[#FF5500] shrink-0"></span>` : ''}
                  <span class="text-xs font-medium truncate ${t.completed ? 'line-through text-[#63636E]' : 'text-[#F4F4F6]'}">${escapeHtml(t.title)}</span>
                </div>
                <div class="font-mono text-[10px] text-[#63636E] mt-0.5">${escapeHtml(t.area)} · ${escapeHtml(t.duracion || '1h')}</div>
              </div>
            </div>
            <i data-lucide="chevron-right" class="w-3.5 h-3.5 text-[#63636E] shrink-0"></i>
          </div>
        `).join('');
      }

      // Lista: Tareas de hoy (click en checkbox completa, click en fila abre Drawer)
      document.getElementById('inicioTasksSummary').textContent = `${todayCompleted.length} / ${todayTasks.length}`;
      const tasksContainer = document.getElementById('inicioTasksList');

      if (todayTasks.length === 0) {
        tasksContainer.innerHTML = `<div class="p-8 text-center font-mono text-xs text-[#63636E]">No hay tareas asignadas para hoy.</div>`;
      } else {
        tasksContainer.innerHTML = todayTasks.map(t => `
          <div
            onclick="openTaskDetailDrawer('${t.id}')"
            class="px-4 py-3 hover:bg-[#18181C] transition-colors cursor-pointer flex items-center justify-between gap-3"
          >
            <div class="flex items-center gap-3 min-w-0 flex-1">
              <button
                type="button"
                onclick="toggleTaskCompleted('${t.id}', event)"
                class="w-4 h-4 rounded border ${t.completed ? 'bg-[#00E599] border-[#00E599] text-[#0A0A0C]' : 'border-[#32323A] bg-[#0A0A0C]'} flex items-center justify-center shrink-0 transition-colors"
                aria-label="Completar tarea"
              >
                ${t.completed ? `<i data-lucide="check" class="w-3 h-3"></i>` : ''}
              </button>

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  ${t.prioridad === 'Alta' ? `<span class="w-1.5 h-1.5 rounded-full bg-[#FF5500] shrink-0"></span>` : ''}
                  <span class="text-xs sm:text-sm truncate ${t.completed ? 'line-through text-[#63636E]' : 'text-[#F4F4F6]'}">
                    ${escapeHtml(t.title)}
                  </span>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              ${t.hora
                ? `<span class="font-mono text-[11px] px-2 py-0.5 rounded bg-[#0A0A0C] border border-[#222227] text-[#F4F4F6]">${escapeHtml(t.hora)}</span>`
                : `<span class="font-mono text-[11px] px-2 py-0.5 rounded bg-[#0A0A0C] border border-[#222227] text-[#63636E]">Sin hora</span>`
              }
              <span class="hidden sm:inline font-mono text-[10px] px-2 py-0.5 rounded bg-[#0A0A0C] border border-[#222227] text-[#A1A1AA]">
                ${escapeHtml(t.area)}
              </span>
            </div>
          </div>
        `).join('');
      }
      refreshIcons();
    }


    // =========================================================================
    // VISTA 2: AGENDA DEL DÍA (07:00 A 23:00 + SIN HORA ESPECÍFICA)
    // =========================================================================
    function setAgendaDate(isoDate) {
      if (!isoDate) return;
      STATE.agendaSelectedDate = isoDate;
      saveState();
      updateTopBreadcrumb();
      if (location.hash !== '#' + viewId) history.replaceState(null, '', '#' + viewId);
      updateSidebarCounters();
      renderAgendaView();
    }

    function shiftAgendaDate(deltaDays) {
      const dt = parseIsoDate(STATE.agendaSelectedDate) || new Date();
      dt.setDate(dt.getDate() + deltaDays);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      setAgendaDate(`${y}-${m}-${d}`);
    }

    function agendaCurrentTime() {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).formatToParts(new Date());
      const values = Object.fromEntries(parts
        .filter(part => part.type === 'hour' || part.type === 'minute')
        .map(part => [part.type, part.value]));
      return { hour: Number(values.hour), label: `${values.hour}:${values.minute}` };
    }

    function renderAgendaView() {
      const selectedDate = STATE.agendaSelectedDate || TODAY_DATE;
      document.getElementById('agendaDateHeading').textContent = formatDateLongEs(selectedDate);
      document.getElementById('agendaDatePicker').value = selectedDate;

      const dayTasks = filterAgendaItems([...STATE.tasks.filter(t => t.fecha === selectedDate), ...eventsFor(selectedDate)]);
      const scheduledTasks = dayTasks.filter(t => t.hora && t.hora.trim() !== '');
      const unscheduledTasks = dayTasks.filter(t => !t.hora || t.hora.trim() === '');
      const isToday = selectedDate === TODAY_DATE;
      const now = isToday ? agendaCurrentTime() : null;

      // IZQUIERDA: Cronograma de 07:00 a 23:00
      const timelineContainer = document.getElementById('agendaTimelineGrid');
      const hours = [];
      const firstHour = scheduledTasks.some(t => t.hora < '07:00') || (now && now.hour < 7) ? 0 : 7;
      for (let h = firstHour; h <= 23; h++) {
        hours.push(String(h).padStart(2, '0') + ':00');
      }

      timelineContainer.innerHTML = hours.map(hourSlot => {
        const slotHourPrefix = hourSlot.slice(0, 2);
        const nowMarker = now && Number(slotHourPrefix) === now.hour ? `
          <div class="agenda-now-marker" role="status" aria-label="Hora actual: ${now.label}">
            <span>Ahora · ${now.label}</span><i aria-hidden="true"></i>
          </div>
        ` : '';
        const tasksInHour = scheduledTasks
          .filter(t => t.hora.slice(0, 2) === slotHourPrefix)
          .sort((a, b) => a.hora.localeCompare(b.hora));

        if (tasksInHour.length === 0) {
          return `
            ${nowMarker}
            <div
              onclick="openEventEditor('${selectedDate}', '${hourSlot}')"
              class="px-4 py-2.5 hover:bg-[#18181C] transition-colors cursor-pointer flex items-center gap-4 group min-h-[46px]"
            >
              <span class="font-mono text-xs text-[#63636E] group-hover:text-[#A1A1AA] w-12 shrink-0">${hourSlot}</span>
              <div class="flex-1 flex items-center justify-between text-xs text-transparent group-hover:text-[#63636E] transition-colors">
                <span>+ Agendar bloque a las ${hourSlot}</span>
              </div>
            </div>
          `;
        }

        return `
          ${nowMarker}
          <div class="px-4 py-2.5 flex items-start gap-4 bg-[#111114]">
            <span class="font-mono text-xs font-medium text-[#A1A1AA] w-12 pt-1.5 shrink-0">${hourSlot}</span>
            <div class="flex-1 space-y-2">
              ${tasksInHour.map(t => {
                const isEvent = t.id.startsWith('event-');
                const colorVar = isEvent ? ` style="border-left:3px solid ${itemColor(t)};background:color-mix(in srgb,${itemColor(t)} 12%,#18181C)"` : '';
                if (isEvent) {
                  return `
                <div
                  class="border border-[#222227] rounded-md px-3.5 py-2.5 transition-colors flex items-center justify-between gap-3"
                  ${colorVar}
                >
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                      <span class="text-xs sm:text-sm font-medium truncate text-[#F4F4F6]">${escapeHtml(t.title)}</span>
                    </div>
                    <div class="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#A1A1AA] mt-0.5">
                      <span>${escapeHtml(t.hora)}</span>
                      <span>·</span>
                      <span>${escapeHtml(t.duracion || '1h')}</span>
                      <span>·</span>
                      <span class="text-[#63636E]">${escapeHtml(t.area)}</span>
                    </div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onclick="openEventEditor('${t.fecha}','${t.hora}','${t.id}')"
                      class="p-1.5 rounded hover:bg-[#ffffff20] text-[#A1A1AA] hover:text-[#F4F4F6] transition-colors"
                      title="Editar evento"
                    ><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                    <button
                      type="button"
                      onclick="deleteCalendarEvent('${t.id}', this)"
                      class="p-1.5 rounded hover:bg-[#ff550020] text-[#A1A1AA] hover:text-[#FF5500] transition-colors"
                      title="Eliminar evento"
                    ><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                  </div>
                </div>
                  `;
                }
                return `
                <div
                  onclick="openTaskDetailDrawer('${t.id}')"
                  class="bg-[#18181C] hover:bg-[#222227]/70 border border-[#222227] hover:border-[#32323A] rounded-md px-3.5 py-2.5 cursor-pointer transition-colors flex items-center justify-between gap-3"
                >
                  <div class="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onclick="toggleTaskCompleted('${t.id}', event)"
                      class="w-4 h-4 rounded border ${t.completed ? 'bg-[#00E599] border-[#00E599] text-[#0A0A0C]' : 'border-[#32323A] bg-[#0A0A0C]'} flex items-center justify-center shrink-0"
                    >
                      ${t.completed ? `<i data-lucide="check" class="w-3 h-3"></i>` : ''}
                    </button>

                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        ${t.prioridad === 'Alta' ? `<span class="w-1.5 h-1.5 rounded-full bg-[#FF5500] shrink-0"></span>` : ''}
                        <span class="text-xs sm:text-sm font-medium truncate ${t.completed ? 'line-through text-[#63636E]' : 'text-[#F4F4F6]'}">
                          ${escapeHtml(t.title)}
                        </span>
                      </div>
                      <div class="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#A1A1AA] mt-0.5">
                        <span>${escapeHtml(t.hora)}</span>
                        <span>·</span>
                        <span>${escapeHtml(t.duracion || '1h')}</span>
                        <span>·</span>
                        <span class="text-[#63636E]">${escapeHtml(t.area)}</span>
                      </div>
                    </div>
                  </div>

                  <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-[#63636E] shrink-0"></i>
                </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }).join('');

      // DERECHA: Sin hora específica (este día)
      document.getElementById('agendaUnscheduledCount').textContent = unscheduledTasks.length;
      const unscheduledContainer = document.getElementById('agendaUnscheduledList');

      if (unscheduledTasks.length === 0) {
        unscheduledContainer.innerHTML = `
          <div class="p-6 text-center space-y-1">
            <div class="text-xs font-medium text-[#A1A1AA]">Sin tareas sueltas</div>
            <div class="font-mono text-[11px] text-[#63636E]">Todo lo del día ya tiene horario asignado.</div>
          </div>
        `;
      } else {
        unscheduledContainer.innerHTML = unscheduledTasks.map(t => {
          const isEvent = t.id.startsWith('event-');
          const colorStyle = isEvent ? ` style="border-left:3px solid ${itemColor(t)};background:color-mix(in srgb,${itemColor(t)} 9%,#111114)"` : '';
          if (isEvent) {
            return `
          <div class="p-3.5 transition-colors space-y-1.5"${colorStyle}>
            <div class="flex items-start gap-2.5">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span class="text-xs font-medium leading-snug text-[#F4F4F6]">${escapeHtml(t.title)}</span>
                </div>
                <div class="font-mono text-[10px] text-[#63636E] mt-1">${escapeHtml(t.area)} · Todo el día</div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onclick="openEventEditor('${t.fecha}','','${t.id}')"
                  class="p-1.5 rounded hover:bg-[#ffffff20] text-[#A1A1AA] hover:text-[#F4F4F6] transition-colors"
                  title="Editar evento"
                ><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                <button
                  type="button"
                  onclick="deleteCalendarEvent('${t.id}', this)"
                  class="p-1.5 rounded hover:bg-[#ff550020] text-[#A1A1AA] hover:text-[#FF5500] transition-colors"
                  title="Eliminar evento"
                ><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
              </div>
            </div>
          </div>
            `;
          }
          return `
          <div
            onclick="openTaskDetailDrawer('${t.id}')"
            class="p-3.5 hover:bg-[#18181C] transition-colors cursor-pointer space-y-2.5"
          >
            <div class="flex items-start gap-2.5">
              <button
                type="button"
                onclick="toggleTaskCompleted('${t.id}', event)"
                class="w-4 h-4 mt-0.5 rounded border ${t.completed ? 'bg-[#00E599] border-[#00E599] text-[#0A0A0C]' : 'border-[#32323A] bg-[#0A0A0C]'} flex items-center justify-center shrink-0"
              >
                ${t.completed ? `<i data-lucide="check" class="w-3 h-3"></i>` : ''}
              </button>

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  ${t.prioridad === 'Alta' ? `<span class="w-1.5 h-1.5 rounded-full bg-[#FF5500] shrink-0"></span>` : ''}
                  <span class="text-xs font-medium leading-snug ${t.completed ? 'line-through text-[#63636E]' : 'text-[#F4F4F6]'}">
                    ${escapeHtml(t.title)}
                  </span>
                </div>
                <div class="font-mono text-[10px] text-[#63636E] mt-1">${escapeHtml(t.area)} · ${escapeHtml(t.duracion || '1h')}</div>
              </div>
            </div>

            <div class="pl-6 flex items-center justify-between">
              <button
                type="button"
                onclick="event.stopPropagation(); openTaskDetailDrawer('${t.id}', null, true)"
                class="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0A0A0C] hover:bg-[#FFFFFF] border border-[#222227] font-mono text-[11px] text-[#A1A1AA] hover:text-[#0A0A0C] transition-colors"
              >
                <i data-lucide="clock" class="w-3 h-3"></i>
                <span>Asignar hora</span>
              </button>
            </div>
          </div>
          `;
        }).join('');
      }

      refreshIcons();
      wireAgendaRows();
    }


    // =========================================================================
    // DRAWER GLOBAL DE DETALLE DE TAREA (EDITAR / CREAR)
    // =========================================================================
    let TASK_DRAWER_STATE = {
      completed: false,
      duracion: '1h',
      prioridad: 'Normal'
    };

    function openTaskDetailDrawer(taskId, preset = null, focusTime = false) {
      if (taskId?.startsWith('event-')) return openCalendarEvent(taskId);
      const existing = taskId ? STATE.tasks.find(t => t.id === taskId) : null;

      document.getElementById('taskDrawerHeaderTitle').textContent = existing ? 'Detalle de Tarea' : 'Nueva Tarea';
      document.getElementById('td-id').value = existing ? existing.id : '';
      document.getElementById('td-title').value = existing ? existing.title : '';
      document.getElementById('td-date').value = existing ? (existing.fecha || '') : (preset?.fecha ?? TODAY_DATE);
      document.getElementById('td-time').value = existing ? (existing.hora || '') : (preset?.hora ?? '');
      document.getElementById('td-area').value = existing ? (existing.area || 'Personal') : (preset?.area ?? 'Personal');
      document.getElementById('td-notes').value = existing ? (existing.notes || '') : '';

      TASK_DRAWER_STATE.completed = existing ? !!existing.completed : false;
      TASK_DRAWER_STATE.duracion = existing ? (existing.duracion || '1h') : '1h';
      TASK_DRAWER_STATE.prioridad = existing ? (existing.prioridad || 'Normal') : 'Normal';
      if (!existing && preset?.prioridad) TASK_DRAWER_STATE.prioridad = preset.prioridad;

      fillTaskProject(existing?.project || preset?.project || '');

      syncTaskDrawerButtons();
      syncTaskScheduleControls();

      // Resaltado sutil si viene desde "Asignar hora"
      const timeBox = document.getElementById('td-time-section');
      timeBox.classList.toggle('is-highlighted', focusTime);

      document.getElementById('taskDrawerBackdrop').classList.remove('hidden');
      document.getElementById('taskDetailDrawer').inert = false;
      document.getElementById('taskDetailDrawer').classList.remove('translate-x-full');
      refreshIcons();

      setTimeout(() => {
        if (focusTime) {
          document.getElementById('td-time').focus();
        } else {
          document.getElementById('td-title').focus();
        }
      }, 60);
    }

    function closeTaskDetailDrawer() {
      document.getElementById('taskDetailDrawer').inert = true;
      document.getElementById('taskDetailDrawer').classList.add('translate-x-full');
      document.getElementById('taskDrawerBackdrop').classList.add('hidden');
    }

    function setTaskDrawerCompleted(val) {
      TASK_DRAWER_STATE.completed = val;
      syncTaskDrawerButtons();
    }

    function setTaskDrawerDate(isoDate) {
      document.getElementById('td-date').value = isoDate;
      if (!isoDate) setTaskDrawerTime('');
      syncTaskScheduleControls();
    }

    function setTaskDrawerTime(timeVal) {
      document.getElementById('td-time').value = timeVal;
      if (timeVal === '') {
        showToast('Hora quitada (pasará a Sin hora específica)', 'clock');
      }
      syncTaskScheduleControls();
    }

    function syncTaskScheduleControls() {
      const date = document.getElementById('td-date').value;
      const time = document.getElementById('td-time');
      const summary = document.getElementById('td-schedule-summary');
      const presets = document.querySelectorAll('#td-time-section button');
      const available = Boolean(date);
      time.disabled = !available;
      presets.forEach(button => { button.disabled = !available; });
      if (!available) {
        time.value = '';
        summary.textContent = 'Sin fecha · aparecerá entre las tareas pendientes';
      } else if (time.value) {
        summary.textContent = `Programada para ${date} a las ${time.value}`;
      } else {
        summary.textContent = `Para ${date} · sin hora específica`;
      }
    }

    function setTaskDrawerDuration(dur) {
      TASK_DRAWER_STATE.duracion = dur;
      syncTaskDrawerButtons();
    }

    function setTaskDrawerPriority(prio) {
      TASK_DRAWER_STATE.prioridad = prio;
      syncTaskDrawerButtons();
    }

    function syncTaskDrawerButtons() {
      const pendingBtn = document.getElementById('td-status-pending');
      const doneBtn = document.getElementById('td-status-done');
      pendingBtn.className = !TASK_DRAWER_STATE.completed
        ? 'px-2.5 py-1 rounded text-xs font-medium bg-[#FFFFFF] text-[#0A0A0C]'
        : 'px-2.5 py-1 rounded text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F6]';
      doneBtn.className = TASK_DRAWER_STATE.completed
        ? 'px-2.5 py-1 rounded text-xs font-medium bg-[#00E599] text-[#0A0A0C]'
        : 'px-2.5 py-1 rounded text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F6]';

      document.querySelectorAll('.td-dur-btn').forEach(btn => {
        const active = btn.getAttribute('data-dur') === TASK_DRAWER_STATE.duracion;
        btn.className = active
          ? 'td-dur-btn py-1.5 rounded border border-[#FFFFFF] bg-[#FFFFFF] text-[#0A0A0C] font-mono text-xs font-medium'
          : 'td-dur-btn py-1.5 rounded border border-[#222227] bg-[#18181C] text-[#A1A1AA] hover:text-[#F4F4F6] font-mono text-xs';
      });

      document.querySelectorAll('.td-prio-btn').forEach(btn => {
        const active = btn.getAttribute('data-prio') === TASK_DRAWER_STATE.prioridad;
        btn.className = active
          ? 'td-prio-btn flex-1 py-1.5 rounded text-xs font-medium bg-[#FFFFFF] text-[#0A0A0C] flex items-center justify-center gap-1'
          : 'td-prio-btn flex-1 py-1.5 rounded text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F6] flex items-center justify-center gap-1';
      });
    }



    // =========================================================================
    // VISTA 4: FINANZAS ULTRA RÁPIDAS + DETALLE AL HACER CLICK
    // =========================================================================
    function setQuickFinanceType(tipo) {
      STATE.quickFinanceType = tipo;
      saveState();
      syncQuickFinanceToggle();
    }

    function syncQuickFinanceToggle() {
      const isGasto = STATE.quickFinanceType === 'gasto';
      const btnGasto = document.getElementById('finQuickTypeGasto');
      const btnIngreso = document.getElementById('finQuickTypeIngreso');
      if (!btnGasto || !btnIngreso) return;

      btnGasto.className = isGasto
        ? 'flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-medium bg-[#18181C] text-[#F4F4F6] border border-[#32323A] transition-colors'
        : 'flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-medium text-[#63636E] hover:text-[#A1A1AA] transition-colors';

      btnIngreso.className = !isGasto
        ? 'flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-medium bg-[#18181C] text-[#F4F4F6] border border-[#32323A] transition-colors'
        : 'flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-medium text-[#63636E] hover:text-[#A1A1AA] transition-colors';
    }


    function setFinanceFilter(filter) {
      STATE.financeFilter = filter;
      saveState();
      renderFinanzasView();
    }

    function renderFinanzasView() {
      syncQuickFinanceToggle();

      const ingresos = monthlyMovements().filter(m => m.tipo === 'ingreso').reduce((s, m) => s + Number(m.monto), 0);
      const gastos = monthlyMovements().filter(m => m.tipo === 'gasto').reduce((s, m) => s + Number(m.monto), 0);
      const balance = ingresos - gastos;

      const balEl = document.getElementById('fin-metric-balance');
      balEl.textContent = `${balance >= 0 ? '+' : '-'}${formatCurrency(balance)}`;
      balEl.className = `font-mono text-2xl font-semibold mt-1.5 ${balance >= 0 ? 'text-[#00E599]' : 'text-[#FF5500]'}`;
      document.getElementById('fin-metric-ingresos').textContent = `+${formatCurrency(ingresos)}`;
      document.getElementById('fin-metric-gastos').textContent = `-${formatCurrency(gastos)}`;

      ['all', 'gasto', 'ingreso', 'sinDetalle'].forEach(f => {
        const btn = document.getElementById(`fin-filter-${f}`);
        if (!btn) return;
        btn.className = STATE.financeFilter === f
          ? 'px-2.5 py-1 rounded text-xs font-medium bg-[#FFFFFF] text-[#0A0A0C]'
          : 'px-2.5 py-1 rounded text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F6]';
      });

      const filtered = STATE.movements.filter(m => {
        if (STATE.financeFilter === 'gasto') return m.tipo === 'gasto';
        if (STATE.financeFilter === 'ingreso') return m.tipo === 'ingreso';
        if (STATE.financeFilter === 'sinDetalle') return !!m.sinDetalle;
        return true;
      });

      const listEl = document.getElementById('financeMovementsList');
      if (filtered.length === 0) {
        listEl.innerHTML = `<div class="p-8 text-center font-mono text-xs text-[#63636E]">No hay movimientos en este filtro.</div>`;
        return;
      }

      listEl.innerHTML = filtered.map(mov => {
        const isGasto = mov.tipo === 'gasto';
        return `
          <div
            onclick="openFinanceDetailDrawer('${mov.id}')"
            class="px-5 py-3.5 hover:bg-[#18181C] transition-colors cursor-pointer flex items-center justify-between gap-4"
          >
            <div class="flex items-center gap-3.5 min-w-0">
              <div class="w-8 h-8 rounded-md bg-[#0A0A0C] border border-[#222227] flex items-center justify-center shrink-0">
                <i data-lucide="${isGasto ? 'arrow-down-right' : 'arrow-up-right'}" class="w-4 h-4 ${isGasto ? 'text-[#FF5500]' : 'text-[#00E599]'}"></i>
              </div>

              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs sm:text-sm font-medium text-[#F4F4F6] truncate">${escapeHtml(mov.concepto)}</span>
                  ${mov.sinDetalle
                    ? `<span class="font-mono text-[10px] px-2 py-0.5 rounded bg-[#0A0A0C] border border-[#222227] text-[#FF5500]">Sin detalle · Click para completar</span>`
                    : `<span class="font-mono text-[10px] px-2 py-0.5 rounded bg-[#0A0A0C] border border-[#222227] text-[#A1A1AA]">${escapeHtml(mov.categoria)}</span>`
                  }
                </div>
                <div class="flex items-center gap-2 font-mono text-[11px] text-[#63636E] mt-0.5">
                  <span>${escapeHtml(mov.cuenta)}</span>
                  <span>·</span>
                  <span>${escapeHtml(mov.fecha)}</span>
                  ${mov.detalle ? `<span>·</span><span class="truncate max-w-[200px] text-[#A1A1AA]">${escapeHtml(mov.detalle)}</span>` : ''}
                </div>
              </div>
            </div>

            <div class="flex items-center gap-2.5 shrink-0">
              <span class="font-mono text-xs sm:text-sm font-semibold ${isGasto ? 'text-[#FF5500]' : 'text-[#00E599]'}">
                ${isGasto ? '-' : '+'}${formatCurrency(mov.monto)}
              </span>
              <i data-lucide="chevron-right" class="w-3.5 h-3.5 text-[#63636E]"></i>
            </div>
          </div>
        `;
      }).join('');

      refreshIcons();
    }

    // Drawer Detalle del Movimiento
    let FINANCE_DRAWER_TYPE = 'gasto';

    function openFinanceDetailDrawer(movId) {
      const mov = STATE.movements.find(m => m.id === movId);
      if (!mov) return;

      document.getElementById('fd-id').value = mov.id;
      document.getElementById('fd-amount').value = mov.monto;
      document.getElementById('fd-concept').value = mov.concepto;
      document.getElementById('fd-detail').value = mov.detalle || '';
      document.getElementById('fd-category').value = mov.categoria || 'General';
      document.getElementById('fd-account').value = mov.cuenta || '';
      document.getElementById('fd-date').value = mov.fecha || TODAY_DATE;

      setFinanceDrawerType(mov.tipo);
      configureFinanceDrawer(mov);

      document.getElementById('financeDrawerBackdrop').classList.remove('hidden');
      document.getElementById('financeDetailDrawer').inert = false;
      document.getElementById('financeDetailDrawer').classList.remove('translate-x-full');
      refreshIcons();
    }

    function closeFinanceDetailDrawer() {
      document.getElementById('financeDetailDrawer').inert = true;
      document.getElementById('financeDetailDrawer').classList.add('translate-x-full');
      document.getElementById('financeDrawerBackdrop').classList.add('hidden');
    }

    function setFinanceDrawerType(tipo) {
      FINANCE_DRAWER_TYPE = tipo;
      const gBtn = document.getElementById('fd-type-gasto');
      const iBtn = document.getElementById('fd-type-ingreso');
      gBtn.className = tipo === 'gasto'
        ? 'py-2 rounded text-xs font-medium bg-[#18181C] text-[#F4F4F6] border border-[#32323A] flex items-center justify-center gap-1.5'
        : 'py-2 rounded text-xs font-medium text-[#63636E] flex items-center justify-center gap-1.5';
      iBtn.className = tipo === 'ingreso'
        ? 'py-2 rounded text-xs font-medium bg-[#18181C] text-[#F4F4F6] border border-[#32323A] flex items-center justify-center gap-1.5'
        : 'py-2 rounded text-xs font-medium text-[#63636E] flex items-center justify-center gap-1.5';
    }



    // =========================================================================
    // VISTA 3: BANDEJA DE ENTRADA
    // =========================================================================
    function renderEntradaView() {
      document.getElementById('inboxCountLabel').textContent = `${STATE.inboxItems.length} elementos`;
      const container = document.getElementById('inboxList');

      if (STATE.inboxItems.length === 0) {
        container.innerHTML = `<div class="p-8 text-center font-mono text-xs text-[#63636E]">Bandeja de entrada vacía.</div>`;
        return;
      }

      container.innerHTML = STATE.inboxItems.map(item => `
        <div class="p-4 hover:bg-[#18181C] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div class="space-y-1">
            <div class="text-xs sm:text-sm font-medium text-[#F4F4F6]">${escapeHtml(item.text)}</div>
            <div class="font-mono text-[11px] text-[#63636E]">${escapeHtml(item.time)} · ${escapeHtml(item.tag)}</div>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button onclick="routeInbox('${item.id}', 'hoy')" class="px-2.5 py-1.5 rounded bg-[#0A0A0C] hover:bg-[#FFFFFF] border border-[#222227] text-xs text-[#F4F4F6] hover:text-[#0A0A0C] transition-colors">
              Tarea Hoy
            </button>
            <button onclick="routeInbox('${item.id}', 'manana')" class="px-2.5 py-1.5 rounded bg-[#0A0A0C] hover:bg-[#222227] border border-[#222227] text-xs text-[#A1A1AA] hover:text-[#F4F4F6] transition-colors">
              Tarea Mañana
            </button>
            <button onclick="routeInbox('${item.id}', 'nota')" class="px-2.5 py-1.5 rounded bg-[#0A0A0C] hover:bg-[#222227] border border-[#222227] text-xs text-[#A1A1AA] hover:text-[#F4F4F6] transition-colors">
              A Nota .md
            </button>
          </div>
        </div>
      `).join('');
    }



    // =========================================================================
    // VISTA 5: ESTUDIO .MD
    // =========================================================================
    async function renderEstudioView() {
      const sel = document.getElementById('estudioNoteSelector');
      sel.innerHTML = STATE.notes.map(n => `
        <option value="${n.id}" ${n.id === STATE.selectedNoteId ? 'selected' : ''}>${escapeHtml(n.path)}</option>
      `).join('');

      const note = STATE.notes.find(n => n.id === STATE.selectedNoteId) || STATE.notes[0];
      if (!note) return;
      STATE.selectedNoteId = note.id;
      const editor = document.getElementById('estudioBodyTextarea');
      editor.readOnly = true;
      document.getElementById('workspace-note-save').disabled = true;
      if (!note.loaded) editor.value = 'Cargando nota…';
      try {
        await loadStudyNote(note);
      } catch (error) {
        if (STATE.selectedNoteId === note.id) editor.value = error.message;
        return;
      }
      if (STATE.selectedNoteId !== note.id) return;
      editor.readOnly = !canEdit(note);
      document.getElementById('workspace-note-save').disabled = editor.readOnly;

      document.getElementById('estudioTitleInput').value = note.title;
      document.getElementById('estudioBodyTextarea').value = note.content;
      document.getElementById('estudioPathLabel').textContent = note.path;
      for (const key of ['estado', 'area', 'prioridad']) {
        const chip = document.getElementById('yaml-' + key);
        const frontmatter = note.content.match(/^---\n([\s\S]*?)\n---/);
        const value = frontmatter?.[1].split('\n').find(line => line.startsWith(key + ':'));
        chip.textContent = value || key + ': —';
        chip.disabled = true;
      }

      setEstudioMode(STATE.estudioMode, false);
    }

    function selectEstudioNote(id) {
      STATE.selectedNoteId = id;
      saveState();
      renderEstudioView();
    }


    function setEstudioMode(mode, persist = true) {
      STATE.estudioMode = mode;
      if (persist) saveState();
      ['write', 'split', 'preview'].forEach(m => {
        const btn = document.getElementById(`estudio-mode-${m}`);
        const base = m === 'split' ? 'hidden md:block' : '';
        btn.className = `${base} px-2.5 py-1 rounded text-xs font-medium ${
          mode === m ? 'bg-[#FFFFFF] text-[#0A0A0C]' : 'text-[#A1A1AA] hover:text-[#F4F4F6]'
        }`;
      });

      const grid = document.getElementById('estudioGrid');
      const ed = document.getElementById('estudioEditorCol');
      const pr = document.getElementById('estudioPreviewCol');

      if (mode === 'write') {
        grid.className = 'grid grid-cols-1';
        ed.classList.remove('hidden');
        pr.classList.add('hidden');
      } else if (mode === 'preview') {
        grid.className = 'grid grid-cols-1';
        ed.classList.add('hidden');
        pr.classList.remove('hidden');
        pr.innerHTML = renderMdSimple(document.getElementById('estudioBodyTextarea').value);
      } else {
        grid.className = 'grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#222227]';
        ed.classList.remove('hidden');
        pr.classList.remove('hidden');
        pr.innerHTML = renderMdSimple(document.getElementById('estudioBodyTextarea').value);
      }
    }

    function renderMdSimple(text) {
      return escapeHtml(text || '').split('\n').map(l => {
        if (l.startsWith('## ')) return `<h2 class="text-base font-semibold text-[#F4F4F6] pt-2 border-b border-[#222227] pb-1">${l.slice(3)}</h2>`;
        if (l.startsWith('# ')) return `<h1 class="text-lg font-semibold text-[#F4F4F6]">${l.slice(2)}</h1>`;
        if (l.startsWith('- ')) return `<div class="pl-3 text-[#A1A1AA]">• ${l.slice(2)}</div>`;
        if (!l.trim()) return `<div class="h-2"></div>`;
        return `<p>${l}</p>`;
      }).join('');
    }

    function handleEstudioTitleChange(val) {
      const note = STATE.notes.find(n => n.id === STATE.selectedNoteId);
      if (note) note.title = val;
    }

    function handleEstudioBodyChange(val) {
      const note = STATE.notes.find(n => n.id === STATE.selectedNoteId);
      if (note) note.content = val;
      if (STATE.estudioMode !== 'write') {
        document.getElementById('estudioPreviewCol').innerHTML = renderMdSimple(val);
      }
    }

    function cycleNoteYaml(key) {
      const map = { estado: ['borrador', 'activo', 'revisado'], area: ['hacking', 'proyectos', 'sistema', 'finanzas'], prioridad: ['normal', 'alta'] };
      const note = STATE.notes.find(n => n.id === STATE.selectedNoteId);
      if (!note) return;
      const arr = map[key];
      note[key] = arr[(arr.indexOf(note[key]) + 1) % arr.length];
      saveState();
      renderEstudioView();
    }


    // =========================================================================
    // VISTA 6: PROYECTOS
    // =========================================================================

    // =========================================================================
    // VISTA 7: CIBERSEGURIDAD
    // =========================================================================
    function setCyberTab(tab) {
      STATE.cyberTab = tab;
      saveState();
      renderCiberseguridadView();
    }



    // =========================================================================
    // VISTA 8: EXPLORADOR
    // =========================================================================
    const REAL_FOLDERS = [
      '00 Sistema', '01 Entrada', '02 Proyectos', '03 Áreas', '04 Conocimiento',
      '05 Diario', '06 Tareas', '08 Automatizacion', 'Hacking', 'datos', 'herramientas'
    ];

    async function renderExploradorView() {
      const tree = document.getElementById('explorerFolderTree');
      tree.innerHTML = REAL_FOLDERS.map(folder => {
        const files = STATE.notes.filter(n => n.folder === folder || n.path.startsWith(folder + '/'));
        return `
          <div class="space-y-0.5">
            <div class="px-2 py-1.5 font-mono text-[11px] text-[#A1A1AA] flex items-center gap-2">
              <i data-lucide="folder" class="w-3.5 h-3.5 text-[#63636E]"></i>
              <span>${escapeHtml(folder)}</span>
            </div>
            ${files.map(f => `
              <button
                onclick="STATE.selectedExplorerId='${f.id}'; saveState(); renderExploradorView();"
                class="w-full text-left pl-6 pr-2 py-1.5 rounded text-xs truncate ${
                  STATE.selectedExplorerId === f.id ? 'bg-[#FFFFFF] text-[#0A0A0C] font-medium' : 'text-[#A1A1AA] hover:bg-[#18181C]'
                }"
              >
                ${escapeHtml(f.title)}
              </button>
            `).join('')}
          </div>
        `;
      }).join('');

      const note = STATE.notes.find(n => n.id === STATE.selectedExplorerId) || STATE.notes[0];
      if (note) {
        STATE.selectedExplorerId = note.id;
        try { await loadStudyNote(note); }
        catch (error) {
          document.getElementById('explorerFileContent').textContent = error.message;
          return;
        }
        if (STATE.selectedExplorerId !== note.id) return;
        document.getElementById('explorerFilePath').textContent = note.path;
        document.getElementById('explorerFileTitle').textContent = note.title;
        document.getElementById('explorerFileContent').innerHTML = renderMdSimple(note.content);
        document.getElementById('explorerEditBtn').onclick = () => {
          STATE.selectedNoteId = note.id;
          navigateTo('estudio');
        };
      }
      refreshIcons();
    }

    // =========================================================================
    // VISTA 9: MÁQUINA & AGENTES
    // =========================================================================



    // =========================================================================
    // BLOC RÁPIDO, MODAL PYTHON Y PALETA CTRL+K
    // =========================================================================
    function toggleScratchpadDrawer(open) {
      const drawer = document.getElementById('scratchpadDrawer');
      const backdrop = document.getElementById('scratchpadBackdrop');
      if (open) {
        drawer.inert = false;
        document.getElementById('scratchpadTextarea').value = STATE.scratchpad || '';
        drawer.classList.remove('translate-x-full');
        backdrop.classList.remove('hidden');
      } else {
        drawer.inert = true;
        drawer.classList.add('translate-x-full');
        backdrop.classList.add('hidden');
      }
    }

    function saveScratchpad(val) {
      STATE.scratchpad = val;
      saveState();
    }


    function toggleApiModal(open) {
      const m = document.getElementById('apiConnectionModal');
      m.classList.toggle('hidden', !open);
      m.classList.toggle('flex', open);
    }

    // Paleta Ctrl+K (Interpreta -4500 almuerzo / +20000 clase / o tarea de hoy)
    let PALETTE_ITEMS = [];
    let PALETTE_INDEX = 0;

    function openCommandPalette() {
      const modal = document.getElementById('commandPaletteModal');
      const input = document.getElementById('paletteInput');
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      input.value = '';
      PALETTE_INDEX = 0;
      renderPaletteResults();
      setTimeout(() => input.focus(), 40);
    }

    function closeCommandPalette() {
      const modal = document.getElementById('commandPaletteModal');
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }


    function runPaletteItem(idx) {
      const it = PALETTE_ITEMS[idx];
      closeCommandPalette();
      if (it && it.action) it.action();
    }

    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const m = document.getElementById('commandPaletteModal');
        if (m.classList.contains('hidden')) openCommandPalette();
        else closeCommandPalette();
        return;
      }

      const paletteOpen = !document.getElementById('commandPaletteModal').classList.contains('hidden');
      if (paletteOpen) {
        if (e.key === 'Escape') closeCommandPalette();
        else if (e.key === 'ArrowDown') {
          e.preventDefault();
          PALETTE_INDEX = (PALETTE_INDEX + 1) % Math.max(1, PALETTE_ITEMS.length);
          renderPaletteResults();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          PALETTE_INDEX = (PALETTE_INDEX - 1 + PALETTE_ITEMS.length) % Math.max(1, PALETTE_ITEMS.length);
          renderPaletteResults();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          runPaletteItem(PALETTE_INDEX);
        }
        return;
      }

      if (e.key === 'Escape') {
        closeTaskDetailDrawer();
        closeFinanceDetailDrawer();
        toggleScratchpadDrawer(false);
        toggleApiModal(false);
      }
    });

    // Inicialización
