(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let rows = [], errors = [], generation = 0;
  const currency = () => rows.length ? rows[0].currency : 'EUR';
  const money = (n, digits = 0) => n === null ? 'N/D' : new Intl.NumberFormat('es', { style: 'currency', currency: currency(), minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
  const count = n => n === null ? '—' : new Intl.NumberFormat('es').format(n);
  const pct = n => n === null ? 'N/D' : new Intl.NumberFormat('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(100 * n) + ' %';
  const period = () => ({ start: $('period-start').value, end: $('period-end').value });
  function node(tag, text, cls) { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; }
  function status(text, bad = false) { $('status').textContent = text; $('status').className = 'status' + (bad ? ' bad' : ''); }
  function begin() {
    generation++; rows = []; errors = [];
    ['store', 'metrics', 'detail-body', 'error-body'].forEach(id => $(id).replaceChildren());
    ['selection-note', 'unmeasured-note', 'source-note', 'period-message'].forEach(id => { $(id).textContent = ''; });
    $('workspace').hidden = true; $('errors').hidden = true; $('export-results').disabled = true;
    ['period-start', 'period-end', 'window-days'].forEach(id => { $(id).value = ''; });
    return generation;
  }
  function showErrors() {
    $('errors').hidden = false; $('error-summary').textContent = errors.length + ' error(es). Archivo completo rechazado; se muestran hasta 100.';
    for (const e of errors.slice(0, 100)) { const tr = node('tr'); [e.line, e.code, e.message].forEach(v => tr.append(node('td', v))); $('error-body').append(tr); }
    status('No hay resultados del archivo rechazado.', true);
  }
  async function loadFile(file, preset) {
    const token = begin();
    if (!file || !/\.csv$/i.test(file.name) || file.size === 0 || file.size > 2097152) { errors = [{ line: 1, code: 'ARCHIVO', message: 'Selecciona un CSV UTF-8 no vacío de hasta 2 MiB.' }]; showErrors(); return; }
    status('Leyendo agregado local…');
    try {
      const bytes = await file.arrayBuffer(); if (token !== generation) return;
      const r = Store.importCSV(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      errors = r.errors; if (errors.length) { showErrors(); return; }
      rows = r.rows;
      if (preset) { $('period-start').value = preset.start; $('period-end').value = preset.end; $('window-days').value = preset.windowDays; }
      $('store').add(new Option('Todas las tiendas', Store.ALL));
      for (const row of Store.select(rows)) $('store').add(new Option(row.store, row.storeKey));
      status('CSV local validado · ' + rows.length + ' tiendas · ' + currency() + '.'); render();
    } catch (_) { if (token !== generation) return; rows = []; errors = [{ line: 1, code: 'LECTURA_UTF8', message: 'No se pudo leer el CSV admitido en UTF-8.' }]; showErrors(); }
  }
  function card(label, value, detail) { const c = node('article', undefined, 'metric'); c.append(node('span', label, 'metric-label'), node('strong', value, 'metric-value'), node('span', detail, 'metric-detail')); $('metrics').append(c); }
  function render() {
    ['metrics', 'detail-body'].forEach(id => $(id).replaceChildren());
    $('workspace').hidden = !rows.length; if (!rows.length) return;
    const periodProblem = Store.validatePeriod(period()), windowProblem = Store.validateWindow($('window-days').value);
    $('period-message').textContent = periodProblem || windowProblem;
    $('export-results').disabled = !!periodProblem;
    if (periodProblem) { $('selection-note').textContent = 'CSV validado. Declara el periodo del archivo para mostrar indicadores.'; return; }
    const chosen = Store.select(rows, $('store').value), t = Store.totals(rows, $('store').value), conversion = windowProblem ? null : t.conversion;
    $('export-results').disabled = !chosen.length;
    $('selection-note').textContent = period().start + ' → ' + period().end + ' · ' + currency() + ' · ' + chosen.length + ' tienda(s) · ' + (windowProblem ? 'sin ventana de conversión declarada' : 'ventana de ' + Number($('window-days').value) + ' días') + '. El periodo describe todo el archivo; no filtra días.';
    card('Ventas', money(t.sales), count(t.transactions) + ' transacciones');
    card('Ticket promedio', money(t.ticket, 2), Store.TICKET_NOTE);
    card('Conversión de examen', pct(conversion), windowProblem ? 'Declara la ventana para mostrarla.' : t.measured ? count(t.converted) + ' de ' + count(t.exams) + ' exámenes · ' + Store.CONVERSION_NOTE : 'Ninguna tienda seleccionada mide exámenes.');
    $('unmeasured-note').hidden = !t.unmeasured;
    $('unmeasured-note').textContent = t.unmeasured ? t.unmeasured + ' tienda(s) sin exámenes medidos quedan fuera de la conversión; sus ventas sí cuentan en el ticket.' : '';
    for (const r of chosen) {
      const m = Store.storeMetrics(r), tr = node('tr');
      [r.store, money(r.sales), count(r.transactions), money(m.ticket, 2), r.exams === null ? 'No medido' : count(r.exams), r.exams === null ? '—' : count(r.converted), windowProblem ? 'N/D' : pct(m.conversion)].forEach(v => tr.append(node('td', v)));
      $('detail-body').append(tr);
    }
    $('source-note').textContent = Store.COVERAGE + ' La aplicación no consulta el POS ni el BI.';
  }
  function download(text, name) { if (!text) return; const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  function reset() { begin(); $('file').value = ''; status('Sin datos cargados.'); }
  $('file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) loadFile(f); });
  $('example').addEventListener('click', () => loadFile(new File([Store.exampleCSV()], 'ejemplo.csv', { type: 'text/csv' }), { start: '2026-11-01', end: '2026-11-30', windowDays: '30' }));
  $('template').addEventListener('click', () => download(Store.exampleCSV(), 'tienda-ejemplo-ficticio.csv'));
  $('reset').addEventListener('click', reset);
  $('store').addEventListener('change', render);
  ['period-start', 'period-end', 'window-days'].forEach(id => $(id).addEventListener('input', render));
  $('export-results').addEventListener('click', () => { if (!$('export-results').disabled) download(Store.exportResults(rows, period(), $('window-days').value, $('store').value), 'tienda-ticket-conversion.csv'); });
  $('export-errors').addEventListener('click', () => download(CSVLocal.exportErrors(errors), 'tienda-errores.csv'));
  window.StoreApp = { loadFile, reset };
})();
