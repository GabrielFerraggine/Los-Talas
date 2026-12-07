const NS = 'http://www.w3.org/2000/svg';
const svg = document.getElementById('plano');
const capas = document.getElementById('capas');

//Funcion de las rectas diagonales del mapa (calcula la pendiente del dibujado)
//Recibe "y" ya escalada (x5/3) y devuelve un entero.
const dx = y => Math.round(167 + (y - 53) * (278 / 483));

// Líneas que delimitan las zonas A y B de los potreros 9 y 10.
const separacion9 = [[73,775],[125,775],[175,765],[200,775],[247,785]];
const separacion10 = [[247,674],[300,760],[400,760]];
const punteadas = [separacion9, separacion10];

/*
    n = numero potrero
    pts = vertices de cada potrero
    num = posicion donde aparece el numero en el mapa
    subs = posiciones de las letras
    ha = hectareas (ya se guarda en otro lado)
    destacado = es un borde extraño tambien deberia ser eliminado
*/
const lotes = [
  {n:5, pts:[[73,45],[167,53],[dx(225),225],[203,225],[203,200],[73,200]], num:[90,70], subs:[]},
  {n:6, pts:[[73,200],[203,200],[203,317],[73,317]], num:[90,217], subs:[]},
  {n:4, pts:[[203,225],[dx(225),225],[dx(317),317],[203,317]], num:[220,250], subs:[]},
  {n:7, pts:[[73,317],[203,317],[203,492],[73,492]], num:[90,350], subs:[]},
  {n:3, pts:[[203,317],[dx(317),317],[dx(492),492],[203,492]], num:[220,337], subs:[]},
  {n:8, pts:[[73,492],[247,492],[247,642],[73,642]], num:[90,508], subs:[]},
  {n:2, pts:[[247,492],[dx(492),492],[dx(642),642],[247,642]], num:[263,508], subs:[]},
  {
    n:9,
    pts:[[73,642],[247,642],[247,858],[73,858]],
    num:[100,658],
    subs:[['A',167,670],['B',167,825]],
    zonas:[
      {numero:'9A',pts:[[73,642],[247,642],...separacion9.slice().reverse()]},
      {numero:'9B',pts:[...separacion9,[247,858],[73,858]]}
    ]
  },
  {
    n:10,
    pts:[[247,642],[400,642],[400,858],[247,858]],
    num:[263,662],
    subs:[['A',325,703],['B',325,792]],
    zonas:[
      {numero:'10A',pts:[[247,642],[400,642],...separacion10.slice().reverse()]},
      {numero:'10B',pts:[...separacion10,[400,858],[247,858]]}
    ]
  },
  {n:1, pts:[[400,642],[dx(642),642],[dx(858),858],[400,858]], num:[417,662], subs:[]},
];
//Zonas rayadas(se construye hacia la derecha)
const rayados = [
  {pts:[[162,200],[203,195],[210,225],[173,228],[170, 217],[167, 218]], p:'cruz'},
  {pts:[[150,317],[165,317],[165,340],[150,340]], p:'diag'},
  {pts:[[190, 378], [203, 385], [203, 415], [190, 415], [187.5, 387]], p:'diag'},
  {pts:[[247,520],[290,520],[315,575],[315,585],[247,600]], p:'cruz'},
  {pts:[[400,675],[425,700],[450,780],[450,780], [430, 765], [400,755]], p:'diag'},
  {pts:[[247,620],[308,620],[308,642],[247,642]], p:'diag'},
  {pts:[[225, 625],[247,625],[247,642],[225,642]], p:'diag'},
  {pts:[[435,570],[460,565],[470,580],[435,585]], p:'cruz'},
  {pts:[[175,475], [203, 475], [203, 492], [165, 492]], p:'diag'}, 
];
//Manchas(desperdicio) -> esto seria util para las zonas de papa dinamicas
const manchas = [[120,563,13,25],[167,515,10,7],[123,737,12,8],[170,780,28,15]];
//Montes patron de X
const montes = [
  {pts:[[73, 75], [83, 75], [83, 200], [73, 200]]},
  {pts:[[160, 53], [168, 53], [176, 70], [150, 52]]},
  {pts:[[257, 210], [265, 225], [245, 225]]},
  {pts:[[308, 300],[318, 317], [505, 642], [485, 642], [490, 630],[413, 492], [400, 492], [400, 475], [310, 317], [295, 317]]},
  {pts:[[230, 510],[247, 510], [247, 550], [230, 550]]},
  {pts:[[90, 317], [150, 317], [150, 332], [90, 332]]},
  {pts:[[73, 848], [600, 848], [617, 835], [630, 858], [73, 858]]}, 
  {pts:[[73, 700], [83, 700], [83, 750], [73, 750]]},
  {pts:[[320, 642], [370, 642], [370, 652], [320, 652]]},
  {pts:[[400,710],[415, 710], [415, 785], [400, 785]]}
];

