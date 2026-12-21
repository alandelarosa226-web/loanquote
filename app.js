$(function () { // Se ejecuta cuando el HTML terminó de cargar

  // ===== Utilidades =====
  const $f = id => $('#' + id); // Atajo: obtiene un elemento por su id
  const num = id => parseFloat($f(id).val()) || 0; // Lee un número del campo (0 si está vacío)
  const esc = t => $('<div>').text(t).html(); // Escapa texto para evitar inyectar HTML
  const money = v => $f('moneda').val() + ' ' + (Math.abs(v) < 0.005 ? 0 : v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); // Formato "DOP 1,000.00"; evita mostrar -0.00
  const p2 = n => String(n).padStart(2, '0'); // Rellena con cero a la izquierda (5 -> 05)
  const fi = s => s.split('-').reverse().join('/'); // Convierte aaaa-mm-dd a dd/mm/aaaa
  const fecha = (f, k) => { // Suma k meses a la fecha f (aaaa-mm-dd)
    const [y, m, d] = f.split('-').map(Number); // Separa año, mes y día
    const t = new Date(y, m - 1 + k, 1); // Primer día del mes destino
    t.setDate(Math.min(d, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate())); // Usa el día original o el último día del mes
    return p2(t.getDate()) + '/' + p2(t.getMonth() + 1) + '/' + t.getFullYear(); // Devuelve dd/mm/aaaa
  };

  // ===== Cálculo del préstamo =====
  function calcular() { // Devuelve todos los valores y las filas de la tabla
    const monto = num('monto'), ini = num('inicial'), com = num('comision'), tasa = num('tasa'); // Lee montos y tasa
    const plazo = Number($f('plazo').val()), amort = $f('amort').val(); // Lee plazo y tipo de amortización
    const pct = $f('seguroChk').is(':checked') ? num('seguroPct') : 0; // % de seguro (0 si no aplica)
    const sumar = $f('formaCom').val() === 'sumar'; // true si la comisión se suma al monto
    const fin = monto - ini; // Monto financiado = solicitado - pago inicial
    const base = fin + (sumar ? com : 0); // Monto base = financiado (+ comisión si se suma)
    const tm = tasa / 12 / 100; // Tasa mensual
    const r = { monto, ini, com, fin, base, tasa, tm, plazo, pct, sumar, filas: [], t: { cap: 0, int: 0, seg: 0, ext: 0, cuo: 0 } }; // Objeto resultado
    if (!(fin > 0) || !Number.isInteger(plazo) || plazo < 1 || plazo > 360 || !$f('fPrimer').val()) return r; // Si faltan datos, no hay tabla
    const ext = {}; // Pagos extraordinarios sumados por mes
    $('.extra').each(function () { // Recorre cada fila de pago extraordinario
      const m = parseInt($(this).find('.e-mes').val()), v = parseFloat($(this).find('.e-monto').val()); // Mes y monto de la fila
      if (m > 0 && v > 0) ext[m] = (ext[m] || 0) + v; // Suma los pagos del mismo mes
    });
    const cuotaFija = tm === 0 ? base / plazo : base * tm / (1 - Math.pow(1 + tm, -plazo)); // Cuota base para "Cuota fija"
    let bal = base; // Balance pendiente, empieza con el monto base
    for (let i = 1; i <= plazo && bal > 0; i++) { // Un mes por vuelta; termina si el balance llega a 0
      const inter = bal * tm, seg = bal * pct / 100; // Interés y seguro sobre el balance inicial
      let cap = amort === 'fija' ? cuotaFija - inter : base / plazo; // Capital: cuota fija menos interés, o capital fijo
      if (cap > bal || i === plazo) cap = bal; // El capital no pasa del balance; la última cuota salda todo
      const cb = cap + inter; // Cuota base = capital + interés
      const ex = Math.min(ext[i] || 0, bal - cap); // Pago extra limitado a lo que falta por pagar
      const nuevo = bal - cap - ex; // Balance después de cuota y pago extra
      const bf = nuevo < 0.005 ? 0 : nuevo; // Nunca negativo (corrige redondeo)
      r.filas.push({ i, f: fecha($f('fPrimer').val(), i - 1), bi: bal, cb, cap, inter, seg, ex, ct: cb + seg, bf }); // Guarda la fila de la tabla
      r.t.cap += cap; r.t.int += inter; r.t.seg += seg; r.t.ext += ex; r.t.cuo += cb + seg; // Acumula los totales
      bal = bf; // El balance final es el inicial del mes siguiente
    }
    const t = r.t, ing = num('sIngreso'); // Atajos para totales e ingreso
    t.gen = t.cuo + (sumar ? 0 : com); // Total general = cuotas + comisión como cargo inicial
    t.ratio = ing > 0 ? r.filas[0].ct / ing * 100 : 0; // Relación cuota / ingreso
    t.niv = ing <= 0 ? '—' : t.ratio <= 30 ? 'Nivel saludable' : t.ratio <= 50 ? 'Nivel de riesgo medio' : 'Nivel de riesgo alto'; // Nivel de endeudamiento
    return r; // Devuelve el resultado completo
  }

  // ===== Presentación =====
  const HEAD = '<thead class="table-dark"><tr><th>#</th><th>Fecha de pago</th><th>Balance inicial</th><th>Cuota base</th><th>Capital</th><th>Interés</th><th>Seguro</th><th>Pago extraordinario</th><th>Cuota total</th><th>Balance final</th></tr></thead>'; // Encabezado de la tabla
  const filas = r => r.filas.map(x => '<tr>' + [x.i, x.f, money(x.bi), money(x.cb), money(x.cap), money(x.inter), money(x.seg), money(x.ex), money(x.ct), money(x.bf)].map(c => `<td>${c}</td>`).join('') + '</tr>').join(''); // Una <tr> por cuota
  const cols = p => '<div class="row">' + p.map(([k, v]) => `<div class="col-md-4 col-6 mb-1"><b>${k}:</b> ${v}</div>`).join('') + '</div>'; // Pares etiqueta/valor en columnas
  const bloque = (t, p) => `<h5 class="mt-4 border-bottom pb-1">${t}</h5>` + cols(p); // Título + columnas

  function resumen(r) { // Lista del resumen de cálculos
    const t = r.t, n = r.filas.length; // Totales y cantidad de cuotas
    return [['Monto solicitado', money(r.monto)], ['Pago inicial', money(r.ini)], ['Comisión administrativa', money(r.com)], ['Monto financiado', money(Math.max(0, r.fin))], ['Monto base del préstamo', money(n ? r.base : 0)], ['Tasa de interés anual', r.tasa.toFixed(2) + '%'], ['Tasa de interés mensual', r.tm.toFixed(6)], ['Plazo en meses', r.plazo || 0], ['Cantidad de cuotas generadas', n], ['Cuota estimada inicial', money(n ? r.filas[0].ct : 0)], ['Total capital pagado', money(t.cap)], ['Total intereses', money(t.int)], ['Total seguro', money(t.seg)], ['Total pagos extraordinarios aplicados', money(t.ext)], ['Total cuotas pagadas', money(t.cuo)], ['Total general a pagar', money(t.gen || 0)], ['Fecha estimada de finalización', n ? r.filas[n - 1].f : '—'], ['Relación cuota / ingreso', (t.ratio || 0).toFixed(2) + '%'], ['Nivel de endeudamiento', t.niv || '—']]; // Cada par es [etiqueta, valor]
  }

  function actualizar() { // Recalcula y repinta todo
    const r = calcular(); // Calcula con los valores actuales
    $f('financiado').val(Math.max(0, r.fin).toFixed(2)); // Muestra el monto financiado
    $f('resumen').html(cols(resumen(r)).replace(/^<div class="row">|<\/div>$/g, '')); // Pinta el resumen (sin el contenedor row duplicado)
    $f('tabla').html(HEAD + '<tbody>' + filas(r) + '</tbody>'); // Pinta la tabla de amortización
  }

  // ===== Eventos =====
  $f('frm').on('submit', e => e.preventDefault()); // Evita que Enter envíe el formulario
  $f('frm').on('input change', 'input,select', function () { // Cualquier cambio en un campo (incluye los dinámicos)
    $(this).removeClass('is-invalid'); // Quita el error del campo que se corrige
    actualizar(); // Recalcula resumen y tabla
  });
  $f('seguroChk').on('change', function () { // Al marcar/desmarcar "Aplicar seguro"
    $f('seguroPct').prop('disabled', !this.checked); // Habilita o deshabilita el porcentaje
    if (!this.checked) $f('seguroPct').val('').removeClass('is-invalid'); // Si se desmarca, lo limpia
  });
  $f('btnAgregar').on('click', function () { // Agregar pago extraordinario
    $f('extras').append('<div class="row g-2 mb-2 extra"><div class="col-md-2"><input type="number" class="form-control e-mes" placeholder="Mes"><div class="invalid-feedback"></div></div><div class="col-md-3"><input type="number" step="any" class="form-control e-monto" placeholder="Monto"><div class="invalid-feedback"></div></div><div class="col-md-5"><input class="form-control e-desc" placeholder="Descripción"></div><div class="col-md-2"><button type="button" class="btn btn-outline-danger w-100 e-del">Eliminar</button></div></div>'); // Añade una fila nueva
  });
  $f('extras').on('click', '.e-del', function () { // Eliminar pago extraordinario (evento delegado)
    $(this).closest('.extra').remove(); // Quita la fila
    actualizar(); // Recalcula sin ese pago
  });

  // ===== Validaciones =====
  function validar() { // Devuelve true si todo es válido
    let ok = true; // Pasa a false si hay algún error
    $('.is-invalid').removeClass('is-invalid'); // Limpia errores anteriores
    const err = ($c, m) => { ok = false; $c.addClass('is-invalid').next('.invalid-feedback').text(m); }; // Marca el campo y muestra el mensaje debajo
    const chk = (id, mal, m) => { if (mal && !$f(id).hasClass('is-invalid')) err($f(id), m); }; // Error solo si el campo no tiene otro ya
    const val = id => $f(id).val().trim(); // Valor sin espacios sobrantes
    const req = ['eNombre', 'eRnc', 'eTel', 'eCorreo', 'eDir', 'sNombre', 'sId', 'sTel', 'sCorreo', 'sDir', 'sIngreso', 'numero', 'fCot', 'fVen', 'monto', 'tasa', 'plazo', 'fPrimer']; // Campos requeridos
    const msg = { eNombre: 'Debe ingresar el nombre de la entidad financiera.', sNombre: 'Debe ingresar el nombre del solicitante.' }; // Mensajes específicos
    req.forEach(id => chk(id, !val(id), msg[id] || 'Este campo es requerido.')); // Revisa que no estén vacíos
    const mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/, M = 'Debe ingresar un correo electrónico válido.'; // Formato de correo y su mensaje
    chk('eCorreo', !mail.test(val('eCorreo')), M); // Correo de la entidad
    chk('sCorreo', !mail.test(val('sCorreo')), M); // Correo del solicitante
    if (val('eLogo')) { // El logo es opcional: solo se valida si se escribió
      let mal = false; // Asume URL válida
      try { mal = !/^https?:$/.test(new URL(val('eLogo')).protocol); } catch (e) { mal = true; } // new URL falla si el formato es inválido
      chk('eLogo', mal, 'Debe ingresar una URL de logo válida.'); // Muestra el error si es inválida
    }
    chk('sIngreso', num('sIngreso') <= 0, 'El ingreso mensual debe ser mayor que cero.'); // Ingreso > 0
    chk('fVen', val('fVen') < val('fCot'), 'La fecha de vencimiento debe ser igual o mayor que la fecha de cotización.'); // Vencimiento >= cotización
    chk('fPrimer', val('fPrimer') < val('fCot'), 'La fecha del primer pago debe ser igual o mayor que la fecha de cotización.'); // Primer pago >= cotización
    chk('monto', num('monto') <= 0, 'El monto solicitado debe ser mayor que cero.'); // Monto > 0
    chk('inicial', num('inicial') < 0, 'El pago inicial no puede ser menor que cero.'); // Pago inicial >= 0
    chk('inicial', num('monto') > 0 && num('inicial') >= num('monto'), 'El pago inicial debe ser menor que el monto solicitado.'); // Pago inicial < monto
    chk('tasa', num('tasa') < 0 || num('tasa') > 100, 'La tasa de interés anual debe estar entre 0 y 100.'); // Tasa entre 0 y 100
    const plazo = val('plazo'); // Plazo como texto
    chk('plazo', !/^\d+$/.test(plazo) || +plazo < 1 || +plazo > 360, 'El plazo en meses debe ser un número entero mayor que cero y menor o igual que 360.'); // Entero entre 1 y 360
    chk('comision', num('comision') < 0, 'La comisión administrativa no puede ser menor que cero.'); // Comisión >= 0
    if ($f('seguroChk').is(':checked')) { // Solo si se aplica seguro
      chk('seguroPct', !val('seguroPct'), 'Debe ingresar el porcentaje de seguro mensual.'); // Es requerido
      chk('seguroPct', num('seguroPct') < 0 || num('seguroPct') > 100, 'El porcentaje de seguro mensual debe estar entre 0 y 100.'); // Entre 0 y 100
    }
    $('.extra').each(function () { // Valida cada pago extraordinario
      const $m = $(this).find('.e-mes'), $v = $(this).find('.e-monto'), mes = +$m.val(); // Campos de la fila y mes numérico
      if (!Number.isInteger(mes) || mes < 1 || mes > (+plazo || 360)) err($m, 'El mes del pago extraordinario debe estar dentro del plazo del préstamo.'); // Mes entero dentro del plazo
      if (!(parseFloat($v.val()) > 0)) err($v, 'El monto del pago extraordinario debe ser mayor que cero.'); // Monto > 0
    });
    if (ok && !calcular().filas.length) err($f('monto'), 'No se pudo generar la tabla de amortización.'); // Debe existir al menos una fila
    return ok; // Resultado de la validación
  }

  // ===== Generar cotización =====
  $f('btnGenerar').on('click', function () { // Al presionar "Generar cotización"
    if (!validar()) { $('.is-invalid').first().focus(); return; } // Si hay errores, no genera y enfoca el primero
    const r = calcular(), t = r.t, n = r.filas.length; // Resultado, totales y cantidad de cuotas
    const v = id => esc($f(id).val().trim()); // Valor escapado de un campo
    const s = id => esc($f(id).find(':selected').text()); // Texto de la opción seleccionada
    const logo = v('eLogo') ? `<img src="${v('eLogo')}" alt="Logo" height="64" class="me-3" onerror="this.remove()">` : ''; // Logo solo si hay URL
    const html = // Arma todo el HTML de la cotización
      `<div class="d-flex align-items-center">${logo}<div><h3 class="mb-0">${v('eNombre')}</h3>RNC: ${v('eRnc')} | Tel: ${v('eTel')}<br>${v('eCorreo')} | ${v('eDir')}</div></div>` + // Encabezado
      bloque('Datos del solicitante', [['Nombre', v('sNombre')], ['Identificación', v('sId')], ['Teléfono', v('sTel')], ['Correo', v('sCorreo')], ['Dirección', v('sDir')], ['Ingreso mensual', money(num('sIngreso'))]]) + // Solicitante
      bloque('Datos de la cotización', [['Número', v('numero')], ['Tipo de préstamo', s('tipo')], ['Fecha de cotización', fi(v('fCot'))], ['Fecha de vencimiento', fi(v('fVen'))], ['Estado', s('estado')], ['Moneda', s('moneda')]]) + // Cotización
      bloque('Condiciones financieras', [['Monto solicitado', money(r.monto)], ['Pago inicial', money(r.ini)], ['Monto financiado', money(r.fin)], ['Monto base', money(r.base)], ['Tasa anual', r.tasa.toFixed(2) + '%'], ['Tasa mensual', r.tm.toFixed(6)], ['Plazo', r.plazo + ' meses'], ['Fecha del primer pago', fi(v('fPrimer'))], ['Tipo de amortización', s('amort')]]) + // Condiciones
      bloque('Cargos adicionales', [['Aplica seguro', r.pct > 0 || $f('seguroChk').is(':checked') ? 'Sí' : 'No'], ['Porcentaje de seguro', r.pct + '%'], ['Comisión administrativa', money(r.com)], ['Forma de aplicar comisión', s('formaCom')]]) + // Cargos
      bloque('Resumen financiero', [['Primera cuota', money(r.filas[0].ct)], ['Total capital', money(t.cap)], ['Total intereses', money(t.int)], ['Total seguro', money(t.seg)], ['Pagos extraordinarios aplicados', money(t.ext)], ['Total general a pagar', money(t.gen)], ['Fecha final', r.filas[n - 1].f], ['Nivel de endeudamiento', t.niv + ' (' + t.ratio.toFixed(2) + '%)']]) + // Resumen
      `<h5 class="mt-4 border-bottom pb-1">Tabla de amortización</h5><div class="table-responsive"><table class="table table-sm table-striped">${HEAD}<tbody>${filas(r)}</tbody></table></div>` + // Tabla
      `<p class="text-muted small mb-0">Generada el ${new Date().toLocaleString('es-DO')}</p>`; // Pie con fecha y hora exactas
    $f('cotizacion').empty().html(html); // Limpia la cotización anterior y pone la nueva
    $f('secCot').removeClass('d-none'); // Muestra la sección
    $f('frm')[0].reset(); // Reinicia campos, selects y checkbox
    $f('extras').empty(); // Vacía los pagos extraordinarios
    $f('seguroPct').prop('disabled', true); // Deja el % de seguro vacío y deshabilitado
    $('.is-invalid').removeClass('is-invalid'); // Quita mensajes de error
    actualizar(); // Resumen y tabla vuelven a cero
    $f('secCot')[0].scrollIntoView({ behavior: 'smooth' }); // Baja hasta la cotización
  });

  actualizar(); // Pinta resumen y tabla al cargar la página
});
