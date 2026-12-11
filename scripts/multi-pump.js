const MultiPump = extend(Pump, "multi-pump", {
    maxLiquids: 2,
    liquidCapacity: 120,
    pumpAmount: 0.35,
    size: 3,
    hasPower: true,
    hasLiquids: true,
    outputsLiquid: true,

    load() {
        this.super$load();
        this.bottomRegions = [
            Core.atlas.find(this.name + "-bottom1"),
            Core.atlas.find(this.name + "-bottom2")
        ];
        this.rotorRegion = Core.atlas.find(this.name + "-rotor");
        this.topRegion = Core.atlas.find(this.name + "-top");
    },

    icons() {
        let icons = [];
        if (this.bottomRegions) {
            for (let i = 0; i < this.bottomRegions.length; i++) {
                if (this.bottomRegions[i] && this.bottomRegions[i].found()) {
                    icons.push(this.bottomRegions[i]);
                }
            }
        }
        if (this.region && this.region.found()) {
            icons.push(this.region);
        }
        if (this.topRegion && this.topRegion.found()) {
            icons.push(this.topRegion);
        }
        return icons;
    },

    setStats() {
        this.super$setStats();
        this.stats.add(Stat.liquidCapacity, this.liquidCapacity + " x " + this.maxLiquids + " liquids");
    }
});

MultiPump.buildType = () => extend(Pump.PumpBuild, MultiPump, {
    storedLiquids: null,
    rotorAngle: 0,

    init(tile, team, shouldAdd, rotation) {
        this.super$init(tile, team, shouldAdd, rotation);
        if (!this.storedLiquids) this.storedLiquids = [];
        if (typeof this.rotorAngle !== "number") this.rotorAngle = 0;
        return this;
    },

    acceptLiquid(source, liquid) {
        return false;
    },

    findSlot(liquid) {
        if (!this.storedLiquids) this.storedLiquids = [];
        for (let i = 0; i < this.storedLiquids.length; i++) {
            if (this.storedLiquids[i].liquid === liquid) {
                return this.storedLiquids[i];
            }
        }
        return null;
    },

    addExtractedLiquid(liquid, amount) {
        if (!liquid || isNaN(amount) || amount <= 0) return;
        if (!this.storedLiquids) this.storedLiquids = [];

        let slot = this.findSlot(liquid);
        if (slot) {
            let space = this.block.liquidCapacity - slot.amount;
            if (space > 0) {
                slot.amount = Math.min(this.block.liquidCapacity, slot.amount + amount);
            }
            return;
        }

        if (this.storedLiquids.length < this.block.maxLiquids) {
            this.storedLiquids.push({
                liquid: liquid,
                amount: Math.min(this.block.liquidCapacity, amount)
            });
        }
    },

    updateTile() {
        if (!this.storedLiquids) this.storedLiquids = [];
        if (typeof this.rotorAngle !== "number") this.rotorAngle = 0;

        // Mantém a capacidade interna do módulo de líquidos compatível com cada slot
        this.block.liquidCapacity = 120;

        if (this.efficiency > 0 && this.tile != null) {
            let foundLiquids = [];
            let size = this.block.size;
            let startX = this.tile.x - Math.floor((size - 1) / 2);
            let startY = this.tile.y - Math.floor((size - 1) / 2);

            for (let dx = 0; dx < size; dx++) {
                for (let dy = 0; dy < size; dy++) {
                    let t = Vars.world.tile(startX + dx, startY + dy);
                    if (t == null) continue;
                    let floor = t.floor();
                    if (floor != null && floor.liquidDrop != null) {
                        let drop = floor.liquidDrop;
                        let mult = floor.liquidMultiplier || 1;
                        let match = null;

                        for (let k = 0; k < foundLiquids.length; k++) {
                            if (foundLiquids[k].liquid === drop) {
                                match = foundLiquids[k];
                                break;
                            }
                        }

                        if (match) {
                            match.weight += mult;
                        } else if (foundLiquids.length < this.block.maxLiquids) {
                            foundLiquids.push({ liquid: drop, weight: mult });
                        }
                    }
                }
            }

            if (foundLiquids.length > 0) {
                let totalWeight = 0;
                for (let i = 0; i < foundLiquids.length; i++) {
                    totalWeight += foundLiquids[i].weight;
                }

                let totalRate = this.block.pumpAmount * this.efficiency * Time.delta;
                for (let i = 0; i < foundLiquids.length; i++) {
                    let share = totalWeight > 0 ? (foundLiquids[i].weight / totalWeight) : (1 / foundLiquids.length);
                    this.addExtractedLiquid(foundLiquids[i].liquid, totalRate * share);
                }

                this.rotorAngle = (this.rotorAngle + 2.8 * this.efficiency * Time.delta) % 360;
            }
        }

        // Escoa cada líquido armazenado de forma independente
        for (let i = this.storedLiquids.length - 1; i >= 0; i--) {
            let slot = this.storedLiquids[i];
            if (!slot || !slot.liquid || slot.amount <= 0.001) {
                this.storedLiquids.splice(i, 1);
                continue;
            }

            this.liquids.clear();
            this.liquids.add(slot.liquid, slot.amount);
            this.dumpLiquid(slot.liquid, 1.0);
            let left = this.liquids.get(slot.liquid);
            slot.amount = (!isNaN(left) && left > 0.001) ? left : 0;

            if (slot.amount <= 0.001) {
                this.storedLiquids.splice(i, 1);
            }
        }

        // Sincroniza o líquido principal para visualização
        this.liquids.clear();
        if (this.storedLiquids.length > 0) {
            this.liquids.add(this.storedLiquids[0].liquid, this.storedLiquids[0].amount);
        }
    },

    draw() {
        if (!this.storedLiquids) this.storedLiquids = [];

        if (this.block.bottomRegions) {
            for (let i = 0; i < 2; i++) {
                let region = this.block.bottomRegions[i];
                if (!region || !region.found()) continue;

                if (i < this.storedLiquids.length && this.storedLiquids[i].amount > 0.01) {
                    let slot = this.storedLiquids[i];
                    let alpha = Mathf.clamp(slot.amount / this.block.liquidCapacity);
                    if (slot.liquid && slot.liquid.color) {
                        Draw.color(slot.liquid.color, alpha);
                        Draw.rect(region, this.x, this.y);
                    }
                } else {
                    Draw.color(0.15, 0.15, 0.18, 1);
                    Draw.rect(region, this.x, this.y);
                }
            }
        }

        Draw.color();
        if (this.block.region && this.block.region.found()) {
            Draw.rect(this.block.region, this.x, this.y);
        }

        if (this.block.rotorRegion && this.block.rotorRegion.found()) {
            Draw.rect(this.block.rotorRegion, this.x, this.y, this.rotorAngle || 0);
        }

        if (this.block.topRegion && this.block.topRegion.found()) {
            Draw.rect(this.block.topRegion, this.x, this.y);
        }
    },

    write(write) {
        this.super$write(write);
        if (!this.storedLiquids) this.storedLiquids = [];
        write.b(this.storedLiquids.length);
        for (let i = 0; i < this.storedLiquids.length; i++) {
            write.s(this.storedLiquids[i].liquid.id);
            write.f(this.storedLiquids[i].amount);
        }
    },

    read(read, revision) {
        this.super$read(read, revision);
        this.storedLiquids = [];
        let count = read.b();
        for (let i = 0; i < count; i++) {
            let id = read.s();
            let amount = read.f();
            let liq = Vars.content.liquid(id);
            if (liq != null && amount > 0) {
                this.storedLiquids.push({ liquid: liq, amount: amount });
            }
        }
    }
});
