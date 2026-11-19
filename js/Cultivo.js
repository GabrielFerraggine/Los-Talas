class Cultivo {
    static SIN_SEMBRAR = "-";
    static #clavesAnteriores = {
        CEBADA: "Cebada",
        GIRASOL: "Girasol",
        MAIZ: "Maíz",
        RYE_GRASS: "Rye Grass",
        SOJA: "Soja",
        SOJA_2DA: "Soja 2da",
        SORGO_F: "Sorgo f",
        TRIGO: "Trigo",
        PASTURAS: "Pasturas",
        VI_CN: "VI CN"
    };

    #nombre;
    #color;

    constructor(nombre, color) {
        this.#nombre = nombre;
        this.#color = color || "#CCCCCC";
    }

    getNombre() {
        return this.#nombre;
    }

    getColor() {
        return this.#color;
    }

    setNombre(nombre) {
        this.#nombre = nombre;
    }

    setColor(color) {
        this.#color = color;
    }

    static desdeJSON(valor, listaCultivos) {
        if (valor === "SIN_SEMBRAR" || valor === Cultivo.SIN_SEMBRAR) {
            return Cultivo.SIN_SEMBRAR;
        }

        const nombre = Cultivo.#clavesAnteriores[valor] || valor;
        const cultivo = listaCultivos.find(item => item.getNombre() === nombre);
        if (!cultivo) {
            throw new Error(`El cultivo "${valor}" no está definido en listaCultivos.`);
        }
        return cultivo;
    }
}
