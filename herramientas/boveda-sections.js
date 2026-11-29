/* Secondary views share the Bóveda Personal shell and the existing local API. */
'use strict';

const accountCurrency = new Intl.NumberFormat('es-AR', {
  style: 'currency', currency: 'ARS'
});

function sectionRow(label, detail) {
  const row = textNode('div', '', 'workspace-row');
  row.append(textNode('strong', label));
  if (detail) row.append(textNode('span', detail));
  return row;
}

function replaceOptions(select, options) {
  const previous = select.value;
  select.replaceChildren(...options);
  if (options.some(option => option.value === previous)) select.value = previous;
}

function renderAccounts() {
  const container = byId('workspace-accounts');
  const balances = STATE.accountBalances || {};
  const reconciled = STATE.reconciliation || {};
  const rows = Object.entries(balances).map(([account, balance]) => {
    const row = sectionRow(account, accountCurrency.format(Number(balance)));
    const review = reconciled[account];
    if (review) {
      const status = review.estado === 'cuadrado' ? 'Saldo conciliado' :
        'Diferencia de ' + accountCurrency.format(Number(review.diferencia));
      row.querySelector('strong').append(textNode('span', status + ' · ' + review.fecha, 'block'));
    }
    return row;
  });
  container.replaceChildren(...(rows.length ? rows : [
    textNode('p', 'Sin saldos iniciales registrados. Cargá el saldo verificado de cada cuenta.', 'workspace-empty')
  ]));
  document.querySelectorAll('#view-cuentas [data-account]').forEach(select => {
    replaceOptions(select, [new Option('Elegí una cuenta', ''), ...STATE.accounts.map(name => new Option(name))]);
  });
  for (const formId of ['workspace-reconciliation', 'workspace-transfer']) {
    byId(formId).querySelector('button[type=submit]').disabled = STATE.accounts.length < (formId === 'workspace-transfer' ? 2 : 1);
  }
}

function submitAccountForm(formId, endpoint, message, transform = values => values) {
  const form = byId(formId);
  form.addEventListener('submit', event => {
    event.preventDefault();
    action(async () => {
      const data = Object.fromEntries(new FormData(form));
      const result = await localApi('/api/' + endpoint, transform({ ...data, confirmado: data.confirmado === 'on' }));
      form.reset();
      if (endpoint === 'reconciliation') {
        byId('workspace-reconcile-result').textContent = result.estado === 'cuadrado'
          ? 'Saldo conciliado.'
          : 'Diferencia registrada: ' + accountCurrency.format(Number(result.diferencia));
      }
      showToast(message, 'check');
      await refreshVault();
      renderAccounts();
    }, event.submitter);
  });
}

function renderAttachmentProjects() {
  replaceOptions(byId('attachment-editor-project'), [
    new Option('Sin proyecto', ''), ...STATE.projects.map(project => new Option(project.title, project.path))
  ]);
}

function readAttachment(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

let attachmentDraft = null;
const attachmentTypes = new Set(['image/jpeg', 'image/png', 'image/heic', 'application/pdf']);

function attachmentTitle(file) {
  return file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 200) || 'Nuevo apunte';
}

function validateAttachment(file) {
  if (!file || !attachmentTypes.has(file.type) || file.size <= 0 || file.size > 8 * 1024 * 1024) {
    throw new Error('Usá JPG, PNG, HEIC o PDF de hasta 8 MB.');
  }
}

function setAttachmentStage(message, state = 'working') {
  const status = byId('attachment-editor-status');
  status.textContent = message;
  status.dataset.state = state;
}

function openAttachmentEditor(file) {
  validateAttachment(file);
  attachmentDraft = file;
  const dialog = byId('workspace-attachment-editor');
  const form = byId('workspace-attachment-editor-form');
  form.reset();
  renderAttachmentProjects();
  byId('attachment-editor-title').value = attachmentTitle(file);
  byId('attachment-editor-file').textContent = `${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB`;
  setAttachmentStage('Listo para configurar la nota.', 'ready');
  dialog.showModal();
  byId('attachment-editor-title').focus();
}

function closeAttachmentEditor() {
  attachmentDraft = null;
  byId('workspace-attachment-editor').close();
}

function saveAttachmentEditor(event) {
  event.preventDefault();
  const form = event.currentTarget;
  action(async () => {
    validateAttachment(attachmentDraft);
    const values = new FormData(form);
    setAttachmentStage('Preparando el archivo…');
    const content_base64 = await readAttachment(attachmentDraft);
    setAttachmentStage('Guardando el original…');
    await localApi('/api/attachment', {
      title: values.get('title'), project: values.get('project'), description: values.get('description'),
      status: values.get('status'), origin: values.get('origin'), reviewed: values.get('reviewed'),
      sources: values.get('sources'), transcription_status: values.get('transcription_status'), content_base64
    });
    setAttachmentStage('Creando la nota…');
    await refreshVault();
    if (STATE.activeView === 'entrada') renderEntradaView();
    closeAttachmentEditor();
    showToast('Original y nota guardados en Entrada', 'paperclip');
  }, event.submitter);
}