const mapaBase = {lotes, rayados, manchas, montes, punteadas, circulos:[], ovalos:[]};

function normalizarMapa(datos) {
  const puntoValido = punto =>
    Array.isArray(punto) && punto.length === 2 && punto.every(Number.isFinite);
  const poligonoValido = puntos =>
    Array.isArray(puntos) && puntos.length >= 3 && puntos.every(puntoValido);

  if (
    !datos ||
    !Array.isArray(datos.lotes) ||
    !Array.isArray(datos.rayados) ||
    !Array.isArray(datos.manchas) ||
    !Array.isArray(datos.montes) ||
    !Array.isArray(datos.punteadas) ||
    (datos.circulos !== undefined && (!Array.isArray(datos.circulos) ||
      datos.circulos.some(circulo =>
        !circulo ||
        ![circulo.cx, circulo.cy, circulo.r].every(Number.isFinite) ||
        circulo.r <= 0 ||
        !['diag', 'cruz', 'equis'].includes(circulo.p)
      ))) ||
    (datos.ovalos !== undefined && (!Array.isArray(datos.ovalos) ||
      datos.ovalos.some(ovalo =>
        !ovalo ||
        ![ovalo.cx, ovalo.cy, ovalo.rx, ovalo.ry].every(Number.isFinite) ||
        ovalo.rx <= 0 ||
        ovalo.ry <= 0 ||
        !['diag', 'cruz', 'equis'].includes(ovalo.p)
      ))) ||
    datos.lotes.some(lote =>
      !lote ||
      !Number.isInteger(lote.n) ||
      !poligonoValido(lote.pts) ||
      !Array.isArray(lote.num) ||
      lote.num.length !== 2 ||
      !lote.num.every(Number.isFinite) ||
      !Array.isArray(lote.subs) ||
      lote.subs.some(sub =>
        !Array.isArray(sub) ||
        sub.length !== 3 ||
        typeof sub[0] !== 'string' ||
        !sub.slice(1).every(Number.isFinite)
      ) ||
      (lote.zonas !== undefined &&
        (!Array.isArray(lote.zonas) || lote.zonas.some(zona =>
          !zona || typeof zona.numero !== 'string' || !poligonoValido(zona.pts)
        )))
    ) ||
    datos.rayados.some(zona => !zona || typeof zona.p !== 'string' || !poligonoValido(zona.pts)) ||
    datos.manchas.some(manchas => !Array.isArray(manchas) || manchas.length !== 4 || !manchas.every(Number.isFinite)) ||
    datos.montes.some(monte => !monte || !poligonoValido(monte.pts)) ||
    datos.punteadas.some(linea =>
      !Array.isArray(linea) || linea.length < 2 || !linea.every(puntoValido)
    )
  ) {
    throw new Error("Los datos del mapa no tienen un formato válido.");
  }

  const mapaNormalizado = {
    ...JSON.parse(JSON.stringify(datos)),
    circulos: datos.circulos || [],
    ovalos: datos.ovalos || []
  };
  mapaNormalizado.lotes.forEach(lote => {
    if (lote.zonas && lote.zonas.length <= 1) {
      lote.subs = [];
    }
  });
  return mapaNormalizado;
}

function crearMapaPorDefecto() {
  return normalizarMapa(mapaBase);
}
/*
  La funcion crea los elementos del SVG
  t = tipo de SVG
  a = atributos del elemento
  p = padre donde va a ser añadido (por defecto el grupo "mapa", que centra todo)
*/
const el = (t, a, p=mapa) => {
  const e = document.createElementNS(NS, t);
  for (const k in a) {
    e.setAttribute(k, a[k]);
  }
  p.appendChild(e);
  return e;
};

//Grupo raiz: centra el mapa dentro del viewBox 830x1120 (margen alrededor)
const mapa = el('g', {transform:'translate(69,87)'}, capas);

// Convierte coordenadas en texto que luego es interpretado para formar un poligono
const P = pts => pts.map(q => q.join(',')).join(' ');
/*
  s = texto para mostrar
  x, y = coordenadas
  c = CSS
  extra = parametros adicionales
*/
const txt = (s, x, y, c, extra={}, p=mapa) => {
  const t = el('text', {x, y, class:c, ...extra}, p);
  t.textContent = s;
  return t;
};

