let listaCampagnas = [];
let listaPotreros = [];
//Arreglo con los objetos Cultivo
let listaCultivos = [];
//Mapa con los colores
let coloresCultivos = {};
let hayCambiosSinGuardar = false;
let hayCambiosEnEdicion = false;

window.addEventListener("beforeunload", (e) => {
	if (hayCambiosSinGuardar || hayCambiosEnEdicion) {
		e.preventDefault();
		e.returnValue = "";
	}
});

const selectorTema = document.querySelector("#modoOscuro");
const estadoApp = document.querySelector("#estado-app");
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
let enNuevaCampagna = true;

const cuerpoPotreros = document.querySelector("#potreros-cuerpo");
const superficies = document.querySelector("#superficies");
const selectorAgno = document.querySelector("#agno");
const selectorCampagna = document.querySelector("#campagna");
let enEdicion = false;
const botonEditarPotreros = document.querySelector("#btnEditarPotreros");
const botonCancelarPotreros = document.querySelector("#btnCancelarPotreros");
const formCultivo = document.querySelector("#nuevoCultivoForm");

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
function nuevaCampagna() {
	const datosForm = new FormData(formCampagna);
	const agnoInic = parseInt(datosForm.get("agnoCampagnaForm"));
	const tipoCampagna = datosForm.get("tipoCampagnaForm");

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
	const mapaBaseCampagna = campagnaReciente
		? campagnaReciente.getMapa()
		: crearMapaPorDefecto();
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
document.getElementById("btnNuevaCampagna").addEventListener("click", () => {
	if(!enNuevaCampagna) {
		enNuevaCampagna = true;
		formCampagna.hidden = enNuevaCampagna;
		document.querySelector("#btnNuevaCampagna").textContent = "Nueva campaña";
	} else {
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
		const datos = await cargarDesdeServidor();
		listaCampagnas = datos.listaCampagnas;
		listaPotreros = datos.listaPotreros;
		listaCultivos = datos.listaCultivos;
		coloresCultivos = datos.coloresCultivos;
		hayCambiosSinGuardar = false;
		hayCambiosEnEdicion = false;
		renderizarDatos();
		mostrarEstado("Comunicacion correcta con el servidor.", "success");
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
		await guardarEnServidor(listaCampagnas, listaPotreros, listaCultivos, coloresCultivos);
		hayCambiosSinGuardar = false;
		mostrarEstado("Archivo guardado en servidor correctamente.", "success");
	} catch (error) {
		mostrarError(error);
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




//-------------------------init para Netlify------------------
async function init() {
    try {
        const datos = await abrirArchivoPorDefecto();
        listaCampagnas = datos.listaCampagnas;
        listaPotreros = datos.listaPotreros;
        listaCultivos = datos.listaCultivos;
        coloresCultivos = datos.coloresCultivos;
        hayCambiosSinGuardar = false;
        hayCambiosEnEdicion = false;
        renderizarDatos();
        mostrarEstado("Datos cargados correctamente.", "success");
    } catch (error) {
        mostrarError(error);
    }
}

init();