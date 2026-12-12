/* Store-level average ticket and eye-exam conversion. No network, DOM or stored source data. */
(function (root) {
  'use strict';
  const HEADER = Object.freeze(['tienda', 'moneda', 'ventas_importe', 'transacciones', 'examenes', 'examenes_con_venta']);
  const ALL = '*';
  const TICKET_NOTE = 'Ticket promedio = ventas ÷ transacciones de las tiendas seleccionadas (ponderado; no es el promedio de tickets por tienda).';
  const CONVERSION_NOTE = 'Conversión de examen = exámenes con venta ÷ exámenes, de la misma cohorte de exámenes del periodo, con venta dentro de la ventana declarada.';
  const COVERAGE = 'Completitud de la carga y madurez de la cohorte las acredita quien prepara el archivo; la aplicación solo valida estructura y aritmética.';
  const KNOWN = typeof Intl !== 'undefined' && typeof Intl.supportedValuesOf === 'function' ? new Set(Intl.supportedValuesOf('currency')) : null;
  const key = s => s.trim().normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('es');
  const currencyValid = c => /^[A-Z]{3}$/.test(c) && (!KNOWN || KNOWN.has(c));

  function dateValid(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
    const y = Number(s.slice(0, 4)), d = new Date(s + 'T00:00:00Z');
    return y >= 2000 && y <= 2100 && Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }
  function validatePeriod(p = {}) {
    if (!dateValid(p.start) || !dateValid(p.end)) return 'Declara fechas válidas (AAAA-MM-DD, años 2000–2100) para todo el archivo.';
    if (p.start > p.end) return 'El inicio no puede ser posterior al fin.';
    return '';
  }
  // Conversion needs a declared maturity window; ticket does not.
  function validateWindow(days) {
    const text = String(days === undefined || days === null ? '' : days).trim();
    if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > 365) return 'Declara la ventana de conversión en días (1–365) para mostrar la conversión de examen.';
    return '';
  }

  function importCSV(text) {
    const p = root.CSVLocal.read(text, { delimiter: 'auto' }), errors = p.errors.slice(), rows = [];
    if (errors.length) return { rows, errors };
    if (p.header.length !== HEADER.length || !HEADER.every(h => p.header.includes(h))) return { rows, errors: [{ line: 1, code: 'ESQUEMA', message: 'Usa exactamente ' + HEADER.join(',') + '; sin columnas adicionales. Separa columnas con coma (,) o punto y coma (;).' }] };
    const seen = new Set(), sums = { sales: 0, transactions: 0, exams: 0, converted: 0 };
    let fileCurrency = '';
    for (const r of p.records) {
      const v = Object.fromEntries(p.header.map((h, i) => [h, r.values[i].trim().normalize('NFC')]));
      const fail = (code, message) => errors.push({ line: r.line, code, message });
      if (!v.tienda || v.tienda.length > 100 || /[\x00-\x1f\x7f]/.test(v.tienda) || /^(total|todos|todas|all|\*)$/i.test(v.tienda)) { fail('TIENDA', 'Nombre de tienda obligatorio, de hasta 100 caracteres, sin controles ni subtotales.'); continue; }
      const storeKey = key(v.tienda);
      if (seen.has(storeKey)) { fail('DUPLICADO', 'Una sola fila por tienda.'); continue; }
      seen.add(storeKey);
      if (!currencyValid(v.moneda)) { fail('MONEDA', 'Usa un código de moneda ISO 4217 en mayúsculas, como MXN, COP, PEN, CLP o EUR.'); continue; }
      if (!fileCurrency) fileCurrency = v.moneda;
      else if (v.moneda !== fileCurrency) { fail('MONEDA', 'Un solo código de moneda por archivo (' + fileCurrency + '); no convierte ni mezcla monedas.'); continue; }
      if (!/^-?\d+$/.test(v.ventas_importe) || !Number.isSafeInteger(Number(v.ventas_importe))) { fail('IMPORTE', 'Ventas: entero seguro en unidades visibles, sin miles, decimales ni multiplicadores.'); continue; }
      if (!/^\d+$/.test(v.transacciones) || !Number.isSafeInteger(Number(v.transacciones))) { fail('TRANSACCIONES', 'Transacciones: entero no negativo obligatorio. Usa 0 si no hubo ventas.'); continue; }
      // Empty exam cells mean "not measured", which is different from zero exams.
      const examsEmpty = v.examenes === '', convertedEmpty = v.examenes_con_venta === '';
      if (examsEmpty !== convertedEmpty) { fail('EXAMENES', 'Deja vacías ambas columnas de exámenes (no medido) o completa las dos.'); continue; }
      let exams = null, converted = null;
      if (!examsEmpty) {
        if (!/^\d+$/.test(v.examenes) || !Number.isSafeInteger(Number(v.examenes)) || !/^\d+$/.test(v.examenes_con_venta) || !Number.isSafeInteger(Number(v.examenes_con_venta))) { fail('EXAMENES', 'Exámenes: enteros no negativos, sin decimales ni separadores.'); continue; }
        exams = Number(v.examenes); converted = Number(v.examenes_con_venta);
        if (converted > exams) { fail('CONVERSION', 'Exámenes con venta no puede superar los exámenes: deben ser parte de la misma cohorte.'); continue; }
      }
      sums.sales += Number(v.ventas_importe); sums.transactions += Number(v.transacciones);
      if (exams !== null) { sums.exams += exams; sums.converted += converted; }
      if (!Object.values(sums).every(Number.isSafeInteger)) { fail('RANGO', 'La suma excede la precisión entera admitida.'); continue; }
      rows.push({ store: v.tienda, storeKey, currency: v.moneda, sales: Number(v.ventas_importe), transactions: Number(v.transacciones), exams, converted });
    }
    return { rows: errors.length ? [] : rows, errors };
  }

  function select(rows, storeKey = ALL) { return rows.filter(r => storeKey === ALL || r.storeKey === storeKey).sort((a, b) => a.store.localeCompare(b.store, 'es')); }
  function ratio(numerator, denominator) { return denominator > 0 ? numerator / denominator : null; }
  function summarize(rows) {
    const s = { sales: 0, transactions: 0, exams: 0, converted: 0, measured: 0, unmeasured: 0 };
    for (const r of rows) {
      s.sales += r.sales; s.transactions += r.transactions;
      if (r.exams === null) s.unmeasured++; else { s.measured++; s.exams += r.exams; s.converted += r.converted; }
    }
    s.ticket = ratio(s.sales, s.transactions);
    s.conversion = s.measured ? ratio(s.converted, s.exams) : null;
    return s;
  }
  function totals(rows, storeKey = ALL) { return summarize(select(rows, storeKey)); }
  function storeMetrics(r) { return { ticket: ratio(r.sales, r.transactions), conversion: r.exams === null ? null : ratio(r.converted, r.exams) }; }

  // Numbers stay numeric so negative tickets are not treated as formula-like text on export.
  const fixed = (value, digits) => value === null ? 'N/D' : Number(value.toFixed(digits));
  function exportResults(rows, period, windowDays, storeKey = ALL) {
    const problem = validatePeriod(period); if (problem) throw new Error(problem);
    const selected = select(rows, storeKey); if (!selected.length) return null;
    const windowOk = !validateWindow(windowDays), currency = selected[0].currency;
    const h = ['nivel', 'tienda', 'moneda', 'desde', 'hasta', 'ventana_conversion_dias', 'ventas_importe', 'transacciones', 'ticket_promedio', 'examenes', 'examenes_con_venta', 'conversion_examen_pct', 'cobertura'];
    const line = (level, store, x, m) => [level, store, currency, period.start, period.end, windowOk ? String(Number(windowDays)) : '', x.sales, x.transactions, fixed(m.ticket, 2),
      x.exams === null ? '' : x.exams, x.converted === null ? '' : x.converted, windowOk && m.conversion !== null ? fixed(100 * m.conversion, 1) : 'N/D', COVERAGE];
    const t = summarize(selected);
    const totalExams = t.measured ? t : { exams: null, converted: null };
    return root.CSVLocal.exportCSV([h, line('TOTAL_SELECCION', '', { sales: t.sales, transactions: t.transactions, ...totalExams }, t), ...selected.map(r => line('TIENDA', r.store, r, storeMetrics(r)))]);
  }
  function exampleCSV() {
    return HEADER.join(',') + '\nTienda ficticia Centro,MXN,540000,180,150,96\nTienda ficticia Norte,MXN,312000,130,120,54\nTienda ficticia Sur,MXN,98000,40,,\n';
  }
  root.Store = { HEADER, ALL, TICKET_NOTE, CONVERSION_NOTE, COVERAGE, key, dateValid, validatePeriod, validateWindow, currencyValid, importCSV, select, totals, storeMetrics, exportResults, exampleCSV };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Store;
})(typeof globalThis !== 'undefined' ? globalThis : this);