const capaLotes = el('g', {}, mapa);
const capaZonasExcluidas = el('g', {id:'zonas-excluidas'}, mapa);
const capaEtiquetasLotes = el('g', {}, mapa);
let poligonosLotes = [];
let mapaRenderizado = crearMapaPorDefecto();

function redibujarZonasExcluidas() {
  capaZonasExcluidas.replaceChildren();
  mapaRenderizado.rayados.forEach((r, indice) => el('polygon', {points:P(r.pts), fill:`url(#${r.p})`, stroke:'#e8e6dc', 'stroke-width':0.5, 'data-element-type':'rayado', 'data-element-index':indice}, capaZonasExcluidas));
  mapaRenderizado.manchas.forEach(([x,y,rx,ry], indice) => el('ellipse', {cx:x, cy:y, rx, ry, fill:'url(#diag)', stroke:'#e8e6dc', 'stroke-width':0.5, 'data-element-type':'mancha', 'data-element-index':indice}, capaZonasExcluidas));
  mapaRenderizado.circulos.forEach((circulo, indice) => el('circle', {
    cx:circulo.cx,
    cy:circulo.cy,
    r:circulo.r,
    fill:`url(#${circulo.p})`,
    stroke:'#e8e6dc',
    'stroke-width':0.5,
    'data-element-type':'circulo',
    'data-element-index':indice
  }, capaZonasExcluidas));
  mapaRenderizado.ovalos.forEach((ovalo, indice) => el('ellipse', {
    cx:ovalo.cx,
    cy:ovalo.cy,
    rx:ovalo.rx,
    ry:ovalo.ry,
    fill:`url(#${ovalo.p})`,
    stroke:'#e8e6dc',
    'stroke-width':0.5,
    'data-element-type':'ovalo',
    'data-element-index':indice
  }, capaZonasExcluidas));
  mapaRenderizado.montes.forEach((m, indice) => el('polygon', {points:P(m.pts), fill:'url(#equis)', stroke:'#e8e6dc', 'stroke-width':0.5, 'data-element-type':'monte', 'data-element-index':indice}, capaZonasExcluidas));
  mapaRenderizado.punteadas.forEach((l, indice) => {
    const points = P(l);
    el('polyline', {points, fill:'none', stroke:'var(--paper)', 'stroke-width':2.5, 'data-element-type':'punteada', 'data-element-index':indice}, capaZonasExcluidas);
    el('polyline', {points, class:'dash', 'data-element-type':'punteada', 'data-element-index':indice}, capaZonasExcluidas);
  });
}

function renderizarMapa(datosMapa) {
  mapaRenderizado = normalizarMapa(datosMapa);
  capaLotes.replaceChildren();
  capaEtiquetasLotes.replaceChildren();
  poligonosLotes = [];

  mapaRenderizado.lotes.forEach((lote, indiceLote) => {
    const zonas = lote.zonas || [{numero:String(lote.n), pts:lote.pts}];
    zonas.forEach((zona, indiceZona) => {
      const poly = el('polygon', {
        points:P(zona.pts),
        class:'lote',
        'data-potrero':zona.numero,
        'data-element-type':'potrero',
        'data-element-index':indiceLote,
        'data-section-index':indiceZona,
        stroke:'var(--ink)',
        'stroke-width':1
      }, capaLotes);
      poligonosLotes.push(poly);
    });
  });
  redibujarZonasExcluidas();
  mapaRenderizado.lotes.forEach((lote, indiceLote) => {
    txt(lote.n, lote.num[0], lote.num[1] + 8, 'numero', {}, capaEtiquetasLotes);
    const etiquetasSubseccion = lote.zonas?.length === 1 ? [] : lote.subs;
    etiquetasSubseccion.forEach(([s,x,y], indiceSub) => txt(s, x, y, 'subdivision', {
      'data-element-type':'subdivision',
      'data-lot-index':indiceLote,
      'data-sub-index':indiceSub
    }, capaEtiquetasLotes));
  });
}

renderizarMapa(mapaRenderizado);

function obtenerMapaRenderizado() {
  return normalizarMapa(mapaRenderizado);
}

function obtenerCoordenadasMapa(evento) {
  const punto = svg.createSVGPoint();
  punto.x = evento.clientX;
  punto.y = evento.clientY;
  const transformacion = mapa.getScreenCTM();
  if (!transformacion) {
    throw new Error("No se pudieron calcular las coordenadas del mapa.");
  }
  const coordenadas = punto.matrixTransform(transformacion.inverse());
  return [coordenadas.x, coordenadas.y];
}

