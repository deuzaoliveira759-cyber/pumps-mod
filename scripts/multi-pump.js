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
        let list = [];
        if (this.bottomRegions[0] && this.bottomRegions[0].found()) list.push(this.bottomRegions[0]);
        if (this.bottomRegions[1] && this.bottomRegions[1].found()) list.push(this.bottomRegions[1]);
        list.push(this.region);
        if (this.topRegion && this.topRegion.found()) list.push(this.topRegion);
        return list;
    },

    setStats() {
        this.super$setStats();
        this.stats.add(Stat.liquidCapacity, this.liquidCapacity + " x " + this.maxLiquids + " liquids");
    }
});

MultiPump.buildType = () => extend(Pump.PumpBuild, MultiPump, {
    storedLiquids: null,
    rotorAngle: 0,

    created() {
        this.super$created();
        if (!this.storedLiquids) this.storedLiquids = [];
    },

    acceptLiquid(source, liquid) {
        return false;
    },

    addExtractedLiquid(liquid, amount) {
        if (!liquid || amount <= 0) return;

        for (let i = 0; i < this.storedLiquids.length; i++) {
            if (this.storedLiquids[i].liquid === liquid) {
                let space = this.block.liquidCapacity - this.storedLiquids[i].amount;
                if (space > 0) {
                    this.storedLiquids[i].amount = Math.min(this.block.liquidCapacity, this.storedLiquids[i].amount + amount);
                }
                return;
            }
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

        // Let vanilla power/efficiency update run cleanly without triggering single-liquid pumpAmount bugs
        if (this.efficiency > 0 && this.tile != null) {
            let foundLiquids = [];
            let size = this.block.size;
            let startX = this.tile.x - Math.floor((size - 1) / 2);
            let startY = this.tile.y - Math.floor((size - 1) / 2);

            for (let x = 0; x < size; x++) {
                for (let y = 0; y < size; y++) {
                    let t = Vars.world.tile(startX + x, startY + y);
                    if (t == null) continue;
                    let floor = t.floor();
                    if (floor != null && floor.liquidDrop != null) {
                        let drop = floor.liquidDrop;
                        let mult = floor.liquidMultiplier || 1;
                        let existing = null;
                        for (let k = 0; k < foundLiquids.length; k++) {
                            if (foundLiquids[k].liquid === drop) {
                                existing = foundLiquids[k];
                                break;
                            }
                        }
                        if (existing) {
                            existing.weight += mult;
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
                let baseRate = this.block.pumpAmount * this.efficiency * Time.delta;
                for (let i = 0; i < foundLiquids.length; i++) {
                    let share = totalWeight > 0 ? (foundLiquids[i].weight / totalWeight) : (1 / foundLiquids.length);
                    this.addExtractedLiquid(foundLiquids[i].liquid, baseRate * share);
                }
                this.rotorAngle = (this.rotorAngle + 2.8 * this.efficiency * Time.delta) % 360;
            }
        }

        // Dump each stored liquid into nearby liquid blocks/conduits
        for (let i = this.storedLiquids.length - 1; i >= 0; i--) {
            let slot = this.storedLiquids[i];
            if (slot.amount > 0.01) {
                this.liquids.clear();
                this.liquids.add(slot.liquid, slot.amount);
                this.dumpLiquid(slot.liquid, 1.0);
                let remaining = this.liquids.get(slot.liquid);
                slot.amount = remaining > 0.001 ? remaining : 0;
            }
            if (slot.amount <= 0.001) {
                this.storedLiquids.splice(i, 1);
            }
        }

        // Keep current liquid synced for UI/hover inspection
        this.liquids.clear();
        for (let i = 0; i < this.storedLiquids.length; i++) {
            this.liquids.add(this.storedLiquids[i].liquid, this.storedLiquids[i].amount);
        }
    },

    draw() {
        if (!this.storedLiquids) this.storedLiquids = [];

        for (let i = 0; i < 2; i++) {
            let region = this.block.bottomRegions[i];
            if (!region || !region.found()) continue;

            if (i < this.storedLiquids.length && this.storedLiquids[i].amount > 0.01) {
                let slot = this.storedLiquids[i];
                let alpha = Mathf.clamp(slot.amount / this.block.liquidCapacity);
                Draw.color(slot.liquid.color, alpha);
                Draw.rect(region, this.x, this.y);
            } else {
                Draw.color(0.15, 0.15, 0.18, 1);
                Draw.rect(region, this.x, this.y);
            }
        }

        Draw.color();
        Draw.rect(this.block.region, this.x, this.y);

        if (this.block.rotorRegion && this.block.rotorRegion.found()) {
            Draw.rect(this.block.rotorRegion, this.x, this.y, this.rotorAngle);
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

