class EditorMapa {
    #svg;
    #datos;
    #modo = "seleccionar";
    #potrero = "";
    #objetivo = {tipo:"potrero", numero:""};
    #puntosDibujo = [];
    #division = null;
    #onChange;
    #onBeforeChange;
    #onSeleccion;
    #onDivision;
    #onActionComplete;
    #onCoordenadasChange;
    #capaPuntos;
    #arrastre = null;
    #mostrarPuntosColores = true;
    #coloresPuntos = new WeakMap();

    constructor({svg, datos, onChange, onBeforeChange, onSeleccion, onDivision, onActionComplete, onCoordenadasChange}) {
        this.#svg = svg;
        this.#datos = normalizarMapa(datos);
        this.#onChange = onChange;
        this.#onBeforeChange = onBeforeChange;
        this.#onSeleccion = onSeleccion;
        this.#onDivision = onDivision;
        this.#onActionComplete = onActionComplete;
        this.#onCoordenadasChange = onCoordenadasChange;
        this.#capaPuntos = document.createElementNS("http://www.w3.org/2000/svg", "g");
        this.#capaPuntos.classList.add("puntos-edicion");
        mapa.appendChild(this.#capaPuntos);
        this.#svg.addEventListener("click", this.#click);
        this.#svg.addEventListener("pointerdown", this.#iniciarArrastreEtiqueta);
        window.addEventListener("pointermove", this.#moverPunto);
        window.addEventListener("pointerup", this.#soltarPunto);
        this.#renderizarPuntos();
    }

    #click = async evento => {
        if (evento.target.closest(".punto-edicion")) {
            return;
        }
        if (
            this.#modo === "seleccionar" &&
            evento.target.closest('[data-element-type="subdivision"]')
        ) {
            return;
        }
        const potreroEnMapa = evento.target.closest("[data-potrero]")?.dataset.potrero;
        if (this.#modo === "seleccionar") {
            const elemento = evento.target.closest("[data-element-type][data-element-index]");
            if (elemento?.dataset.elementType === "potrero" && potreroEnMapa) {
                this.establecerPotrero(potreroEnMapa);
                this.#onSeleccion(potreroEnMapa);
            } else if (elemento) {
                this.#seleccionarElemento(elemento);
            }
            return;
        }
        if (this.#modo === "eliminarElemento") {
            const elemento = evento.target.closest("[data-element-type][data-element-index]");
            if (!elemento) {
                return;
            }
            const tipo = elemento.dataset.elementType;
            const indice = Number(elemento.dataset.elementIndex);
            let confirmado;
            try {
                confirmado = await confirmarAccion("¿Desea eliminar esta zona del mapa?");
            } catch (error) {
                mostrarError(error);
                return;
            }
            if (!confirmado) {
                return;
            }
            this.#onBeforeChange();
            const listas = {
                rayado:this.#datos.rayados,
                mancha:this.#datos.manchas,
                circulo:this.#datos.circulos,
                ovalo:this.#datos.ovalos
            };
            listas[tipo]?.splice(indice, 1);
            this.#confirmarCambio();
            return;
        }

        const punto = obtenerCoordenadasMapa(evento);
        if (this.#modo === "subseccion") {
            if (!this.#potrero) {
                mostrarEstado("Seleccione el potrero que desea dividir.", "error");
                return;
            }
            this.#puntosDibujo.push(punto);
            if (this.#puntosDibujo.length === 3) {
                this.#prepararDivision();
            }
        } else if (this.#modo === "zona") {
            this.#puntosDibujo.push(punto);
            this.#renderizarPuntos();
        } else if (this.#modo === "circulo") {
            if (!this.#division) {
                this.#division = {
                    centro:punto,
                    esOvalo:Boolean(document.querySelector("#formaOvalada")?.checked)
                };
                this.#renderizarPuntos();
                mostrarEstado(
                    this.#division.esOvalo
                        ? "Marque el punto que define el ancho del óvalo."
                        : "Marque un punto para definir el radio del círculo.",
                    "success"
                );
                return;
            }
            if (this.#division.esOvalo && this.#division.rx === undefined) {
                this.#division.rx = Math.abs(punto[0] - this.#division.centro[0]);
                if (this.#division.rx === 0) {
                    this.#division.rx = undefined;
                    mostrarEstado("El ancho del óvalo debe ser mayor que cero.", "error");
                    return;
                }
                this.#division.puntoAncho = punto;
                this.#renderizarPuntos();
                mostrarEstado("Marque el punto que define la altura del óvalo.", "success");
                return;
            }
            if (this.#division.esOvalo) {
                const ry = Math.abs(punto[1] - this.#division.centro[1]);
                if (ry === 0) {
                    mostrarEstado("La altura del óvalo debe ser mayor que cero.", "error");
                    return;
                }
                this.#onBeforeChange();
                this.#datos.ovalos.push({
                    cx:this.#division.centro[0],
                    cy:this.#division.centro[1],
                    rx:this.#division.rx,
                    ry,
                    p:this.#estilo()
                });
                this.#division = null;
                this.#confirmarCambio();
                return;
            }
            const radio = Math.hypot(punto[0] - this.#division.centro[0], punto[1] - this.#division.centro[1]);
            if (radio === 0) {
                mostrarEstado("El radio de la circunferencia debe ser mayor que cero.", "error");
                return;
            }
            this.#onBeforeChange();
            this.#datos.circulos.push({
                cx:this.#division.centro[0],
                cy:this.#division.centro[1],
                r:radio,
                p:this.#estilo()
            });
            this.#division = null;
            this.#confirmarCambio();
        } else if (this.#modo === "punto") {
            this.#insertarPunto(punto);
        }
    };

    #iniciarArrastreEtiqueta = evento => {
        if (this.#modo !== "seleccionar") {
            return;
        }
        const etiqueta = evento.target.closest('[data-element-type="subdivision"]');
        if (!etiqueta) {
            return;
        }
        const indiceLote = Number(etiqueta.dataset.lotIndex);
        const indiceSub = Number(etiqueta.dataset.subIndex);
        const lote = this.#datos.lotes[indiceLote];
        const sub = lote?.subs[indiceSub];
        if (!sub) {
            return;
        }
        evento.preventDefault();
        evento.stopPropagation();
        this.#objetivo = {tipo:"subdivision", indiceLote, indiceSub};
        this.#onBeforeChange();
        this.#arrastre = {
            mover:(x, y) => {
                sub[1] = x;
                sub[2] = y;
            }
        };
        this.#renderizarPuntos();
    };

    #moverPunto = evento => {
        if (!this.#arrastre) {
            return;
        }
        const [x, y] = obtenerCoordenadasMapa(evento);
        this.#arrastre.mover(x, y);
        this.#onChange(this.#datos);
        this.#renderizarPuntos();
    };

    #soltarPunto = () => {
        if (!this.#arrastre) {
            return;
        }
        this.#arrastre = null;
        this.#renderizarPuntos();
    };

    #estilo() {
        return document.querySelector('input[name="estiloZona"]:checked')?.value || "diag";
    }

    #confirmarCambio() {
        this.#onChange(this.#datos);
        this.#renderizarPuntos();
        this.#onActionComplete?.();
    }

    #prepararDivision() {
        const [inicio, fin, puntoLado] = this.#puntosDibujo;
        const poligono = this.#obtenerPoligono(this.#potrero);
        if (!poligono) {
            this.#puntosDibujo = [];
            this.#renderizarPuntos();
            mostrarEstado(`No se encontró la sección "${this.#potrero}" en el mapa.`, "error");
            return;
        }
        const primera = recortarPoligonoPorLinea(poligono.pts, inicio, fin, true);
        const segunda = recortarPoligonoPorLinea(poligono.pts, inicio, fin, false);
        if (primera.length < 3 || segunda.length < 3) {
            this.#puntosDibujo = [];
            this.#renderizarPuntos();
            mostrarEstado("La línea debe atravesar el potrero y generar dos áreas.", "error");
            return;
        }
        const lado = ladoDeLinea(inicio, fin, puntoLado);
        this.#division = {
            poligono,
            linea:[inicio, fin],
            partes:lado >= 0 ? [primera, segunda] : [segunda, primera]
        };
        this.#renderizarPuntos();
        this.#onDivision({
            potrero:this.#potrero,
            etiquetas:this.#etiquetasSugeridas(this.#potrero),
            partes:this.#division.partes
        });
    }

    #obtenerPoligono(numero) {
        const lote = this.#datos.lotes.find(item =>
            String(item.n) === String(numero) ||
            (item.zonas || []).some(zona => zona.numero === String(numero))
        );
        if (!lote) {
            return null;
        }
        const indice = lote.zonas?.findIndex(zona => zona.numero === String(numero)) ?? -1;
        if (indice >= 0) {
            return {lote, indice, pts:lote.zonas[indice].pts};
        }
        if (!lote.zonas && String(lote.n) === String(numero)) {
            return {lote, indice:-1, pts:lote.pts};
        }
        return null;
    }

    #etiquetasSugeridas(numero) {
        const prefijo = String(numero).match(/^\d+/)?.[0] || String(numero);
        const lote = this.#datos.lotes.find(item => String(item.n) === prefijo);
        const usadas = new Set((lote?.zonas || []).map(zona =>
            zona.numero.slice(prefijo.length).toUpperCase()
        ).filter(Boolean));
        if (!lote?.zonas && String(numero) !== prefijo) {
            usadas.add(String(numero).slice(prefijo.length).toUpperCase());
        }
        const disponibles = [];
        for (let codigo = 65; codigo <= 90; codigo++) {
            const letra = String.fromCharCode(codigo);
            if (!usadas.has(letra)) {
                disponibles.push(letra);
            }
        }
        return disponibles.length >= 2
            ? [`${prefijo}${disponibles[0]}`, `${prefijo}${disponibles[1]}`]
            : [`${prefijo}A`, `${prefijo}B`];
    }

    #insertarPunto(punto) {
        let cercano = null;
        const poligonos = this.#poligonosDelObjetivo();
        if (poligonos.length === 0) {
            mostrarEstado("El elemento seleccionado no tiene bordes donde insertar puntos.", "error");
            return;
        }
        for (const poligono of poligonos) {
            const puntos = poligono.puntos;
            const cantidad = poligono.abierto ? puntos.length - 1 : puntos.length;
            for (let indice = 0; indice < cantidad; indice++) {
                const siguiente = (indice + 1) % puntos.length;
                const proyeccion = proyectarEnSegmento(punto, puntos[indice], puntos[siguiente]);
                if (!cercano || proyeccion.distancia < cercano.distancia) {
                    cercano = {...proyeccion, puntos, siguiente};
                }
            }
        }
        if (!cercano) {
            mostrarEstado("No hay bordes disponibles para insertar el punto.", "error");
            return;
        }
        this.#onBeforeChange();
        cercano.puntos.splice(cercano.siguiente, 0, [cercano.x, cercano.y]);
        this.#confirmarCambio();
    }

    #seleccionarElemento(elemento) {
        this.#objetivo = {
            tipo:elemento.dataset.elementType,
            indice:Number(elemento.dataset.elementIndex),
            numero:elemento.dataset.potrero
        };
        this.#renderizarPuntos();
    }

    #poligonosDelObjetivo() {
        const {tipo, indice, numero} = this.#objetivo;
        if (tipo === "potrero") {
            const lote = this.#datos.lotes.find(item =>
                String(item.n) === String(numero)
            );
            if (!lote) {
                return [];
            }
            return [
                {puntos:lote.pts},
                ...(lote.zonas || []).map(zona => ({puntos:zona.pts}))
            ];
        }
        if (tipo === "rayado" && this.#datos.rayados[indice]) {
            return [{puntos:this.#datos.rayados[indice].pts}];
        }
        if (tipo === "zona" && this.#datos.rayados[indice]) {
            return [{puntos:this.#datos.rayados[indice].pts}];
        }
        if (tipo === "monte" && this.#datos.montes[indice]) {
            return [{puntos:this.#datos.montes[indice].pts}];
        }
        if (tipo === "punteada" && this.#datos.punteadas[indice]) {
            return [{puntos:this.#datos.punteadas[indice], abierto:true}];
        }
        return [];
    }

    #coordenadasDelObjetivo() {
        const {tipo, indice, numero, indiceLote, indiceSub} = this.#objetivo;
        const crearPunto = (x, y, actualizar) => ({x, y, actualizar});
        const crearVertices = puntos => puntos.map(punto => crearPunto(
            punto[0],
            punto[1],
            (x, y) => {
                punto[0] = x;
                punto[1] = y;
            }
        ));
        if (tipo === "potrero") {
            const lote = this.#datos.lotes.find(item => String(item.n) === String(numero));
            if (!lote) {
                return [];
            }
            return [
                {id:`potrero:${lote.n}`, titulo:`Potrero ${lote.n}`, puntos:crearVertices(lote.pts)},
                ...(lote.zonas || []).map(zona => ({
                    id:`subseccion:${zona.numero}`,
                    titulo:`Subsección ${zona.numero}`,
                    puntos:crearVertices(zona.pts)
                }))
            ];
        }

        const poligonos = this.#poligonosDelObjetivo();
        if (poligonos.length > 0) {
            const nombres = {
                rayado:"Zona rayada",
                zona:"Zona rayada",
                monte:"Monte",
                punteada:"Línea punteada"
            };
            const titulo = nombres[tipo] || "Elemento";
            return poligonos.map((poligono, indicePoligono) => ({
                id:`${tipo}:${indice}:${indicePoligono}`,
                titulo:poligonos.length > 1 ? `${titulo} ${indicePoligono + 1}` : titulo,
                puntos:crearVertices(poligono.puntos)
            }));
        }

        if (tipo === "mancha") {
            const mancha = this.#datos.manchas[indice];
            if (!mancha) {
                return [];
            }
            const [x, y, rx, ry] = mancha;
            return [{
                id:`mancha:${indice}`,
                titulo:"Puntos de control",
                puntos:[
                    crearPunto(x, y, (nuevoX, nuevoY) => {
                        mancha[0] = nuevoX;
                        mancha[1] = nuevoY;
                    }),
                    crearPunto(x + rx, y, (nuevoX, nuevoY) => {
                        mancha[2] = Math.max(0.5, Math.hypot(nuevoX - mancha[0], nuevoY - mancha[1]));
                    }),
                    crearPunto(x, y + ry, (nuevoX, nuevoY) => {
                        mancha[3] = Math.max(0.5, Math.hypot(nuevoX - mancha[0], nuevoY - mancha[1]));
                    })
                ]
            }];
        }
        if (tipo === "circulo") {
            const circulo = this.#datos.circulos[indice];
            return circulo
                ? [{
                    id:`circulo:${indice}`,
                    titulo:"Puntos de control",
                    puntos:[
                        crearPunto(circulo.cx, circulo.cy, (x, y) => {
                            circulo.cx = x;
                            circulo.cy = y;
                        }),
                        crearPunto(circulo.cx + circulo.r, circulo.cy, (x, y) => {
                            circulo.r = Math.max(0.5, Math.hypot(x - circulo.cx, y - circulo.cy));
                        })
                    ]
                }]
                : [];
        }
        if (tipo === "ovalo") {
            const ovalo = this.#datos.ovalos[indice];
            return ovalo
                ? [{
                    id:`ovalo:${indice}`,
                    titulo:"Puntos de control",
                    puntos:[
                        crearPunto(ovalo.cx, ovalo.cy, (x, y) => {
                            ovalo.cx = x;
                            ovalo.cy = y;
                        }),
                        crearPunto(ovalo.cx + ovalo.rx, ovalo.cy, (x, y) => {
                            ovalo.rx = Math.max(0.5, Math.hypot(x - ovalo.cx, y - ovalo.cy));
                        }),
                        crearPunto(ovalo.cx, ovalo.cy + ovalo.ry, (x, y) => {
                            ovalo.ry = Math.max(0.5, Math.hypot(x - ovalo.cx, y - ovalo.cy));
                        })
                    ]
                }]
                : [];
        }
        if (tipo === "subdivision") {
            const sub = this.#datos.lotes[indiceLote]?.subs[indiceSub];
            return sub
                ? [{
                    id:`subdivision:${indiceLote}:${indiceSub}`,
                    titulo:`Etiqueta ${sub[0]}`,
                    puntos:[crearPunto(sub[1], sub[2], (x, y) => {
                        sub[1] = x;
                        sub[2] = y;
                    })]
                }]
                : [];
        }
        return [];
    }

    #renderizarPuntos() {
        this.#capaPuntos.replaceChildren();
        const agregar = (x, y, mover, identidad) => {
            const circulo = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            circulo.setAttribute("cx", x);
            circulo.setAttribute("cy", y);
            circulo.setAttribute("r", "5");
            circulo.setAttribute("visibility", this.#mostrarPuntosColores ? "visible" : "hidden");
            if (identidad && !this.#coloresPuntos.has(identidad)) {
                this.#coloresPuntos.set(identidad, `hsl(${Math.random() * 360}, 80%, 48%)`);
            }
            circulo.setAttribute("fill", identidad
                ? this.#coloresPuntos.get(identidad)
                : `hsl(${Math.random() * 360}, 80%, 48%)`);
            circulo.classList.add("punto-edicion");
            circulo.addEventListener("pointerdown", evento => {
                evento.preventDefault();
                evento.stopPropagation();
                this.#onBeforeChange();
                this.#arrastre = {mover};
            });
            this.#capaPuntos.appendChild(circulo);
        };
        this.#poligonosDelObjetivo().forEach(poligono => poligono.puntos.forEach(punto => {
            agregar(punto[0], punto[1], (x, y) => {
                punto[0] = x;
                punto[1] = y;
            }, punto);
        }));
        if (this.#objetivo.tipo === "mancha") {
            const manchas = this.#datos.manchas[this.#objetivo.indice];
            if (manchas) {
                agregar(manchas[0], manchas[1], (x, y) => {
                    manchas[0] = x;
                    manchas[1] = y;
                });
                agregar(manchas[0] + manchas[2], manchas[1], (x, y) => {
                    manchas[2] = Math.max(0.5, Math.abs(x - manchas[0]));
                });
                agregar(manchas[0], manchas[1] + manchas[3], (x, y) => {
                    manchas[3] = Math.max(0.5, Math.abs(y - manchas[1]));
                });
            }
        }
        if (this.#objetivo.tipo === "circulo") {
            const circulo = this.#datos.circulos[this.#objetivo.indice];
            if (circulo) {
                agregar(circulo.cx, circulo.cy, (x, y) => {
                    circulo.cx = x;
                    circulo.cy = y;
                });
                agregar(circulo.cx + circulo.r, circulo.cy, (x, y) => {
                    circulo.r = Math.max(0.5, Math.hypot(x - circulo.cx, y - circulo.cy));
                });
            }
        }
        if (this.#objetivo.tipo === "ovalo") {
            const ovalo = this.#datos.ovalos[this.#objetivo.indice];
            if (ovalo) {
                agregar(ovalo.cx, ovalo.cy, (x, y) => {
                    ovalo.cx = x;
                    ovalo.cy = y;
                });
                agregar(ovalo.cx + ovalo.rx, ovalo.cy, (x, y) => {
                    ovalo.rx = Math.max(0.5, Math.abs(x - ovalo.cx));
                });
                agregar(ovalo.cx, ovalo.cy + ovalo.ry, (x, y) => {
                    ovalo.ry = Math.max(0.5, Math.abs(y - ovalo.cy));
                });
            }
        }
        if (this.#objetivo.tipo === "subdivision") {
            const sub = this.#datos.lotes[this.#objetivo.indiceLote]?.subs[this.#objetivo.indiceSub];
            if (sub) {
                agregar(sub[1], sub[2], (x, y) => {
                    sub[1] = x;
                    sub[2] = y;
                });
            }
        }
        if (this.#puntosDibujo.length > 1) {
            const linea = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
            const lineaDibujo = this.#modo === "subseccion" && this.#division
                ? this.#division.linea
                : this.#puntosDibujo;
            linea.setAttribute("points", lineaDibujo.map(punto => punto.join(",")).join(" "));
            linea.setAttribute("fill", "none");
            linea.setAttribute("stroke", "var(--green)");
            linea.setAttribute("stroke-dasharray", "4 3");
            linea.setAttribute("class", "vista-previa-edicion");
            this.#capaPuntos.appendChild(linea);
        }
        if (this.#modo === "circulo" && this.#division?.centro) {
            if (this.#division.esOvalo) {
                const rx = this.#division.rx || 0;
                const ry = this.#division.ry || 0;
                const vistaPrevia = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
                vistaPrevia.setAttribute("cx", this.#division.centro[0]);
                vistaPrevia.setAttribute("cy", this.#division.centro[1]);
                vistaPrevia.setAttribute("rx", rx);
                vistaPrevia.setAttribute("ry", ry);
                vistaPrevia.setAttribute("fill", "none");
                vistaPrevia.setAttribute("stroke", "var(--green)");
                vistaPrevia.setAttribute("stroke-dasharray", "4 3");
                vistaPrevia.setAttribute("class", "vista-previa-edicion");
                this.#capaPuntos.appendChild(vistaPrevia);
                if (this.#division.puntoAncho) {
                    agregar(this.#division.puntoAncho[0], this.#division.puntoAncho[1], () => {});
                }
            }
            agregar(this.#division.centro[0], this.#division.centro[1], () => {});
        }
        this.#puntosDibujo.forEach(([x, y]) => agregar(x, y, () => {}));
        this.#onCoordenadasChange?.(this.#coordenadasDelObjetivo());
    }

    obtenerDatos() {
        return normalizarMapa(this.#datos);
    }

    establecerPotrero(numero, enfocar = true) {
        this.#potrero = numero;
        this.#objetivo = {
            tipo:"potrero",
            numero:String(numero).match(/^\d+/)?.[0] || String(numero)
        };
        this.#renderizarPuntos();
        if (numero && enfocar) {
            enfocarPotrero(numero);
        }
    }

    establecerModo(modo) {
        this.#modo = modo;
        this.#puntosDibujo = [];
        this.#division = null;
        this.#renderizarPuntos();
    }

    establecerPuntosColoresVisibles(visibles) {
        this.#mostrarPuntosColores = visibles;
        this.#capaPuntos.querySelectorAll(".punto-edicion").forEach(punto => {
            punto.setAttribute("visibility", visibles ? "visible" : "hidden");
        });
    }

    actualizarCoordenada(indiceGrupo, indicePunto, x, y) {
        if (![x, y].every(Number.isFinite)) {
            throw new Error("Ingrese coordenadas numéricas válidas.");
        }
        const punto = this.#coordenadasDelObjetivo()[indiceGrupo]?.puntos[indicePunto];
        if (!punto) {
            throw new Error("El punto seleccionado ya no está disponible.");
        }
        if (punto.x === x && punto.y === y) {
            return;
        }
        this.#onBeforeChange();
        punto.actualizar(x, y);
        this.#onChange(this.#datos);
        this.#renderizarPuntos();
    }

    finalizarZona() {
        if (this.#puntosDibujo.length < 3) {
            mostrarEstado("Marque al menos tres puntos para cerrar la zona.", "error");
            return;
        }
        this.#onBeforeChange();
        this.#datos.rayados.push({pts:this.#puntosDibujo, p:this.#estilo()});
        this.#puntosDibujo = [];
        this.#confirmarCambio();
    }

    completarDivision(etiquetas) {
        if (!this.#division) {
            throw new Error("No hay una división pendiente para confirmar.");
        }
        const {poligono, partes} = this.#division;
        const nuevasZonas = etiquetas.map((numero, indice) => ({
            numero,
            pts:partes[indice]
        }));
        const zonas = poligono.lote.zonas;
        if (poligono.indice >= 0) {
            zonas.splice(poligono.indice, 1, ...nuevasZonas);
        } else {
            poligono.lote.zonas = nuevasZonas;
        }
        actualizarSubetiquetas(poligono.lote);
        this.#division = null;
        this.#puntosDibujo = [];
        this.#onChange(this.#datos);
        this.#renderizarPuntos();
        this.#onActionComplete?.();
    }

    cancelarDivision() {
        this.#division = null;
        this.#puntosDibujo = [];
        this.#renderizarPuntos();
    }

    reemplazarDatos(datos) {
        this.#datos = normalizarMapa(datos);
        renderizarMapa(this.#datos);
        this.#renderizarPuntos();
    }

    unirSeccion(origen, destino) {
        const lote = this.#datos.lotes.find(item =>
            (item.zonas || []).some(zona => zona.numero === origen) &&
            (item.zonas || []).some(zona => zona.numero === destino)
        );
        if (!lote || origen === destino || origen === String(lote.n)) {
            throw new Error("Solo se pueden eliminar subsecciones y unirlas a otra del mismo potrero.");
        }
        const zonaOrigen = lote.zonas.find(zona => zona.numero === origen);
        const zonaDestino = lote.zonas.find(zona => zona.numero === destino);
        const puntosUnidos = unirPoligonosAdyacentes(zonaDestino.pts, zonaOrigen.pts);
        const bordeCompartido = obtenerBordesCompartidos(zonaDestino.pts, zonaOrigen.pts);
        if (puntosUnidos.length < 3) {
            throw new Error("No se pudo unir la geometría de las subsecciones.");
        }
        zonaDestino.pts = puntosUnidos;
        lote.zonas = lote.zonas.filter(zona => zona !== zonaOrigen);
        this.#datos.punteadas = this.#datos.punteadas.filter(linea =>
            !coincideConBordeCompartido(linea, bordeCompartido)
        );
        const numeroFinal = lote.zonas.length === 1 ? String(lote.n) : destino;
        if (lote.zonas.length === 1) {
            zonaDestino.numero = numeroFinal;
            lote.pts = zonaDestino.pts;
            delete lote.zonas;
        }
        actualizarSubetiquetas(lote);
        this.#confirmarCambio();
        return numeroFinal;
    }

    destruir() {
        this.#svg.removeEventListener("click", this.#click);
        this.#svg.removeEventListener("pointerdown", this.#iniciarArrastreEtiqueta);
        window.removeEventListener("pointermove", this.#moverPunto);
        window.removeEventListener("pointerup", this.#soltarPunto);
        this.#capaPuntos.remove();
    }
}

function ladoDeLinea(inicio, fin, punto) {
    return (fin[0] - inicio[0]) * (punto[1] - inicio[1]) -
        (fin[1] - inicio[1]) * (punto[0] - inicio[0]);
}

function recortarPoligonoPorLinea(poligono, inicio, fin, ladoPositivo) {
    const resultado = [];
    const coincide = punto => {
        const lado = ladoDeLinea(inicio, fin, punto);
        return ladoPositivo ? lado >= -1e-8 : lado <= 1e-8;
    };
    for (let indice = 0; indice < poligono.length; indice++) {
        const actual = poligono[indice];
        const siguiente = poligono[(indice + 1) % poligono.length];
        const dentroActual = coincide(actual);
        const dentroSiguiente = coincide(siguiente);
        if (dentroActual) {
            resultado.push([...actual]);
        }
        if (dentroActual !== dentroSiguiente) {
            const ladoActual = ladoDeLinea(inicio, fin, actual);
            const ladoSiguiente = ladoDeLinea(inicio, fin, siguiente);
            const proporcion = ladoActual / (ladoActual - ladoSiguiente);
            resultado.push([
                actual[0] + (siguiente[0] - actual[0]) * proporcion,
                actual[1] + (siguiente[1] - actual[1]) * proporcion
            ]);
        }
    }
    return resultado;
}

function proyectarEnSegmento(punto, inicio, fin) {
    const dx = fin[0] - inicio[0];
    const dy = fin[1] - inicio[1];
    const longitudCuadrada = dx * dx + dy * dy;
    const proporcion = longitudCuadrada === 0
        ? 0
        : Math.max(0, Math.min(1, ((punto[0] - inicio[0]) * dx + (punto[1] - inicio[1]) * dy) / longitudCuadrada));
    const x = inicio[0] + proporcion * dx;
    const y = inicio[1] + proporcion * dy;
    return {x, y, distancia:Math.hypot(punto[0] - x, punto[1] - y)};
}

function centroide(puntos) {
    const areaDoble = puntos.reduce((suma, punto, indice) => {
        const siguiente = puntos[(indice + 1) % puntos.length];
        return suma + punto[0] * siguiente[1] - siguiente[0] * punto[1];
    }, 0);
    if (Math.abs(areaDoble) < 1e-8) {
        return puntos.reduce((suma, punto) => [
            suma[0] + punto[0] / puntos.length,
            suma[1] + punto[1] / puntos.length
        ], [0, 0]);
    }
    const x = puntos.reduce((suma, punto, indice) => {
        const siguiente = puntos[(indice + 1) % puntos.length];
        return suma + (punto[0] + siguiente[0]) *
            (punto[0] * siguiente[1] - siguiente[0] * punto[1]);
    }, 0) / (3 * areaDoble);
    const y = puntos.reduce((suma, punto, indice) => {
        const siguiente = puntos[(indice + 1) % puntos.length];
        return suma + (punto[1] + siguiente[1]) *
            (punto[0] * siguiente[1] - siguiente[0] * punto[1]);
    }, 0) / (3 * areaDoble);
    return [x, y];
}

function clavePunto(punto) {
    return punto.map(coordenada => Math.round(coordenada * 1e6) / 1e6).join(",");
}

function obtenerBordes(puntos) {
    return puntos.map((punto, indice) => ({
        inicio:punto,
        fin:puntos[(indice + 1) % puntos.length]
    }));
}

function obtenerBordesCompartidos(primero, segundo) {
    const bordesSegundo = new Set(obtenerBordes(segundo).map(borde =>
        `${clavePunto(borde.inicio)}>${clavePunto(borde.fin)}`
    ));
    return obtenerBordes(primero).filter(borde =>
        bordesSegundo.has(`${clavePunto(borde.fin)}>${clavePunto(borde.inicio)}`)
    );
}

function unirPoligonosAdyacentes(primero, segundo) {
    const bordesCompartidos = new Set(obtenerBordesCompartidos(primero, segundo).map(borde =>
        `${clavePunto(borde.inicio)}>${clavePunto(borde.fin)}`
    ));
    const bordes = [];
    for (const borde of [...obtenerBordes(primero), ...obtenerBordes(segundo)]) {
        const directo = `${clavePunto(borde.inicio)}>${clavePunto(borde.fin)}`;
        const inverso = `${clavePunto(borde.fin)}>${clavePunto(borde.inicio)}`;
        if (bordesCompartidos.has(directo) || bordesCompartidos.has(inverso)) {
            continue;
        }
        bordes.push(borde);
    }

    if (bordes.length < 3) {
        return [];
    }
    const resultado = [bordes[0].inicio];
    let claveActual = clavePunto(bordes[0].fin);
    bordes.splice(0, 1);
    while (claveActual !== clavePunto(resultado[0]) && bordes.length) {
        const indice = bordes.findIndex(borde => clavePunto(borde.inicio) === claveActual);
        if (indice < 0) {
            return [];
        }
        const [borde] = bordes.splice(indice, 1);
        resultado.push(borde.inicio);
        claveActual = clavePunto(borde.fin);
    }
    return claveActual === clavePunto(resultado[0]) && bordes.length === 0
        ? resultado
        : [];
}

function puntoEnSegmento(punto, inicio, fin) {
    const dx = fin[0] - inicio[0];
    const dy = fin[1] - inicio[1];
    const longitudCuadrada = dx * dx + dy * dy;
    if (longitudCuadrada === 0) {
        return Math.hypot(punto[0] - inicio[0], punto[1] - inicio[1]) < 1e-5;
    }
    const proporcion = ((punto[0] - inicio[0]) * dx + (punto[1] - inicio[1]) * dy) /
        longitudCuadrada;
    if (proporcion < -1e-5 || proporcion > 1 + 1e-5) {
        return false;
    }
    const proyeccionX = inicio[0] + proporcion * dx;
    const proyeccionY = inicio[1] + proporcion * dy;
    return Math.hypot(punto[0] - proyeccionX, punto[1] - proyeccionY) < 1e-5;
}

function coincideConBordeCompartido(linea, bordes) {
    if (bordes.length === 0) {
        return false;
    }
    const puntoPertenece = punto => bordes.some(borde =>
        puntoEnSegmento(punto, borde.inicio, borde.fin)
    );
    if (!linea.every(puntoPertenece)) {
        return false;
    }
    return linea.slice(1).every((punto, indice) => {
        const anterior = linea[indice];
        const medio = [(anterior[0] + punto[0]) / 2, (anterior[1] + punto[1]) / 2];
        return puntoPertenece(medio);
    });
}

function actualizarSubetiquetas(lote) {
    if (!lote.zonas || lote.zonas.length <= 1) {
        lote.subs = [];
        return;
    }
    const numeros = [...new Set(lote.zonas.map(zona => zona.numero))];
    lote.subs = numeros.map(numero => {
        const zona = lote.zonas.find(item => item.numero === numero);
        const centro = centroide(zona.pts);
        return [numero.replace(String(lote.n), ""), centro[0], centro[1]];
    });
}