function enfocarPotrero(numero) {
  const lote = mapaRenderizado.lotes.find(item =>
    String(item.n) === String(numero) ||
    (item.zonas || []).some(zona => zona.numero === String(numero))
  );
  if (!lote) {
    throw new Error(`No se encontró la geometría del potrero "${numero}".`);
  }
  const poligonos = lote.zonas
    ? lote.zonas.filter(zona => zona.numero === String(numero)).map(zona => zona.pts)
    : [lote.pts];
  if (poligonos.length === 0) {
    throw new Error(`No se encontró la sección "${numero}" en el mapa.`);
  }
  const puntos = poligonos.flat();
  const xs = puntos.map(punto => punto[0]);
  const ys = puntos.map(punto => punto[1]);
  const margen = 24;
  const x = Math.min(...xs) - margen + 69;
  const y = Math.min(...ys) - margen + 87;
  const ancho = Math.max(...xs) - Math.min(...xs) + margen * 2;
  const alto = Math.max(...ys) - Math.min(...ys) + margen * 2;
  svg.setAttribute('viewBox', `${x} ${y} ${ancho} ${alto}`);
}

function restaurarZoomMapa() {
  svg.setAttribute('viewBox', '0 0 830 1130');
}

//Calle Antorena de Fallo
el('line', {x1:167, y1:53, x2:dx(858), y2:858, stroke:'var(--ink)', 'stroke-width':1.5});
el('line', {x1:177, y1:53, x2:dx(858)+10, y2:858, stroke:'var(--ink)', 'stroke-width':1.5});
//Ruta 74
el('line', {x1:-100, y1:24, x2:308, y2:58, stroke:'var(--ink)', 'stroke-width':1.5});
el('line', {x1:-100, y1:30, x2:308, y2:64, stroke:'var(--ink)', 'stroke-width':1.5});
txt('←  a B.Juarez', -50, 10, 'camino', {'font-weight':'bold', style:'font-style:normal'});
txt('a Tandil →', 275, 40, 'camino', {'font-weight':'bold', style:'font-style:normal'});
//Anchorena de Luro
el('line', {x1:67, y1:863, x2:1100, y2:863, stroke:'var(--ink)', 'stroke-width':1.5});
el('line', {x1:72, y1:868, x2:1100, y2:868, stroke:'var(--ink)', 'stroke-width':1.5});
el('line', {x1:67, y1:863, x2:67, y2:900, stroke:'var(--ink)', 'stroke-width':1.5});
el('line', {x1:72, y1:868, x2:72, y2:905, stroke:'var(--ink)', 'stroke-width':1.5});
el('line', {x1:-100, y1:900, x2:67, y2:900, stroke:'var(--ink)', 'stroke-width':1.5});
el('line', {x1:-100, y1:905, x2:72, y2:905, stroke:'var(--ink)', 'stroke-width':1.5});
txt('← a Barker', -65, 925, 'camino', {'font-weight':'bold', style:'font-style:normal'});
txt('a Est.Azucena →', 600, 915, 'camino', {'font-weight':'bold', style:'font-style:normal'});
//Linea de tren
el('line', {x1:-100, y1:882, x2:1100, y2:882, stroke:'var(--ink)', 'stroke-width':1.5});
el('line', {x1:-100, y1:890, x2:1100, y2:890, stroke:'var(--ink)', 'stroke-width':1.5});
for (let x = -97; x < 1100; x += 10) {
    el('line', {x1:x, y1:878, x2:x, y2:893, stroke:'var(--ink)', 'stroke-width':1
})};
//Nombres con rotaciones
txt('Anchorena de Fallo', 0, 0, 'camino', {transform:'translate(417,358) rotate(60)'});
txt('Anchorena de Luro', 275, 913, 'camino');
txt('A.I.M.', 0, 0, 'camino', {transform:'translate(55,475) rotate(-90)', fill:'var(--green)'});
//Flecha al norte
const n = el('g', {transform:'translate(583,158) rotate(45)'});
el('line', {x1:0, y1:50, x2:0, y2:-50, stroke:'var(--muted)', 'stroke-width':5}, n);
el('polygon', {points:'-23,-43 0,-80 23,-43', fill:'var(--muted)'}, n);
txt('N', 500, 267, 'numero', {style:'font:bold 26px Georgia,serif'});