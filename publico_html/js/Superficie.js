class Superficie {
    #cultivo;
    #cantidad;

    constructor(cultivo) {
        this.#cultivo = cultivo
        this.#cantidad = 0;
    }

    getCultivo() {
        return this.#cultivo;
    }
    getCantidad() {
        return this.#cantidad;
    }

    setCultivo(cultivo) {
        this.#cultivo = cultivo;
    }
    setCantidad(cantidad) {
        this.#cantidad = cantidad;
    }
}