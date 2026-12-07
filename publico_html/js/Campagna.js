class Campagna {
    #agnoInicio;
    #agnoFin;
    #tipoCampagna;
    #potreros;
    #superficies;
    #listaCultivos;
    #mapa;

    constructor(agnoInicio, tipoCampagna, potreros, listaCultivos, mapa = crearMapaPorDefecto()) {
        this.#agnoInicio = agnoInicio;
        this.#agnoFin = agnoInicio+1;
        this.#tipoCampagna = tipoCampagna;
        this.#potreros = potreros;
        this.#listaCultivos = listaCultivos;
        this.#mapa = normalizarMapa(mapa);
        this.#superficies = this.calcularSuperficies();
    }

    calcularSuperficies() {
        const superficies = this.#listaCultivos.map(cultivo => new Superficie(cultivo));

        for(const potrero of this.#potreros) {
            const cultivo = potrero.getCultivo();
            if(cultivo == null || cultivo === Cultivo.SIN_SEMBRAR || potrero.getHectareasSembradas() <= 0) {
                continue;
            }
            {
                const superficie = superficies.find(item => item.getCultivo() === cultivo);
                if (!superficie) {
                    throw new Error(`No hay una superficie configurada para el cultivo "${cultivo.getNombre()}".`);
                }
                superficie.setCantidad(superficie.getCantidad() + potrero.getHectareasSembradas());
            }
        }
        return superficies;
    }

    reCalcularSuperficies() {
        this.#superficies = this.calcularSuperficies();
    }

    getAgnoInicio() {
        return this.#agnoInicio;
    }
    getAgnoFin() {
        return this.#agnoFin;
    }
    getTipoCampagna() {
        return this.#tipoCampagna;
    }
    getMapa() {
        return this.#mapa;
    }
    getPotreros() {
        return this.#potreros;
    }
    crearPotrerosSinSembrar() {
        return this.#potreros.map(
            potrero => new Potrero(
                potrero.getNumero(),
                potrero.getHectareas(),
                Cultivo.SIN_SEMBRAR,
                0
            )
        );
    }
    getSuperficies() {
        return this.#superficies;
    }

    setAgnoInicio(agnoIncio) {
        this.#agnoInicio = agnoIncio;
        this.#agnoFin = agnoIncio+1;
    }
    setTipoCampagna(tipoCampagna) {
        this.#tipoCampagna = tipoCampagna;
    }
    setMapa(mapa) {
        this.#mapa = normalizarMapa(mapa);
    }
    setSuperficies() {
        this.reCalcularSuperficies();
    }
    setPotreros(potreros) {
        this.#potreros = potreros;
        this.setSuperficies();
    }

    claveTipoCampagna(valor) {
        return Object.keys(TipoCampagna).find(k => TipoCampagna[k] === valor);
    }

    actualizarPotreros(cambios) {
        const aplicar = [];

        for(const cambio of cambios) {
            const potrero = this.#potreros.find(p => p.getNumero() === cambio.numero);
            if(!potrero) {
                throw new Error(`No existe el potrero "${cambio.numero}".`);
            }
            const copia = new Potrero(
                potrero.getNumero(),
                potrero.getHectareas(),
                potrero.getCultivo(),
                potrero.getHectareasSembradas()
            );
            copia.actualizar(cambio);
            aplicar.push({potrero, cambio});
        }
        for(const {potrero, cambio} of aplicar) {
            potrero.actualizar(cambio);
        }
        this.reCalcularSuperficies();
    }
    
    toJSON() {
        return {
            agnoInicio: this.#agnoInicio,
            tipoCampagna: this.claveTipoCampagna(this.#tipoCampagna),
            potreros: this.#potreros,
            mapa: this.#mapa
        }
    }

    static fromJSON(obj, listaCultivos, mapaPorDefecto = crearMapaPorDefecto()) {
        if (
            !obj ||
            !Number.isInteger(obj.agnoInicio) ||
            !Object.prototype.hasOwnProperty.call(TipoCampagna, obj.tipoCampagna) ||
            !Array.isArray(obj.potreros)
        ) {
            throw new Error("La campaña del archivo JSON no tiene un formato válido.");
        }

        return new Campagna(
            obj.agnoInicio,
            TipoCampagna[obj.tipoCampagna],
            obj.potreros.map(potrero => Potrero.fromJSON(potrero, listaCultivos)),
            listaCultivos,
            Object.prototype.hasOwnProperty.call(obj, "mapa") ? obj.mapa : mapaPorDefecto
        );
    }
}

function campagnaMasReciente(campagnas) {
    return campagnas.reduce((masReciente, campagna) => {
        if (!masReciente) {
            return campagna;
        }
        //En el mismo año, Fina antes que Gruesa.
        const ordenActual = campagna.getAgnoInicio() * 2 +
            (campagna.getTipoCampagna() === TipoCampagna.GRUESA ? 1 : 0);
        const ordenMasReciente = masReciente.getAgnoInicio() * 2 +
            (masReciente.getTipoCampagna() === TipoCampagna.GRUESA ? 1 : 0);
        return ordenActual > ordenMasReciente ? campagna : masReciente;
    }, null);
}