class Potrero {
    #numero;
    #hectareas;
    #cultivo;
    #hectareasSembradas;

    constructor(numero, hectareas, cultivo, hectareasSembradas) {
        this.#numero = numero;
        this.#hectareas = hectareas;
        this.#cultivo = cultivo;
        this.#hectareasSembradas = hectareasSembradas;
    }

    getNumero() {
        return this.#numero;
    }
    getHectareas() {
        return this.#hectareas;
    }
    getCultivo() {
        return this.#cultivo;
    }
    getHectareasSembradas() {
        return this.#hectareasSembradas;
    }

    setNumero(numero) {
        this.#numero = numero;
    }
    setHectareas(hectareas) {
        if(typeof hectareas !== "number" || isNaN(hectareas) || hectareas<0) {
            throw new Error(`Potrero ${this.#numero}: las hectareas deben ser un numero mayor o igual a 0`)
        }
        this.#hectareas = hectareas;
    }
    setCultivo(cultivo) {
        this.#cultivo = cultivo;
    }
    setHectareasSembradas(hectareasSembradas) {
        if(typeof hectareasSembradas !== "number" || isNaN(hectareasSembradas) || hectareasSembradas<0) {
            throw new Error(`Potrero ${this.#numero}: las hectareas sembradas deben ser un numero mayor o igual a 0`)
        }
        this.#hectareasSembradas = hectareasSembradas;
    }

    actualizar({hectareas, cultivo, hectareasSembradas}) {
        if(typeof hectareas !== "number" || isNaN(hectareas) || hectareas<0) {
            throw new Error(`Potrero ${this.#numero}: las hectáreas deben ser un número mayor o igual a 0.`);
        }
        if(typeof hectareasSembradas !== "number" || isNaN(hectareasSembradas) || hectareasSembradas<0) {
            throw new Error(`Potrero ${this.#numero}: las hectáreas sembradas deben ser un número mayor o igual a 0.`);
        }
        if(hectareasSembradas > hectareas) {
            throw new Error(`Potrero ${this.#numero}: las hectáreas sembradas no pueden superar las hectáreas totales.`);
        }
        if(cultivo===Cultivo.SIN_SEMBRAR && hectareasSembradas!=0) {
            throw new Error(`Potrero ${this.#numero}: las hectareas deben ser iguales a 0, en caso que el potrero no este sembrado`);
        }
        this.#hectareas = hectareas;
        this.#cultivo = cultivo;
        this.#hectareasSembradas = hectareasSembradas;
    }

    toJSON() {
        return {
            numero: this.#numero,
            hectareas: this.#hectareas,
            cultivo: this.#cultivo === Cultivo.SIN_SEMBRAR
                ? "SIN_SEMBRAR"
                : this.#cultivo.getNombre(),
            hectareasSembradas: this.#hectareasSembradas
        };
    }

    static fromJSON(obj, listaCultivos) {
        if (
            !obj ||
            typeof obj.numero !== "string" ||
            typeof obj.hectareas !== "number" ||
            typeof obj.cultivo !== "string" ||
            typeof obj.hectareasSembradas !== "number"
        ) {
            throw new Error("Un potrero del archivo JSON no tiene un formato válido.");
        }

        return new Potrero(
            obj.numero,
            obj.hectareas,
            Cultivo.desdeJSON(obj.cultivo, listaCultivos),
            obj.hectareasSembradas
        );
    }

}
