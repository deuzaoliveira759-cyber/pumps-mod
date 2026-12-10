const MultiTank = extend(LiquidBlock, "multi-tank", {
    // Number of distinct liquids this tank can hold at once
    maxLiquids: 4,
    // Total capacity per liquid slot
    liquidCapacity: 800,
    hasLiquids: true,
    outputsLiquid: true,
    solid: true,
    update: true,
    size: 3,

    load() {
        this.super$load();
        // Loads 4 bottom regions: multi-tank-bottom1 .. multi-tank-bottom4, plus -top
        this.bottomRegions = [
            Core.atlas.find(this.name + "-bottom1"),
            Core.atlas.find(this.name + "-bottom2"),
            Core.atlas.find(this.name + "-bottom3"),
            Core.atlas.find(this.name + "-bottom4")
        ];
        this.topRegion = Core.atlas.find(this.name + "-top");
    },

    icons() {
        return [
            this.bottomRegions[0],
            this.bottomRegions[1],
            this.bottomRegions[2],
            this.bottomRegions[3],
            this.region,
            this.topRegion
        ];
    },

    setStats() {
        this.super$setStats();
        this.stats.add(Stat.liquidCapacity, this.liquidCapacity + " x " + this.maxLiquids + " liquids");
    }
});

MultiTank.buildType = () => extend(LiquidBlock.LiquidBuild, MultiTank, {
    init(tile, team, shouldAdd, rotation) {
        this.super$init(tile, team, shouldAdd, rotation);
        // Track up to 4 distinct liquids in parallel
        this.storedLiquids = [];
        return this;
    },

    acceptLiquid(source, liquid) {
        if (this.team !== source.team) return false;
        // Accept if already storing this liquid below capacity, or if a slot is free
        for (let i = 0; i < this.storedLiquids.length; i++) {
            if (this.storedLiquids[i].liquid === liquid) {
                return this.storedLiquids[i].amount < MultiTank.liquidCapacity;
            }
        }
        return this.storedLiquids.length < MultiTank.maxLiquids;
    },

    handleLiquid(source, liquid, amount) {
        for (let i = 0; i < this.storedLiquids.length; i++) {
            if (this.storedLiquids[i].liquid === liquid) {
                let added = Math.min(amount, MultiTank.liquidCapacity - this.storedLiquids[i].amount);
                this.storedLiquids[i].amount += added;
                return;
            }
        }
        if (this.storedLiquids.length < MultiTank.maxLiquids) {
            this.storedLiquids.push({
                liquid: liquid,
                amount: Math.min(amount, MultiTank.liquidCapacity)
            });
        }
    },

    updateTile() {
        // Output each stored liquid to adjacent conduits/blocks that accept it
        for (let i = this.storedLiquids.length - 1; i >= 0; i--) {
            let slot = this.storedLiquids[i];
            if (slot.amount > 0.01) {
                this.liquids.clear();
                this.liquids.add(slot.liquid, slot.amount);
                this.dumpLiquid(slot.liquid);
                slot.amount = this.liquids.get(slot.liquid);
            }
            if (slot.amount <= 0.001) {
                this.storedLiquids.splice(i, 1);
            }
        }
    },

    draw() {
        // Draw the 4 bottom liquid compartments first
        for (let i = 0; i < 4; i++) {
            let region = MultiTank.bottomRegions[i];
            if (!region || !region.found()) continue;

            if (i < this.storedLiquids.length && this.storedLiquids[i].amount > 0.01) {
                let slot = this.storedLiquids[i];
                let alpha = Mathf.clamp(slot.amount / MultiTank.liquidCapacity);
                Draw.color(slot.liquid.color, alpha);
                Draw.rect(region, this.x, this.y);
            } else {
                Draw.color(0.15, 0.15, 0.18, 1);
                Draw.rect(region, this.x, this.y);
            }
        }

        Draw.color();
        // Main tank frame + top overlay
        Draw.rect(MultiTank.region, this.x, this.y);
        if (MultiTank.topRegion && MultiTank.topRegion.found()) {
            Draw.rect(MultiTank.topRegion, this.x, this.y);
        }
    },

    write(write) {
        this.super$write(write);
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
