let listaCampagnas = [];
let listaPotreros = [];
//Arreglo con los objetos Cultivo
let listaCultivos = [];
//Mapa con los colores
let coloresCultivos = {};
let hayCambiosSinGuardar = false;
let hayCambiosEnEdicion = false;
let datosPHPDisponibles = false;

window.addEventListener("beforeunload", (e) => {
	if (hayCambiosSinGuardar || hayCambiosEnEdicion) {
		e.preventDefault();
		e.returnValue = "";
	}
});

const selectorTema = document.querySelector("#modoOscuro");
const estadoApp = document.querySelector("#estado-app");
const botonIniciarSesion = document.querySelector("#btnIniciarSesion");
const botonCerrarSesion = document.querySelector("#btnCerrarSesion");
const formularioLogin = document.querySelector("#formLogin");
const dialogoLogin = document.querySelector("#dialogoLogin");
const temaGuardado = localStorage.getItem("tema");
const temaInicial = temaGuardado === "light" || temaGuardado === "dark"
	? temaGuardado
	: (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
document.documentElement.dataset.theme = temaInicial;
selectorTema.checked = temaInicial === "dark";
selectorTema.addEventListener("change", () => {
	const tema = selectorTema.checked ? "dark" : "light";
	document.documentElement.dataset.theme = tema;
	localStorage.setItem("tema", tema);
});

//--------------------------Superficies------------------------------
function obtenerColorCultivo(cultivo) {
	//Gris como color de backup
    return cultivo instanceof Cultivo ? cultivo.getColor() : "#CCCCCC";
}

function actualizarColoresLotes(campagna) {
	const poligonos = document.querySelectorAll("#capas .lote[data-potrero]");
	if (!campagna) {
		poligonos.forEach(poligono => poligono.style.fill = "transparent");
		redibujarZonasExcluidas();
		return;
	}

	const cultivosPorPotrero = new Map(
		campagna.getPotreros().map(potrero => [potrero.getNumero(), potrero])
	);
	poligonos.forEach(poligono => {
		const potrero = cultivosPorPotrero.get(poligono.dataset.potrero);
		const estaSembrado = potrero &&
			potrero.getCultivo() !== Cultivo.SIN_SEMBRAR &&
			potrero.getHectareasSembradas() > 0;
		poligono.style.fill = estaSembrado
			? obtenerColorCultivo(potrero.getCultivo())
			: "transparent";
	});
	redibujarZonasExcluidas();
}

const formCampagna = document.querySelector("#nuevaCampagnaForm");
const selectorMapaCampagna = document.querySelector("#mapaCampagnaForm");
let enNuevaCampagna = true;

const cuerpoPotreros = document.querySelector("#potreros-cuerpo");
const superficies = document.querySelector("#superficies");
const selectorAgno = document.querySelector("#agno");
const selectorCampagna = document.querySelector("#campagna");
let enEdicion = false;
const botonEditarPotreros = document.querySelector("#btnEditarPotreros");
const botonCancelarPotreros = document.querySelector("#btnCancelarPotreros");
const formCultivo = document.querySelector("#nuevoCultivoForm");
let editorMapa = null;
let estadoInicialMapa = null;
let historialMapa = [];
let modoEditorMapa = "seleccionar";

function mostrarEstado(mensaje, tipo) {
	estadoApp.textContent = mensaje;
	estadoApp.dataset.tipo = tipo;
	estadoApp.hidden = false;
}

function mostrarError(error) {
	if (error && error.name === "AbortError") {
		return;
	}
	const mensaje = error instanceof Error ? error.message : String(error);
	mostrarEstado(mensaje || "Ocurrió un error inesperado.", "error");
}

const dialogoConfirmacion = document.querySelector("#dialogoConfirmacion");
let resolverConfirmacion = null;

function cerrarDialogoConfirmacion(confirmado) {
	if (!resolverConfirmacion) {
		return;
	}
	const resolver = resolverConfirmacion;
	resolverConfirmacion = null;
	if (dialogoConfirmacion.open) {
		dialogoConfirmacion.close();
	}
	resolver(confirmado);
}

document.querySelector("#btnAceptarConfirmacion").addEventListener("click", () => {
	cerrarDialogoConfirmacion(true);
});
document.querySelector("#btnCancelarConfirmacion").addEventListener("click", () => {
	cerrarDialogoConfirmacion(false);
});
dialogoConfirmacion.addEventListener("cancel", evento => {
	evento.preventDefault();
	cerrarDialogoConfirmacion(false);
});
dialogoConfirmacion.addEventListener("close", () => {
	if (!dialogoConfirmacion.open) {
		cerrarDialogoConfirmacion(false);
	}
});

function confirmarAccion(mensaje) {
	if (resolverConfirmacion) {
		throw new Error("Ya hay una confirmación abierta.");
	}
	document.querySelector("#mensajeConfirmacion").textContent = mensaje;
	return new Promise((resolve, reject) => {
		resolverConfirmacion = resolve;
		try {
			dialogoConfirmacion.showModal();
		} catch (error) {
			resolverConfirmacion = null;
			reject(error);
		}
	});
}

//Crea un input, no admite valores numericos negativos
function crearInput(tipo, valor, clave) {
	const input = document.createElement("input");
	input.type = tipo;
	input.value = valor;
	input.dataset.campo = clave;
	input.classList.add("input-reducido");
	if(tipo === "number") {
		input.min = 0;
		input.step = "any";
	}
	return input;
}

// Crea un select con una lista de opciones de texto.
function crearSelect(valorActual, opciones, nombreOpciones) {
	const select = document.createElement("select");
	select.dataset.campo = nombreOpciones;
	for(const opcion of opciones) {
		const op = document.createElement("option");
		op.value = opcion;
		op.textContent = opcion;
		op.selected = opcion === valorActual;
		select.appendChild(op);
	}
	return select;
}
//Comprueba los cambios en los potreros
function guardarPotrero() {
	const campagna = listaCampagnas.find(
		item => String(item.getAgnoInicio()) === selectorAgno.value &&
			item.getTipoCampagna() === selectorCampagna.value
	);
	if (!campagna) {
		throw new Error("No hay una campaña seleccionada para actualizar.");
	}
	const cambios = [];

	for(const fila of cuerpoPotreros.querySelectorAll("tr")) {
		const nombreCultivo = fila.querySelector('[data-campo="cultivo"]').value;
		const cultivo = nombreCultivo === Cultivo.SIN_SEMBRAR
			? Cultivo.SIN_SEMBRAR
			: listaCultivos.find(item => item.getNombre() === nombreCultivo);
		if (!cultivo) {
			throw new Error(`El cultivo "${nombreCultivo}" no está definido.`);
		}
		cambios.push({
			numero: fila.dataset.numero,
			hectareas: parseFloat(fila.querySelector('[data-campo="hectareas"]').value),
			hectareasSembradas: parseFloat(fila.querySelector('[data-campo="hectareasSembradas"]').value),
			cultivo
		});
	}

	const huboCambios = cambios.some(cambio => {
		const potrero = campagna.getPotreros().find(item => item.getNumero() === cambio.numero);
		return !potrero ||
			potrero.getHectareas() !== cambio.hectareas ||
			potrero.getCultivo() !== cambio.cultivo ||
			potrero.getHectareasSembradas() !== cambio.hectareasSembradas;
	});
	campagna.actualizarPotreros(cambios);
	return huboCambios;
}

function actualizarSelectorMapaCampagna() {
	selectorMapaCampagna.replaceChildren();
	const campagnasDisponibles = [...listaCampagnas].sort((a, b) =>
		b.getAgnoInicio() - a.getAgnoInicio() ||
		(b.getTipoCampagna() === TipoCampagna.GRUESA ? 1 : 0) -
			(a.getTipoCampagna() === TipoCampagna.GRUESA ? 1 : 0)
	);

	if (campagnasDisponibles.length === 0) {
		const opcion = document.createElement("option");
		opcion.value = "default";
		opcion.textContent = "Mapa predeterminado";
		selectorMapaCampagna.appendChild(opcion);
		return;
	}

	for (const campagna of campagnasDisponibles) {
		const opcion = document.createElement("option");
		opcion.value = `${campagna.getAgnoInicio()}|${campagna.getTipoCampagna()}`;
		opcion.textContent = `Mapa ${campagna.getAgnoInicio()}-${campagna.getAgnoFin()} (${campagna.getTipoCampagna()})`;
		selectorMapaCampagna.appendChild(opcion);
	}

	const campagnaReciente = campagnaMasReciente(campagnasDisponibles);
	selectorMapaCampagna.value =
		`${campagnaReciente.getAgnoInicio()}|${campagnaReciente.getTipoCampagna()}`;
}

function nuevaCampagna() {
	const datosForm = new FormData(formCampagna);
	const agnoInic = parseInt(datosForm.get("agnoCampagnaForm"));
	const tipoCampagna = datosForm.get("tipoCampagnaForm");
	const mapaSeleccionado = datosForm.get("mapaCampagnaForm");

	if(listaCampagnas.some(campagna => campagna.getAgnoInicio()===agnoInic && campagna.getTipoCampagna()===tipoCampagna)) {
		throw new Error("La campaña ya existe.");
	}
	const campagnaReciente = campagnaMasReciente(listaCampagnas);
	const potrerosBase = campagnaReciente
		? campagnaReciente.getPotreros()
		: listaPotreros;
	const potrerosSinSembrar = potrerosBase.map(potrero =>
		new Potrero(
			potrero.getNumero(),
			potrero.getHectareas(),
			Cultivo.SIN_SEMBRAR,
			0
		)
	);
	let mapaBaseCampagna;
	if (mapaSeleccionado === "default") {
		mapaBaseCampagna = crearMapaPorDefecto();
	} else {
		const campagnaMapa = listaCampagnas.find(campagna =>
			`${campagna.getAgnoInicio()}|${campagna.getTipoCampagna()}` === mapaSeleccionado
		);
		if (!campagnaMapa) {
			throw new Error("Seleccione un mapa disponible para la nueva campaña.");
		}
		mapaBaseCampagna = campagnaMapa.getMapa();
	}
	const nuevaCampagna = new Campagna(
		agnoInic,
		tipoCampagna,
		potrerosSinSembrar,
		listaCultivos,
		mapaBaseCampagna
	);
	listaCampagnas.push(nuevaCampagna);
	hayCambiosSinGuardar = true;
	actualizarSelectores(agnoInic, tipoCampagna);
	renderizarDatos();
}

//La funcion actualiza los años de campaña disponibles
function actualizarSelectores(agnoSeleccionado, tipoSeleccionado) {
	selectorAgno.replaceChildren();
	selectorCampagna.replaceChildren();

	//Si no hay campañas disponibles
	if (listaCampagnas.length === 0) {
		for (const [select, texto] of [
			[selectorAgno, "Sin campaña"],
			[selectorCampagna, "Sin tipo"]
		]) {
			const opcion = document.createElement("option");
			opcion.value = "";
			opcion.textContent = texto;
			opcion.selected = true;
			select.appendChild(opcion);
			select.disabled = true;
		}
		return null;
	}

	const agnos = [...new Set(listaCampagnas.map(campagna => campagna.getAgnoInicio()))]
		.sort((a, b) => a-b);
	//Generar las opciones de años de campaña
	for (const agno of agnos) {
		const campagna = listaCampagnas.find(item => item.getAgnoInicio() === agno);
		const opcion = document.createElement("option");
		opcion.value = String(agno);
		opcion.textContent = `${agno}-${campagna.getAgnoFin()}`;
		selectorAgno.appendChild(opcion);
	}
	selectorAgno.disabled = enEdicion;
	//Si no hay un año seleccionado, toma el de la campaña más reciente.
	const campagnaReciente = campagnaMasReciente(listaCampagnas);
	selectorAgno.value = agnos.some(agno => String(agno) === String(agnoSeleccionado))
		? String(agnoSeleccionado)
		: String(campagnaReciente.getAgnoInicio());

	//Filtra por las campaña del año seleccionado
	const campagnasDelAgno = listaCampagnas.filter(
		campagna => String(campagna.getAgnoInicio()) === selectorAgno.value
	);
	//Filtra los tipos disponibles
	const tipos = Object.values(TipoCampagna).filter(tipo =>
		campagnasDelAgno.some(campagna => campagna.getTipoCampagna() === tipo)
	);
	//Crea las opciones de tipos
	for (const tipo of tipos) {
		const opcion = document.createElement("option");
		opcion.value = tipo;
		opcion.textContent = tipo;
		selectorCampagna.appendChild(opcion);
	}
	selectorCampagna.disabled = enEdicion;
	selectorCampagna.value = tipos.includes(tipoSeleccionado)
		? tipoSeleccionado
		: campagnaReciente.getAgnoInicio() === Number(selectorAgno.value)
		    ? campagnaReciente.getTipoCampagna()
		    : campagnasDelAgno[0].getTipoCampagna();

	return campagnasDelAgno.find(campagna =>
		campagna.getTipoCampagna() === selectorCampagna.value
	);
}

function renderizarDatos() {
	const campagna = actualizarSelectores(selectorAgno.value, selectorCampagna.value);
	cuerpoPotreros.replaceChildren();
	superficies.replaceChildren();
	botonEditarPotreros.disabled = !campagna;
	botonCancelarPotreros.hidden = !enEdicion;
	botonEditarPotreros.textContent = enEdicion ? "Guardar" : "Editar";
	renderizarMapa(campagna ? campagna.getMapa() : crearMapaPorDefecto());
	actualizarColoresLotes(campagna);

	if (!campagna) {
		enEdicion = false;
		botonCancelarPotreros.hidden = true;
		botonEditarPotreros.textContent = "Editar";
		return;
	}
	//Cargar potreros
	for (const potrero of campagna.getPotreros()) {
		const fila = document.createElement("tr");
		fila.dataset.numero = potrero.getNumero();

		const cultivoActual = potrero.getCultivo() instanceof Cultivo
			? potrero.getCultivo().getNombre()
			: Cultivo.SIN_SEMBRAR;

		const datos = enEdicion
			? [
				potrero.getNumero(),
				crearInput("number", potrero.getHectareas(), "hectareas"),
				crearSelect(
					cultivoActual,
					[Cultivo.SIN_SEMBRAR, ...listaCultivos.map(cultivo => cultivo.getNombre())],
					"cultivo"
				),
				crearInput("number", potrero.getHectareasSembradas(), "hectareasSembradas")
			]
			: [
				potrero.getNumero(),
				potrero.getHectareas(),
				cultivoActual,
				potrero.getHectareasSembradas()
			];


		for (const dato of datos) {
			const columna = document.createElement("td");
			if(dato instanceof Node) {
				columna.appendChild(dato);
			} else {
				columna.textContent = dato;
			}
			fila.appendChild(columna);
		}
		cuerpoPotreros.appendChild(fila);
	}

	//Cargar superficies
	for(const superficie of campagna.calcularSuperficies()) {
		const fila = document.createElement("tr");

		const cuadrado = document.createElement("span");
		cuadrado.classList.add("cuadro-color");
		cuadrado.style.backgroundColor = obtenerColorCultivo(superficie.getCultivo());

		const datos = [
			superficie.getCultivo().getNombre(),
			cuadrado,
			superficie.getCantidad()
		];
		for(const dato of datos) {
			const columna = document.createElement("td");
			if (dato instanceof Node) {
				columna.appendChild(dato);
			} else {
				columna.textContent = dato;
			}
			fila.appendChild(columna);
		}
		superficies.appendChild(fila);
	}
}

function capturarEstadoCampagna(campagna) {
	return {
		mapa:JSON.parse(JSON.stringify(campagna.getMapa())),
		potreros:campagna.getPotreros().map(potrero => potrero.toJSON())
	};
}

function restaurarEstadoCampagna(campagna, estado) {
	campagna.setMapa(estado.mapa);
	campagna.setPotreros(estado.potreros.map(potrero =>
		Potrero.fromJSON(potrero, listaCultivos)
	));
}

function actualizarSelectorPotrerosMapa(campagna, seleccionado) {
	const selector = document.querySelector("#potreroEdicionMapa");
	selector.replaceChildren();
	const opcionGeneral = document.createElement("option");
	opcionGeneral.value = "";
	opcionGeneral.textContent = "Vista general";
	selector.appendChild(opcionGeneral);
	for (const potrero of campagna.getPotreros()) {
		const opcion = document.createElement("option");
		opcion.value = potrero.getNumero();
		opcion.textContent = `Potrero ${potrero.getNumero()}`;
		selector.appendChild(opcion);
	}
	if (seleccionado && campagna.getPotreros().some(potrero =>
		potrero.getNumero() === seleccionado
	)) {
		selector.value = seleccionado;
	} else {
		selector.value = "";
	}
}

function seleccionarHerramientaMapa(modo) {
	if (!editorMapa) {
		return;
	}
	modoEditorMapa = modo;
	editorMapa.establecerModo(modo);
	const herramientas = {
		btnHerramientaSeleccionar:"seleccionar",
		btnHerramientaSubseccion:"subseccion",
		btnHerramientaPunto:"punto",
		btnHerramientaZona:"zona",
		btnHerramientaCirculo:"circulo",
		btnHerramientaEliminarElemento:"eliminarElemento",
		btnHerramientaEliminar:"unir"
	};
	for (const [id, herramienta] of Object.entries(herramientas)) {
		document.getElementById(id).setAttribute("aria-pressed", String(herramienta === modo));
	}
	document.querySelector("#btnCerrarFormaMapa").hidden = modo !== "zona";
	document.querySelector("#opcionesRayado").hidden = !["zona", "circulo"].includes(modo);
	document.querySelector("#opcionFormaOvalo").hidden = modo !== "circulo";
	if (modo !== "circulo") {
		document.querySelector("#formaOvalada").checked = false;
	}
	document.querySelector("#opcionesUnion").hidden = modo !== "unir";
}

function actualizarMapaEnEdicion(mapa) {
	const campagna = actualizarSelectores(selectorAgno.value, selectorCampagna.value);
	if (!campagna || !editorMapa) {
		return;
	}
	campagna.setMapa(mapa);
	hayCambiosEnEdicion = true;
	renderizarMapa(mapa);
	actualizarColoresLotes(campagna);
}

function iniciarEdicionMapa() {
	if (enEdicion) {
		mostrarEstado("Guarde o cancele la edición de potreros antes de editar el mapa.", "error");
		return;
	}
	const campagna = actualizarSelectores(selectorAgno.value, selectorCampagna.value);
	if (!campagna) {
		mostrarEstado("Debe seleccionar una campaña antes de editar el mapa.", "error");
		return;
	}
	estadoInicialMapa = capturarEstadoCampagna(campagna);
	historialMapa = [];
	actualizarSelectorPotrerosMapa(campagna);
	editorMapa = new EditorMapa({
		svg:document.querySelector("#plano"),
		datos:campagna.getMapa(),
		onChange:actualizarMapaEnEdicion,
		onBeforeChange:() => {
			historialMapa.push(capturarEstadoCampagna(campagna));
			if (historialMapa.length > 50) {
				historialMapa.shift();
			}
		},
		onSeleccion:numero => {
			const selector = document.querySelector("#potreroEdicionMapa");
			if ([...selector.options].some(opcion => opcion.value === numero)) {
				selector.value = numero;
				if (["seleccionar", "subseccion", "punto", "unir"].includes(modoEditorMapa)) {
					editorMapa?.establecerPotrero(numero);
				}
			}
		},
		onCoordenadasChange:grupos => {
			const contenedor = document.querySelector("#coordenadasMapa");
			const firma = grupos.map(grupo => `${grupo.id}:${grupo.puntos.length}`).join("|");
			if (grupos.length > 0 && contenedor.dataset.firmaCoordenadas === firma) {
				grupos.forEach((grupo, indiceGrupo) => {
					grupo.puntos.forEach((punto, indicePunto) => {
						const fila = contenedor.querySelector(
							`[data-grupo-coordenadas="${indiceGrupo}"][data-punto-coordenadas="${indicePunto}"]`
						);
						fila.querySelector('[data-eje="x"]').value = String(punto.x);
						fila.querySelector('[data-eje="y"]').value = String(punto.y);
					});
				});
				return;
			}
			contenedor.replaceChildren();
			if (grupos.length === 0) {
				delete contenedor.dataset.firmaCoordenadas;
				const mensaje = document.createElement("p");
				mensaje.textContent = "Seleccione un elemento del mapa para ver sus coordenadas.";
				contenedor.appendChild(mensaje);
				return;
			}
			contenedor.dataset.firmaCoordenadas = firma;
			grupos.forEach((grupo, indiceGrupo) => {
				const seccion = document.createElement("section");
				seccion.className = "grupo-coordenadas-mapa";
				const titulo = document.createElement("h4");
				titulo.textContent = grupo.titulo;
				const lista = document.createElement("ol");
				grupo.puntos.forEach((punto, indicePunto) => {
					const coordenada = document.createElement("li");
					coordenada.className = "coordenada-mapa";
					coordenada.dataset.grupoCoordenadas = String(indiceGrupo);
					coordenada.dataset.puntoCoordenadas = String(indicePunto);
					for (const eje of ["x", "y"]) {
						const etiqueta = document.createElement("label");
						etiqueta.textContent = eje.toUpperCase();
						const entrada = document.createElement("input");
						entrada.type = "number";
						entrada.step = "any";
						entrada.value = String(punto[eje]);
						entrada.dataset.eje = eje;
						entrada.setAttribute(
							"aria-label",
							`${grupo.titulo}, punto ${indicePunto + 1}, ${eje.toUpperCase()}`
						);
						etiqueta.appendChild(entrada);
						coordenada.appendChild(etiqueta);
					}
					coordenada.querySelectorAll("input").forEach(entrada => {
						entrada.addEventListener("change", () => {
							const fila = entrada.closest(".coordenada-mapa");
							const x = fila.querySelector('[data-eje="x"]').valueAsNumber;
							const y = fila.querySelector('[data-eje="y"]').valueAsNumber;
							if (![x, y].every(Number.isFinite)) {
								mostrarEstado("Ingrese valores numéricos válidos para X e Y.", "error");
								return;
							}
							try {
								editorMapa?.actualizarCoordenada(indiceGrupo, indicePunto, x, y);
							} catch (error) {
								mostrarError(error);
							}
						});
					});
					lista.appendChild(coordenada);
				});
				seccion.append(titulo, lista);
				contenedor.appendChild(seccion);
			});
		},
		onDivision:solicitud => abrirDialogoDivision(solicitud, campagna),
		onActionComplete:() => seleccionarHerramientaMapa("seleccionar")
	});
	editorMapa.establecerPotrero(
		document.querySelector("#potreroEdicionMapa").value,
		false
	);
	document.querySelector("#panelEdicionMapa").hidden = false;
	document.querySelector("#opcionesAvanzadasMapa").hidden = true;
	document.querySelector("#btnVistaAvanzadaMapa").setAttribute("aria-expanded", "false");
	document.querySelector("#btnPuntosColoresMapa").textContent = "Ocultar puntos de colores";
	document.querySelector("#btnPuntosColoresMapa").setAttribute("aria-pressed", "true");
	document.querySelector("#btnIniciarEdicionMapa").hidden = true;
	document.querySelector(".ayuda-edicion-plano").hidden = false;
	document.body.classList.add("mapa-en-edicion");
	for (const id of ["btnAbrir", "btnGuardar", "btnAbrirServidor", "btnGuardarServidor", "btnIniciarSesion", "btnCerrarSesion"]) {
		const boton = document.getElementById(id);
		if (boton) {
			boton.disabled = true;
		}
	}
	seleccionarHerramientaMapa("seleccionar");
	mostrarEstado("Edición del mapa iniciada. Los cambios se aplicarán al finalizar.", "success");
}

function cerrarEdicionMapa() {
	editorMapa?.destruir();
	editorMapa = null;
	document.querySelector("#panelEdicionMapa").hidden = true;
	document.querySelector("#opcionesAvanzadasMapa").hidden = true;
	document.querySelector("#btnVistaAvanzadaMapa").setAttribute("aria-expanded", "false");
	document.querySelector("#btnIniciarEdicionMapa").hidden = false;
	document.querySelector(".ayuda-edicion-plano").hidden = true;
	document.body.classList.remove("mapa-en-edicion");
	restaurarZoomMapa();
	for (const id of ["btnAbrir", "btnGuardar", "btnAbrirServidor", "btnGuardarServidor", "btnIniciarSesion", "btnCerrarSesion"]) {
		const boton = document.getElementById(id);
		if (boton) {
			boton.disabled = false;
		}
	}
	document.querySelector("#dialogoDivisionMapa").close();
	document.querySelector("#opcionesUnion").hidden = true;
	document.querySelector("#opcionesRayado").hidden = true;
	document.querySelector("#btnCerrarFormaMapa").hidden = true;
	renderizarDatos();
}

function llenarSelectCultivosDivision(select) {
	select.replaceChildren();
	const inicial = document.createElement("option");
	inicial.value = "";
	inicial.textContent = "Seleccionar cultivo";
	inicial.disabled = true;
	inicial.selected = true;
	select.appendChild(inicial);
	for (const cultivo of [Cultivo.SIN_SEMBRAR, ...listaCultivos.map(item => item.getNombre())]) {
		const opcion = document.createElement("option");
		opcion.value = cultivo;
		opcion.textContent = cultivo;
		select.appendChild(opcion);
	}
}

function abrirDialogoDivision(solicitud, campagna) {
	const dialogo = document.querySelector("#dialogoDivisionMapa");
	dialogo.dataset.potrero = solicitud.potrero;
	for (const [indice, etiqueta] of solicitud.etiquetas.entries()) {
		document.querySelector(`#etiquetaSeccion${indice + 1}`).value = etiqueta;
		llenarSelectCultivosDivision(document.querySelector(`#cultivoSeccion${indice + 1}`));
		document.querySelector(`#hectareasSeccion${indice + 1}`).value = "";
		document.querySelector(`#sembradasSeccion${indice + 1}`).value = "";
	}
	dialogo.showModal();
}

function confirmarDivisionMapa(evento) {
	evento.preventDefault();
	const campagna = actualizarSelectores(selectorAgno.value, selectorCampagna.value);
	if (!campagna || !editorMapa) {
		throw new Error("La campaña dejó de estar disponible durante la división.");
	}
	const dialogo = document.querySelector("#dialogoDivisionMapa");
	const original = campagna.getPotreros().find(potrero =>
		potrero.getNumero() === dialogo.dataset.potrero
	);
	if (!original) {
		throw new Error(`No existe el potrero "${dialogo.dataset.potrero}".`);
	}
	const datos = [1, 2].map(indice => {
		const numero = document.querySelector(`#etiquetaSeccion${indice}`).value.trim();
		const nombreCultivo = document.querySelector(`#cultivoSeccion${indice}`).value;
		const cultivo = nombreCultivo === Cultivo.SIN_SEMBRAR
			? Cultivo.SIN_SEMBRAR
			: listaCultivos.find(item => item.getNombre() === nombreCultivo);
		if (!numero || !cultivo) {
			throw new Error("Complete la etiqueta y el cultivo de las dos secciones.");
		}
		const nueva = new Potrero(
			numero,
			Number(document.querySelector(`#hectareasSeccion${indice}`).value),
			cultivo,
			Number(document.querySelector(`#sembradasSeccion${indice}`).value)
		);
		nueva.actualizar({
			hectareas:nueva.getHectareas(),
			cultivo,
			hectareasSembradas:nueva.getHectareasSembradas()
		});
		return nueva;
	});
	const otrasEtiquetas = campagna.getPotreros()
		.filter(potrero => potrero !== original)
		.map(potrero => potrero.getNumero());
	if (new Set(datos.map(potrero => potrero.getNumero())).size !== 2 ||
		datos.some(potrero => otrasEtiquetas.includes(potrero.getNumero()))) {
		throw new Error("Las etiquetas de las secciones deben ser distintas y no estar en uso.");
	}

	historialMapa.push(capturarEstadoCampagna(campagna));
	const potreros = campagna.getPotreros();
	const indiceOriginal = potreros.indexOf(original);
	potreros.splice(indiceOriginal, 1, ...datos);
	campagna.setPotreros(potreros);
	editorMapa.completarDivision(datos.map(potrero => potrero.getNumero()));
	actualizarSelectorPotrerosMapa(campagna, datos[0].getNumero());
	dialogo.close();
	renderizarDatos();
	mostrarEstado(`El potrero se dividió en ${datos[0].getNumero()} y ${datos[1].getNumero()}.`, "success");
}

function unirSubseccionSeleccionada() {
	const campagna = actualizarSelectores(selectorAgno.value, selectorCampagna.value);
	const origen = document.querySelector("#potreroEdicionMapa").value;
	const destino = document.querySelector("#seccionDestinoUnion").value;
	if (!campagna || !editorMapa || !origen || !destino) {
		throw new Error("Seleccione la subsección que desea eliminar y la sección de destino.");
	}
	const mapa = editorMapa.obtenerDatos();
	const lote = mapa.lotes.find(item =>
		(item.zonas || []).some(zona => zona.numero === origen)
	);
	if (!lote || origen === String(lote.n) || !/^\d+[A-Za-z]+$/.test(origen)) {
		throw new Error("No se permite eliminar potreros completos; seleccione una subsección.");
	}
	const seccionDestino = lote.zonas.find(zona => zona.numero === destino);
	if (!seccionDestino) {
		throw new Error("La sección de destino debe pertenecer al mismo potrero.");
	}
	const potreroOrigen = campagna.getPotreros().find(potrero => potrero.getNumero() === origen);
	const potreroDestino = campagna.getPotreros().find(potrero => potrero.getNumero() === destino);
	if (!potreroOrigen || !potreroDestino) {
		throw new Error("No se encontraron los datos agrícolas de las dos secciones.");
	}
	if (potreroOrigen.getCultivo() !== potreroDestino.getCultivo()) {
		throw new Error("No se pueden unir secciones con cultivos distintos.");
	}
	const quedaraUnSoloPotrero = lote.zonas.length === 2;
	const numeroFinal = quedaraUnSoloPotrero ? String(lote.n) : destino;
	const numeroOcupado = campagna.getPotreros().some(potrero =>
		potrero !== potreroOrigen &&
		potrero !== potreroDestino &&
		potrero.getNumero() === numeroFinal
	);
	if (numeroOcupado) {
		throw new Error(`No se puede renombrar la sección como "${numeroFinal}" porque ese número ya está en uso.`);
	}
	historialMapa.push(capturarEstadoCampagna(campagna));
	const numeroCanonico = editorMapa.unirSeccion(origen, destino);
	potreroDestino.actualizar({
		hectareas:potreroDestino.getHectareas() + potreroOrigen.getHectareas(),
		cultivo:potreroDestino.getCultivo(),
		hectareasSembradas:potreroDestino.getHectareasSembradas() + potreroOrigen.getHectareasSembradas()
	});
	potreroDestino.setNumero(numeroCanonico);
	campagna.setPotreros(campagna.getPotreros().filter(potrero => potrero !== potreroOrigen));
	actualizarSelectorPotrerosMapa(campagna, numeroCanonico);
	renderizarDatos();
	mostrarEstado(`Se unió ${origen} con ${destino}. El potrero ahora se identifica como ${numeroCanonico}.`, "success");
}

function deshacerEdicionMapa() {
	const campagna = actualizarSelectores(selectorAgno.value, selectorCampagna.value);
	if (!campagna || !editorMapa || historialMapa.length === 0) {
		return;
	}
	restaurarEstadoCampagna(campagna, historialMapa.pop());
	editorMapa.reemplazarDatos(campagna.getMapa());
	actualizarSelectorPotrerosMapa(campagna);
	renderizarDatos();
}

selectorAgno.addEventListener("change", () => renderizarDatos());
selectorCampagna.addEventListener("change", () => renderizarDatos());
cuerpoPotreros.addEventListener("input", () => {
	if (enEdicion) {
		hayCambiosEnEdicion = true;
	}
});
cuerpoPotreros.addEventListener("change", () => {
	if (enEdicion) {
		hayCambiosEnEdicion = true;
	}
});
renderizarDatos();

//-----------------------Manejo de datos-----------------------------
document.getElementById("btnAbrir").addEventListener("click", async () => {
	try {
		const datos = await abrirArchivo();
		listaCampagnas = datos.listaCampagnas;
		listaPotreros = datos.listaPotreros;
		listaCultivos = datos.listaCultivos;
		coloresCultivos = datos.coloresCultivos;
		hayCambiosSinGuardar = false;
		hayCambiosEnEdicion = false;
		renderizarDatos();
		mostrarEstado("Archivo abierto correctamente.", "success");
	} catch (error) {
		mostrarError(error);
	}
});
document.getElementById("btnGuardar").addEventListener("click", async () => {
	try {
		if (enEdicion) {
			if (guardarPotrero()) {
				hayCambiosSinGuardar = true;
			}
			enEdicion = false;
			hayCambiosEnEdicion = false;
			renderizarDatos();
		}
		await guardarArchivo(listaCampagnas, listaPotreros, listaCultivos, coloresCultivos);
		hayCambiosSinGuardar = false;
		mostrarEstado("Archivo guardado correctamente.", "success");
	} catch (error) {
		mostrarError(error);
	}
});
document.getElementById("btnEditarPotreros").addEventListener("click", () => {
	if (!enEdicion) {
		enEdicion = true;
		renderizarDatos();
		return;
	}
	try {
		if (guardarPotrero()) {
			hayCambiosSinGuardar = true;
		}
		enEdicion = false;
		hayCambiosEnEdicion = false;
		renderizarDatos();
		mostrarEstado("Potreros actualizados correctamente.", "success");
	} catch (error) {
		mostrarError(error);
	}
});
document.getElementById("btnCancelarPotreros").addEventListener("click", () => {
	enEdicion = false;
	hayCambiosEnEdicion = false;
	renderizarDatos();
	mostrarEstado("Se descartaron los cambios de los potreros.", "success");
});
document.querySelector("#btnIniciarEdicionMapa").addEventListener("click", () => {
	try {
		iniciarEdicionMapa();
	} catch (error) {
		mostrarError(error);
	}
});
document.querySelector("#btnAyudaMapa").addEventListener("click", () => {
	document.querySelector("#dialogoAyudaMapa").showModal();
});
document.querySelector("#btnCerrarAyudaMapa").addEventListener("click", () => {
	document.querySelector("#dialogoAyudaMapa").close();
});
document.querySelector("#btnVistaAvanzadaMapa").addEventListener("click", evento => {
	const panel = document.querySelector("#opcionesAvanzadasMapa");
	panel.hidden = !panel.hidden;
	evento.currentTarget.setAttribute("aria-expanded", String(!panel.hidden));
});
document.querySelector("#btnPuntosColoresMapa").addEventListener("click", evento => {
	const visibles = evento.currentTarget.getAttribute("aria-pressed") !== "true";
	evento.currentTarget.setAttribute("aria-pressed", String(visibles));
	evento.currentTarget.textContent = visibles
		? "Ocultar puntos de colores"
		: "Mostrar puntos de colores";
	editorMapa?.establecerPuntosColoresVisibles(visibles);
});
document.querySelector("#potreroEdicionMapa").addEventListener("change", evento => {
	if (!editorMapa) {
		return;
	}
	if (!evento.target.value) {
		editorMapa.establecerPotrero("", false);
		restaurarZoomMapa();
	} else if (["seleccionar", "subseccion", "punto", "unir"].includes(modoEditorMapa)) {
		editorMapa.establecerPotrero(evento.target.value);
	}
	const selectorDestino = document.querySelector("#seccionDestinoUnion");
	selectorDestino.replaceChildren();
	const mapa = editorMapa.obtenerDatos();
	const lote = mapa.lotes.find(item =>
		(item.zonas || []).some(zona => zona.numero === evento.target.value)
	);
	const destinos = (lote?.zonas || [])
		.map(zona => zona.numero)
		.filter(numero => numero !== evento.target.value);
	for (const numero of destinos) {
		const opcion = document.createElement("option");
		opcion.value = numero;
		opcion.textContent = `Potrero ${numero}`;
		selectorDestino.appendChild(opcion);
	}
});
document.querySelector("#btnHerramientaSeleccionar").addEventListener("click", () => {
	seleccionarHerramientaMapa("seleccionar");
	editorMapa?.establecerPotrero(document.querySelector("#potreroEdicionMapa").value);
});
document.querySelector("#btnHerramientaSubseccion").addEventListener("click", () => {
	seleccionarHerramientaMapa("subseccion");
	editorMapa?.establecerPotrero(document.querySelector("#potreroEdicionMapa").value);
	mostrarEstado("Marque dos puntos para la línea divisoria y un tercer punto del lado que será la primera sección.", "success");
});
document.querySelector("#btnHerramientaPunto").addEventListener("click", () => {
	seleccionarHerramientaMapa("punto");
	mostrarEstado("Seleccione el elemento y haga clic cerca del borde donde desea insertar su punto intermedio.", "success");
});
document.querySelector("#btnHerramientaZona").addEventListener("click", () => {
	seleccionarHerramientaMapa("zona");
	mostrarEstado("Marque los vértices de la zona y pulse “Finalizar zona” para cerrarla.", "success");
});
document.querySelector("#btnHerramientaCirculo").addEventListener("click", () => {
	seleccionarHerramientaMapa("circulo");
	mostrarEstado(
		document.querySelector("#formaOvalada").checked
			? "Marque el centro; luego, los puntos que definen el ancho y la altura del óvalo."
			: "Haga clic para marcar el centro y vuelva a hacer clic para definir el radio.",
		"success"
	);
});
document.querySelector("#formaOvalada").addEventListener("change", evento => {
	if (modoEditorMapa === "circulo") {
		mostrarEstado(
			evento.target.checked
				? "Marque el centro; luego, los puntos que definen el ancho y la altura del óvalo."
				: "Haga clic para marcar el centro y luego el radio del círculo.",
			"success"
		);
	}
});
document.querySelector("#btnHerramientaEliminarElemento").addEventListener("click", () => {
	seleccionarHerramientaMapa("eliminarElemento");
	mostrarEstado("Haga clic en una zona o circunferencia para eliminarla.", "success");
});
document.querySelector("#btnHerramientaEliminar").addEventListener("click", () => {
	seleccionarHerramientaMapa("unir");
	const selector = document.querySelector("#potreroEdicionMapa");
	selector.dispatchEvent(new Event("change"));
	mostrarEstado("Seleccione una subsección y el destino para unirla. No se pueden eliminar potreros completos.", "success");
});
document.querySelector("#btnCerrarFormaMapa").addEventListener("click", () => {
	try {
		editorMapa?.finalizarZona();
	} catch (error) {
		mostrarError(error);
	}
});
document.querySelector("#btnConfirmarUnion").addEventListener("click", () => {
	try {
		unirSubseccionSeleccionada();
	} catch (error) {
		mostrarError(error);
	}
});
document.querySelector("#formDivisionMapa").addEventListener("submit", evento => {
	try {
		confirmarDivisionMapa(evento);
	} catch (error) {
		mostrarError(error);
	}
});
document.querySelector("#btnCancelarDivisionMapa").addEventListener("click", () => {
	editorMapa?.cancelarDivision();
	document.querySelector("#dialogoDivisionMapa").close();
});
document.querySelector("#btnDeshacerMapa").addEventListener("click", () => {
	deshacerEdicionMapa();
});
document.querySelector("#btnCancelarEdicionMapa").addEventListener("click", async () => {
	if (hayCambiosEnEdicion) {
		let confirmado;
		try {
			confirmado = await confirmarAccion("¿Desea descartar todos los cambios del mapa?");
		} catch (error) {
			mostrarError(error);
			return;
		}
		if (!confirmado) {
			return;
		}
	}
	const campagna = actualizarSelectores(selectorAgno.value, selectorCampagna.value);
	if (campagna && estadoInicialMapa) {
		restaurarEstadoCampagna(campagna, estadoInicialMapa);
	}
	hayCambiosEnEdicion = false;
	estadoInicialMapa = null;
	cerrarEdicionMapa();
	mostrarEstado("Se descartaron los cambios de edición del mapa.", "success");
});
document.querySelector("#btnFinalizarEdicionMapa").addEventListener("click", () => {
	if (hayCambiosEnEdicion) {
		hayCambiosSinGuardar = true;
	}
	hayCambiosEnEdicion = false;
	estadoInicialMapa = null;
	cerrarEdicionMapa();
	mostrarEstado(
		hayCambiosSinGuardar
			? "Edición finalizada. Use “Guardar JSON” para guardar los cambios en el archivo."
			: "Edición finalizada sin cambios.",
		"success"
	);
});
document.getElementById("btnNuevaCampagna").addEventListener("click", () => {
	if(!enNuevaCampagna) {
		enNuevaCampagna = true;
		formCampagna.hidden = enNuevaCampagna;
		document.querySelector("#btnNuevaCampagna").textContent = "Nueva campaña";
	} else {
		actualizarSelectorMapaCampagna();
		enNuevaCampagna = false;
		formCampagna.hidden = enNuevaCampagna;
		document.querySelector("#btnNuevaCampagna").textContent = "Cancelar nueva campaña";
	}
});
document.getElementById("bntCrearNuevaCampagna").addEventListener("click", () => {
	try {
		nuevaCampagna();
		enNuevaCampagna = true;
		formCampagna.hidden = enNuevaCampagna;
		document.querySelector("#btnNuevaCampagna").textContent = "Nueva campaña";
		mostrarEstado("Campaña creada correctamente.", "success");
	} catch (error) {
		mostrarError(error);
	}
});
document.getElementById("btnAbrirServidor").addEventListener("click", async () => {
	try {
		const datos = await cargarDesdePHP();
		listaCampagnas = datos.listaCampagnas;
		listaPotreros = datos.listaPotreros;
		listaCultivos = datos.listaCultivos;
		coloresCultivos = datos.coloresCultivos;
		hayCambiosSinGuardar = false;
		hayCambiosEnEdicion = false;
		datosPHPDisponibles = true;
		actualizarInterfazSesion(obtenerUsuarioPHP());
		renderizarDatos();
		mostrarEstado("Datos cargados desde el servidor.", "success");
	} catch (error) {
		mostrarError(error);
	}
});
document.getElementById("btnGuardarServidor").addEventListener("click", async () => {
	try {
		if (enEdicion) {
			if (guardarPotrero()) {
				hayCambiosSinGuardar = true;
			}
			enEdicion = false;
			hayCambiosEnEdicion = false;
			renderizarDatos();
		}
		await guardarEnPHP(listaCampagnas, listaPotreros, listaCultivos, coloresCultivos);
		hayCambiosSinGuardar = false;
		mostrarEstado("Datos guardados en el servidor correctamente.", "success");
	} catch (error) {
		mostrarError(error);
	}
});
function actualizarInterfazSesion(usuario) {
	const autenticado = Boolean(usuario);
	botonIniciarSesion.hidden = autenticado;
	botonCerrarSesion.hidden = !autenticado;
	document.querySelector("#sesionActiva").hidden = !autenticado;
	document.querySelector("#sesionActiva").textContent = autenticado
		? `Sesión: ${usuario.user}`
		: "";
	document.querySelector("#btnAbrirServidor").hidden = !autenticado;
	document.querySelector("#btnGuardarServidor").hidden =
		!autenticado || !datosPHPDisponibles || usuario.role !== "editor";
}

botonIniciarSesion.addEventListener("click", () => {
	dialogoLogin.showModal();
	document.querySelector("#usuarioLogin").focus();
});
document.querySelector("#btnCancelarLogin").addEventListener("click", () => {
	dialogoLogin.close();
});
formularioLogin.addEventListener("submit", async evento => {
	evento.preventDefault();
	const botonEnviar = document.querySelector("#btnEnviarLogin");
	const datos = new FormData(formularioLogin);
	botonEnviar.disabled = true;
	try {
		const usuario = await loginPHP(
			datos.get("user").toString(),
			datos.get("password").toString()
		);
		actualizarInterfazSesion(usuario);
		formularioLogin.reset();
		dialogoLogin.close();
	} catch (error) {
		mostrarError(error);
		return;
	} finally {
		botonEnviar.disabled = false;
	}

	try {
		const datos = await cargarDesdePHP();
		listaCampagnas = datos.listaCampagnas;
		listaPotreros = datos.listaPotreros;
		listaCultivos = datos.listaCultivos;
		coloresCultivos = datos.coloresCultivos;
		hayCambiosSinGuardar = false;
		hayCambiosEnEdicion = false;
		datosPHPDisponibles = true;
		actualizarInterfazSesion(obtenerUsuarioPHP());
		renderizarDatos();
		mostrarEstado("Sesión iniciada y datos cargados correctamente.", "success");
	} catch (error) {
		mostrarError(error);
	}
});
botonCerrarSesion.addEventListener("click", async () => {
	if (hayCambiosSinGuardar || hayCambiosEnEdicion) {
		let confirmado;
		try {
			confirmado = await confirmarAccion("Hay cambios sin guardar. ¿Desea cerrar sesión y descartarlos?");
		} catch (error) {
			mostrarError(error);
			return;
		}
		if (!confirmado) {
			return;
		}
	}

	botonCerrarSesion.disabled = true;
	try {
		await logoutPHP();
		listaCampagnas = [];
		listaPotreros = [];
		listaCultivos = [];
		coloresCultivos = {};
		hayCambiosSinGuardar = false;
		hayCambiosEnEdicion = false;
		datosPHPDisponibles = false;
		actualizarInterfazSesion(null);
		renderizarDatos();
		mostrarEstado("Sesión cerrada correctamente.", "success");
	} catch (error) {
		mostrarError(error);
	} finally {
		botonCerrarSesion.disabled = false;
	}
});
document.getElementById("btnNuevoCultivo").addEventListener("click", () => {
	formCultivo.hidden = false;
});
document.getElementById("btnCancelarCultivo").addEventListener("click", (e) => {
	formCultivo.hidden = true;
	e.preventDefault();
});
const nombreCultivoForm = document.getElementById("nombreCultivoForm");
const inputColor = document.getElementById("color");
const selectorCultivoBorrar = document.getElementById("cultivoABorrar");
const botonConfirmarBorrarCultivo = document.getElementById("btnConfirmarBorrarCultivo");
inputColor.addEventListener("input", () => {
    inputColor.value;
});
function cultivoEstaEnUso(cultivo) {
	return listaCampagnas.some(campagna =>
		campagna.getPotreros().some(potrero => {
			const cultivoAsignado = potrero.getCultivo();
			return cultivoAsignado instanceof Cultivo &&
				cultivoAsignado.getNombre() === cultivo.getNombre();
		})
	);
}
document.getElementById("btnGuardarCultivo").addEventListener("click", (e) => {
	e.preventDefault();
	if(nombreCultivoForm.value.trim() === "") {
		mostrarEstado("Debe introducir un nombre para el cultivo", "error");
	} else {
		listaCultivos.push(new Cultivo(nombreCultivoForm.value, inputColor.value));
    	coloresCultivos[nombreCultivoForm.value] = inputColor.value;
		renderizarDatos();
	}
});
document.getElementById("btnBorrarCultivo").addEventListener("click", (e) => {
	e.preventDefault();
	if (!selectorCultivoBorrar.isConnected) {
		e.currentTarget.after(selectorCultivoBorrar, botonConfirmarBorrarCultivo);
	}
	selectorCultivoBorrar.replaceChildren();
	botonConfirmarBorrarCultivo.hidden = true;

	if (enEdicion) {
		selectorCultivoBorrar.hidden = true;
		mostrarEstado("Guarde o cancele la edición de potreros antes de borrar cultivos.", "error");
		return;
	}

	if (listaCultivos.length === 0) {
		const opcion = document.createElement("option");
		opcion.value = "";
		opcion.textContent = "No hay cultivos disponibles";
		opcion.disabled = true;
		opcion.selected = true;
		selectorCultivoBorrar.appendChild(opcion);
	} else {
		const opcionInicial = document.createElement("option");
		opcionInicial.value = "";
		opcionInicial.textContent = "Seleccionar cultivo";
		opcionInicial.disabled = true;
		opcionInicial.selected = true;
		selectorCultivoBorrar.appendChild(opcionInicial);

		for (const [indice, cultivo] of listaCultivos.entries()) {
			const opcion = document.createElement("option");
			opcion.value = String(indice);
			opcion.textContent = cultivo.getNombre();
			opcion.disabled = cultivoEstaEnUso(cultivo);
			if (opcion.disabled) {
				opcion.textContent += " (en uso; no se puede borrar)";
			}
			selectorCultivoBorrar.appendChild(opcion);
		}
	}

	selectorCultivoBorrar.hidden = false;
});
selectorCultivoBorrar.addEventListener("change", () => {
	const opcionSeleccionada = selectorCultivoBorrar.selectedOptions[0];
	botonConfirmarBorrarCultivo.hidden = !opcionSeleccionada || opcionSeleccionada.disabled;
});
botonConfirmarBorrarCultivo.addEventListener("click", () => {
	if (enEdicion) {
		mostrarEstado("Guarde o cancele la edición de potreros antes de borrar cultivos.", "error");
		return;
	}
	if (selectorCultivoBorrar.value === "") {
		mostrarEstado("Seleccione un cultivo para borrar.", "error");
		return;
	}

	const indiceCultivo = Number(selectorCultivoBorrar.value);
	const cultivo = listaCultivos[indiceCultivo];
	if (!Number.isInteger(indiceCultivo) || !cultivo) {
		mostrarEstado("El cultivo seleccionado ya no está disponible.", "error");
		return;
	}
	if (cultivoEstaEnUso(cultivo)) {
		mostrarEstado(`No se puede borrar "${cultivo.getNombre()}" porque está utilizado en una campaña.`, "error");
		return;
	}

	listaCultivos.splice(indiceCultivo, 1);
	if (!listaCultivos.some(item => item.getNombre() === cultivo.getNombre())) {
		delete coloresCultivos[cultivo.getNombre()];
	}
	for (const campagna of listaCampagnas) {
		campagna.reCalcularSuperficies();
	}
	selectorCultivoBorrar.remove();
	botonConfirmarBorrarCultivo.remove();
	hayCambiosSinGuardar = true;
	renderizarDatos();
	mostrarEstado(`Cultivo "${cultivo.getNombre()}" eliminado correctamente.`, "success");
});




// Los datos privados solo se cargan después de autenticar con la API.
function init() {
	actualizarInterfazSesion(obtenerUsuarioPHP());
	mostrarEstado("Inicie sesión para cargar los datos.", "success");
}

init();