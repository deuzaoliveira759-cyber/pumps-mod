const acidEffect = extend(StatusEffect, "acid-corroded", {
    color: Color.valueOf("7dff2e"),
    damage: 0.45,
    speedMultiplier: 0.85,
    healthMultiplier: 0.9,
    effect: Fx.melting,
    effectChance: 0.15,

    init() {
        this.super$init();
        this.opposite(StatusEffects.wet);
    },

    update(unit, time) {
        this.super$update(unit, time);

        if (Mathf.chanceDelta(0.25)) {
            Fx.steam.at(
                unit.x + Mathf.range(unit.hitSize * 0.4),
                unit.y + Mathf.range(unit.hitSize * 0.4),
                this.color
            );
        }

        // Damage block under the affected unit every ~15 ticks
        if (!unit.isFlying() && Mathf.chanceDelta(0.067)) {
            let build = Vars.world.buildWorld(unit.x, unit.y);
            if (build != null && build.team !== unit.team && build.health > 0) {
                build.damage(1.5);
                Fx.hitLiquid.at(unit.x, unit.y, this.color);
            }
        }
    }
});

global.AcidEffect = acidEffect;