function bindAttachment() {
  const picker = byId('workspace-attachment-input');
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    if (!file) return;
    try { openAttachmentEditor(file); } catch (error) { showToast(error.message, 'circle-alert'); }
    picker.value = '';
  });
  let dragDepth = 0;
  const overlay = byId('attachment-drop-overlay');
  const ignore = target => target.closest('input, textarea, select, dialog[open]');
  document.addEventListener('dragenter', event => {
    if (!event.dataTransfer?.types.includes('Files') || ignore(event.target)) return;
    dragDepth += 1;
    overlay.hidden = false;
  });
  document.addEventListener('dragover', event => {
    if (!event.dataTransfer?.types.includes('Files') || ignore(event.target)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('dragleave', event => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) overlay.hidden = true;
  });
  document.addEventListener('drop', event => {
    if (!event.dataTransfer?.files?.length || ignore(event.target)) return;
    event.preventDefault();
    dragDepth = 0;
    overlay.hidden = true;
    try { openAttachmentEditor(event.dataTransfer.files[0]); } catch (error) { showToast(error.message, 'circle-alert'); }
  });
}

function sourceLink(label, url, detail) {
  const link = textNode('a', '', 'workspace-row');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.append(textNode('strong', label), textNode('span', detail));
  return link;
}

function renderSourcesActivity() {
  const status = byId('workspace-capture-status');
  const mail = byId('workspace-mail');
  const sources = byId('workspace-sources');
  status.replaceChildren();
  mail.replaceChildren();
  sources.replaceChildren();

  const capture = STATE.capture;
  if (capture?.captured) {
    const date = new Date(capture.captured);
    const label = Number.isNaN(date.getTime()) ? capture.captured : date.toLocaleString('es-AR', { timeZone: zone });
    status.append(sectionRow('Última ejecución', label));
    const sourceNames = { calendar: 'Google Calendar', gmail: 'Gmail', youtube: 'YouTube' };
    for (const [key, name] of Object.entries(sourceNames)) {
      const count = capture.counts?.[key];
      if (capture.errors?.[key]) status.append(sectionRow(name, 'Requiere revisión'));
      else if (Number.isInteger(count)) status.append(sectionRow(name, String(count) + ' elementos'));
    }
  } else {
    status.append(textNode('p', 'Todavía no hay capturas registradas.', 'workspace-empty'));
  }

  for (const item of (STATE.external?.gmail || []).slice(0, 8)) {
    const label = item.subject || 'Correo clasificado';
    const detail = item.categoria_sugerida || 'Sin categoría';
    mail.append(item.id ? sourceLink(label, 'https://mail.google.com/mail/u/0/#all/' + encodeURIComponent(item.id), detail)
      : sectionRow(label, detail));
  }
  if (!mail.childNodes.length) mail.append(textNode('p', 'Sin correos clasificados en la última captura.', 'workspace-empty'));

  for (const video of STATE.external?.youtube || []) {
    if (video.approved !== true || !/^[\w-]{11}$/.test(video.id || '')) continue;
    const url = 'https://www.youtube.com/watch?v=' + encodeURIComponent(video.id);
    const row = textNode('div', '', 'workspace-row flex-wrap');
    const link = sourceLink(video.title, url, [video.topic, video.channel].filter(Boolean).join(' · '));
    link.className = 'min-w-0';
    const create = button('Crear apunte', event => action(async () => {
      const title = video.title.slice(0, 50) + ' · ' + Date.now();
      const note = await localApi('/api/study-note', {
        title, topic: video.topic || 'Estudio', channel: video.channel || '', url
      });
      openVaultNote(note.path, note.title);
    }, event.currentTarget));
    row.append(link, create);
    sources.append(row);
  }
  if (!sources.childNodes.length) sources.append(textNode('p', 'Sin fuentes aprobadas en la última captura.', 'workspace-empty'));
}

submitAccountForm('workspace-opening', 'opening', 'Saldo inicial registrado');
submitAccountForm('workspace-reconciliation', 'reconciliation', 'Conciliación registrada');
submitAccountForm('workspace-transfer', 'movement', 'Transferencia registrada', values => {
  if (values.cuenta_origen === values.cuenta_destino) throw new Error('Elegí cuentas distintas.');
  return { ...values, tipo: 'transferencia' };
});
bindAttachment();
