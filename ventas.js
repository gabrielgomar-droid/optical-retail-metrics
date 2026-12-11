(function(root){
  'use strict';
  const HEADER=Object.freeze(['pais','moneda','importe']), LEGACY_HEADER=Object.freeze(['pais','moneda','importe_eur']), MISSING='__sin_pais__', ALL='*';
  // Legacy files keep the source measure name; new files use a neutral label.
  const MEASURE='Ventas', LEGACY_MEASURE='SNS EUR TY', PRECISION='Importes visibles en la moneda del archivo, redondeados a unidad; centavos subyacentes no comprobados.', COVERAGE='Completitud y última fecha real por país no acreditadas. Refresco no equivale a carga completa.';
  const key=s=>s.trim().normalize('NFC').replace(/\s+/g,' ').toLocaleLowerCase('es');
  function dateValid(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return false;const y=Number(s.slice(0,4)),d=new Date(s+'T00:00:00Z');return y>=2000&&y<=2100&&Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;}
  function validatePeriod(p={}){if(!dateValid(p.start)||!dateValid(p.end))return 'Declara fechas válidas (AAAA-MM-DD, años 2000–2100) para todo el agregado.';if(p.start>p.end)return 'El inicio no puede ser posterior al fin.';if(p.start.slice(0,4)!==p.end.slice(0,4))return 'Usa un archivo de un único año; no se combinan años en este módulo.';return '';}
  const KNOWN=typeof Intl!=='undefined'&&typeof Intl.supportedValuesOf==='function'?new Set(Intl.supportedValuesOf('currency')):null;
  function currencyValid(c){return /^[A-Z]{3}$/.test(c)&&(!KNOWN||KNOWN.has(c));}
  function importCSV(text){
    const p=root.CSVLocal.read(text,{delimiter:'auto'}),errors=p.errors.slice(),rows=[];if(errors.length)return{rows,errors};
    const legacy=p.header.length===3&&LEGACY_HEADER.every(h=>p.header.includes(h)),current=p.header.length===3&&HEADER.every(h=>p.header.includes(h));
    if(!legacy&&!current)return{rows,errors:[{line:1,code:'ESQUEMA',message:'Usa exactamente pais,moneda,importe (o el formato anterior pais,moneda,importe_eur); sin columnas adicionales. Separa columnas con coma (,) o punto y coma (;).'}]};
    const amountField=legacy?'importe_eur':'importe',measure=legacy?LEGACY_MEASURE:MEASURE;
    const seen=new Set();let sum=0,fileCurrency='';
    for(const r of p.records){const v=Object.fromEntries(p.header.map((h,i)=>[h,r.values[i].trim().normalize('NFC')]));const fail=(code,message)=>errors.push({line:r.line,code,message});
      if(v.pais.length>100||/[\x00-\x1f\x7f]/.test(v.pais)||/^(total|todos|all|\*|__sin_pais__)$/i.test(v.pais)){fail('PAIS','País inválido o subtotal. Para país no asignado usa celda vacía.');continue;}
      if(legacy&&v.moneda!=='EUR'){fail('MONEDA','La columna importe_eur solo admite EUR. Para otra moneda usa la columna importe.');continue;}
      if(!currencyValid(v.moneda)){fail('MONEDA','Usa un código de moneda ISO 4217 en mayúsculas, como MXN, COP, PEN, CLP o EUR.');continue;}
      if(!fileCurrency)fileCurrency=v.moneda;else if(v.moneda!==fileCurrency){fail('MONEDA','Un solo código de moneda por archivo ('+fileCurrency+'); no convierte ni mezcla monedas.');continue;}
      if(!/^-?\d+$/.test(v[amountField])||!Number.isSafeInteger(Number(v[amountField]))){fail('IMPORTE','Usa un entero seguro en unidades visibles de la moneda, sin miles, decimales ni multiplicadores.');continue;}
      const countryKey=v.pais?key(v.pais):MISSING;if(seen.has(countryKey)){fail('DUPLICADO','Una sola fila por país, incluido el grupo sin país.');continue;}seen.add(countryKey);
      sum+=Number(v[amountField]);if(!Number.isSafeInteger(sum)){fail('RANGO','La suma excede la precisión entera admitida.');continue;}
      rows.push({country:v.pais,countryKey,amount:Number(v[amountField]),currency:v.moneda,measure});
    }return{rows:errors.length?[]:rows,errors};
  }
  function currencyOf(rows){return rows.length?rows[0].currency:'';}
  function measureOf(rows){return rows.length&&rows[0].measure?rows[0].measure:MEASURE;}
  function label(r){return r.country||'Sin país asignado';}
  function select(rows,countryKey=ALL){return rows.filter(r=>countryKey===ALL||r.countryKey===countryKey).sort((a,b)=>label(a).localeCompare(label(b),'es'));}
  function total(rows,countryKey=ALL){const c=currencyOf(rows);return select(rows,countryKey).reduce((s,r)=>{if(r.currency!==c||!Number.isSafeInteger(r.amount)||!Number.isSafeInteger(s+r.amount))throw new Error('Total inválido, con monedas mezcladas o fuera de precisión.');return s+r.amount;},0);}
  function exportResults(rows,period,countryKey=ALL,origin='declarado'){if(validatePeriod(period))throw new Error(validatePeriod(period));if(!['declarado','consulta_nativa_filtros_replicados'].includes(origin))throw new Error('Origen no admitido.');const selected=select(rows,countryKey);if(!selected.length)return null;
    const h=['nivel','pais','estado_pais','moneda','medida','desde','hasta','importe','precision','cobertura','origen_declarado'],currency=currencyOf(rows),measure=measureOf(rows);
    const line=(level,country,state,n)=>[level,country,state,currency,measure,period.start,period.end,n,PRECISION,COVERAGE,origin];
    return root.CSVLocal.exportCSV([h,line('TOTAL_SELECCION','','',total(rows,countryKey)),...selected.map(r=>line('PAIS',r.country,r.country?'informado':'sin_asignar',r.amount))]);
  }
  function exampleCSV(){return HEADER.join(',')+'\nPaís ficticio A,EUR,1200\nPaís ficticio B,EUR,800\n,EUR,25\n';}
  root.Sales={HEADER,LEGACY_HEADER,MISSING,ALL,MEASURE,LEGACY_MEASURE,PRECISION,COVERAGE,key,label,dateValid,validatePeriod,currencyValid,currencyOf,measureOf,importCSV,select,total,exportResults,exampleCSV};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.Sales;
})(typeof globalThis!=='undefined'?globalThis:this);
