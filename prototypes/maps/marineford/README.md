# Marineford — prévia modular do PR #422

Prévia do cenário usado no cliente ativo para as seis caçadas de Marineford e para o evento semanal oficial. Usa `MareMarinefordLiving`, a geometria original, navegação real, câmera e sprites aprovados dos almirantes.

## Abrir

Servir a raiz do repositório:

```sh
python -m http.server 8000
```

Abrir `http://localhost:8000/prototypes/maps/marineford/`.

## Explorar

- WASD, setas ou clique/toque na praça para caminhar.
- Seletor de destino: seis caçadas ou boss semanal.
- No modo semanal, escolher Akainu, Aokiji ou Kizaru.
- Alternar visão geral e câmera 100%, pausar o ambiente e mostrar colisões.
- “Chegada” restaura a posição de entrada; “Ver chefe” percorre a rota real até a praça.

A chegada padrão é (1536, 1824); o chefe é apresentado em (1536, 1280). O modo semanal não desenha o retorno nem a zona segura regionais. Os almirantes usam o renderer existente em idle. Não há login, sessão online, ativação administrativa ou recompensa nesta bancada.

## Regenerar evidências

Com `@napi-rs/canvas` e FFmpeg disponíveis:

```sh
node --expose-gc tools/render-marineford-living.cjs --out docs/review/marineford-living --video
```

`--video-only` reaproveita as capturas existentes. A exportação executa o Canvas real; não substitui um playtest em navegador.

Direção, referências, contratos e limites: [Marineford vivo](../../../docs/MARINEFORD-LIVING.md).
