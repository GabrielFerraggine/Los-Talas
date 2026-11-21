const URL_SERVIDOR = "http://localhost:3000"; 
const API_KEY = "";                           

let manejadorDelArchivo = null;

function serializarDatos(listaCampagnas, listaPotreros, listaCultivos, coloresCultivos) {
    const campagnaReciente = campagnaMasReciente(listaCampagnas);
    return JSON.stringify(
        {
            campagnas: listaCampagnas,
            potreros: campagnaReciente ? campagnaReciente.getPotreros() : listaPotreros,
            mapa: campagnaReciente ? campagnaReciente.getMapa() : crearMapaPorDefecto(),
            listaCultivos: listaCultivos.map(cultivo => cultivo.getNombre()),
            coloresCultivos
        },
        null,
        2
    );
}

//Procesa los datos para ambos en local y servidor
function procesarDatos(data) {
    if (
        !data ||
        !Array.isArray(data.campagnas) ||
        !Array.isArray(data.listaCultivos) ||
        (Object.prototype.hasOwnProperty.call(data, "coloresCultivos") &&
            (!data.coloresCultivos || typeof data.coloresCultivos !== "object" || Array.isArray(data.coloresCultivos))) ||
        (Object.prototype.hasOwnProperty.call(data, "potreros") && !Array.isArray(data.potreros))
    ) {
        throw new Error("El JSON debe incluir las listas campagnas, potreros y listaCultivos.");
    }

    if (data.listaCultivos.some(cultivo => typeof cultivo !== "string")) {
        throw new Error("Cada elemento de listaCultivos debe ser un nombre de cultivo.");
    }

    const coloresCultivos = data.coloresCultivos || {};
    const listaCultivos = data.listaCultivos.map(
        nombre => new Cultivo(nombre, coloresCultivos[nombre])
    );
    const mapaPorDefecto = Object.prototype.hasOwnProperty.call(data, "mapa")
        ? normalizarMapa(data.mapa)
        : crearMapaPorDefecto();
    const listaCampagnas = data.campagnas.map(
        campagna => Campagna.fromJSON(campagna, listaCultivos, mapaPorDefecto)
    );
    const campagnaReciente = campagnaMasReciente(listaCampagnas);
    const listaPotreros = campagnaReciente
        ? campagnaReciente.getPotreros()
        : Array.isArray(data.potreros)
            ? data.potreros.map(potrero => Potrero.fromJSON(potrero, listaCultivos))
            : [];

    return {
        listaCampagnas,
        listaPotreros,
        listaCultivos,
        coloresCultivos
    };
}

function cabeceras(extra = {}) {
    return API_KEY ? { ...extra, "x-api-key": API_KEY } : extra;
}

//----------------------Servidor------------------------------
async function cargarDesdeServidor() {
    const resp = await fetch(`${URL_SERVIDOR}/cargar`, { headers: cabeceras() });

    if (resp.status === 404) {
        //Todavía no hay datos guardados
        return { listaCampagnas: [], listaPotreros: [], listaCultivos: [], coloresCultivos: {} };
    }
    if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || `Error del servidor (${resp.status})`);
    }

    return procesarDatos(await resp.json());
}

async function guardarEnServidor(listaCampagnas, listaPotreros, listaCultivos, coloresCultivos) {
    const resp = await fetch(`${URL_SERVIDOR}/guardar`, {
        method: "POST",
        headers: cabeceras({ "Content-Type": "application/json" }),
        body: serializarDatos(listaCampagnas, listaPotreros, listaCultivos, coloresCultivos)
    });

    const resultado = await resp.json().catch(() => ({}));
    if (!resp.ok || !resultado.ok) {
        throw new Error(resultado.error || `Error del servidor (${resp.status})`);
    }
    return resultado;
}

//------------------------ Archivo local----------------------------
async function abrirArchivo() {
    if (typeof window.showOpenFilePicker !== "function") {
        throw new Error("Este navegador no permite abrir archivos desde la aplicación.");
    }
    const [archivoSeleccionado] = await window.showOpenFilePicker({
        types: [{ description: "JSON", accept: { "application/json": [".json"] } }]
    });
    const archivo = await archivoSeleccionado.getFile();
    const resultado = procesarDatos(JSON.parse(await archivo.text()));
    manejadorDelArchivo = archivoSeleccionado;
    return resultado;
}

async function guardarArchivo(listaCampagnas, listaPotreros, listaCultivos, coloresCultivos) {
    if (!manejadorDelArchivo) {
        if (typeof window.showSaveFilePicker !== "function") {
            throw new Error("Este navegador no permite guardar archivos desde la aplicación.");
        }
        manejadorDelArchivo = await window.showSaveFilePicker({
            suggestedName: "datos.json",
            types: [{ description: "JSON", accept: { "application/json": [".json"] } }]
        });
    }
    const escritura = await manejadorDelArchivo.createWritable();
    await escritura.write(serializarDatos(listaCampagnas, listaPotreros, listaCultivos, coloresCultivos));
    await escritura.close();
}



//--------------------------Uso en Netlify----------------------------------
const URL_DATOS_POR_DEFECTO = "datos.json";

async function abrirArchivoPorDefecto() {
    const resp = await fetch(URL_DATOS_POR_DEFECTO, { cache: "no-store" });
    if (!resp.ok) {
        throw new Error(`No se pudo cargar ${URL_DATOS_POR_DEFECTO} (${resp.status})`);
    }
    return procesarDatos(await resp.json());
}