FROM node:24.15.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/game-server/package.json apps/game-server/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci --ignore-scripts
COPY apps/game-server apps/game-server
COPY packages/shared packages/shared
RUN npm run build

FROM node:24.15.0-bookworm-slim AS runtime
WORKDIR /app
COPY combat-balance.js ./
ENV NODE_ENV=development
COPY package.json package-lock.json ./
COPY apps/game-server/package.json apps/game-server/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci --omit=dev --ignore-scripts
COPY --from=build /app/apps/game-server/dist apps/game-server/dist
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY apps/game-server/migrations apps/game-server/migrations
COPY attribute-rules.js inventory-batch.js loot-automation.js bounty-system.js character-appearance.js cosmetics.js boss-dungeon-system.js character-catalog.js character-system.js item-catalog.js forge-system.js prison-system.js haki-system.js haki-progression.js akuma-system.js neko-system.js ushi-system.js ushi-rules.js ushi-art-data.js doru-system.js doru-data.js wolf-system.js wolf-data.js akuma-passives.js rank-c-system.js rank-c-data.js rank-c-expansion.js rank-c-expansion-data.js rank-b-system.js rank-b-data.js hoya-system.js hoya-data.js combat-animation.js jiki-system.js jiki-data.js ryu-system.js ryu-data.js rank-a-system.js rank-a-data.js rank-a-expansion.js rank-s-system.js rank-s-data.js ./
COPY paramecia-rework-data.js paramecia-rework-manifest.js rank-s-rework-data.js rank-s-rework.js supa-art.js ./
COPY visual-completo.js ./
COPY reward-items.js daily-login-system.js profession-daily-rules.js ./
COPY equipment-sets.js ./
COPY sword-compendium.js daily-sword-arena-data.js daily-sword-battle.cjs daily-sword-boss-combat.js daily-sword-boss-specials.json ./
COPY akainu-combat.js weekly-admirals.js weekly-boss-rules.cjs weekly-boss-battle.cjs ./
COPY chronicles-rules.cjs chronicles-rules.js chronicles-battle.cjs chronicles-world.js ./
COPY east-blue-modular-map-data.js ./
COPY kingdom-war.js kingdom-war-combat.cjs kingdom-war-map-data.js kingdom-war-navigation.cjs ./
COPY coliseu-rules.js coliseu-combat.cjs dressrosa-colosseum-map-data.js ./
COPY crew-expedition-combat.cjs crew-expedition-map.js ./
COPY assets/monsters/sea-king/encounter.cjs assets/monsters/sea-king/encounter.cjs
COPY good-valley-map-data.js god-valley-war-rules.cjs god-valley-war-combat.cjs ./
COPY prototypes/maps/dawn/map-data.js prototypes/maps/dawn/map-data.js
COPY prototypes/maps/conchas/map-data.js prototypes/maps/conchas/map-data.js
COPY prototypes/maps/orange/map-data.js prototypes/maps/orange/map-data.js
COPY prototypes/maps/rare/map-data.js prototypes/maps/rare/map-data.js
COPY server-navigation.cjs server-terrain-mask.cjs world-catalog.cjs island-world.js lobby-map-data.js lobby-world.js impel-down-world.js alabasta-map-data.js alabasta-world.js alubarna-map-data.js alubarna-world.js ember-world.js orange-world.js conchas-world.js dawn-map-data.js dawn-world.js rare-world.js new-islands-data.js new-islands-objects.js new-islands.js pixellab-world-maps-data.js conchas-pixellab-data.js conchas-structures.js pixellab-world-maps.js quest-dungeons-data.js quest-dungeons-world.js skypiea-map-data.js skypiea-world.js world-map-exports-data.js loguetown-map-data.js arlong-map-data.js baratie-map-data.js syrup-map-data.js rare-animals-map-data.js dawn-village-map-data.js conchas-marine-map-data.js orange-town-map-data.js alabasta-desert-map-data.js alubarna-city-map-data.js boss-arena-map-data.js marineford-map-data.js world-map-exports.js world-system.js archipelago.js ./
COPY boss-dungeon-combat.js dungeon-timing.cjs dungeon-boss-art-data.js party-rules.cjs party-battle.cjs ./
COPY enies-lobby-map-data.js enies-lobby-world.js cp9-monsters.js thriller-monsters.js cp9-sprites.js thriller-sprites.js enies-dungeon-art.js ./
COPY late-archipelago-map-data.js late-archipelago-world.js sabaody-monsters.js sabaody-sprites.js sabaody-dungeon-art.js marineford-monsters.js prepared-dungeon-bosses.js prepared-dungeon-boss-art-data.js ./
USER node
COPY combat-action-policy.js zoan-art.js fruit-runtime.cjs fruit-visuals.cjs fruit-lower-visuals.cjs projectile-visuals.cjs fruit-lower-runtime.cjs fruit-summon-runtime.cjs hierarchy-system.js talent-runtime.cjs talent-system.js talent-combat.js ultimate-system.js achievement-system.js contract-system.js world-battle.cjs hunt-system.js monster-behavior.js monster-catalog.js monster-game-catalog.js combat-vfx-data.js combat-vfx.js ./
EXPOSE 8787
HEALTHCHECK --interval=15s --timeout=3s CMD node -e "fetch('http://127.0.0.1:8787/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/game-server/dist/main.js"]
